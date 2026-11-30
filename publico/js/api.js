// Camada de acesso a API: um unico lugar que sabe falar com o servidor.
const CHAVE_TOKEN = 'zela_token';
const CHAVE_USUARIO = 'zela_usuario';

export class ErroApi extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

// Atencao: o usuario guardado aqui serve SO para exibir o nome/papel na tela.
// Quem decide o que e permitido e o servidor, olhando o token verificado.
// SEGURANCA (decisao): o token fica no localStorage por ser simples em um front sem framework.
// O risco e o roubo por XSS, reduzido com textContent e com a CSP do servidor.
export const sessao = {
  get token() { return localStorage.getItem(CHAVE_TOKEN); },
  get usuario() {
    try { return JSON.parse(localStorage.getItem(CHAVE_USUARIO)); } catch { return null; }
  },
  salvar(token, usuario) {
    localStorage.setItem(CHAVE_TOKEN, token);
    localStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
  },
  limpar() {
    localStorage.removeItem(CHAVE_TOKEN);
    localStorage.removeItem(CHAVE_USUARIO);
  },
};

export async function api(caminho, { metodo = 'GET', corpo } = {}) {
  const headers = {};
  if (corpo) headers['Content-Type'] = 'application/json';
  // SEGURANCA (CSRF): o token vai no cabecalho, e nao em cookie; o navegador nao o envia sozinho a pedido de outro site.
  if (sessao.token) headers.Authorization = `Bearer ${sessao.token}`;

  let resposta;
  try {
    resposta = await fetch(caminho, {
      method: metodo,
      headers,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor. Tente novamente.');
  }

  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    // 401 com token guardado = sessao expirou/invalida -> volta ao login.
    if (resposta.status === 401 && sessao.token) {
      sessao.limpar();
      document.dispatchEvent(new Event('sessao-expirada'));
    }
    const detalhes = Array.isArray(dados.detalhes) ? dados.detalhes : undefined;
    throw new ErroApi(resposta.status, dados.erro || 'Erro inesperado', detalhes);
  }
  return dados;
}

export const mensagemDeErro = (e) =>
  e instanceof ErroApi && e.detalhes ? `${e.message}: ${e.detalhes.join('; ')}` : e.message;
