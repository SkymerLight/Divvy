import { sugerirAcertos } from '@divvy/core';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { api, type Pagamento, type Sala } from '@/lib/api';
import { useAcao, useSala } from '@/lib/dados';
import { dataCurta } from '@/lib/datas';
import { Aviso, BarraDePartes, Botao, Dinheiro, Emblema, Espera, Grupo, Icone, Linha, Ponto, Tela, Texto } from '@/ui/base';
import { confirmar } from '@/ui/confirmar';
import { categoria, FORMAS_ACERTO, rotulo, useCores } from '@/ui/tema';

const indice = (s: Sala, id: string) => s.members.findIndex((m) => m.id === id);
const nome = (s: Sala, id: string) => (id === s.my_member_id ? 'Você' : s.members[indice(s, id)]?.name ?? '');

export default function TelaDaSala() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const c = useCores();
  const consulta = useSala(id);
  const s = consulta.data;
  if (!s) return <Espera erro={consulta.error} tentar={consulta.refetch} />;

  const eu = s.members[indice(s, s.my_member_id)]!;
  const total = s.members.reduce((t, m) => t + m.share_cents, 0);
  const acertos = sugerirAcertos(new Map(s.members.map((m) => [m.id, m.net_cents])));
  const escreve = s.my_role !== 'viewer';
  const ir = (pathname: '/sala/[id]/pessoas' | '/sala/[id]/atividade') => router.push({ pathname, params: { id } });

  return (
    <>
      <Stack.Screen options={{ title: s.name, headerStyle: { backgroundColor: s.color }, headerTintColor: '#FFFFFF', headerTitleStyle: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold' } }} />
      <Tela atualizar={consulta.refetch}
        rodape={escreve ? <Botao titulo="Nova despesa" icone="add" onPress={() => router.push({ pathname: '/despesa/nova', params: { sala: id } })} /> : undefined}
        topo={
          <View style={{ backgroundColor: s.color, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
            <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', gap: 4 }}>
              <Texto cor="#FFFFFF">{eu.net_cents > 0 ? 'Você tem a receber' : eu.net_cents < 0 ? 'Você deve' : 'Você está em dia'}</Texto>
              <Dinheiro v="gigante" cor="#FFFFFF" centavos={Math.abs(eu.net_cents)} />
              <Texto v="nota" cor="#FFFFFF">Você pagou <Dinheiro v="nota" cor="#FFFFFF" centavos={eu.paid_cents} /> e sua parte é <Dinheiro v="nota" cor="#FFFFFF" centavos={eu.share_cents} /></Texto>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                {([['people', 'Pessoas', '/sala/[id]/pessoas'], ['time', 'Histórico', '/sala/[id]/atividade']] as const).map(([icone, titulo, rota]) => (
                  <Pressable key={rota} accessibilityRole="button" onPress={() => ir(rota)}
                    style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.22)' }}>
                    <Icone name={icone} size={18} color="#FFFFFF" /><Texto v="nota" cor="#FFFFFF">{titulo}</Texto>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        }>
        {s.payments.some((p) => p.status === 'pending') ? (
          <Grupo titulo="Aguardando confirmação">
            {s.payments.filter((p) => p.status === 'pending').map((p, i) => <PagamentoPendente key={p.id} s={s} p={p} primeira={i === 0} />)}
          </Grupo>
        ) : null}

        {acertos.length > 0 ? (
          <Grupo titulo="Para ficar tudo certo">
            {acertos.map((a, i) => {
              const participo = a.de === s.my_member_id || a.para === s.my_member_id;
              // Já existe um registro esperando resposta: não convidar a registrar de novo.
              const espera = s.payments.some((p) => p.status === 'pending' && p.from_member === a.de && p.to_member === a.para);
              const registrar = escreve && !espera && (participo || s.my_role === 'admin');
              return (
                <Linha key={`${a.de}${a.para}`} primeira={i === 0} titulo={`${nome(s, a.de)} → ${nome(s, a.para)}`}
                  {...(registrar ? { detalhe: 'Toque para registrar o pagamento', onPress: () => router.push({ pathname: '/acerto/novo', params: { sala: id, de: a.de, para: a.para, valor: String(a.centavos) } }) } : espera ? { detalhe: 'Pagamento aguardando confirmação' } : {})}
                  fim={<Dinheiro v="forte" centavos={a.centavos} />} />
              );
            })}
          </Grupo>
        ) : null}

        {total > 0 ? (
          <Grupo titulo="Parte de cada um">
            <View style={{ padding: 16, paddingBottom: 4, gap: 10 }}>
              <Texto v="nota" cor={c.suave}>Total da sala: <Dinheiro v="nota" centavos={total} /></Texto>
              <BarraDePartes altura={14} partes={s.members.map((m, i) => ({ indice: i, centavos: m.share_cents }))} />
            </View>
            {s.members.map((m, i) => m.status === 'active' || m.net_cents !== 0 ? (
              <Linha key={m.id} primeira titulo={nome(s, m.id)} inicio={<Ponto indice={i} />}
                detalhe={m.net_cents === 0 ? 'Em dia' : m.net_cents > 0 ? 'Tem a receber' : 'Deve'}
                fim={<View style={{ alignItems: 'flex-end' }}><Dinheiro v="forte" centavos={m.share_cents} />{m.net_cents !== 0 ? <Dinheiro v="nota" saldo centavos={m.net_cents} /> : null}</View>} />
            ) : null)}
          </Grupo>
        ) : null}

        <Grupo titulo="Despesas">
          {s.expenses.length === 0 ? <View style={{ padding: 20 }}><Texto cor={c.suave}>Nenhuma despesa ainda. {escreve ? 'Lance a primeira pelo botão abaixo.' : ''}</Texto></View> : null}
          {s.expenses.map((d, i) => (
            <Linha key={d.id} primeira={i === 0} titulo={d.description}
              detalhe={`${dataCurta(d.spent_on)} · ${d.payers.map((p) => nome(s, p.member_id)).join(', ')} pagou`}
              inicio={<Emblema icone={categoria(d.category)[2]} cor={s.color} tamanho={38} />} fim={<Dinheiro v="forte" centavos={d.total_cents} />}
              onPress={() => router.push({ pathname: '/despesa/[id]', params: { id: d.id, sala: id } })} />
          ))}
        </Grupo>
        {s.expense_count > s.expenses.length ? <Texto v="nota" cor={c.suave}>Mostrando as {s.expenses.length} mais recentes de {s.expense_count}. Os saldos consideram todas.</Texto> : null}

        {s.payments.some((p) => p.status !== 'pending') ? (
          <Grupo titulo="Pagamentos">
            {s.payments.filter((p) => p.status !== 'pending').map((p, i) => <PagamentoFeito key={p.id} s={s} p={p} primeira={i === 0} />)}
          </Grupo>
        ) : null}
      </Tela>
    </>
  );
}

const avaliar = (v: { id: string; situacao: Pagamento['status'] }) => api.avaliarPagamento(v.id, v.situacao);

function PagamentoPendente({ s, p, primeira }: { s: Sala; p: Pagamento; primeira: boolean }) {
  const acao = useAcao(avaliar);
  const avalia = s.my_role === 'admin' || (p.to_member === s.my_member_id && s.my_role !== 'viewer');
  return (
    <Linha primeira={primeira} titulo={`${nome(s, p.from_member)} → ${nome(s, p.to_member)}`}
      detalhe={`${dataCurta(p.paid_on)} · ${rotulo(FORMAS_ACERTO, p.method)}`} fim={<Dinheiro v="forte" centavos={p.amount_cents} />}>
      {avalia ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Botao style={{ flex: 1 }} titulo="Recebido" ocupado={acao.isPending} onPress={() => acao.mutate({ id: p.id, situacao: 'confirmed' })} />
          <Botao style={{ flex: 1 }} titulo="Não recebi" tipo="leve" desligado={acao.isPending} onPress={() => acao.mutate({ id: p.id, situacao: 'rejected' })} />
        </View>
      ) : p.created_by_me ? <Botao titulo="Cancelar registro" tipo="leve" ocupado={acao.isPending} onPress={() => acao.mutate({ id: p.id, situacao: 'cancelled' })} /> : null}
      {acao.error ? <Aviso erro={acao.error} /> : null}
    </Linha>
  );
}

function PagamentoFeito({ s, p, primeira }: { s: Sala; p: Pagamento; primeira: boolean }) {
  const c = useCores();
  const acao = useAcao(avaliar);
  const recusado = p.status === 'rejected';
  const desfaz = !recusado && (s.my_role === 'admin' || (p.to_member === s.my_member_id && s.my_role !== 'viewer'));
  return (
    <Linha primeira={primeira} titulo={`${nome(s, p.from_member)} → ${nome(s, p.to_member)}`}
      detalhe={`${dataCurta(p.paid_on)} · ${rotulo(FORMAS_ACERTO, p.method)}${recusado ? ' · não reconhecido' : ''}${p.note ? ` · ${p.note}` : ''}`}
      fim={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Dinheiro v="forte" centavos={p.amount_cents} style={recusado ? { textDecorationLine: 'line-through' } : undefined} />
          {desfaz ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Desfazer pagamento" hitSlop={8} disabled={acao.isPending} style={{ padding: 8 }} onPress={() =>
              confirmar('Desfazer este pagamento?', 'A dívida volta a aparecer. O histórico guarda o que aconteceu.', 'Desfazer', () => acao.mutate({ id: p.id, situacao: 'cancelled' }))}>
              <Icone name="arrow-undo" size={18} color={c.suave} />
            </Pressable>
          ) : null}
        </View>
      }>
      {acao.error ? <Aviso erro={acao.error} /> : null}
    </Linha>
  );
}
