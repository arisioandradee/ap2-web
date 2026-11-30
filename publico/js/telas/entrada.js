// Tela de entrada: login, criar conta, olho da senha e requisitos.
import { api, sessao, mensagemDeErro } from '../api.js';
import { mostrar, mensagem } from '../ui.js';
import { avaliarSenha } from '../senha.js';
import { $, focarSeMouse } from './base.js';

// ---------- entrada: login e criar conta ----------
let modoLogin = true;

export const tituloDaEntrada = () => (modoLogin ? 'Zela | Entrar' : 'Zela | Criar conta');

export function trocarAba(login) {
  modoLogin = login;
  mostrar($('form-login'), login);
  mostrar($('form-cadastro'), !login);
  mostrar($('troca-login'), login);
  mostrar($('troca-cadastro'), !login);
  $('titulo-entrada').textContent = login ? 'Bem-vindo de volta' : 'Crie sua conta';
  $('subtitulo-entrada').textContent = login
    ? 'Entre com o seu e-mail e a sua senha.'
    : 'Leva menos de um minuto. Depois é só registrar e acompanhar as ocorrências do seu bairro.';
  mensagem($('erro-auth'), '');
  if (!sessao.token) document.title = tituloDaEntrada();
}
// Ao trocar entre entrar e criar conta, o foco vai para o primeiro campo.
$('ir-cadastro').addEventListener('click', () => { trocarAba(false); $('form-cadastro').elements.nome.focus(); });
$('ir-login').addEventListener('click', () => { trocarAba(true); $('form-login').elements.email.focus(); });

// Botao com "carregando": desabilita, mostra o giro e troca o texto.
function carregando(botao, ativo, textoCarregando) {
  const rotulo = botao.querySelector('.rotulo-botao');
  if (ativo) { botao.dataset.rotulo = rotulo.textContent; rotulo.textContent = textoCarregando; }
  else if (botao.dataset.rotulo) rotulo.textContent = botao.dataset.rotulo;
  botao.classList.toggle('carregando', ativo);
  botao.disabled = ativo;
}

// "Olho" do campo de senha: mostra ou esconde o que foi digitado.
function definirSenhaVisivel(botao, visivel) {
  const campo = botao.closest('.campo-senha').querySelector('input');
  campo.type = visivel ? 'text' : 'password';
  botao.setAttribute('aria-pressed', String(visivel));
  botao.setAttribute('aria-label', visivel ? 'Esconder senha' : 'Mostrar senha');
}
document.querySelectorAll('#tela-auth .olho').forEach((botao) =>
  botao.addEventListener('click', () => definirSenhaVisivel(botao, botao.getAttribute('aria-pressed') !== 'true')));
export const esconderSenhas = () =>
  document.querySelectorAll('#tela-auth .olho').forEach((b) => definirSenhaVisivel(b, false));

// Requisitos da senha (criar conta): marca o que ja foi atendido enquanto a pessoa digita.
// So orienta: quem decide e o servidor.
function atualizarRegrasDaSenha() {
  const avaliacao = avaliarSenha($('form-cadastro').elements.senha.value);
  document.querySelectorAll('#regras-senha li').forEach((li) =>
    li.classList.toggle('ok', avaliacao[li.dataset.regra]));
}
$('form-cadastro').elements.senha.addEventListener('input', atualizarRegrasDaSenha);

// Digitar de novo apaga o aviso de erro anterior.
document.querySelectorAll('#tela-auth input').forEach((campo) =>
  campo.addEventListener('input', () => mensagem($('erro-auth'), '')));

// Quem monta a tela logada e o app.js, que avisa aqui o que fazer depois do login.
let aoEntrar = () => {};
export function definirAoEntrar(acao) {
  aoEntrar = acao;
}

async function entrar(email, senha) {
  const { token, usuario } = await api('/auth/login', { metodo: 'POST', corpo: { email, senha } });
  sessao.salvar(token, usuario);
  mensagem($('aviso-global'), '');
  aoEntrar();
}

$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('.botao-entrada');
  // Protecao contra clique duplo: o botao fica desabilitado ate a resposta.
  carregando(botao, true, 'Entrando…');
  try {
    await entrar(f.get('email'), f.get('senha'));
    ev.target.reset();
    esconderSenhas();
    mensagem($('erro-auth'), '');
  } catch (e) {
    mensagem($('erro-auth'), mensagemDeErro(e)); // 401, 429 (muitas tentativas), sem conexao...
  } finally {
    carregando(botao, false);
  }
});

$('form-cadastro').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('.botao-entrada');
  // Protecao contra clique duplo.
  carregando(botao, true, 'Criando conta…');
  try {
    await api('/auth/cadastro', {
      metodo: 'POST', corpo: { nome: f.get('nome'), email: f.get('email'), senha: f.get('senha') },
    });
    await entrar(f.get('email'), f.get('senha'));
    ev.target.reset();
    esconderSenhas();
    atualizarRegrasDaSenha();
  } catch (e) {
    mensagem($('erro-auth'), mensagemDeErro(e)); // 400 (campos), 409 (e-mail ja cadastrado)...
  } finally {
    carregando(botao, false);
  }
});

export function focarEntrada() {
  focarSeMouse(modoLogin ? $('form-login').elements.email : $('form-cadastro').elements.nome);
}
