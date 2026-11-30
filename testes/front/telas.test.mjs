// Carrega o front inteiro (index.html + app.js) num navegador simulado e percorre as telas dos dois
// papeis com uma API falsa. Pega o que os testes de cada modulo nao pegam: ligacao entre eles.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { prepararDom, respostaFalsa, aguardar } from './ambiente.mjs';

const html = readFileSync(new URL('../../publico/index.html', import.meta.url), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, '');
const dom = prepararDom(html);
const { window } = dom;
const { document } = window;

// o que o jsdom nao tem
window.matchMedia = () => ({ matches: false });
window.scrollTo = () => {};
window.HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
window.HTMLDialogElement.prototype.close = function close() { this.open = false; };
window.Element.prototype.scrollIntoView = () => {};
globalThis.FormData = window.FormData;
globalThis.URLSearchParams = window.URLSearchParams;
globalThis.confirm = () => true;

const ocorrencia = {
  id: 1, categoria_id: 1, categoria_nome: 'Buraco na via', titulo: 'Buraco grande na rua', status: 'aberta',
  bairro: 'Centro', endereco: 'Rua A, 10', descricao: 'Um buraco bem grande.', autor_nome: 'Maria',
  criado_em: '2026-11-20 12:00:00', resolvido_em: null, prazo_dias: 15,
};
const usuarios = {
  morador: { id: 2, nome: 'Maria Moradora', email: 'maria@bairro.test', papel: 'morador' },
  agente: { id: 1, nome: 'Carla Agente', email: 'agente@prefeitura.test', papel: 'agente' },
};
const chamadas = [];
let papelDoLogin = 'morador';
const respostas = [
  [/^\/auth\/login$/, () => ({ token: 't', usuario: usuarios[papelDoLogin] })],
  [/^\/ocorrencias\/resumo$/, () => ({
    total: 1, porStatus: { aberta: 1, em_analise: 0, resolvida: 0, rejeitada: 0 }, emAtraso: 0,
    tempoMedioDias: null, porCategoria: [{ categoria: 'Buraco na via', total: 1 }],
  })],
  [/^\/ocorrencias\/serie/, () => [{ dia: '2026-11-20', criadas: 1, resolvidas: 0 }]],
  [/^\/ocorrencias\/1\/historico$/, () => []],
  [/^\/ocorrencias\/1$/, () => ocorrencia],
  [/^\/ocorrencias\?/, () => ({ itens: [ocorrencia], total: 1, pagina: 1, limite: 5, totalPaginas: 1 })],
  [/^\/ocorrencias$/, () => ocorrencia],
  [/^\/categorias$/, () => [{ id: 1, nome: 'Buraco na via', prazo_dias: 15 }]],
  [/^\/relatorios\/por-bairro$/, () => [
    { bairro: 'Centro', total: 1, abertas: 1, em_analise: 0, resolvidas: 0, rejeitadas: 0 }]],
  [/^\/relatorios\/tempo-medio$/, () => [
    { categoria: 'Buraco na via', prazo_dias: 15, resolvidas: 0, tempo_medio_dias: null, resolvidas_fora_do_prazo: 0, em_atraso: 0 }]],
  [/^\/agentes$/, () => [{ ...usuarios.agente, criado_em: '2026-11-20 12:00:00' }]],
];
globalThis.fetch = async (url, opcoes = {}) => {
  const caminho = String(url);
  chamadas.push(`${opcoes.method || 'GET'} ${caminho}`);
  const achada = respostas.find(([padrao]) => padrao.test(caminho));
  return achada ? respostaFalsa(200, achada[1]()) : respostaFalsa(404, { erro: `sem resposta falsa: ${caminho}` });
};

const erros = [];
window.addEventListener('error', (ev) => erros.push(ev.message));
process.on('unhandledRejection', (e) => erros.push(String(e)));

await import('../../publico/js/app.js');

const $ = (id) => document.getElementById(id);
const clicar = async (seletor) => {
  const alvo = document.querySelector(seletor);
  assert.ok(alvo, `nao achei ${seletor}`);
  alvo.click();
  await aguardar(20);
};
const botaoComTexto = (raiz, texto) =>
  [...raiz.querySelectorAll('button')].find((b) => b.textContent.trim() === texto);
const enviar = async (id, campos) => {
  const form = $(id);
  for (const [nome, valor] of Object.entries(campos)) form.elements[nome].value = valor;
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await aguardar(30);
};
const entrar = (papel) => {
  papelDoLogin = papel;
  return enviar('form-login', { email: usuarios[papel].email, senha: 'Senha123' });
};

test('sem sessao: mostra a tela de entrada e alterna para criar conta', async () => {
  assert.strictEqual($('tela-auth').hidden, false);
  assert.strictEqual(document.title, 'Zela | Entrar');
  await clicar('#ir-cadastro');
  assert.strictEqual(document.title, 'Zela | Criar conta');
  await clicar('#ir-login');
});

test('morador: entra na visao geral, com nome e e-mail no menu e os graficos desenhados', async () => {
  await entrar('morador');
  assert.strictEqual($('tela-app').hidden, false);
  assert.strictEqual(document.title, 'Zela | Visão geral');
  assert.strictEqual($('usuario-nome').textContent, 'Maria Moradora');
  assert.strictEqual($('usuario-email').textContent, 'maria@bairro.test');
  assert.strictEqual($('btn-geral-nova').hidden, false);
  assert.ok($('geral-conteudo').querySelector('svg.rosca'));
});

