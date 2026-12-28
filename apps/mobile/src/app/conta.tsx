import { useState } from 'react';
import { View } from 'react-native';
import { mensagemDeErro } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { Aviso, BarraDePartes, Botao, Campo, Tela, Texto } from '@/ui/base';
import { useCores } from '@/ui/tema';

const ERROS: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  user_already_exists: 'Já existe uma conta com este e-mail.',
  weak_password: 'Escolha uma senha mais forte, com pelo menos 8 caracteres.',
  email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  email_address_invalid: 'Este e-mail não é válido.',
  email_address_not_authorized: 'O servidor ainda não consegue enviar a confirmação para este e-mail. Avise quem administra o Divvy.',
  over_request_rate_limit: 'Muitas tentativas. Aguarde um pouco.',
  over_email_send_rate_limit: 'Muitas tentativas. Aguarde um pouco.',
};

export default function Conta() {
  const c = useCores();
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [recado, setRecado] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function enviar() {
    setErro(''); setRecado('');
    if (criando && !nome.trim()) return setErro('Diga como as pessoas te chamam.');
    if (!email.includes('@')) return setErro('Informe seu e-mail.');
    if (senha.length < 8) return setErro('A senha tem pelo menos 8 caracteres.');
    setOcupado(true);
    const credenciais = { email: email.trim(), password: senha };
    const { data, error } = criando
      ? await supabase.auth.signUp({ ...credenciais, options: { data: { display_name: nome.trim() } } })
      : await supabase.auth.signInWithPassword(credenciais);
    setOcupado(false);
    if (error) setErro(ERROS[error.code ?? ''] ?? mensagemDeErro(error));
    else if (!data.session) { setCriando(false); setRecado('Enviamos um link para o seu e-mail. Confirme e depois entre aqui.'); }
  }

  return (
    <Tela semCabecalho>
      <View style={{ gap: 14, paddingTop: 48, paddingBottom: 8 }}>
        <View style={{ width: 96 }}>
          <BarraDePartes altura={14} partes={[{ indice: 0, centavos: 5 }, { indice: 1, centavos: 3 }, { indice: 2, centavos: 2 }]} />
        </View>
        <Texto v="gigante">Divvy</Texto>
        <Texto cor={c.suave}>Quem pagou, quem consumiu e quanto falta acertar.</Texto>
      </View>
      <View style={{ gap: 16 }}>
        {criando ? <Campo rotulo="Seu nome" value={nome} onChangeText={setNome} autoComplete="name" maxLength={60} /> : null}
        <Campo rotulo="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} />
        <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none"
          autoComplete={criando ? 'new-password' : 'current-password'} onSubmitEditing={() => void enviar()}
          {...(criando ? { ajuda: 'Pelo menos 8 caracteres.' } : {})} />
        {erro ? <Aviso erro texto={erro} /> : <Aviso texto={recado} />}
        <Botao titulo={criando ? 'Criar conta' : 'Entrar'} ocupado={ocupado} onPress={() => void enviar()} />
        <Botao titulo={criando ? 'Já tenho conta' : 'Criar uma conta'} tipo="leve" onPress={() => { setCriando(!criando); setErro(''); }} />
      </View>
    </Tela>
  );
}
