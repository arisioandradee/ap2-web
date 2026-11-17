// Testes de integracao: sobem o app de verdade (banco em memoria) e usam fetch.
// Rodar: npm test
process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'segredo-so-para-testes';

const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const app = require('../app');
const popular = require('../seed');

let servidor;
let base;

test.before(() => {
  popular();
  return new Promise((ok) => {
    servidor = app.listen(0, () => {
      base = `http://localhost:${servidor.address().port}`;
      ok();
    });
  });
});
test.after(() => servidor.close());

async function chamar(metodo, caminho, { token, corpo } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(base + caminho, {
    method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  return { status: r.status, corpo: texto ? JSON.parse(texto) : null };
}

async function logar(email) {
  const r = await chamar('POST', '/auth/login', { corpo: { email, senha: 'Senha123' } });
  return r.corpo.token;
}

// ---------------------------------------------------------------- autenticacao
test('rota protegida sem token -> 401', async () => {
  assert.strictEqual((await chamar('GET', '/ocorrencias')).status, 401);
});

test('login com senha errada e com e-mail inexistente -> 401 com a MESMA mensagem', async () => {
  const a = await chamar('POST', '/auth/login', { corpo: { email: 'maria@bairro.test', senha: 'errada123' } });
  const b = await chamar('POST', '/auth/login', { corpo: { email: 'nao@existe.test', senha: 'errada123' } });
  assert.strictEqual(a.status, 401);
  assert.strictEqual(b.status, 401);
  assert.strictEqual(a.corpo.erro, b.corpo.erro);
});

test('token adulterado -> 401', async () => {
  const token = await logar('maria@bairro.test');
  const adulterado = token.slice(0, -3) + 'xyz';
  assert.strictEqual((await chamar('GET', '/ocorrencias', { token: adulterado })).status, 401);
});

test('token expirado -> 401', async () => {
  const expirado = jwt.sign({ sub: 2, papel: 'morador' }, process.env.JWT_SECRET, { expiresIn: -10 });
  assert.strictEqual((await chamar('GET', '/ocorrencias', { token: expirado })).status, 401);
});

test('cadastro ignora "papel" enviado pelo cliente (sempre morador)', async () => {
  const r = await chamar('POST', '/auth/cadastro', {
    corpo: { nome: 'Invasor', email: 'invasor@x.test', senha: 'Senha1234', papel: 'agente' },
  });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.corpo.papel, 'morador');
  assert.strictEqual(r.corpo.senha_hash, undefined);
});

test('cadastro com e-mail repetido -> 409; senha fraca -> 400', async () => {
  const dup = await chamar('POST', '/auth/cadastro', {
    corpo: { nome: 'Maria', email: 'maria@bairro.test', senha: 'Senha1234' },
  });
  assert.strictEqual(dup.status, 409);
  const fraca = await chamar('POST', '/auth/cadastro', {
    corpo: { nome: 'Fulano', email: 'f@x.test', senha: '123' },
  });
  assert.strictEqual(fraca.status, 400);
});

// ----------------------------------------------------------------- exemplos prontos
test('categorias: lista para qualquer usuario logado', async () => {
  const r = await chamar('GET', '/categorias', { token: await logar('maria@bairro.test') });
  assert.strictEqual(r.status, 200);
  assert.ok(r.corpo.length >= 5);
});

test('ocorrencias: morador so ve as proprias; agente ve todas', async () => {
  const maria = await chamar('GET', '/ocorrencias', { token: await logar('maria@bairro.test') });
  assert.ok(maria.corpo.length > 0);
  assert.ok(maria.corpo.every((o) => o.autor_nome === 'Maria Moradora'));
  const agente = await chamar('GET', '/ocorrencias', { token: await logar('agente@prefeitura.test') });
  assert.ok(agente.corpo.length > maria.corpo.length);
});

test('ocorrencias: filtro de status invalido -> 400', async () => {
  const r = await chamar('GET', '/ocorrencias?status=qualquer', { token: await logar('maria@bairro.test') });
  assert.strictEqual(r.status, 400);
});

// ----------------------------------------------------------------- papeis (ja protegidos)
test('morador tentando rota de agente -> 403', async () => {
  const token = await logar('maria@bairro.test');
  assert.strictEqual((await chamar('PATCH', '/ocorrencias/1/status', { token, corpo: {} })).status, 403);
  assert.strictEqual((await chamar('GET', '/relatorios/por-bairro', { token })).status, 403);
});

test('agente tentando rota de morador -> 403', async () => {
  const token = await logar('agente@prefeitura.test');
  assert.strictEqual((await chamar('POST', '/ocorrencias', { token, corpo: {} })).status, 403);
});

test('JSON malformado -> 400 e rota inexistente -> 404 (erros centralizados)', async () => {
  const r = await fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{quebrado',
  });
  assert.strictEqual(r.status, 400);
  assert.strictEqual((await chamar('GET', '/nao-existe')).status, 404);
});

