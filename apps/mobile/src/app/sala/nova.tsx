import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/lib/api';
import { useAcao, useIdDoLancamento } from '@/lib/dados';
import { Aviso, Botao, Campo, Emblema, Opcoes, Tela, Texto } from '@/ui/base';
import { CORES_SALA, ICONES_SALA, useCores } from '@/ui/tema';

export default function NovaSala() {
  const router = useRouter();
  const c = useCores();
  const id = useIdDoLancamento();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [icone, setIcone] = useState<string>('home');
  const [cor, setCor] = useState(CORES_SALA[0]!);
  const [pessoas, setPessoas] = useState('');
  const criar = useAcao(api.criarSala, (sala) => router.replace({ pathname: '/sala/[id]', params: { id: sala } }));
  return (
    <Tela rodape={<Botao titulo="Criar sala" ocupado={criar.isPending} desligado={!nome.trim()} onPress={() =>
      criar.mutate({ id, nome, descricao, icone, cor, pessoas: pessoas.split(/[,\n]/).map((p) => p.trim()).filter(Boolean) })} />}>
      <View style={{ alignItems: 'center' }}><Emblema icone={icone} cor={cor} tamanho={84} /></View>
      <Campo rotulo="Nome da sala" value={nome} onChangeText={setNome} placeholder="Casa" maxLength={60} />
      <Campo rotulo="Descrição (opcional)" value={descricao} onChangeText={setDescricao} maxLength={280} />
      <Campo rotulo="Quem mais participa" value={pessoas} onChangeText={setPessoas} placeholder="João, Maria, Pedro" autoCapitalize="words"
        ajuda="Separe por vírgula. Ninguém precisa ter conta agora: você convida depois." />
      <Opcoes rotulo="Ícone" opcoes={ICONES_SALA.map(([i, n]) => ({ id: i as string, nome: n, icone: i }))} escolhidas={[icone]} aoTocar={setIcone} />
      <View style={{ gap: 8 }}>
        <Texto v="nota" cor={c.suave}>Cor</Texto>
        <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
          {CORES_SALA.map((x, i) => (
            <Pressable key={x} onPress={() => setCor(x)} accessibilityRole="radio" accessibilityLabel={`Cor ${i + 1}`} accessibilityState={{ checked: cor === x }}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: x, borderWidth: 3, borderColor: cor === x ? c.tinta : 'transparent' }} />
          ))}
        </View>
      </View>
      <Aviso erro={criar.error} />
    </Tela>
  );
}
