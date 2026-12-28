import { formatarReais, lerReais } from '@divvy/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { useAcao, useIdDoLancamento, useSala } from '@/lib/dados';
import { hoje, lerDataCampo, paraCampo } from '@/lib/datas';
import { Aviso, Botao, Campo, Espera, Opcoes, Tela, Texto } from '@/ui/base';
import { FORMAS_ACERTO, useCores } from '@/ui/tema';

export default function NovoAcerto() {
  const p = useLocalSearchParams<{ sala: string; de: string; para: string; valor: string }>();
  const router = useRouter();
  const c = useCores();
  const id = useIdDoLancamento();
  const consulta = useSala(p.sala);
  const sugerido = Number(p.valor);
  const [valor, setValor] = useState(formatarReais(sugerido).replace(/^R\$\s/, ''));
  const [data, setData] = useState(paraCampo(hoje()));
  const [forma, setForma] = useState<string>('pix');
  const [nota, setNota] = useState('');
  const registrar = useAcao(api.registrarPagamento, () => router.back());
  const s = consulta.data;
  if (!s) return <Espera erro={consulta.error} tentar={consulta.refetch} />;
  const nome = (m: string) => (m === s.my_member_id ? 'Você' : s.members.find((x) => x.id === m)?.name ?? '');
  const centavos = lerReais(valor);
  const dia = lerDataCampo(data);
  const imediato = s.my_role === 'admin' || p.para === s.my_member_id;
  return (
    <Tela rodape={
      <>
        <Aviso erro={registrar.error} />
        <Botao titulo="Registrar pagamento" ocupado={registrar.isPending} desligado={!centavos || !dia} onPress={() =>
          registrar.mutate({ id, sala: p.sala, de: p.de, para: p.para, centavos: centavos!, data: dia!, forma, nota })} />
      </>
    }>
      <View style={{ gap: 4 }}>
        <Texto v="titulo">{nome(p.de)} → {nome(p.para)}</Texto>
        <Texto cor={c.suave}>O Divvy só registra: o dinheiro é enviado por fora, no app do banco ou em mãos.</Texto>
      </View>
      <Campo rotulo="Valor pago" value={valor} onChangeText={setValor} keyboardType="decimal-pad" style={{ fontFamily: 'Figtree_700Bold', fontSize: 32, minHeight: 68 }}
        {...(centavos && centavos < sugerido ? { ajuda: `Pagamento parcial. Ainda faltarão ${formatarReais(sugerido - centavos)}.` }
          : centavos && centavos > sugerido ? { ajuda: `São ${formatarReais(centavos - sugerido)} a mais do que o sugerido.` } : {})} />
      <Opcoes rotulo="Forma" opcoes={FORMAS_ACERTO.map(([i, n]) => ({ id: i as string, nome: n }))} escolhidas={[forma]} aoTocar={setForma} />
      <Campo rotulo="Data" value={data} onChangeText={setData} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
      <Campo rotulo="Observação (opcional)" value={nota} onChangeText={setNota} maxLength={280} />
      {imediato ? null : <Aviso texto="O saldo muda quando quem recebeu, ou um administrador, confirmar." />}
    </Tela>
  );
}
