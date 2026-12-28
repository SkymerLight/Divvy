import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { ResumoSala } from '@/lib/api';
import { useMeuNome, useSalas } from '@/lib/dados';
import { nomeDoMes } from '@/lib/datas';
import { Botao, Dinheiro, Espera, Tela, Texto } from '@/ui/base';
import { ListaDeSalas, SemSalas } from '@/ui/salas';
import { useCores } from '@/ui/tema';

export default function Inicio() {
  const router = useRouter();
  const c = useCores();
  const nome = useMeuNome();
  const salas = useSalas();
  if (!salas.data) return <Espera erro={salas.error} tentar={salas.refetch} />;

  const lista = salas.data;
  const soma = (f: (s: ResumoSala) => number) => lista.reduce((t, s) => t + f(s), 0);
  const receber = soma((s) => Math.max(s.net_cents, 0));
  const pagar = soma((s) => Math.max(-s.net_cents, 0));
  const podeLancar = salas.data.some((s) => s.my_role !== 'viewer');

  return (
    <Tela semCabecalho atualizar={salas.refetch}>
      <Texto v="titulo" accessibilityRole="header">Olá{nome.data ? `, ${nome.data.split(' ')[0]}` : ''}</Texto>
      {salas.data.length === 0 ? <SemSalas /> : (
        <>
          <View style={{ gap: 4 }}>
            <Texto cor={c.suave}>Seu gasto em {nomeDoMes()}</Texto>
            <Dinheiro v="gigante" centavos={soma((s) => s.month_share_cents)} />
            <Texto v="nota" cor={c.suave}>
              Só a sua parte. Saíram do seu bolso <Dinheiro v="nota" centavos={soma((s) => s.month_paid_cents)} />.
            </Texto>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {([['A receber', receber, c.receber], ['A pagar', pagar, c.dever]] as const).map(([titulo, valor, cor]) => (
              <View key={titulo} style={{ flex: 1, padding: 16, gap: 4, borderRadius: 18, backgroundColor: c.superficie }}>
                <Texto v="nota" cor={c.suave}>{titulo}</Texto>
                <Dinheiro v="secao" centavos={valor} cor={valor ? cor : c.tinta} />
              </View>
            ))}
          </View>
          {podeLancar ? <Botao titulo="Nova despesa" icone="add" onPress={() => router.push('/despesa/nova')} /> : null}
          <ListaDeSalas titulo="Suas salas" salas={salas.data} />
        </>
      )}
    </Tela>
  );
}
