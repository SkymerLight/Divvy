import { Alert, Platform } from 'react-native';

export function confirmar(titulo: string, mensagem: string, acao: string, executar: () => void): void {
  if (Platform.OS === 'web') {
    if (window.confirm(`${titulo}\n\n${mensagem}`)) executar();
    return;
  }
  Alert.alert(titulo, mensagem, [
    { text: 'Voltar', style: 'cancel' },
    { text: acao, style: 'destructive', onPress: executar },
  ]);
}
