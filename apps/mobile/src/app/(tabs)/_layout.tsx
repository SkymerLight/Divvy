import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, type NomeIcone } from '@/ui/base';
import { useCores } from '@/ui/tema';

const icone = (cheio: NomeIcone, vazio: NomeIcone) => ({ color, focused, size }: { color: any; focused: boolean; size: number }) =>
  <Icone name={focused ? cheio : vazio} color={color} size={size} />;

export default function Abas() {
  const c = useCores();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: c.primaria, tabBarInactiveTintColor: c.suave,
      tabBarStyle: { backgroundColor: c.superficie, borderTopColor: c.linha, height: 60 + bottom, paddingTop: 4, paddingBottom: bottom + 4 }, tabBarLabelStyle: { fontFamily: 'Figtree_500Medium', fontSize: 12 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icone('pie-chart', 'pie-chart-outline') }} />
      <Tabs.Screen name="salas" options={{ title: 'Salas', tabBarIcon: icone('people', 'people-outline') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}
