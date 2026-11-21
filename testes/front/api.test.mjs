// Testes do api.js: token no cabecalho, tratamento de 401 (sessao expirada), erros e rede.
import test from 'node:test';
import assert from 'node:assert';
import { prepararDom, respostaFalsa } from './ambiente.mjs';

prepararDom();
const { api, sessao, ErroApi, mensagemDeErro } = await import('../../publico/js/api.js');

// fetch falso: guarda a ultima chamada e devolve a resposta combinada
let ultima;
function simularFetch(resposta) {
  globalThis.fetch = async (url, opcoes) => {
    ultima = { url, opcoes };
    if (resposta instanceof Error) throw resposta;
    return resposta;
  };
}
const usuario = { id: 2, nome: 'Maria Moradora', papel: 'morador' };

test.beforeEach(() => { sessao.limpar(); ultima = undefined; });

// ----------------------------------------------------------------- sessao
test('sessao: salva, le e limpa token e usuario', () => {
  assert.strictEqual(sessao.token, null);
  assert.strictEqual(sessao.usuario, null);
  sessao.salvar('abc.def.ghi', usuario);
  assert.strictEqual(sessao.token, 'abc.def.ghi');
  assert.deepStrictEqual(sessao.usuario, usuario);
  sessao.limpar();
  assert.strictEqual(sessao.token, null);
  assert.strictEqual(sessao.usuario, null);
});

test('sessao: usuario guardado corrompido nao quebra (devolve null)', () => {
  localStorage.setItem('zela_usuario', '{nao e json');
  assert.strictEqual(sessao.usuario, null);
});

// ----------------------------------------------------------------- requisicoes
test('api: envia o token no cabecalho Authorization (Bearer)', async () => {
  sessao.salvar('meu-token', usuario);
  simularFetch(respostaFalsa(200, { ok: true }));
  assert.deepStrictEqual(await api('/ocorrencias'), { ok: true });
  assert.strictEqual(ultima.url, '/ocorrencias');
  assert.strictEqual(ultima.opcoes.method, 'GET');
  assert.strictEqual(ultima.opcoes.headers.Authorization, 'Bearer meu-token');
  assert.strictEqual(ultima.opcoes.body, undefined);
});

test('api: sem sessao nao envia Authorization', async () => {
  simularFetch(respostaFalsa(200, []));
  await api('/categorias');
  assert.strictEqual(ultima.opcoes.headers.Authorization, undefined);
});

test('api: corpo vira JSON com Content-Type e o metodo informado', async () => {
  simularFetch(respostaFalsa(201, { id: 9 }));
  await api('/ocorrencias', { metodo: 'POST', corpo: { titulo: 'Buraco' } });
  assert.strictEqual(ultima.opcoes.method, 'POST');
  assert.strictEqual(ultima.opcoes.headers['Content-Type'], 'application/json');
  assert.strictEqual(ultima.opcoes.body, '{"titulo":"Buraco"}');
});

test('api: 204 (sem conteudo) devolve null', async () => {
  simularFetch(respostaFalsa(204));
  assert.strictEqual(await api('/ocorrencias/1', { metodo: 'DELETE' }), null);
});

// ----------------------------------------------------------------- erros
test('api: erro do servidor vira ErroApi com status e mensagem', async () => {
  simularFetch(respostaFalsa(409, { erro: 'Você já tem uma ocorrência em aberto' }));
  await assert.rejects(api('/ocorrencias', { metodo: 'POST', corpo: {} }), (e) => {
    assert.ok(e instanceof ErroApi);
    assert.strictEqual(e.status, 409);
    assert.strictEqual(e.message, 'Você já tem uma ocorrência em aberto');
    return true;
  });
});

test('api: resposta de erro sem corpo JSON usa a mensagem padrao', async () => {
  simularFetch(respostaFalsa(500));
  await assert.rejects(api('/x'), (e) => e.status === 500 && e.message === 'Erro inesperado');
});

test('api: falha de rede vira ErroApi com status 0', async () => {
  simularFetch(new TypeError('fetch failed'));
  await assert.rejects(api('/ocorrencias'), (e) => {
    assert.ok(e instanceof ErroApi);
    assert.strictEqual(e.status, 0);
    assert.match(e.message, /Sem conexão com o servidor/);
    return true;
  });
});

test('api: 401 COM sessao limpa o login e avisa o app (sessao expirada)', async () => {
  sessao.salvar('token-vencido', usuario);
  let avisos = 0;
  const ouvir = () => avisos++;
  document.addEventListener('sessao-expirada', ouvir);
  simularFetch(respostaFalsa(401, { erro: 'Token inválido ou expirado' }));
  await assert.rejects(api('/ocorrencias'), (e) => e.status === 401);
  document.removeEventListener('sessao-expirada', ouvir);
  assert.strictEqual(avisos, 1);
  assert.strictEqual(sessao.token, null);
  assert.strictEqual(sessao.usuario, null);
});

test('api: 401 SEM sessao (senha errada no login) nao dispara o aviso de sessao expirada', async () => {
  let avisos = 0;
  const ouvir = () => avisos++;
  document.addEventListener('sessao-expirada', ouvir);
  simularFetch(respostaFalsa(401, { erro: 'Credenciais inválidas' }));
  await assert.rejects(api('/auth/login', { metodo: 'POST', corpo: {} }), (e) => e.message === 'Credenciais inválidas');
  document.removeEventListener('sessao-expirada', ouvir);
  assert.strictEqual(avisos, 0);
});

test('api: 429 do limite de login chega com a mensagem do servidor', async () => {
  simularFetch(respostaFalsa(429, { erro: 'Muitas tentativas de login. Tente novamente em 15 minuto(s).' }));
  await assert.rejects(api('/auth/login', { metodo: 'POST', corpo: {} }),
    (e) => e.status === 429 && /Muitas tentativas/.test(e.message));
});

// ----------------------------------------------------------------- mensagemDeErro
test('mensagemDeErro: junta a mensagem com os detalhes de validacao', () => {
  const e = new ErroApi(400, 'Dados inválidos', ['titulo deve ter de 5 a 100 caracteres', 'bairro invalido']);
  assert.strictEqual(mensagemDeErro(e),
    'Dados inválidos: titulo deve ter de 5 a 100 caracteres; bairro invalido');
  assert.strictEqual(mensagemDeErro(new ErroApi(409, 'E-mail já cadastrado')), 'E-mail já cadastrado');
  assert.strictEqual(mensagemDeErro(new Error('qualquer')), 'qualquer');
});
