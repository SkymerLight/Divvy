import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { api, type Membro, type Papel } from '@/lib/api';
import { useAcao, useSala } from '@/lib/dados';
import { novoId } from '@/lib/id';
import { Aviso, Botao, Campo, Espera, Grupo, Linha, Opcoes, Ponto, Tela, Texto } from '@/ui/base';
import { confirmar } from '@/ui/confirmar';
import { PAPEIS, useCores } from '@/ui/tema';

export default function Pessoas() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const c = useCores();
  const consulta = useSala(id);
  const [aberta, setAberta] = useState<string>();
  const [nova, setNova] = useState({ id: novoId(), nome: '' });
  const [convite, setConvite] = useState<{ codigo: string; para: string }>();
  const [copia, setCopia] = useState('');
  const convidar = useAcao(
    async (m: Membro | null) => ({ codigo: await api.convidar(id, m?.id ?? null), para: m?.name ?? 'quem vai entrar' }), (c) => { setConvite(c); setCopia(''); });
  const adicionar = useAcao(() => api.adicionarPessoa(nova.id, id, nova.nome), () => setNova({ id: novoId(), nome: '' }));
  const papel = useAcao((v: { m: string; papel: Papel }) => api.mudarPapel(v.m, v.papel));
  const remover = useAcao(async (m: Membro) => { await api.removerPessoa(m.id); return m.id; }, (m) => {
    if (m === consulta.data?.my_member_id) router.dismissTo('/salas');
  });
  const s = consulta.data;
  if (!s) return <Espera erro={consulta.error} tentar={consulta.refetch} />;
  const admin = s.my_role === 'admin';
  const formatado = convite ? `${convite.codigo.slice(0, 5)}-${convite.codigo.slice(5)}` : '';
  const mensagem = `Entre na sala "${s.name}" no Divvy com o código ${formatado}\n${Linking.createURL('sala/entrar', { queryParams: { codigo: convite?.codigo ?? '' } })}`;

  async function enviar() {
    if (Platform.OS !== 'web') { await Share.share({ message: mensagem }); return; }
    // Sem HTTPS o navegador bloqueia a cópia; o código na tela é selecionável.
    const copiou = await Clipboard.setStringAsync(mensagem).catch(() => false);
    setCopia(copiou ? 'Convite copiado.' : 'O navegador bloqueou a cópia. Selecione o código acima e copie.');
  }

  return (
    <Tela>
      {convite ? (
        <View style={{ gap: 12, padding: 20, borderRadius: 18, backgroundColor: c.superficie }}>
          <Texto cor={c.suave}>Convite para {convite.para}</Texto>
          <Texto v="titulo" selectable>{formatado}</Texto>
          <Texto v="nota" cor={c.suave}>Vale por 7 dias. Gerar outro invalida este.</Texto>
          <Botao titulo={Platform.OS === 'web' ? 'Copiar convite' : 'Enviar convite'} icone="share-outline" onPress={() => void enviar()} />
          <Aviso texto={copia} />
        </View>
      ) : null}
      <Aviso erro={convidar.error ?? papel.error ?? remover.error} />
      <Grupo>
        {s.members.map((m, i) => {
          if (m.status === 'removed') return null;
          const souEu = m.id === s.my_member_id;
          return (
            <Linha key={m.id} primeira={i === 0} titulo={souEu ? `${m.name} (você)` : m.name} inicio={<Ponto indice={i} />}
              detalhe={`${PAPEIS[m.role]}${m.has_account ? '' : ' · ainda sem conta'}`}
              {...(admin || souEu ? { onPress: () => setAberta(aberta === m.id ? undefined : m.id) } : {})}>
              {aberta === m.id ? (
                <View style={{ gap: 12 }}>
                  {admin && !m.has_account ? <Botao titulo={`Convidar ${m.name}`} icone="link" ocupado={convidar.isPending} onPress={() => convidar.mutate(m)} /> : null}
                  {admin ? (
                    <Opcoes rotulo="Permissão" escolhidas={[m.role]} aoTocar={(p) => papel.mutate({ m: m.id, papel: p })}
                      opcoes={(Object.keys(PAPEIS) as Papel[]).filter((p) => p !== 'admin' || m.has_account).map((p) => ({ id: p, nome: PAPEIS[p] }))} />
                  ) : null}
                  <Botao titulo={souEu ? 'Sair da sala' : 'Remover da sala'} tipo="perigo" ocupado={remover.isPending} onPress={() =>
                    confirmar(souEu ? 'Sair da sala?' : `Remover ${m.name}?`,
                      m.net_cents !== 0 ? 'O saldo em aberto e o histórico continuam na sala.' : 'O histórico continua na sala.',
                      souEu ? 'Sair' : 'Remover', () => remover.mutate(m))} />
                </View>
              ) : null}
            </Linha>
          );
        })}
      </Grupo>
      {admin ? (
        <>
          <View style={{ gap: 12 }}>
            <Campo rotulo="Adicionar alguém sem conta" value={nova.nome} onChangeText={(nome) => setNova({ ...nova, nome })} placeholder="Nome" maxLength={60} autoCapitalize="words" />
            <Aviso erro={adicionar.error} />
            <Botao titulo="Adicionar" tipo="leve" icone="person-add" ocupado={adicionar.isPending} desligado={!nova.nome.trim()} onPress={() => adicionar.mutate(undefined)} />
          </View>
          <Botao titulo="Convidar alguém novo" icone="link" ocupado={convidar.isPending} onPress={() => convidar.mutate(null)} />
          <Texto v="nota" cor={c.suave}>Para quem já está na lista, toque no nome e use o convite da pessoa: é ele que liga a conta ao histórico.</Texto>
        </>
      ) : null}
    </Tela>
  );
}
