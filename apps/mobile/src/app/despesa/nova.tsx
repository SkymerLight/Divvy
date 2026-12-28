import { formatarReais, lerReais } from '@divvy/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, type MetodoDivisao, type Sala } from '@/lib/api';
import { useAcao, useIdDoLancamento, useSala, useSalas } from '@/lib/dados';
import { hoje, paraCampo } from '@/lib/datas';
import { montarDespesa, totalDoRascunho, type Rascunho } from '@/lib/despesa';
import { Aviso, BarraDePartes, Botao, Campo, Dinheiro, Espera, Icone, Opcoes, Ponto, Tela, Texto } from '@/ui/base';
import { ListaDeEscolha } from '@/ui/escolha';
import { CATEGORIAS, MEIOS, useCores } from '@/ui/tema';

const METODOS: { id: MetodoDivisao; nome: string }[] = [
  { id: 'equal', nome: 'Igual' }, { id: 'items', nome: 'Por item' }, { id: 'amounts', nome: 'Valores' }, { id: 'percent', nome: 'Percentual' },
];
const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
const novoItem = (pessoas: string[]) => ({ chave: `${Date.now()}${Math.random()}`, descricao: '', valor: '', pessoas });

export default function NovaDespesa() {
  const parametro = useLocalSearchParams<{ sala?: string }>().sala;
  const [escolhida, setEscolhida] = useState<string>();
  const salas = useSalas();
  const possiveis = salas.data?.filter((s) => s.my_role !== 'viewer') ?? [];
  const id = parametro ?? escolhida ?? (possiveis.length === 1 ? possiveis[0]!.id : undefined);
  const sala = useSala(id);
  if (!id) {
    if (!salas.data) return <Espera erro={salas.error} tentar={salas.refetch} />;
    return <Tela><Texto v="secao">Em qual sala?</Texto><ListaDeEscolha salas={possiveis} aoEscolher={setEscolhida} /></Tela>;
  }
  if (!sala.data) return <Espera erro={sala.error} tentar={sala.refetch} />;
  return <Formulario key={id} sala={sala.data} />;
}

