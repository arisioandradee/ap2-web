// Testes de integracao: sobem o app de verdade (banco em memoria) e usam fetch.
// Rodar: npm test
process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex'); // descartavel, gerado a cada execucao

const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const app = require('../app');
const popular = require('../seed');
const db = require('../dados/conexao'); // mesmo banco em memoria usado pelo app
const ocorrenciasDados = require('../dados/ocorrenciasDados');
const limitarLogin = require('../middlewares/limitarLogin');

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

// ----------------------------------------------------------------- limite de tentativas de login
const tentarLogin = (email, senha) =>
  fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha }),
  });

test('login: 5 falhas no mesmo e-mail bloqueiam (429 + Retry-After), mesmo com a senha certa', async () => {
  limitarLogin.reiniciar();
  await chamar('POST', '/auth/cadastro', { corpo: { nome: 'Bloqueada', email: 'bloqueio@bairro.test', senha: 'Senha1234' } });
  for (let i = 0; i < 5; i++) assert.strictEqual((await tentarLogin('bloqueio@bairro.test', 'errada123')).status, 401);

  const bloqueado = await tentarLogin('bloqueio@bairro.test', 'Senha1234'); // senha CERTA, mas ja bloqueado
  assert.strictEqual(bloqueado.status, 429);
  assert.ok(Number(bloqueado.headers.get('retry-after')) > 0);
  assert.match((await bloqueado.json()).erro, /Muitas tentativas/);

  // outro e-mail nao e afetado
  assert.strictEqual((await tentarLogin('maria@bairro.test', 'Senha123')).status, 200);
  limitarLogin.reiniciar();
});

test('login: e-mail inexistente tambem bloqueia (nao revela quem tem conta)', async () => {
  limitarLogin.reiniciar();
  for (let i = 0; i < 5; i++) assert.strictEqual((await tentarLogin('fantasma@bairro.test', 'qualquer123')).status, 401);
  assert.strictEqual((await tentarLogin('fantasma@bairro.test', 'qualquer123')).status, 429);
  limitarLogin.reiniciar();
});

test('login: acertar a senha zera o contador de falhas do e-mail', async () => {
  limitarLogin.reiniciar();
  for (let i = 0; i < 4; i++) assert.strictEqual((await tentarLogin('joao@bairro.test', 'errada123')).status, 401);
  assert.strictEqual((await tentarLogin('joao@bairro.test', 'Senha123')).status, 200); // zera
  for (let i = 0; i < 4; i++) assert.strictEqual((await tentarLogin('joao@bairro.test', 'errada123')).status, 401);
  assert.strictEqual((await tentarLogin('joao@bairro.test', 'Senha123')).status, 200); // ainda nao bloqueou
  limitarLogin.reiniciar();
});

test('login: 20 falhas do mesmo IP (e-mails diferentes) bloqueiam o IP (429)', async () => {
  limitarLogin.reiniciar();
  for (let i = 0; i < limitarLogin.MAX_POR_IP; i++)
    assert.strictEqual((await tentarLogin(`alvo${i}@bairro.test`, 'errada123')).status, 401);
  assert.strictEqual((await tentarLogin('outro@bairro.test', 'errada123')).status, 429);
  limitarLogin.reiniciar();
});

// ----------------------------------------------------------------- gestao de agentes
const novoAgente = { nome: 'Agente Novo', email: 'novo.agente@prefeitura.test', senha: 'Senha1234' };

test('agentes: so agente acessa (401 sem token, 403 para morador)', async () => {
  assert.strictEqual((await chamar('GET', '/agentes')).status, 401);
  const maria = await logar('maria@bairro.test');
  assert.strictEqual((await chamar('GET', '/agentes', { token: maria })).status, 403);
  assert.strictEqual((await chamar('POST', '/agentes', { token: maria, corpo: novoAgente })).status, 403);
});

