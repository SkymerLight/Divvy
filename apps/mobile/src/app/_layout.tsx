import { Figtree_400Regular, Figtree_500Medium, Figtree_700Bold, useFonts } from '@expo-google-fonts/figtree';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { useTempoReal } from '@/lib/dados';
import { ProvedorDeSessao, useSessao } from '@/lib/sessao';
import { configurado } from '@/lib/supabase';
import { Aviso } from '@/ui/base';
import { useCores } from '@/ui/tema';

// Quem abre por um link de convite também tem para onde voltar.
export const unstable_settings = { anchor: '(tabs)' };

void SplashScreen.preventAutoHideAsync();

const cache = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchInterval: 60_000 }, mutations: { retry: 0 } },
});

export default function Raiz() {
  const [fontes, falhou] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_700Bold });
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ouvinte = AppState.addEventListener('change', (e) => focusManager.setFocused(e === 'active'));
    return () => ouvinte.remove();
  }, []);
  if (!fontes && !falhou) return null;
  return (
    <QueryClientProvider client={cache}>
      <ProvedorDeSessao><Rotas /></ProvedorDeSessao>
    </QueryClientProvider>
  );
}

function Ouvinte() { useTempoReal(); return null; }

function Rotas() {
  const sessao = useSessao();
  const c = useCores();
  useEffect(() => { if (sessao !== undefined) void SplashScreen.hideAsync(); }, [sessao]);
  if (sessao === undefined) return null;
  if (!configurado) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: c.fundo }}>
        <Aviso texto="Este build não tem servidor configurado. Preencha apps/mobile/.env.local e gere de novo." />
      </View>
    );
  }
  return (
    <>
      <StatusBar style="auto" />
      {sessao ? <Ouvinte key={sessao.user.id} /> : null}
      <Stack screenOptions={{
        headerStyle: { backgroundColor: c.fundo }, headerTintColor: c.primaria, headerShadowVisible: false,
        headerTitleStyle: { fontFamily: 'Figtree_700Bold', color: c.tinta }, headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.fundo },
      }}>
        <Stack.Protected guard={Boolean(sessao)}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Início' }} />
          <Stack.Screen name="sala/nova" options={{ title: 'Nova sala' }} />
          <Stack.Screen name="sala/entrar" options={{ title: 'Entrar em uma sala' }} />
          <Stack.Screen name="sala/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="sala/[id]/pessoas" options={{ title: 'Pessoas' }} />
          <Stack.Screen name="sala/[id]/atividade" options={{ title: 'Histórico' }} />
          <Stack.Screen name="despesa/nova" options={{ title: 'Nova despesa' }} />
          <Stack.Screen name="despesa/[id]" options={{ title: 'Despesa' }} />
          <Stack.Screen name="acerto/novo" options={{ title: 'Registrar pagamento' }} />
        </Stack.Protected>
        <Stack.Protected guard={!sessao}>
          <Stack.Screen name="conta" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
