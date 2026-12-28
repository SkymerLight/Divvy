import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { ResumoSala } from '@/lib/api';
import { Botao, Dinheiro, Emblema, Grupo, Linha, Texto } from './base';
import { useCores } from './tema';

export const situacao = (centavos: number) => (centavos > 0 ? 'a receber' : centavos < 0 ? 'a pagar' : 'em dia');

export function ListaDeSalas({ salas, titulo }: { salas: ResumoSala[]; titulo?: string }) {
  const router = useRouter();
  const c = useCores();
  return (
    <Grupo {...(titulo ? { titulo } : {})}>
      {salas.map((s, i) => (
        <Linha key={s.id} primeira={i === 0} titulo={s.name} detalhe={s.member_names.join(', ')}
          inicio={<Emblema icone={s.icon} cor={s.color} />}
          onPress={() => router.push({ pathname: '/sala/[id]', params: { id: s.id } })}
          fim={
            <View style={{ alignItems: 'flex-end' }}>
              {s.net_cents !== 0 ? <Dinheiro v="forte" centavos={Math.abs(s.net_cents)} cor={s.net_cents > 0 ? c.receber : c.dever} /> : null}
              <Texto v="nota" cor={c.suave}>{situacao(s.net_cents)}</Texto>
            </View>
          } />
      ))}
    </Grupo>
  );
}

export function SemSalas() {
  const router = useRouter();
  const c = useCores();
  return (
    <View style={{ gap: 12, padding: 20, borderRadius: 18, backgroundColor: c.superficie }}>
      <Texto v="secao">Comece por uma sala</Texto>
      <Texto cor={c.suave}>Crie uma para a casa, uma viagem ou os amigos. As pessoas podem entrar depois, sem perder o histórico.</Texto>
      <Botao titulo="Criar sala" icone="add" onPress={() => router.push('/sala/nova')} />
      <Botao titulo="Tenho um convite" tipo="leve" onPress={() => router.push('/sala/entrar')} />
    </View>
  );
}
