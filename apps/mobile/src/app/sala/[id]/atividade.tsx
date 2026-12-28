import { formatarReais } from '@divvy/core';
import { useLocalSearchParams } from 'expo-router';
import type { Atividade } from '@/lib/api';
import { useAtividade } from '@/lib/dados';
import { dataHora } from '@/lib/datas';
import { Espera, Grupo, Linha, Tela } from '@/ui/base';
import { PAPEIS } from '@/ui/tema';

function descrever({ action, before, after }: Atividade): string {
  const d = (after ?? before ?? {}) as Record<string, any>;
  const antes = (before ?? {}) as Record<string, any>;
  const valor = (x: Record<string, any>) => (typeof x.total_cents === 'number' ? formatarReais(x.total_cents)
    : typeof x.amount_cents === 'number' ? formatarReais(x.amount_cents) : '');
  switch (action) {
    case 'room.created': return `criou a sala ${d.name}`;
    case 'member.added': return `adicionou ${d.name}`;
    case 'member.linked': return 'entrou e assumiu o histórico em seu nome';
    case 'member.joined': return 'entrou na sala';
    case 'member.returned': return 'voltou para a sala';
    case 'member.removed': return `removeu ${d.name}`;
    case 'member.role': return `mudou ${d.name} para ${PAPEIS[d.role as keyof typeof PAPEIS]}`;
    case 'expense.created': return `lançou ${d.description}, ${valor(d)}`;
    case 'expense.updated': return `alterou ${d.description}: ${valor(antes)} para ${valor(d)}`;
    case 'expense.deleted': return `excluiu ${d.description}, ${valor(d)}`;
    case 'payment.created': return `registrou um pagamento de ${valor(d)}`;
    case 'payment.confirmed': return `confirmou um pagamento de ${valor(antes)}`;
    case 'payment.rejected': return `não reconheceu um pagamento de ${valor(antes)}`;
    case 'payment.cancelled': return `desfez um pagamento de ${valor(antes)}`;
    default: return action;
  }
}

export default function TelaDeAtividade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const consulta = useAtividade(id);
  if (!consulta.data) return <Espera erro={consulta.error} tentar={consulta.refetch} />;
  return (
    <Tela atualizar={consulta.refetch}>
      <Grupo>
        {consulta.data.map((a, i) => <Linha key={a.id} primeira={i === 0} titulo={`${a.actor_name} ${descrever(a)}`} detalhe={dataHora(a.created_at)} />)}
      </Grupo>
    </Tela>
  );
}
