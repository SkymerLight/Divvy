import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

/**
 * UUID v4. No navegador, `randomUUID` só existe em HTTPS ou localhost, e em
 * desenvolvimento o celular abre por http://IP. `getRandomValues` existe sempre
 * e tem a mesma qualidade de sorteio.
 */
export function novoId(): string {
  if (Platform.OS !== 'web') return Crypto.randomUUID();
  const b = Crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