// ----------------------------------------------------------------- POST /ocorrencias
const nova = {
  categoriaId: 1,
  titulo: 'Buraco fundo na esquina',
  descricao: 'Buraco com mais de meio metro de profundidade.',
  bairro: 'Centro',
  endereco: 'Rua Nova, 10',
};

test('POST /ocorrencias: cria (201); autorId vem do token e nao do corpo', async () => {
  const token = await logar('joao@bairro.test'); // joao = usuario 3
  const r = await chamar('POST', '/ocorrencias', { token, corpo: { ...nova, autorId: 2, status: 'resolvida' } });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.corpo.autor_nome, 'João Morador');
  assert.strictEqual(r.corpo.status, 'aberta');
  assert.strictEqual(r.corpo.endereco, 'rua nova, 10'); // endereco normalizado
});

test('POST /ocorrencias: campos invalidos e categoria inexistente -> 400', async () => {
  const token = await logar('joao@bairro.test');
  const curto = await chamar('POST', '/ocorrencias', { token, corpo: { ...nova, titulo: 'abc' } });
  assert.strictEqual(curto.status, 400);
  assert.ok(curto.corpo.detalhes.length > 0);
  const semCorpo = await chamar('POST', '/ocorrencias', { token, corpo: { x: 1 } });
  assert.strictEqual(semCorpo.status, 400);
  const semCategoria = await chamar('POST', '/ocorrencias', { token, corpo: { ...nova, categoriaId: 999 } });
  assert.strictEqual(semCategoria.status, 400);
});

test('REGRA: ocorrencia ativa duplicada (mesmo autor, categoria e endereco) -> 409', async () => {
  const token = await logar('maria@bairro.test');
  const corpo = { ...nova, endereco: 'Praça Central, 5' };
  assert.strictEqual((await chamar('POST', '/ocorrencias', { token, corpo })).status, 201);
  // mesmo endereco, mesmo com espacos e maiusculas diferentes -> continua duplicada
  const dup = await chamar('POST', '/ocorrencias', { token, corpo: { ...corpo, endereco: '  PRAÇA   central, 5 ' } });
  assert.strictEqual(dup.status, 409);
  // outra categoria no mesmo endereco, ou outro endereco na mesma categoria -> permitido
  assert.strictEqual(
    (await chamar('POST', '/ocorrencias', { token, corpo: { ...corpo, categoriaId: 2 } })).status, 201);
  assert.strictEqual(
    (await chamar('POST', '/ocorrencias', { token, corpo: { ...corpo, endereco: 'Praça Central, 6' } })).status, 201);
});

test('REGRA: ocorrencia resolvida libera o endereco para uma nova (indice parcial)', async () => {
  // no seed, o Joao tem uma ocorrencia RESOLVIDA (categoria 4, "avenida central, 800")
  const token = await logar('joao@bairro.test');
  const r = await chamar('POST', '/ocorrencias', {
    token, corpo: { ...nova, categoriaId: 4, endereco: 'Avenida Central, 800' },
  });
  assert.strictEqual(r.status, 201);
});

// ----------------------------------------------------------------- pendentes
// Quando uma funcionalidade ficar pronta, troque o test.todo por test() e escreva o teste.
test.todo('REGRA: status so avanca; resolvida nao reabre -> 409');
test.todo('REGRA: rejeitar sem justificativa -> 400');
test.todo('REGRA: so o autor edita/remove, e somente se aberta -> 403 / 409');
test.todo('GET /ocorrencias/:id de outro morador -> 403');
test.todo('mudanca de status grava historico e preenche resolvido_em');
test.todo('relatorios (agregacao): por bairro e tempo medio por categoria');
