import { useRouter } from 'expo-router';
import { useSalas } from '@/lib/dados';
import { Botao, Espera, Tela, Texto } from '@/ui/base';
import { ListaDeSalas, SemSalas } from '@/ui/salas';

export default function Salas() {
  const router = useRouter();
  const salas = useSalas();
  if (!salas.data) return <Espera erro={salas.error} tentar={salas.refetch} />;
  return (
    <Tela semCabecalho atualizar={salas.refetch}>
      <Texto v="titulo" accessibilityRole="header">Salas</Texto>
      {salas.data.length === 0 ? <SemSalas /> : (
        <>
          <ListaDeSalas salas={salas.data} />
          <Botao titulo="Criar sala" icone="add" onPress={() => router.push('/sala/nova')} />
          <Botao titulo="Tenho um convite" tipo="leve" onPress={() => router.push('/sala/entrar')} />
        </>
      )}
    </Tela>
  );
}