function Formulario({ sala }: { sala: Sala }) {
  const router = useRouter();
  const c = useCores();
  const id = useIdDoLancamento();
  const ativos = sala.members.filter((m) => m.status === 'active');
  const todos = ativos.map((m) => m.id);
  const nomes = new Map(ativos.map((m) => [m.id, m.id === sala.my_member_id ? 'Eu' : m.name]));
  const pessoas = ativos.map((m) => ({ id: m.id, nome: nomes.get(m.id)! }));
  const indice = (m: string) => sala.members.findIndex((x) => x.id === m);

  const [r, setR] = useState<Rascunho>(() => ({
    descricao: '', valor: '', data: paraCampo(hoje()), categoria: 'market', meio: 'credit', notas: '',
    pagador: sala.my_member_id, metodo: 'equal', pessoas: todos, porPessoa: {}, itens: [novoItem(todos)], consumidores: null,
  }));
  const [detalhes, setDetalhes] = useState(false);
  const mudar = (parte: Partial<Rascunho>) => setR((x) => ({ ...x, ...parte }));
  const mudarItem = (chave: string, parte: Partial<Rascunho['itens'][number]>) =>
    setR((x) => ({ ...x, itens: x.itens.map((i) => (i.chave === chave ? { ...i, ...parte } : i)) }));

  const previa = montarDespesa(r, nomes);
  const total = totalDoRascunho(r);
  const salvar = useAcao(() => {
    if (!previa.ok) throw new Error(previa.motivo);
    return api.salvarDespesa(id, sala.id, previa.dados);
  }, () => router.back());

  const distribuido = todos.reduce((t, m) => t + (lerReais(r.porPessoa[m] ?? '') ?? 0), 0);
  const falta = (r.metodo === 'percent' ? 10_000 : total) - distribuido;

  return (
    <Tela rodape={
      <>
        {previa.ok ? (
          <View style={{ gap: 8 }}>
            <BarraDePartes partes={previa.partes.map((p) => ({ indice: indice(p.participante), centavos: p.centavos }))} />
            <Texto v="nota" cor={c.suave}>{previa.partes.map((p) => `${nomes.get(p.participante)} ${formatarReais(p.centavos)}`).join(' · ')}</Texto>
          </View>
        ) : <Texto v="nota" cor={c.suave}>{previa.motivo}</Texto>}
        <Aviso erro={salvar.error} />
        <Botao titulo={total ? `Salvar ${formatarReais(total)}` : 'Salvar'} ocupado={salvar.isPending} desligado={!previa.ok} onPress={() => salvar.mutate(undefined)} />
      </>
    }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: sala.color }} />
        <Texto v="nota" cor={c.suave}>Lançando em {sala.name}</Texto>
      </View>
      {r.metodo === 'items'
        ? <View><Texto v="nota" cor={c.suave}>Total dos itens</Texto><Dinheiro v="gigante" centavos={total} /></View>
        : <Campo rotulo="Valor" value={r.valor} onChangeText={(valor) => mudar({ valor })} placeholder="0,00" keyboardType="decimal-pad" autoFocus
            style={{ fontFamily: 'Figtree_700Bold', fontSize: 32, minHeight: 68 }} />}
      <Campo rotulo="O que foi" value={r.descricao} onChangeText={(descricao) => mudar({ descricao })} placeholder="Compras do mercado" maxLength={120} />
      <Opcoes rotulo="Quem pagou" opcoes={pessoas} escolhidas={[r.pagador]} aoTocar={(pagador) => mudar({ pagador })} />
      <Opcoes rotulo="Como dividir" opcoes={METODOS} escolhidas={[r.metodo]} aoTocar={(metodo) => mudar({ metodo })} />

      {r.metodo === 'equal' ? <Opcoes varias rotulo="De quem é" opcoes={pessoas} escolhidas={r.pessoas} aoTocar={(p) => mudar({ pessoas: alternar(r.pessoas, p) })} /> : null}

      {r.metodo === 'amounts' || r.metodo === 'percent' ? (
        <View style={{ gap: 12 }}>
          {pessoas.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
              <View style={{ paddingBottom: 19 }}><Ponto indice={indice(p.id)} /></View>
              <View style={{ flex: 1 }}>
                <Campo rotulo={`${p.nome} (${r.metodo === 'percent' ? '%' : 'R$'})`} value={r.porPessoa[p.id] ?? ''} placeholder="0" keyboardType="decimal-pad"
                  onChangeText={(v) => mudar({ porPessoa: { ...r.porPessoa, [p.id]: v } })} />
              </View>
            </View>
          ))}
          {falta !== 0 ? <Texto v="nota" cor={c.dever}>{falta > 0 ? 'Falta distribuir' : 'Passou'} {r.metodo === 'percent' ? `${(Math.abs(falta) / 100).toString().replace('.', ',')}%` : formatarReais(Math.abs(falta))}</Texto> : null}
        </View>
      ) : null}

      {r.metodo === 'items' ? (
        <View style={{ gap: 16 }}>
          {r.itens.map((item, n) => (
            <View key={item.chave} style={{ gap: 12, padding: 16, borderRadius: 18, backgroundColor: c.superficie }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
                <View style={{ flex: 3 }}><Campo rotulo={`Item ${n + 1}`} value={item.descricao} onChangeText={(descricao) => mudarItem(item.chave, { descricao })} placeholder="Arroz" maxLength={120} /></View>
                <View style={{ flex: 2 }}><Campo rotulo="Valor" value={item.valor} onChangeText={(valor) => mudarItem(item.chave, { valor })} placeholder="0,00" keyboardType="decimal-pad" /></View>
                {r.itens.length > 1 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Tirar item ${n + 1}`} style={{ height: 50, width: 36, alignItems: 'center', justifyContent: 'center' }}
                    onPress={() => mudar({ itens: r.itens.filter((i) => i.chave !== item.chave) })}><Icone name="close" size={22} color={c.suave} /></Pressable>
                ) : null}
              </View>
              <Opcoes varias opcoes={pessoas} escolhidas={item.pessoas} aoTocar={(p) => mudarItem(item.chave, { pessoas: alternar(item.pessoas, p) })} />
            </View>
          ))}
          <Botao titulo="Mais um item" tipo="leve" icone="add" onPress={() => mudar({ itens: [...r.itens, novoItem(r.itens.at(-1)?.pessoas ?? todos)] })} />
        </View>
      ) : null}

      <Opcoes rotulo="Categoria" opcoes={CATEGORIAS.map(([i, nome, icone]) => ({ id: i as string, nome, icone }))} escolhidas={[r.categoria]} aoTocar={(categoria) => mudar({ categoria })} />

      {detalhes ? (
        <>
          <Campo rotulo="Data" value={r.data} onChangeText={(data) => mudar({ data })} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
          <Opcoes rotulo="Meio de pagamento" opcoes={MEIOS.map(([i, nome]) => ({ id: i as string, nome }))} escolhidas={[r.meio]} aoTocar={(meio) => mudar({ meio })} />
          {r.metodo !== 'items' ? (
            <Opcoes varias rotulo="Quem consumiu, se não for quem assume o valor" opcoes={pessoas} escolhidas={r.consumidores ?? []}
              aoTocar={(p) => mudar({ consumidores: alternar(r.consumidores ?? [], p) })} />
          ) : null}
          <Campo rotulo="Observações" value={r.notas} onChangeText={(notas) => mudar({ notas })} maxLength={500} multiline />
        </>
      ) : <Botao titulo="Data, meio de pagamento e mais" tipo="leve" icone="options" onPress={() => setDetalhes(true)} />}
    </Tela>
  );
}
