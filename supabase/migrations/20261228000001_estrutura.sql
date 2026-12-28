-- Divvy: perfis, salas, despesas e acertos.
-- Dinheiro é sempre bigint em centavos. O app só lê; toda escrita passa pelas
-- funções da migration seguinte.

create schema if not exists private;

create type public.room_role as enum ('admin', 'participant', 'viewer');
create type public.member_status as enum ('active', 'removed');
create type public.split_method as enum ('equal', 'amounts', 'percent', 'items');
create type public.payment_status as enum ('pending', 'confirmed', 'rejected', 'cancelled');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 280),
  icon text not null check (icon ~ '^[a-z-]{1,40}$'),
  color text not null check (color ~ '^#[0-9A-F]{6}$'),
  starts_on date not null default current_date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Participante é quem tem saldo. A conta (user_id) é opcional e pode chegar
-- depois: vincular só preenche user_id, e o histórico continua no mesmo id.
create table public.room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete restrict,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  role public.room_role not null default 'participant',
  status public.member_status not null default 'active',
  -- Ordem de entrada. Horário não serve: várias pessoas nascem no mesmo instante.
  seq bigint generated always as identity,
  created_at timestamptz not null default now(),
  unique (room_id, id),
  unique (room_id, user_id)
);
create index room_members_user on public.room_members (user_id) where user_id is not null;

create table public.room_invitations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete restrict,
  -- Preenchido: quem usar assume este participante. Vazio: entra como novo.
  member_id uuid,
  code text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz,
  foreign key (room_id, member_id) references public.room_members (room_id, id)
);
create index room_invitations_room on public.room_invitations (room_id);

create table public.expenses (
  id uuid primary key, -- gerado no aparelho: reenviar não duplica
  room_id uuid not null references public.rooms (id) on delete restrict,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  total_cents bigint not null check (total_cents between 1 and 99999999999),
  spent_on date not null,
  category text not null check (category ~ '^[a-z-]{1,30}$'),
  payment_method text not null check (payment_method in ('credit', 'debit', 'pix', 'cash', 'other')),
  split_method public.split_method not null,
  notes text not null default '' check (char_length(notes) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  unique (room_id, id)
);
create index expenses_room_date on public.expenses (room_id, spent_on desc, created_at desc);

-- room_id repetido nas filhas permite FKs compostas: é impossível associar uma
-- despesa a um participante de outra sala, mesmo com erro no código.
create table public.expense_payers (
  room_id uuid not null,
  expense_id uuid not null,
  member_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  primary key (expense_id, member_id),
  foreign key (room_id, expense_id) references public.expenses (room_id, id),
  foreign key (room_id, member_id) references public.room_members (room_id, id)
);

create table public.expense_items (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  expense_id uuid not null,
  position integer not null,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  unique (room_id, id),
  unique (expense_id, position),
  foreign key (room_id, expense_id) references public.expenses (room_id, id)
);

-- Responsabilidade: quem assume financeiramente.
create table public.expense_shares (
  room_id uuid not null,
  item_id uuid not null,
  member_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  primary key (item_id, member_id),
  foreign key (room_id, item_id) references public.expense_items (room_id, id) on delete cascade,
  foreign key (room_id, member_id) references public.room_members (room_id, id)
);

-- Consumo: quem usou. Não altera saldo; pode diferir de quem assume.
create table public.expense_consumers (
  room_id uuid not null,
  item_id uuid not null,
  member_id uuid not null,
  primary key (item_id, member_id),
  foreign key (room_id, item_id) references public.expense_items (room_id, id) on delete cascade,
  foreign key (room_id, member_id) references public.room_members (room_id, id)
);
create index expense_payers_member on public.expense_payers (member_id);
create index expense_shares_member on public.expense_shares (member_id);

-- Acerto de dívida. Tabela separada: nunca entra em totais de consumo.
create table public.payments (
  id uuid primary key,
  room_id uuid not null references public.rooms (id) on delete restrict,
  from_member uuid not null,
  to_member uuid not null,
  amount_cents bigint not null check (amount_cents between 1 and 99999999999),
  paid_on date not null,
  method text not null check (method in ('pix', 'cash', 'transfer', 'other')),
  note text not null default '' check (char_length(note) <= 280),
  status public.payment_status not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_member <> to_member),
  foreign key (room_id, from_member) references public.room_members (room_id, id),
  foreign key (room_id, to_member) references public.room_members (room_id, id)
);
create index payments_room on public.payments (room_id, paid_on desc);

