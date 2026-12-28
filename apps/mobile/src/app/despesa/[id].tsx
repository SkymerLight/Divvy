import { consolidar } from '@divvy/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { useAcao, useSala } from '@/lib/dados';
import { dataCurta, dataHora } from '@/lib/datas';
import { Aviso, BarraDePartes, Botao, Dinheiro, Emblema, Espera, Grupo, Linha, Ponto, Tela, Texto } from '@/ui/base';
import { confirmar } from '@/ui/confirmar';
import { categoria, MEIOS, rotulo, useCores } from '@/ui/tema';

export default function TelaDaDespesa() {
  const { id, sala } = useLocalSearchParams<{ id: string; sala: string }>();
  const router = useRouter();
  const c = useCores();
  const consulta = useSala(sala);
  const excluir = useAcao((versao: number) => api.excluirDespesa(id, versao), () => router.back());
  const s = consulta.data;
  if (!s) return <Espera erro={consulta.error} tentar={consulta.refetch} />;
  const d = s.expenses.find((x) => x.id === id);
  if (!d) return <Tela><Aviso texto="Esta despesa foi excluída." /></Tela>;

  const indice = (m: string) => s.members.findIndex((x) => x.id === m);
  const nome = (m: string) => (m === s.my_member_id ? 'Você' : s.members[indice(m)]?.name ?? '');
  const nomes = (l: string[]) => l.map(nome).join(', ');
  const partes = consolidar(d.items.flatMap((i) => i.shares.map((x) => ({ participante: x.member_id, centavos: x.amount_cents }))));
  const consumidores = [...new Set(d.items.flatMap((i) => i.consumers))];
  const pode = s.my_role === 'admin' || (d.created_by_me && s.my_role === 'participant');

  return (
    <Tela>
      <View style={{ gap: 12 }}>
        <Emblema icone={categoria(d.category)[2]} cor={s.color} tamanho={52} />
        <View>
          <Texto v="secao">{d.description}</Texto>
          <Dinheiro v="gigante" centavos={d.total_cents} />
          <Texto cor={c.suave}>{dataCurta(d.spent_on)} · {categoria(d.category)[1]} · {rotulo(MEIOS, d.payment_method)}</Texto>
        </View>
        <BarraDePartes altura={14} partes={partes.map((p) => ({ indice: indice(p.participante), centavos: p.centavos }))} />
      </View>
      <Grupo titulo="Quem assume">
        {partes.map((p, i) => <Linha key={p.participante} primeira={i === 0} titulo={nome(p.participante)} inicio={<Ponto indice={indice(p.participante)} />} fim={<Dinheiro v="forte" centavos={p.centavos} />} />)}
      </Grupo>
      <Grupo>
        <Linha primeira titulo="Quem pagou" detalhe={nomes(d.payers.map((p) => p.member_id))} />
        <Linha titulo="Quem consumiu" detalhe={nomes(consumidores)} />
        {d.notes ? <Linha titulo="Observações" detalhe={d.notes} /> : null}
        <Linha titulo="Lançado por" detalhe={`${d.created_by_name ?? 'Conta excluída'}, ${dataHora(d.created_at)}`} />
      </Grupo>
      {d.split_method === 'items' ? (
        <Grupo titulo="Itens">
          {d.items.map((x, i) => <Linha key={i} primeira={i === 0} titulo={x.description} detalhe={nomes(x.shares.map((p) => p.member_id))} fim={<Dinheiro v="forte" centavos={x.amount_cents} />} />)}
        </Grupo>
      ) : null}
      <Aviso erro={excluir.error} />
      {pode ? <Botao titulo="Excluir despesa" tipo="perigo" icone="trash" ocupado={excluir.isPending} onPress={() =>
        confirmar('Excluir esta despesa?', 'Os saldos da sala serão refeitos. O histórico guarda o que foi excluído.', 'Excluir', () => excluir.mutate(d.version))} /> : null}
    </Tela>
  );
}