test('agentes: agente cria outro agente (201) que ja consegue entrar e usar rotas de agente', async () => {
  const agente = await logar('agente@prefeitura.test');
  const r = await chamar('POST', '/agentes', {
    token: agente, corpo: { ...novoAgente, papel: 'morador' }, // o papel do corpo e ignorado
  });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.corpo.papel, 'agente');
  assert.strictEqual(r.corpo.senha_hash, undefined);

  const entrou = await chamar('POST', '/auth/login', { corpo: { email: novoAgente.email, senha: novoAgente.senha } });
  assert.strictEqual(entrou.status, 200);
  assert.strictEqual(entrou.corpo.usuario.papel, 'agente');
  assert.strictEqual((await chamar('GET', '/relatorios/por-bairro', { token: entrou.corpo.token })).status, 200);
  // senha guardada como hash bcrypt
  assert.match(db.prepare('SELECT senha_hash FROM usuarios WHERE email = ?').get(novoAgente.email).senha_hash, /^\$2b\$/);
});

test('agentes: e-mail repetido -> 409; dados invalidos -> 400', async () => {
  const agente = await logar('agente@prefeitura.test');
  assert.strictEqual((await chamar('POST', '/agentes', { token: agente, corpo: novoAgente })).status, 409);
  assert.strictEqual((await chamar('POST', '/agentes', { token: agente, corpo: { ...novoAgente, email: 'x@y.test' , senha: '123' } })).status, 400);
  assert.strictEqual((await chamar('POST', '/agentes', { token: agente, corpo: {} })).status, 400);
  // e-mail de um morador tambem nao pode ser reutilizado
  assert.strictEqual((await chamar('POST', '/agentes', { token: agente, corpo: { ...novoAgente, email: 'maria@bairro.test' } })).status, 409);
});

test('agentes: a lista traz so agentes e nunca o hash da senha', async () => {
  const r = await chamar('GET', '/agentes', { token: await logar('agente@prefeitura.test') });
  assert.strictEqual(r.status, 200);
  const emails = r.corpo.map((a) => a.email);
  assert.ok(emails.includes('agente@prefeitura.test') && emails.includes(novoAgente.email));
  assert.ok(!emails.includes('maria@bairro.test')); // morador nao aparece
  assert.ok(r.corpo.every((a) => a.senha_hash === undefined && a.id && a.nome));
});

// ----------------------------------------------------------------- exemplos prontos
test('categorias: lista para qualquer usuario logado', async () => {
  const r = await chamar('GET', '/categorias', { token: await logar('maria@bairro.test') });
  assert.strictEqual(r.status, 200);
  assert.ok(r.corpo.length >= 5);
});

test('ocorrencias: morador so ve as proprias; agente ve todas', async () => {
  const maria = await chamar('GET', '/ocorrencias?limite=50', { token: await logar('maria@bairro.test') });
  assert.ok(maria.corpo.itens.length > 0);
  assert.ok(maria.corpo.itens.every((o) => o.autor_nome === 'Maria Moradora'));
  const agente = await chamar('GET', '/ocorrencias?limite=50', { token: await logar('agente@prefeitura.test') });
  assert.ok(agente.corpo.total > maria.corpo.total);
});

// ----------------------------------------------------------------- paginacao
test('paginacao: padrao de 10 por pagina, com total e totalPaginas', async () => {
  const agente = await logar('agente@prefeitura.test');
  const r = await chamar('GET', '/ocorrencias', { token: agente });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(Object.keys(r.corpo).sort(), ['itens', 'limite', 'pagina', 'total', 'totalPaginas']);
  assert.strictEqual(r.corpo.pagina, 1);
  assert.strictEqual(r.corpo.limite, 10);
  assert.strictEqual(r.corpo.total, 5); // seed: 5 ocorrencias
  assert.strictEqual(r.corpo.totalPaginas, 1);
});