test('morador: o card de nova ocorrencia abre, registra, avisa na lista e fecha', async () => {
  await clicar('#btn-geral-nova');
  assert.strictEqual($('modal-ocorrencia').open, true);
  await enviar('form-ocorrencia', {
    categoriaId: '1', titulo: 'Poste apagado', bairro: 'Centro', endereco: 'Rua B, 20', descricao: 'Poste sem luz ha dias.',
  });
  assert.strictEqual($('modal-ocorrencia').open, false);
  assert.strictEqual(document.title, 'Zela | Ocorrências');
  assert.strictEqual($('msg-lista').textContent, 'Ocorrência registrada com sucesso.');
  assert.ok(chamadas.includes('POST /ocorrencias'));
});

test('morador: editar abre o card preenchido; fechar limpa; o titulo abre o detalhe e volta', async () => {
  botaoComTexto($('lista-ocorrencias'), 'Editar').click();
  await aguardar(30);
  assert.strictEqual($('titulo-form').textContent, 'Editar ocorrência');
  assert.strictEqual($('form-ocorrencia').elements.titulo.value, 'Buraco grande na rua');
  await clicar('#btn-fechar-modal');
  await clicar('#btn-nova-rapida');
  assert.strictEqual($('titulo-form').textContent, 'Nova ocorrência');
  assert.strictEqual($('form-ocorrencia').elements.titulo.value, '');
  await clicar('#btn-cancelar-ocorrencia');
  await clicar('#lista-ocorrencias .link-titulo');
  assert.strictEqual($('bloco-detalhe').hidden, false);
  await clicar('#btn-voltar');
  assert.strictEqual($('bloco-detalhe').hidden, true);
});

test('morador: remover chama a API e avisa', async () => {
  botaoComTexto($('lista-ocorrencias'), 'Remover').click();
  await aguardar(30);
  assert.ok(chamadas.includes('DELETE /ocorrencias/1'));
  assert.strictEqual($('msg-lista').textContent, 'Ocorrência removida.');
});

test('agente: sai, entra e abre cada secao do menu', async () => {
  await clicar('#usuario-botao');
  assert.strictEqual($('usuario-painel').hidden, false);
  await clicar('#btn-sair');
  assert.strictEqual($('tela-auth').hidden, false);
  await entrar('agente');
  assert.strictEqual($('btn-geral-nova').hidden, true);
  const secoes = {
    ocorrencias: ['Ocorrências', 'lista-ocorrencias'],
    relatorios: ['Relatórios', 'rel-bairros'],
    categorias: ['Categorias', 'lista-categorias'],
    agentes: ['Agentes', 'lista-agentes'],
    geral: ['Visão geral', 'geral-conteudo'],
  };
  for (const [visao, [titulo, id]] of Object.entries(secoes)) {
    await clicar(`#nav-agente [data-visao="${visao}"]`);
    assert.strictEqual(document.title, `Zela | ${titulo}`);
    assert.ok($(id).children.length > 0, `${visao} vazia`);
    assert.strictEqual($(id).querySelector('.estado.erro'), null, `${visao} com erro`);
  }
});

test('agente: nova categoria e novo agente abrem em cartao e avisam na lista', async () => {
  await clicar('#nav-agente [data-visao="categorias"]');
  assert.ok(!$('modal-categoria').open);
  await clicar('#btn-nova-categoria');
  assert.strictEqual($('modal-categoria').open, true);
  await enviar('form-categoria', { nome: 'Calçada quebrada', prazoDias: '10' });
  assert.strictEqual($('modal-categoria').open, false);
  assert.strictEqual($('msg-lista-categorias').textContent, 'Categoria criada.');
  await clicar('#nav-agente [data-visao="agentes"]');
  await clicar('#btn-novo-agente');
  $('form-agente').elements.senha.value = 'Senha123';
  await clicar('#btn-cancelar-agente');
  assert.strictEqual($('modal-agente').open, false);
  assert.strictEqual($('form-agente').elements.senha.value, ''); // a senha digitada nao fica na tela
});

test('agente: abre o painel de status; editar categoria preenche o formulario', async () => {
  await clicar('#nav-agente [data-visao="ocorrencias"]');
  botaoComTexto($('lista-ocorrencias'), 'Iniciar análise').click();
  assert.ok($('lista-ocorrencias').querySelector('.acao-status textarea'));
  await clicar('#nav-agente [data-visao="categorias"]');
  botaoComTexto($('lista-categorias'), 'Editar').click();
  assert.strictEqual($('modal-categoria').open, true);
  assert.strictEqual($('titulo-form-categoria').textContent, 'Editar categoria');
  assert.strictEqual($('form-categoria').elements.nome.value, 'Buraco na via');
  await clicar('#btn-cancelar-categoria');
  assert.strictEqual($('modal-categoria').open, false);
  assert.strictEqual($('titulo-form-categoria').textContent, 'Nova categoria');
});

test('nenhum erro de script durante todo o percurso', () => {
  assert.deepStrictEqual(erros, []);
});
