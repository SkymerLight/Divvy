import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

/** undefined enquanto a sessão guardada ainda está sendo lida. */
const Contexto = createContext<Session | null | undefined>(undefined);
export const useSessao = () => use(Contexto);

export function ProvedorDeSessao({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>();
  const cache = useQueryClient();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session), () => setSessao(null));
    const { data } = supabase.auth.onAuthStateChange((evento, nova) => {
      if (evento === 'INITIAL_SESSION') return;
      // Outra pessoa pode entrar neste aparelho: nada da anterior fica em memória.
      if (evento === 'SIGNED_OUT') cache.clear();
      setSessao(nova);
    });
    return () => data.subscription.unsubscribe();
  }, [cache]);
  return <Contexto value={sessao}>{children}</Contexto>;
}