test('paginacao: paginas nao repetem nem perdem registros e respeitam a ordem', async () => {
  const agente = await logar('agente@prefeitura.test');
  const todas = (await chamar('GET', '/ocorrencias?limite=50', { token: agente })).corpo.itens;
  const p1 = (await chamar('GET', '/ocorrencias?limite=2&pagina=1', { token: agente })).corpo;
  const p2 = (await chamar('GET', '/ocorrencias?limite=2&pagina=2', { token: agente })).corpo;
  const p3 = (await chamar('GET', '/ocorrencias?limite=2&pagina=3', { token: agente })).corpo;
  assert.strictEqual(p1.totalPaginas, Math.ceil(todas.length / 2));
  assert.deepStrictEqual(
    [...p1.itens, ...p2.itens, ...p3.itens].map((o) => o.id),
    todas.map((o) => o.id) // mesma ordem da lista inteira, sem repetir
  );
  // pagina alem do fim: lista vazia, mas o total continua correto
  const alem = (await chamar('GET', '/ocorrencias?limite=2&pagina=99', { token: agente })).corpo;
  assert.deepStrictEqual(alem.itens, []);
  assert.strictEqual(alem.total, todas.length);
});

test('paginacao: o total respeita os filtros e o escopo do morador', async () => {
  const agente = await logar('agente@prefeitura.test');
  const filtrado = (await chamar('GET', '/ocorrencias?status=rejeitada&limite=1', { token: agente })).corpo;
  assert.ok(filtrado.total >= 1);
  assert.ok(filtrado.itens.every((o) => o.status === 'rejeitada'));
  const maria = (await chamar('GET', '/ocorrencias?limite=1', { token: await logar('maria@bairro.test') })).corpo;
  assert.ok(maria.total > 1 && maria.itens.length === 1);
  assert.ok(maria.itens.every((o) => o.autor_nome === 'Maria Moradora')); // nunca vaza as de outros
});

// ----------------------------------------------------------------- resumo e serie (graficos)
// Seed: 1 aberta, 2 em_analise, 3 aberta, 4 resolvida (4 dias), 5 rejeitada. Maria (2): ocorrencias 1, 2 e 5.
test('resumo: o agente ve os numeros de todos, com todos os status', async () => {
  const r = await chamar('GET', '/ocorrencias/resumo', { token: await logar('agente@prefeitura.test') });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.corpo.porStatus, { aberta: 2, em_analise: 1, resolvida: 1, rejeitada: 1 });
  assert.strictEqual(r.corpo.total, 5);
  assert.strictEqual(r.corpo.tempoMedioDias, 4);
  assert.strictEqual(r.corpo.emAtraso, 0);
  const porCategoria = Object.fromEntries(r.corpo.porCategoria.map((c) => [c.categoria, c.total]));
  assert.strictEqual(porCategoria['Buraco na via'], 1);
  assert.strictEqual(r.corpo.porCategoria.reduce((s, c) => s + c.total, 0), 5); // LEFT JOIN: soma bate com o total
});

test('resumo: o morador ve so os numeros dele (escopo vem do token)', async () => {
  const maria = (await chamar('GET', '/ocorrencias/resumo', { token: await logar('maria@bairro.test') })).corpo;
  assert.deepStrictEqual(maria.porStatus, { aberta: 1, em_analise: 1, resolvida: 0, rejeitada: 1 });
  assert.strictEqual(maria.total, 3);
  assert.strictEqual(maria.tempoMedioDias, null); // nenhuma resolvida: nao inventa media
  const joao = (await chamar('GET', '/ocorrencias/resumo', { token: await logar('joao@bairro.test') })).corpo;
  assert.strictEqual(joao.total, 2);
  assert.strictEqual(joao.tempoMedioDias, 4);
  assert.ok(joao.porCategoria.every((c) => c.total <= 1)); // so as categorias das dele
});