-- Sem FK para o autor: excluir uma conta não pode reescrever o histórico.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms (id) on delete restrict,
  actor_user_id uuid not null,
  actor_name text not null,
  action text not null,
  entity_id uuid not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_room on public.audit_logs (room_id, id desc);

create function private.block_audit_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'O histórico não pode ser alterado' using errcode = '42501';
end $$;
create trigger audit_logs_immutable before update or delete or truncate on public.audit_logs
  for each statement execute function private.block_audit_change();

-- Última barreira: ao fim da transação, pago = itens = partes = total.
create function private.assert_expense_balanced() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_total bigint;
begin
  if tg_table_name = 'expenses' then v_id := new.id;
  elsif tg_table_name = 'expense_shares' then
    select i.expense_id into v_id from public.expense_items i
      where i.id = case when tg_op = 'DELETE' then old.item_id else new.item_id end;
  else
    v_id := case when tg_op = 'DELETE' then old.expense_id else new.expense_id end;
  end if;
  select total_cents into v_total from public.expenses where id = v_id;
  if v_total is null then return null; end if;
  if v_total is distinct from (select sum(amount_cents) from public.expense_payers where expense_id = v_id) then
    raise exception 'O total pago não bate com o valor da despesa' using errcode = '23514';
  end if;
  if v_total is distinct from (select sum(amount_cents) from public.expense_items where expense_id = v_id)
    or exists (
      select 1 from public.expense_items i
      where i.expense_id = v_id and i.amount_cents is distinct from
        (select sum(s.amount_cents) from public.expense_shares s where s.item_id = i.id)
    ) then
    raise exception 'A divisão não soma exatamente o valor da despesa' using errcode = '23514';
  end if;
  return null;
end $$;

create constraint trigger expense_balanced after insert or update on public.expenses
  deferrable initially deferred for each row execute function private.assert_expense_balanced();
create constraint trigger payers_balanced after insert or update or delete on public.expense_payers
  deferrable initially deferred for each row execute function private.assert_expense_balanced();
create constraint trigger items_balanced after insert or update or delete on public.expense_items
  deferrable initially deferred for each row execute function private.assert_expense_balanced();
create constraint trigger shares_balanced after insert or update or delete on public.expense_shares
  deferrable initially deferred for each row execute function private.assert_expense_balanced();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 60), ''), 'Você')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- Leitura (RLS)

create function private.my_role(p_room uuid) returns public.room_role
language sql stable security definer set search_path = '' as $$
  select role from public.room_members
  where room_id = p_room and user_id = auth.uid() and status = 'active'
$$;

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_invitations enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_items enable row level security;
alter table public.expense_shares enable row level security;
alter table public.expense_consumers enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;

create policy own_profile on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_profile_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy room_read on public.rooms for select to authenticated using (private.my_role(id) is not null);
create policy room_read on public.room_members for select to authenticated using (private.my_role(room_id) is not null);
create policy admin_read on public.room_invitations for select to authenticated using (private.my_role(room_id) = 'admin');
create policy room_read on public.expenses for select to authenticated using (private.my_role(room_id) is not null);
create policy room_read on public.expense_payers for select to authenticated using (private.my_role(room_id) is not null);
create policy room_read on public.expense_items for select to authenticated using (private.my_role(room_id) is not null);
create policy room_read on public.expense_shares for select to authenticated using (private.my_role(room_id) is not null);
create policy room_read on public.expense_consumers for select to authenticated using (private.my_role(room_id) is not null);
create policy room_read on public.payments for select to authenticated using (private.my_role(room_id) is not null);
create policy room_read on public.audit_logs for select to authenticated using (private.my_role(room_id) is not null);

-- O Supabase concede tudo por padrão; aqui voltamos ao mínimo.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.my_role(uuid) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.rooms, public.room_members, public.expenses, public.payments;
  end if;
end $$;
