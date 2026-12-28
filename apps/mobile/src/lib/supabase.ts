import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { cofre } from './cofre';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const chave = process.env.EXPO_PUBLIC_SUPABASE_KEY;

export const configurado = Boolean(url && chave);

export const supabase = createClient(url || 'http://127.0.0.1:54321', chave || 'ausente', {
  auth: { ...(cofre ? { storage: cofre } : {}), autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// Em segundo plano o sistema congela timers: renova o token só com o app aberto.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