test('resumo e serie: exigem login (401)', async () => {
  assert.strictEqual((await chamar('GET', '/ocorrencias/resumo')).status, 401);
  assert.strictEqual((await chamar('GET', '/ocorrencias/serie')).status, 401);
});

test('serie: um item por dia (padrao 30), dias sem movimento zerados, soma bate com o resumo', async () => {
  const agente = await logar('agente@prefeitura.test');
  const r = await chamar('GET', '/ocorrencias/serie', { token: agente });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.corpo.length, 30);
  const hoje = new Date().toISOString().slice(0, 10);
  assert.strictEqual(r.corpo.at(-1).dia, hoje);                         // termina hoje
  assert.deepStrictEqual(r.corpo.map((d) => d.dia), [...r.corpo.map((d) => d.dia)].sort()); // em ordem
  assert.strictEqual(r.corpo.reduce((s, d) => s + d.criadas, 0), 5);    // as 5 do seed foram criadas nos ultimos 30 dias
  assert.strictEqual(r.corpo.reduce((s, d) => s + d.resolvidas, 0), 1); // so a 4 foi resolvida
  assert.ok(r.corpo.some((d) => d.criadas === 0 && d.resolvidas === 0)); // ha dias vazios
});

test('serie: parametro dias e o escopo do morador', async () => {
  const agente = await logar('agente@prefeitura.test');
  assert.strictEqual((await chamar('GET', '/ocorrencias/serie?dias=7', { token: agente })).corpo.length, 7);
  assert.strictEqual((await chamar('GET', '/ocorrencias/serie?dias=90', { token: agente })).corpo.length, 90);
  for (const d of ['6', '91', 'abc', '-1', '7.5'])
    assert.strictEqual((await chamar('GET', `/ocorrencias/serie?dias=${d}`, { token: agente })).status, 400, d);
  const maria = (await chamar('GET', '/ocorrencias/serie', { token: await logar('maria@bairro.test') })).corpo;
  assert.strictEqual(maria.reduce((s, d) => s + d.criadas, 0), 3);      // so as 3 dela
  assert.strictEqual(maria.reduce((s, d) => s + d.resolvidas, 0), 0);
});

