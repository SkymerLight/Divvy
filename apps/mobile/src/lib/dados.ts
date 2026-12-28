import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { api } from './api';
import { supabase } from './supabase';

export const useSalas = () => useQuery({ queryKey: ['salas'], queryFn: api.salas });
export const useMeuNome = () => useQuery({ queryKey: ['nome'], queryFn: api.meuNome });
export const useAtividade = (id: string) => useQuery({ queryKey: ['sala', id, 'atividade'], queryFn: () => api.atividade(id) });
export const useSala = (id: string | undefined) =>
  useQuery({ queryKey: ['sala', id], queryFn: () => api.sala(id!), enabled: Boolean(id) });

/** Toda escrita refaz as leituras: saldo exibido é sempre o calculado no banco. */
export function useAcao<V, R>(executar: (v: V) => Promise<R>, aoConcluir?: (r: R) => void) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: executar,
    onSuccess: (r) => { void cache.invalidateQueries(); aoConcluir?.(r); },
    // Um conflito de versão significa que a tela está velha.
    onError: () => { void cache.invalidateQueries(); },
  });
}

/** O mesmo id durante toda a vida da tela: tentar de novo não duplica. */
export const useIdDoLancamento = () => useState(randomUUID)[0];

/**
 * Avisos em tempo real das salas visíveis. O evento só diz "mudou"; os dados vêm
 * de uma leitura nova, sujeita às permissões. Ao (re)conectar, relê tudo, porque
 * eventos perdidos sem conexão não são reenviados.
 */
export function useTempoReal() {
  const cache = useQueryClient();
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const reler = () => {
      clearTimeout(espera);
      espera = setTimeout(() => void cache.invalidateQueries(), 250);
    };
    const canal = supabase.channel('minhas-salas');
    for (const table of ['rooms', 'room_members', 'expenses', 'payments']) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table }, reler);
    }
    canal.subscribe((estado) => { if (estado === 'SUBSCRIBED') reler(); });
    return () => { clearTimeout(espera); void supabase.removeChannel(canal); };
  }, [cache]);
}
