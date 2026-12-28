-- Operações do Divvy. Cada função é uma transação que confere a permissão no
-- servidor e grava auditoria. Códigos: 42501 sem permissão, P0002 não
-- encontrado, 22023 dado inválido, 40001 alterado por outra pessoa.

create function private.require_role(p_room uuid, p_roles public.room_role[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_role public.room_role := private.my_role(p_room);
begin
  -- Mesma resposta para sala inexistente e sala alheia.
  if v_role is null then raise exception 'Sala não encontrada' using errcode = 'P0002'; end if;
  if not v_role = any (p_roles) then
    raise exception 'Você não tem permissão para fazer isso nesta sala' using errcode = '42501';
  end if;
end $$;

create function private.log(p_room uuid, p_action text, p_entity uuid, p_before jsonb, p_after jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (room_id, actor_user_id, actor_name, action, entity_id, before, after)
  values (p_room, auth.uid(), coalesce(
    (select display_name from public.room_members where room_id = p_room and user_id = auth.uid()), 'Alguém'),
    p_action, p_entity, p_before, p_after)
$$;

-- SECURITY INVOKER: chamada por get_room, continua sujeita à RLS de quem consulta.
create function private.expense_json(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'description', e.description, 'total_cents', e.total_cents, 'spent_on', e.spent_on,
    'category', e.category, 'payment_method', e.payment_method, 'split_method', e.split_method,
    'notes', e.notes, 'version', e.version, 'created_at', e.created_at, 'updated_at', e.updated_at,
    'created_by_name', (select m.display_name from public.room_members m
      where m.room_id = e.room_id and m.user_id = e.created_by),
    'created_by_me', coalesce(e.created_by = auth.uid(), false),
    'payers', (select jsonb_agg(jsonb_build_object('member_id', p.member_id, 'amount_cents', p.amount_cents)
      order by p.member_id) from public.expense_payers p where p.expense_id = e.id),
    'items', (select jsonb_agg(jsonb_build_object(
        'description', i.description, 'amount_cents', i.amount_cents,
        'shares', (select jsonb_agg(jsonb_build_object('member_id', s.member_id, 'amount_cents', s.amount_cents)
          order by s.member_id) from public.expense_shares s where s.item_id = i.id),
        'consumers', (select coalesce(jsonb_agg(c.member_id order by c.member_id), '[]')
          from public.expense_consumers c where c.item_id = i.id)
      ) order by i.position) from public.expense_items i where i.expense_id = e.id)
  ) from public.expenses e where e.id = p_id
$$;

-- ----------------------------------------------------------------------- Salas

create function public.create_room(
  p_id uuid, p_name text, p_description text, p_icon text, p_color text, p_member_names text[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  if coalesce(cardinality(p_member_names), 0) > 49 then
    raise exception 'Uma sala aceita até 50 pessoas' using errcode = '22023';
  end if;
  insert into public.rooms (id, name, description, icon, color, created_by)
  values (p_id, btrim(p_name), btrim(coalesce(p_description, '')), p_icon, p_color, auth.uid())
  on conflict (id) do nothing;
  if not found then
    if exists (select 1 from public.rooms where id = p_id and created_by = auth.uid()) then return p_id; end if;
    raise exception 'Não foi possível criar a sala' using errcode = '22023';
  end if;
  insert into public.room_members (room_id, user_id, display_name, role)
  select p_id, id, display_name, 'admin' from public.profiles where id = auth.uid();
  foreach v_name in array coalesce(p_member_names, '{}') loop
    insert into public.room_members (room_id, display_name) values (p_id, btrim(v_name));
  end loop;
  perform private.log(p_id, 'room.created', p_id, null, jsonb_build_object('name', btrim(p_name)));
  return p_id;
end $$;

create function public.add_member(p_id uuid, p_room uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(p_room, '{admin}');
  perform 1 from public.rooms where id = p_room for update;
  if exists (select 1 from public.room_members where id = p_id and room_id = p_room) then return p_id; end if;
  if (select count(*) from public.room_members where room_id = p_room and status = 'active') >= 50 then
    raise exception 'Uma sala aceita até 50 pessoas' using errcode = '22023';
  end if;
  insert into public.room_members (id, room_id, display_name) values (p_id, p_room, btrim(p_name));
  perform private.log(p_room, 'member.added', p_id, null, jsonb_build_object('name', btrim(p_name)));
  return p_id;
end $$;

-- Trava a sala antes de contar: dois administradores não conseguem sair ao
-- mesmo tempo e deixar a sala sem ninguém no comando.
create function private.assert_other_admin(p_room uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.room_members where room_id = p_room and id <> p_member
    and role = 'admin' and status = 'active' and user_id is not null) then
    raise exception 'A sala precisa de pelo menos um administrador' using errcode = '22023';
  end if;
end $$;

create function public.set_member_role(p_member uuid, p_role public.room_role) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.room_members;
begin
  select * into m from public.room_members where id = p_member;
  perform private.require_role(m.room_id, '{admin}');
  perform 1 from public.rooms where id = m.room_id for update;
  select * into m from public.room_members where id = p_member for update;
  if m.status <> 'active' then raise exception 'Esta pessoa saiu da sala' using errcode = '22023'; end if;
  if p_role = 'admin' and m.user_id is null then
    raise exception 'Só quem já tem conta na sala pode ser administrador' using errcode = '22023';
  end if;
  if m.role = p_role then return; end if;
  if m.role = 'admin' then perform private.assert_other_admin(m.room_id, m.id); end if;
  update public.room_members set role = p_role where id = m.id;
  perform private.log(m.room_id, 'member.role', m.id, jsonb_build_object('name', m.display_name, 'role', m.role),
    jsonb_build_object('name', m.display_name, 'role', p_role));
end $$;

-- Remover tira o acesso, mas a pessoa continua no histórico e nos saldos.
create function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.room_members;
begin
  select * into m from public.room_members where id = p_member;
  if m.user_id is distinct from auth.uid() or m.user_id is null then
    perform private.require_role(m.room_id, '{admin}');
  else
    perform private.require_role(m.room_id, '{admin,participant,viewer}');
  end if;
  perform 1 from public.rooms where id = m.room_id for update;
  select * into m from public.room_members where id = p_member for update;
  if m.status = 'removed' then return; end if;
  if m.role = 'admin' then perform private.assert_other_admin(m.room_id, m.id); end if;
  -- O log vem antes: depois de sair, a pessoa já não teria nome na sala.
  perform private.log(m.room_id, 'member.removed', m.id, jsonb_build_object('name', m.display_name), null);
  update public.room_members set status = 'removed' where id = m.id;
  -- Convites abertos morrem, senão quem saiu poderia voltar com um código antigo.
  update public.room_invitations set revoked_at = now()
    where room_id = m.room_id and revoked_at is null and (member_id is null or member_id = m.id);
end $$;

create function private.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  -- 32 símbolos, sem 0/O e 1/I. 10 símbolos = 50 bits aleatórios.
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_code text := '';
  i integer;
begin
  -- Os bytes 6 e 8 do UUID v4 têm bits fixos; ficam de fora.
  foreach i in array array[0, 1, 2, 3, 4, 5, 10, 11, 12, 13] loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) & 31) + 1, 1);
  end loop;
  return v_code;
end $$;

create function public.create_invitation(p_room uuid, p_member uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  perform private.require_role(p_room, '{admin}');
  if p_member is not null and not exists (select 1 from public.room_members
    where id = p_member and room_id = p_room and user_id is null and status = 'active') then
    raise exception 'Esta pessoa já tem conta na sala' using errcode = '22023';
  end if;
  -- Um convite válido por destino: gerar outro invalida o anterior.
  update public.room_invitations set revoked_at = now()
    where room_id = p_room and member_id is not distinct from p_member and revoked_at is null;
  insert into public.room_invitations (room_id, member_id, code, created_by)
    values (p_room, p_member, private.new_code(), auth.uid()) returning code into v_code;
  return v_code;
end $$;

create function public.join_room(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.room_invitations;
  mine public.room_members;
  v_member uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  select * into v from public.room_invitations
    where code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  if found then
    perform 1 from public.rooms where id = v.room_id for update;
    select * into v from public.room_invitations where id = v.id for update;
    select * into mine from public.room_members where room_id = v.room_id and user_id = auth.uid();
    if mine.status = 'active' then return v.room_id; end if; -- já está na sala
  end if;
  if v.id is null or v.revoked_at is not null or v.expires_at <= now() then
    raise exception 'Este convite não é válido ou já expirou' using errcode = '22023';
  end if;

  if v.member_id is not null then
    if mine.id is not null then
      raise exception 'Você já fez parte desta sala. Peça um convite geral para voltar' using errcode = '22023';
    end if;
    update public.room_members set user_id = auth.uid()
      where id = v.member_id and user_id is null and status = 'active' returning id into v_member;
    if v_member is null then
      raise exception 'Este convite não é válido ou já expirou' using errcode = '22023';
    end if;
    update public.room_invitations set revoked_at = now() where id = v.id; -- uso único
    perform private.log(v.room_id, 'member.linked', v_member, null, null);
  elsif mine.id is not null then
    update public.room_members set status = 'active', role = 'participant' where id = mine.id;
    perform private.log(v.room_id, 'member.returned', mine.id, null, null);
  else
    if (select count(*) from public.room_members where room_id = v.room_id and status = 'active') >= 50 then
      raise exception 'Uma sala aceita até 50 pessoas' using errcode = '22023';
    end if;
    insert into public.room_members (room_id, user_id, display_name)
      select v.room_id, id, display_name from public.profiles where id = auth.uid() returning id into v_member;
    perform private.log(v.room_id, 'member.joined', v_member, null, null);
  end if;
  return v.room_id;
end $$;

-- -------------------------------------------------------------------- Despesas

-- p_expected_version nulo cria; preenchido edita aquela versão.
create function public.save_expense(p_id uuid, p_room uuid, p_data jsonb, p_expected_version integer default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses;
  v_before jsonb;
  v_item jsonb;
  v_item_id uuid;
  v_pos integer := 0;
  v_version integer := 1;
begin
  perform private.require_role(p_room, '{admin,participant}');
  if jsonb_typeof(p_data -> 'payers') is distinct from 'array' or jsonb_typeof(p_data -> 'items') is distinct from 'array'
    or jsonb_array_length(p_data -> 'items') not between 1 and 200 then
    raise exception 'Despesa incompleta' using errcode = '22023';
  end if;

  if p_expected_version is null then
    insert into public.expenses (id, room_id, description, total_cents, spent_on, category, payment_method,
      split_method, notes, created_by)
    values (p_id, p_room, btrim(p_data ->> 'description'), (p_data ->> 'total_cents')::bigint,
      (p_data ->> 'spent_on')::date, p_data ->> 'category', p_data ->> 'payment_method',
      (p_data ->> 'split_method')::public.split_method, btrim(coalesce(p_data ->> 'notes', '')), auth.uid())
    on conflict (id) do nothing;
    if not found then
      -- Reenvio do mesmo lançamento (conexão caiu depois de gravar).
      select * into e from public.expenses where id = p_id and room_id = p_room and created_by = auth.uid();
      if found then return e.version; end if;
      raise exception 'Não foi possível salvar a despesa' using errcode = '22023';
    end if;
  else
    select * into e from public.expenses where id = p_id and room_id = p_room for update;
    if not found or e.deleted_at is not null then
      raise exception 'Despesa não encontrada' using errcode = 'P0002';
    end if;
    if e.created_by is distinct from auth.uid() and private.my_role(p_room) <> 'admin' then
      raise exception 'Só quem lançou ou um administrador pode alterar' using errcode = '42501';
    end if;
    if e.version <> p_expected_version then
      raise exception 'Outra pessoa alterou esta despesa. Confira a versão atual' using errcode = '40001';
    end if;
    v_before := private.expense_json(p_id);
    v_version := e.version + 1;
    delete from public.expense_items where expense_id = p_id;
    delete from public.expense_payers where expense_id = p_id;
    update public.expenses set description = btrim(p_data ->> 'description'),
      total_cents = (p_data ->> 'total_cents')::bigint, spent_on = (p_data ->> 'spent_on')::date,
      category = p_data ->> 'category', payment_method = p_data ->> 'payment_method',
      split_method = (p_data ->> 'split_method')::public.split_method,
      notes = btrim(coalesce(p_data ->> 'notes', '')), version = v_version, updated_at = now()
    where id = p_id;
  end if;

  insert into public.expense_payers (room_id, expense_id, member_id, amount_cents)
    select p_room, p_id, (x ->> 'member_id')::uuid, (x ->> 'amount_cents')::bigint
    from jsonb_array_elements(p_data -> 'payers') x;
  for v_item in select * from jsonb_array_elements(p_data -> 'items') loop
    insert into public.expense_items (room_id, expense_id, position, description, amount_cents)
      values (p_room, p_id, v_pos, btrim(v_item ->> 'description'), (v_item ->> 'amount_cents')::bigint)
      returning id into v_item_id;
    v_pos := v_pos + 1;
    insert into public.expense_shares (room_id, item_id, member_id, amount_cents)
      select p_room, v_item_id, (x ->> 'member_id')::uuid, (x ->> 'amount_cents')::bigint
      from jsonb_array_elements(v_item -> 'shares') x;
    insert into public.expense_consumers (room_id, item_id, member_id)
      select p_room, v_item_id, x::uuid
      from jsonb_array_elements_text(coalesce(v_item -> 'consumers', '[]')) x;
  end loop;

  -- Quem saiu da sala não recebe despesa nova, mas segue nas que já tinha.
  if exists (
    select 1 from public.room_members m where m.room_id = p_room and m.status = 'removed'
    and strpos(coalesce(v_before::text, ''), m.id::text) = 0
    and strpos(private.expense_json(p_id)::text, m.id::text) > 0
  ) then
    raise exception 'A despesa inclui alguém que saiu da sala' using errcode = '22023';
  end if;

  -- Confere já, para o erro chegar com a mensagem certa e antes da auditoria.
  set constraints all immediate;
  set constraints all deferred;
  perform private.log(p_room, case when v_before is null then 'expense.created' else 'expense.updated' end,
    p_id, v_before, private.expense_json(p_id));
  return v_version;
end $$;

create function public.delete_expense(p_id uuid, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.expenses;
begin
  select * into e from public.expenses where id = p_id for update;
  perform private.require_role(e.room_id, '{admin,participant}');
  if e.deleted_at is not null then return; end if;
  if e.created_by is distinct from auth.uid() and private.my_role(e.room_id) <> 'admin' then
    raise exception 'Só quem lançou ou um administrador pode excluir' using errcode = '42501';
  end if;
  if e.version <> p_expected_version then
    raise exception 'Outra pessoa alterou esta despesa. Confira a versão atual' using errcode = '40001';
  end if;
  perform private.log(e.room_id, 'expense.deleted', p_id, private.expense_json(p_id), null);
  update public.expenses set deleted_at = now(), updated_at = now(), version = version + 1 where id = p_id;
end $$;

-- --------------------------------------------------------------------- Acertos

-- Confirmado na hora se quem registra é quem recebeu ou um administrador.
-- Registrado por quem pagou, espera confirmação e ainda não muda o saldo.
create function public.record_payment(
  p_id uuid, p_room uuid, p_from uuid, p_to uuid, p_amount bigint, p_paid_on date, p_method text, p_note text default ''
) returns public.payment_status language plpgsql security definer set search_path = '' as $$
declare
  me public.room_members;
  p public.payments;
  v_status public.payment_status;
begin
  perform private.require_role(p_room, '{admin,participant}');
  select * into me from public.room_members where room_id = p_room and user_id = auth.uid();
  if me.role <> 'admin' and me.id not in (p_from, p_to) then
    raise exception 'Você só pode registrar pagamentos de que participou' using errcode = '42501';
  end if;
  v_status := case when me.role = 'admin' or me.id = p_to then 'confirmed' else 'pending' end;
  insert into public.payments (id, room_id, from_member, to_member, amount_cents, paid_on, method, note, status, created_by)
    values (p_id, p_room, p_from, p_to, p_amount, p_paid_on, p_method, btrim(coalesce(p_note, '')), v_status, auth.uid())
    on conflict (id) do nothing;
  if not found then
    select * into p from public.payments where id = p_id and room_id = p_room and created_by = auth.uid();
    if found then return p.status; end if;
    raise exception 'Não foi possível registrar o pagamento' using errcode = '22023';
  end if;
  perform private.log(p_room, 'payment.created', p_id, null, jsonb_build_object(
    'from', p_from, 'to', p_to, 'amount_cents', p_amount, 'status', v_status));
  return v_status;
end $$;

create function public.set_payment_status(p_id uuid, p_status public.payment_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
  me public.room_members;
begin
  select * into p from public.payments where id = p_id for update;
  perform private.require_role(p.room_id, '{admin,participant}');
  select * into me from public.room_members where room_id = p.room_id and user_id = auth.uid();
  if p.status = p_status then return; end if;
  if p_status in ('confirmed', 'rejected') then
    if p.status <> 'pending' then raise exception 'Este pagamento já foi avaliado' using errcode = '22023'; end if;
    if me.role <> 'admin' and me.id <> p.to_member then
      raise exception 'Só quem recebeu ou um administrador pode avaliar' using errcode = '42501';
    end if;
  elsif p_status = 'cancelled' then
    if p.status not in ('pending', 'confirmed') then
      raise exception 'Este pagamento não pode ser cancelado' using errcode = '22023';
    end if;
    -- Depois de confirmado, quem pagou não desfaz sozinho.
    if me.role <> 'admin' and me.id <> p.to_member
      and not (p.status = 'pending' and p.created_by is not distinct from auth.uid()) then
      raise exception 'Só quem recebeu ou um administrador pode cancelar' using errcode = '42501';
    end if;
  else
    raise exception 'Situação inválida' using errcode = '22023';
  end if;
  update public.payments set status = p_status, updated_at = now() where id = p_id;
  perform private.log(p.room_id, 'payment.' || p_status, p_id,
    jsonb_build_object('status', p.status, 'amount_cents', p.amount_cents), jsonb_build_object('status', p_status));
end $$;

-- ------------------------------------------------- Consultas (respeitam a RLS)

create function public.room_balances(p_room uuid)
returns table (member_id uuid, paid_cents bigint, share_cents bigint, sent_cents bigint, received_cents bigint, net_cents bigint)
language sql stable security invoker set search_path = '' as $$
  with paid as (
    select x.member_id, sum(x.amount_cents) v from public.expense_payers x
    join public.expenses e on e.id = x.expense_id and e.deleted_at is null where e.room_id = p_room group by 1
  ), share as (
    select x.member_id, sum(x.amount_cents) v from public.expense_shares x
    join public.expense_items i on i.id = x.item_id
    join public.expenses e on e.id = i.expense_id and e.deleted_at is null where e.room_id = p_room group by 1
  ), sent as (
    select from_member member_id, sum(amount_cents) v from public.payments
    where room_id = p_room and status = 'confirmed' group by 1
  ), received as (
    select to_member member_id, sum(amount_cents) v from public.payments
    where room_id = p_room and status = 'confirmed' group by 1
  )
  select m.id, coalesce(paid.v, 0)::bigint, coalesce(share.v, 0)::bigint,
    coalesce(sent.v, 0)::bigint, coalesce(received.v, 0)::bigint,
    (coalesce(paid.v, 0) - coalesce(share.v, 0) + coalesce(sent.v, 0) - coalesce(received.v, 0))::bigint
  from public.room_members m
  left join paid on paid.member_id = m.id
  left join share on share.member_id = m.id
  left join sent on sent.member_id = m.id
  left join received on received.member_id = m.id
  where m.room_id = p_room
$$;

-- Tudo o que a tela da sala mostra, em uma única leitura consistente.
create function public.get_room(p_room uuid, p_limit integer default 100) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'description', r.description, 'icon', r.icon, 'color', r.color,
    'my_role', private.my_role(r.id),
    'my_member_id', (select m.id from public.room_members m where m.room_id = r.id and m.user_id = auth.uid()),
    'members', (select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.display_name, 'role', m.role, 'status', m.status, 'has_account', m.user_id is not null,
        'paid_cents', b.paid_cents, 'share_cents', b.share_cents, 'net_cents', b.net_cents
      ) order by m.seq)
      from public.room_members m join public.room_balances(r.id) b on b.member_id = m.id where m.room_id = r.id),
    'expense_count', (select count(*) from public.expenses e where e.room_id = r.id and e.deleted_at is null),
    'expenses', coalesce((select jsonb_agg(private.expense_json(x.id) order by x.spent_on desc, x.created_at desc)
      from (select id, spent_on, created_at from public.expenses where room_id = r.id and deleted_at is null
        order by spent_on desc, created_at desc limit least(greatest(p_limit, 1), 500)) x), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'from_member', p.from_member, 'to_member', p.to_member, 'amount_cents', p.amount_cents,
        'paid_on', p.paid_on, 'method', p.method, 'note', p.note, 'status', p.status,
        'created_by_me', coalesce(p.created_by = auth.uid(), false)
      ) order by p.paid_on desc, p.created_at desc)
      from (select * from public.payments where room_id = r.id and status <> 'cancelled'
        order by paid_on desc, created_at desc limit least(greatest(p_limit, 1), 500)) p), '[]')
  ) from public.rooms r where r.id = p_room
$$;

create function public.my_rooms(p_month_start date) returns table (
  id uuid, name text, icon text, color text, my_role public.room_role, member_names text[],
  net_cents bigint, month_total_cents bigint, month_share_cents bigint, month_paid_cents bigint
) language sql stable security invoker set search_path = '' as $$
  select r.id, r.name, r.icon, r.color, me.role,
    (select array_agg(m.display_name order by m.seq) from public.room_members m
      where m.room_id = r.id and m.status = 'active'),
    (select b.net_cents from public.room_balances(r.id) b where b.member_id = me.id),
    coalesce((select sum(e.total_cents) from public.expenses e where e.room_id = r.id and e.deleted_at is null
      and e.spent_on >= p_month_start and e.spent_on < p_month_start + interval '1 month'), 0)::bigint,
    coalesce((select sum(s.amount_cents) from public.expense_shares s
      join public.expense_items i on i.id = s.item_id join public.expenses e on e.id = i.expense_id
      where s.member_id = me.id and e.deleted_at is null
      and e.spent_on >= p_month_start and e.spent_on < p_month_start + interval '1 month'), 0)::bigint,
    coalesce((select sum(x.amount_cents) from public.expense_payers x join public.expenses e on e.id = x.expense_id
      where x.member_id = me.id and e.deleted_at is null
      and e.spent_on >= p_month_start and e.spent_on < p_month_start + interval '1 month'), 0)::bigint
  from public.rooms r
  join public.room_members me on me.room_id = r.id and me.user_id = auth.uid() and me.status = 'active'
  order by r.created_at desc
$$;

create function public.room_activity(p_room uuid) returns table (
  id bigint, actor_name text, action text, entity_id uuid, before jsonb, after jsonb, created_at timestamptz
) language sql stable security invoker set search_path = '' as $$
  select a.id, a.actor_name, a.action, a.entity_id, a.before, a.after, a.created_at
  from public.audit_logs a where a.room_id = p_room order by a.id desc limit 100
$$;

create function public.my_profile() returns text
language sql stable security invoker set search_path = '' as $$
  select display_name from public.profiles where id = auth.uid()
$$;

create function public.set_my_name(p_name text) returns void
language sql security invoker set search_path = '' as $$
  update public.profiles set display_name = btrim(p_name) where id = auth.uid()
$$;

revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(uuid) to authenticated;
grant execute on function private.expense_json(uuid) to authenticated;