test('paginacao: pagina/limite invalidos e bairro repetido -> 400 (nunca 500)', async () => {
  const token = await logar('agente@prefeitura.test');
  for (const consulta of ['pagina=0', 'pagina=-1', 'pagina=abc', 'limite=0', 'limite=51', 'limite=1.5', 'pagina=1&pagina=2', 'bairro=a&bairro=b'])
    assert.strictEqual((await chamar('GET', `/ocorrencias?${consulta}`, { token })).status, 400, consulta);
  assert.strictEqual((await chamar('GET', '/ocorrencias?limite=50&pagina=1', { token })).status, 200);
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

// ----------------------------------------------------------------- PATCH /ocorrencias/:id/status
// Ocorrencias do seed: 1 aberta, 2 em_analise, 3 aberta, 4 resolvida, 5 rejeitada.
const mudar = (token, id, corpo) => chamar('PATCH', `/ocorrencias/${id}/status`, { token, corpo });

test('REGRA: status so avanca; resolvida nao reabre -> 409', async () => {
  const agente = await logar('agente@prefeitura.test');
  const analise = await mudar(agente, 1, { status: 'em_analise' }); // comentario opcional aqui
  assert.strictEqual(analise.status, 200);
  assert.strictEqual(analise.corpo.status, 'em_analise');
  assert.strictEqual((await mudar(agente, 1, { status: 'aberta' })).status, 409); // nao volta
  assert.strictEqual((await mudar(agente, 1, { status: 'em_analise' })).status, 409); // mesmo status
  const resolvida = await mudar(agente, 1, { status: 'resolvida', comentario: 'Buraco tapado pela equipe.' });
  assert.strictEqual(resolvida.status, 200);
  assert.ok(resolvida.corpo.resolvido_em);
  // resolvida e final: nenhuma outra transicao
  assert.strictEqual((await mudar(agente, 1, { status: 'em_analise' })).status, 409);
  assert.strictEqual((await mudar(agente, 1, { status: 'rejeitada', comentario: 'Tentando reabrir.' })).status, 409);
  // seed: 4 ja resolvida e 5 ja rejeitada continuam finais
  assert.strictEqual((await mudar(agente, 4, { status: 'em_analise' })).status, 409);
  assert.strictEqual((await mudar(agente, 5, { status: 'em_analise' })).status, 409);
});

test('REGRA: resolver ou rejeitar sem justificativa -> 400', async () => {
  const agente = await logar('agente@prefeitura.test');
  assert.strictEqual((await mudar(agente, 3, { status: 'rejeitada' })).status, 400);
  assert.strictEqual((await mudar(agente, 3, { status: 'rejeitada', comentario: '   ' })).status, 400);
  assert.strictEqual((await mudar(agente, 3, { status: 'resolvida', comentario: 'ok' })).status, 400);
  // nada mudou: continua aberta
  const lista = await chamar('GET', '/ocorrencias?status=aberta&limite=50', { token: agente });
  assert.ok(lista.corpo.itens.some((o) => o.id === 3));
  // com justificativa, rejeitar direto da aberta e permitido
  const r = await mudar(agente, 3, { status: 'rejeitada', comentario: 'Fora da competência municipal.' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.corpo.status, 'rejeitada');
});

test('PATCH status: status invalido -> 400; ocorrencia inexistente -> 404; morador -> 403', async () => {
  const agente = await logar('agente@prefeitura.test');
  assert.strictEqual((await mudar(agente, 2, { status: 'qualquer' })).status, 400);
  assert.strictEqual((await mudar(agente, 2, {})).status, 400);
  assert.strictEqual((await mudar(agente, 9999, { status: 'em_analise' })).status, 404);
  assert.strictEqual((await mudar(await logar('maria@bairro.test'), 2, { status: 'resolvida', comentario: 'Tentando.' })).status, 403);
});

test('mudanca de status grava historico (quem, de, para, comentario) e preenche resolvido_em', async () => {
  const hist = db.prepare('SELECT * FROM atualizacoes WHERE ocorrencia_id = 1 ORDER BY id').all();
  assert.strictEqual(hist.length, 2);
  assert.deepStrictEqual(
    hist.map((h) => [h.status_anterior, h.status_novo]),
    [['aberta', 'em_analise'], ['em_analise', 'resolvida']]
  );
  assert.ok(hist.every((h) => h.agente_id === 1)); // agente do token
  assert.strictEqual(hist[1].comentario, 'Buraco tapado pela equipe.');
  assert.ok(db.prepare('SELECT resolvido_em FROM ocorrencias WHERE id = 1').get().resolvido_em);
  // a rejeicao invalida (sem justificativa) nao deixou nenhum rastro
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS n FROM atualizacoes WHERE ocorrencia_id = 3').get().n, 1);
});

test('transacao: se o status mudou no meio do caminho, nada e gravado (nem historico)', () => {
  const antes = db.prepare('SELECT COUNT(*) AS n FROM atualizacoes').get().n;
  const gravou = ocorrenciasDados.mudarStatusComHistorico({
    id: 2, agenteId: 1, statusAnterior: 'aberta', // a 2 esta em_analise: a checagem "AND status = ?" falha
    statusNovo: 'resolvida', comentario: 'não deveria gravar', finalizada: true,
  });
  assert.strictEqual(gravou, false);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS n FROM atualizacoes').get().n, antes);
  assert.strictEqual(db.prepare('SELECT status FROM ocorrencias WHERE id = 2').get().status, 'em_analise');
});

// ----------------------------------------------------------------- GET /ocorrencias/:id e /historico
// Seed: Maria (id 2) e dona das ocorrencias 1, 2 e 5; Joao (id 3) das 3 e 4.
test('GET /ocorrencias/:id: dono 200, outro morador 403, agente 200, inexistente 404', async () => {
  const maria = await logar('maria@bairro.test');
  const joao = await logar('joao@bairro.test');
  const agente = await logar('agente@prefeitura.test');
  const dela = await chamar('GET', '/ocorrencias/1', { token: maria });
  assert.strictEqual(dela.status, 200);
  assert.strictEqual(dela.corpo.autor_nome, 'Maria Moradora');
  assert.strictEqual((await chamar('GET', '/ocorrencias/1', { token: joao })).status, 403);
  assert.strictEqual((await chamar('GET', '/ocorrencias/1', { token: agente })).status, 200);
  assert.strictEqual((await chamar('GET', '/ocorrencias/9999', { token: maria })).status, 404);
  assert.strictEqual((await chamar('GET', '/ocorrencias/abc', { token: maria })).status, 400);
});

test('GET /ocorrencias/:id/historico: ordenado, com o agente; so o dono ou o agente veem', async () => {
  const joao = await logar('joao@bairro.test');
  const r = await chamar('GET', '/ocorrencias/4/historico', { token: joao }); // seed: 2 mudancas
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(
    r.corpo.map((h) => [h.status_anterior, h.status_novo]),
    [['aberta', 'em_analise'], ['em_analise', 'resolvida']]
  );
  assert.strictEqual(r.corpo[1].agente_nome, 'Carla Agente');
  assert.strictEqual((await chamar('GET', '/ocorrencias/4/historico', { token: await logar('maria@bairro.test') })).status, 403);
  assert.strictEqual((await chamar('GET', '/ocorrencias/4/historico', { token: await logar('agente@prefeitura.test') })).status, 200);
  assert.strictEqual((await chamar('GET', '/ocorrencias/9999/historico', { token: joao })).status, 404);
});

// ----------------------------------------------------------------- PUT e DELETE /ocorrencias/:id
async function criarOcorrencia(token, extra = {}) {
  const r = await chamar('POST', '/ocorrencias', { token, corpo: { ...nova, ...extra } });
  assert.strictEqual(r.status, 201);
  return r.corpo;
}

test('PUT /ocorrencias/:id: so o autor, so se aberta; valida e confere duplicata', async () => {
  const maria = await logar('maria@bairro.test');
  const joao = await logar('joao@bairro.test');
  const a = await criarOcorrencia(maria, { endereco: 'Rua Edição, 1' });
  const b = await criarOcorrencia(maria, { endereco: 'Rua Edição, 2' });

  const ok = await chamar('PUT', `/ocorrencias/${a.id}`, {
    token: maria, corpo: { ...nova, titulo: 'Título corrigido pela autora', bairro: 'Vila Nova', endereco: 'Rua Edição, 1' },
  });
  assert.strictEqual(ok.status, 200); // editar sem mudar o endereco nao conta como duplicata de si mesma
  assert.strictEqual(ok.corpo.titulo, 'Título corrigido pela autora');
  assert.strictEqual(ok.corpo.bairro, 'Vila Nova');
  assert.strictEqual(ok.corpo.status, 'aberta');
  assert.strictEqual(ok.corpo.autor_nome, 'Maria Moradora');

  assert.strictEqual((await chamar('PUT', `/ocorrencias/${a.id}`, { token: joao, corpo: nova })).status, 403);
  assert.strictEqual((await chamar('PUT', '/ocorrencias/9999', { token: maria, corpo: nova })).status, 404);
  assert.strictEqual((await chamar('PUT', `/ocorrencias/${a.id}`, { token: maria, corpo: { ...nova, titulo: 'abc' } })).status, 400);
  // a 2 (seed) esta em analise: nao pode mais ser alterada
  assert.strictEqual((await chamar('PUT', '/ocorrencias/2', { token: maria, corpo: nova })).status, 409);
  // mover a "b" para o endereco da "a" (mesma categoria) cria duplicata ativa
  const dup = await chamar('PUT', `/ocorrencias/${b.id}`, { token: maria, corpo: { ...nova, endereco: 'Rua Edição, 1' } });
  assert.strictEqual(dup.status, 409);
  // agente nao edita (rota de morador)
  assert.strictEqual(
    (await chamar('PUT', `/ocorrencias/${a.id}`, { token: await logar('agente@prefeitura.test'), corpo: nova })).status, 403);
});

test('DELETE /ocorrencias/:id: so o autor, so se aberta (204 / 403 / 404 / 409)', async () => {
  const maria = await logar('maria@bairro.test');
  const joao = await logar('joao@bairro.test');
  const o = await criarOcorrencia(maria, { endereco: 'Rua Remoção, 9' });

  assert.strictEqual((await chamar('DELETE', `/ocorrencias/${o.id}`, { token: joao })).status, 403);
  assert.strictEqual((await chamar('DELETE', '/ocorrencias/2', { token: maria })).status, 409); // em analise
  assert.strictEqual((await chamar('DELETE', '/ocorrencias/9999', { token: maria })).status, 404);
  assert.strictEqual((await chamar('DELETE', `/ocorrencias/${o.id}`, { token: await logar('agente@prefeitura.test') })).status, 403);
  assert.strictEqual((await chamar('DELETE', `/ocorrencias/${o.id}`, { token: maria })).status, 204);
  assert.strictEqual((await chamar('GET', `/ocorrencias/${o.id}`, { token: maria })).status, 404);
  // removida a ocorrencia, o endereco volta a ficar livre
  assert.strictEqual((await chamar('POST', '/ocorrencias', { token: maria, corpo: { ...nova, endereco: 'Rua Remoção, 9' } })).status, 201);
});

// ----------------------------------------------------------------- CRUD de categorias (agente)
test('categorias: morador nao cria, edita nem remove (403)', async () => {
  const maria = await logar('maria@bairro.test');
  assert.strictEqual((await chamar('POST', '/categorias', { token: maria, corpo: { nome: 'Praça', prazoDias: 10 } })).status, 403);
  assert.strictEqual((await chamar('PUT', '/categorias/1', { token: maria, corpo: { nome: 'Praça', prazoDias: 10 } })).status, 403);
  assert.strictEqual((await chamar('DELETE', '/categorias/1', { token: maria })).status, 403);
});

test('categorias: CRUD do agente (201, 200, 400, 404, 409, 204)', async () => {
  const agente = await logar('agente@prefeitura.test');
  const criada = await chamar('POST', '/categorias', { token: agente, corpo: { nome: 'Calçada quebrada', prazoDias: 10 } });
  assert.strictEqual(criada.status, 201);
  const id = criada.corpo.id;
  assert.strictEqual((await chamar('GET', `/categorias/${id}`, { token: agente })).corpo.prazo_dias, 10);

  const editada = await chamar('PUT', `/categorias/${id}`, { token: agente, corpo: { nome: 'Calçada danificada', prazoDias: 12 } });
  assert.strictEqual(editada.status, 200);
  assert.strictEqual(editada.corpo.nome, 'Calçada danificada');

  assert.strictEqual((await chamar('POST', '/categorias', { token: agente, corpo: { nome: 'X', prazoDias: 0 } })).status, 400);
  assert.strictEqual((await chamar('POST', '/categorias', { token: agente, corpo: { nome: 'Coleta de lixo', prazoDias: 3 } })).status, 409); // nome unico
  assert.strictEqual((await chamar('PUT', '/categorias/9999', { token: agente, corpo: { nome: 'Qualquer', prazoDias: 3 } })).status, 404);
  assert.strictEqual((await chamar('DELETE', `/categorias/${id}`, { token: agente })).status, 204);
  assert.strictEqual((await chamar('GET', `/categorias/${id}`, { token: agente })).status, 404);
});

test('REGRA: categoria com ocorrencias nao pode ser removida -> 409', async () => {
  const agente = await logar('agente@prefeitura.test');
  assert.strictEqual((await chamar('DELETE', '/categorias/1', { token: agente })).status, 409);
});

// ----------------------------------------------------------------- relatorios (agregacao)
test('relatorios: so o agente acessa (401 sem token, 403 para morador)', async () => {
  assert.strictEqual((await chamar('GET', '/relatorios/por-bairro')).status, 401);
  const maria = await logar('maria@bairro.test');
  assert.strictEqual((await chamar('GET', '/relatorios/por-bairro', { token: maria })).status, 403);
  assert.strictEqual((await chamar('GET', '/relatorios/tempo-medio', { token: maria })).status, 403);
});

test('relatorio por bairro: GROUP BY, soma bate com o total e vem ordenado', async () => {
  const agente = await logar('agente@prefeitura.test');
  const r = await chamar('GET', '/relatorios/por-bairro', { token: agente });
  assert.strictEqual(r.status, 200);
  const todas = await chamar('GET', '/ocorrencias?limite=1', { token: agente });
  assert.strictEqual(r.corpo.reduce((s, l) => s + l.total, 0), todas.corpo.total);
  for (const l of r.corpo)
    assert.strictEqual(l.abertas + l.em_analise + l.resolvidas + l.rejeitadas, l.total);
  const totais = r.corpo.map((l) => l.total);
  assert.deepStrictEqual(totais, [...totais].sort((a, b) => b - a));
  assert.ok(r.corpo.some((l) => l.bairro === 'Jardim América' && l.resolvidas >= 1));
});

test('relatorio de tempo medio: LEFT JOIN, media em dias, fora do prazo e em atraso', async () => {
  const agente = await logar('agente@prefeitura.test');
  // seed: Esgoto (4) tem 1 resolvida em 4 dias (prazo 5); Poda (5) so tem 1 rejeitada
  const antes = (await chamar('GET', '/relatorios/tempo-medio', { token: agente })).corpo;
  const esgoto = antes.find((l) => l.categoria === 'Vazamento de esgoto');
  assert.strictEqual(esgoto.resolvidas, 1);
  assert.strictEqual(esgoto.tempo_medio_dias, 4);
  assert.strictEqual(esgoto.resolvidas_fora_do_prazo, 0);
  const poda = antes.find((l) => l.categoria === 'Poda de árvore');
  assert.strictEqual(poda.resolvidas, 0); // LEFT JOIN: a categoria continua na lista
  assert.strictEqual(poda.tempo_medio_dias, null);

  // Poda (prazo 20 dias): uma resolvida em 25 dias (estourou) e uma ainda aberta ha 30 dias (em atraso)
  db.prepare(`INSERT INTO ocorrencias (autor_id, categoria_id, titulo, descricao, bairro, endereco, status, criado_em, resolvido_em)
              VALUES (2, 5, 'Poda atrasada 1', 'Galho caindo na calçada.', 'Centro', 'rua poda, 1', 'resolvida',
                      datetime('now', '-30 days'), datetime('now', '-5 days'))`).run();
  db.prepare(`INSERT INTO ocorrencias (autor_id, categoria_id, titulo, descricao, bairro, endereco, status, criado_em)
              VALUES (2, 5, 'Poda atrasada 2', 'Árvore sobre o poste.', 'Centro', 'rua poda, 2', 'aberta',
                      datetime('now', '-30 days'))`).run();
  const depois = (await chamar('GET', '/relatorios/tempo-medio', { token: agente })).corpo;
  const p = depois.find((l) => l.categoria === 'Poda de árvore');
  assert.strictEqual(p.resolvidas, 1);
  assert.strictEqual(p.tempo_medio_dias, 25);
  assert.strictEqual(p.resolvidas_fora_do_prazo, 1);
  assert.strictEqual(p.em_atraso, 1);
});
