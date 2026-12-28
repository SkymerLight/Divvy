import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Guarda a sessão no Keychain (iOS) / Keystore (Android). A sessão passa do
 * tamanho seguro por item (2 KB), então é gravada em pedaços. A quantidade é
 * gravada por último: uma escrita interrompida não deixa sessão corrompida.
 */
const PEDACO = 1000; // até 2 bytes por caractere nos nomes acentuados
const chaveSegura = (k: string) => k.replace(/[^\w.-]/g, '_');

const nativo = {
  async getItem(chave: string): Promise<string | null> {
    const k = chaveSegura(chave);
    const total = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!total) return null;
    const partes = await Promise.all(
      Array.from({ length: total }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`)));
    return partes.some((p) => p === null) ? null : partes.join('');
  },
  async setItem(chave: string, valor: string): Promise<void> {
    await nativo.removeItem(chave);
    const k = chaveSegura(chave);
    const total = Math.ceil(valor.length / PEDACO);
    for (let i = 0; i < total; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, valor.slice(i * PEDACO, (i + 1) * PEDACO));
    }
    await SecureStore.setItemAsync(`${k}.n`, String(total));
  },
  async removeItem(chave: string): Promise<void> {
    const k = chaveSegura(chave);
    const total = Number(await SecureStore.getItemAsync(`${k}.n`));
    await SecureStore.deleteItemAsync(`${k}.n`);
    for (let i = 0; i < total; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  },
};

/** Na web (só desenvolvimento) o supabase-js usa o localStorage. */
export const cofre = Platform.OS === 'web' ? undefined : nativo;
