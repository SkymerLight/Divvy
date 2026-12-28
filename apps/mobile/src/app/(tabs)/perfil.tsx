import Constants from 'expo-constants';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAcao, useMeuNome } from '@/lib/dados';
import { useSessao } from '@/lib/sessao';
import { supabase } from '@/lib/supabase';
import { Aviso, Botao, Campo, Tela, Texto } from '@/ui/base';
import { confirmar } from '@/ui/confirmar';
import { useCores } from '@/ui/tema';

export default function Perfil() {
  const c = useCores();
  const sessao = useSessao();
  const atual = useMeuNome();
  const [novo, setNovo] = useState<string>();
  const salvar = useAcao(api.mudarNome, () => setNovo(undefined));
  const nome = novo ?? atual.data ?? '';
  return (
    <Tela semCabecalho>
      <Texto v="titulo" accessibilityRole="header">Perfil</Texto>
      <Campo rotulo="Seu nome" value={nome} onChangeText={setNovo} maxLength={60} ajuda="Usado nas próximas salas em que você entrar." />
      <Aviso erro={salvar.error ?? atual.error} />
      <Botao titulo="Salvar nome" ocupado={salvar.isPending} desligado={!nome.trim() || nome === atual.data} onPress={() => salvar.mutate(nome)} />
      <Texto cor={c.suave}>Conta: {sessao?.user.email}</Texto>
      <Botao titulo="Sair da conta" tipo="perigo" onPress={() =>
        confirmar('Sair da conta?', 'Seus dados continuam salvos. Você só precisará entrar de novo.', 'Sair', () => void supabase.auth.signOut({ scope: 'local' }))} />
      <Texto v="nota" cor={c.suave}>Divvy {Constants.expoConfig?.version}</Texto>
    </Tela>
  );
}
