import Ionicons from '@expo/vector-icons/Ionicons';
import { formatarReais } from '@divvy/core';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mensagemDeErro } from '@/lib/api';
import { corDaPessoa, useCores } from './tema';

export type NomeIcone = ComponentProps<typeof Ionicons>['name'];
export const Icone = Ionicons;

const FONTE = { normal: 'Figtree_400Regular', medio: 'Figtree_500Medium', forte: 'Figtree_700Bold' } as const;
const VARIANTES = {
  gigante: { fontFamily: FONTE.forte, fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  titulo: { fontFamily: FONTE.forte, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  secao: { fontFamily: FONTE.forte, fontSize: 18, lineHeight: 24 },
  corpo: { fontFamily: FONTE.normal, fontSize: 16, lineHeight: 22 },
  forte: { fontFamily: FONTE.forte, fontSize: 16, lineHeight: 22 },
  nota: { fontFamily: FONTE.medio, fontSize: 14, lineHeight: 19 },
} satisfies Record<string, TextStyle>;

export function Texto({ v = 'corpo', cor, style, ...resto }: TextProps & { v?: keyof typeof VARIANTES; cor?: string }) {
  const c = useCores();
  return <Text maxFontSizeMultiplier={1.6} {...resto} style={[VARIANTES[v], { color: cor ?? c.tinta }, style]} />;
}

export function Dinheiro({ centavos, saldo, ...resto }: { centavos: number; saldo?: boolean } & ComponentProps<typeof Texto>) {
  const c = useCores();
  const cor = saldo && centavos !== 0 ? (centavos > 0 ? c.receber : c.dever) : undefined;
  return (
    <Texto {...(cor ? { cor } : {})} {...resto} style={[{ fontVariant: ['tabular-nums'] }, resto.style]}>
      {formatarReais(centavos, { sinal: saldo })}
    </Texto>
  );
}

export function Tela({ children, topo, rodape, atualizar, semCabecalho }: {
  children: ReactNode; topo?: ReactNode; rodape?: ReactNode; atualizar?: () => Promise<unknown>; semCabecalho?: boolean;
}) {
  const c = useCores();
  const margens = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={semCabecalho ? 0 : 90}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: rodape ? 24 : margens.bottom + 32 }}
        refreshControl={atualizar ? <RefreshControl refreshing={false} onRefresh={() => void atualizar()} tintColor={c.suave} /> : undefined}>
        {topo}
        <View style={{
          width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, gap: 24,
          paddingTop: semCabecalho && !topo ? margens.top + 20 : 20,
        }}>{children}</View>
      </ScrollView>
      {rodape ? (
        <View style={{ borderTopWidth: 1, borderColor: c.linha, backgroundColor: c.superficie, paddingBottom: margens.bottom + 12, paddingTop: 12 }}>
          <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, gap: 10 }}>{rodape}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function Botao({ titulo, onPress, tipo = 'cheio', icone, ocupado, desligado, style }: {
  titulo: string; onPress: () => void; tipo?: 'cheio' | 'leve' | 'perigo'; icone?: NomeIcone;
  ocupado?: boolean; desligado?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const c = useCores();
  const cor = tipo === 'cheio' ? c.sobrePrimaria : tipo === 'perigo' ? c.dever : c.primaria;
  const parado = Boolean(ocupado || desligado);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: parado, busy: Boolean(ocupado) }} disabled={parado} onPress={onPress}
      style={({ pressed }) => [{
        minHeight: 50, paddingHorizontal: 18, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: tipo === 'cheio' ? c.primaria : c.campo, opacity: parado ? 0.5 : pressed ? 0.8 : 1,
      }, style]}>
      {ocupado ? <ActivityIndicator color={cor} /> : icone ? <Ionicons name={icone} size={20} color={cor} /> : null}
      <Texto v="forte" cor={cor}>{titulo}</Texto>
    </Pressable>
  );
}

export function Campo({ rotulo, ajuda, style, ...resto }: TextInputProps & { rotulo: string; ajuda?: string }) {
  const c = useCores();
  return (
    <View style={{ gap: 6 }}>
      <Texto v="nota" cor={c.suave}>{rotulo}</Texto>
      <TextInput accessibilityLabel={rotulo} placeholderTextColor={c.suave} maxFontSizeMultiplier={1.6} {...resto}
        style={[VARIANTES.corpo, { lineHeight: undefined, color: c.tinta, backgroundColor: c.campo, borderRadius: 12, paddingHorizontal: 14, minHeight: 50 }, style]} />
      {ajuda ? <Texto v="nota" cor={c.suave}>{ajuda}</Texto> : null}
    </View>
  );
}

