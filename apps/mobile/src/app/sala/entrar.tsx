import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAcao } from '@/lib/dados';
import { Aviso, Botao, Campo, Tela, Texto } from '@/ui/base';

export default function EntrarNaSala() {
  const router = useRouter();
  const inicial = useLocalSearchParams<{ codigo?: string }>().codigo ?? '';
  const [codigo, setCodigo] = useState(inicial);
  const entrar = useAcao(api.entrarNaSala, (id) => router.replace({ pathname: '/sala/[id]', params: { id } }));
  return (
    <Tela rodape={<Botao titulo="Entrar na sala" ocupado={entrar.isPending} desligado={codigo.replace(/[^0-9a-z]/gi, '').length !== 10} onPress={() => entrar.mutate(codigo)} />}>
      <Texto>Digite o código que você recebeu. Se a sala já tinha despesas em seu nome, elas aparecem assim que você entrar.</Texto>
      <Campo rotulo="Código do convite" value={codigo} onChangeText={setCodigo} placeholder="ABCDE-23456" autoCapitalize="characters" autoCorrect={false} maxLength={14} />
      <Aviso erro={entrar.error} />
    </Tela>
  );
}