export function Opcoes<T extends string>({ rotulo, opcoes, escolhidas, aoTocar, varias }: {
  rotulo?: string; opcoes: readonly { id: T; nome: string; icone?: NomeIcone }[]; escolhidas: readonly T[]; aoTocar: (id: T) => void; varias?: boolean;
}) {
  const c = useCores();
  return (
    <View style={{ gap: 8 }} accessibilityRole={varias ? undefined : 'radiogroup'}>
      {rotulo ? <Texto v="nota" cor={c.suave}>{rotulo}</Texto> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {opcoes.map((o) => {
          const ativa = escolhidas.includes(o.id);
          const cor = ativa ? c.sobrePrimaria : c.tinta;
          return (
            <Pressable key={o.id} onPress={() => aoTocar(o.id)} accessibilityRole={varias ? 'checkbox' : 'radio'} accessibilityState={{ checked: ativa }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: ativa ? c.primaria : c.campo }}>
              {o.icone ? <Ionicons name={o.icone} size={17} color={cor} /> : null}
              <Texto v="nota" cor={cor}>{o.nome}</Texto>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Grupo({ titulo, acao, children }: { titulo?: string; acao?: ReactNode; children: ReactNode }) {
  const c = useCores();
  return (
    <View style={{ gap: 10 }}>
      {titulo ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Texto v="secao" accessibilityRole="header">{titulo}</Texto>{acao}
        </View>
      ) : null}
      <View style={{ backgroundColor: c.superficie, borderRadius: 18, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

export function Linha({ inicio, titulo, detalhe, fim, onPress, primeira, children }: {
  inicio?: ReactNode; titulo: string; detalhe?: string; fim?: ReactNode; onPress?: () => void; primeira?: boolean; children?: ReactNode;
}) {
  const c = useCores();
  const linha: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 };
  const conteudo = (
    <>
      {inicio}
      <View style={{ flex: 1, gap: 2 }}>
        <Texto v="forte">{titulo}</Texto>
        {detalhe ? <Texto v="nota" cor={c.suave}>{detalhe}</Texto> : null}
      </View>
      {fim}
    </>
  );
  // Só o topo é tocável: botões em `fim` (linha sem onPress) ou `children` ficam
  // fora dele, senão o leitor de tela não os alcança.
  return (
    <View style={{ borderTopWidth: primeira ? 0 : 1, borderColor: c.linha }}>
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [linha, { backgroundColor: pressed ? c.campo : 'transparent' }]}>{conteudo}</Pressable>
      ) : <View style={linha}>{conteudo}</View>}
      {children ? <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>{children}</View> : null}
    </View>
  );
}

export function Emblema({ icone, cor, tamanho = 42 }: { icone: string; cor: string; tamanho?: number }) {
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.32, backgroundColor: cor, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icone as NomeIcone} size={tamanho * 0.48} color="#FFFFFF" />
    </View>
  );
}

export const Ponto = ({ indice }: { indice: number }) =>
  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: corDaPessoa(indice) }} />;

/** Marca visual do Divvy: um todo repartido, com cada pessoa em sua cor. */
export function BarraDePartes({ partes, altura = 10 }: { partes: { indice: number; centavos: number }[]; altura?: number }) {
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', gap: 3, height: altura }}>
      {partes.filter((p) => p.centavos > 0).map((p) => (
        <View key={p.indice} style={{ flex: p.centavos, minWidth: 4, borderRadius: altura / 2, backgroundColor: corDaPessoa(p.indice) }} />
      ))}
    </View>
  );
}

export function Aviso({ erro, texto }: { erro?: unknown; texto?: string }) {
  const c = useCores();
  if (!erro && !texto) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12, backgroundColor: erro ? c.erroFundo : c.campo }}>
      <Ionicons name={erro ? 'alert-circle' : 'information-circle'} size={20} color={erro ? c.dever : c.primaria} />
      <Texto v="nota" style={{ flex: 1 }}>{texto ?? mensagemDeErro(erro)}</Texto>
    </View>
  );
}

/** Carregando ou falhou. Um erro de leitura nunca aparece como "nada por aqui". */
export function Espera({ erro, tentar }: { erro: unknown; tentar: () => unknown }) {
  const c = useCores();
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: c.fundo }}>
      {erro ? <><Aviso erro={erro} /><Botao titulo="Tentar de novo" tipo="leve" onPress={() => void tentar()} /></>
        : <ActivityIndicator size="large" color={c.primaria} accessibilityLabel="Carregando" />}
    </View>
  );
}
