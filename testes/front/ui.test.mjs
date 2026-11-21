// Testes do ui.js: criacao segura de elementos e os QUATRO ESTADOS de tela (montarLista).
import test from 'node:test';
import assert from 'node:assert';
import { prepararDom, aguardar } from './ambiente.mjs';

prepararDom();
const { el, mostrar, mensagem, montarLista } = await import('../../publico/js/ui.js');

const novoContainer = () => document.createElement('div');

// ----------------------------------------------------------------- el()
test('el: cria o elemento com classe, atributos, filhos e evento', () => {
  let cliques = 0;
  const botao = el('button', { class: 'perigo', type: 'button', onclick: () => cliques++ }, 'Remover');
  assert.strictEqual(botao.tagName, 'BUTTON');
  assert.strictEqual(botao.className, 'perigo');
  assert.strictEqual(botao.getAttribute('type'), 'button');
  assert.strictEqual(botao.textContent, 'Remover');
  botao.click();
  assert.strictEqual(cliques, 1);
});

test('el: atributo nulo, indefinido ou falso e ignorado (disabled: null nao desabilita)', () => {
  const botao = el('button', { disabled: null, hidden: undefined, 'aria-busy': false }, 'ok');
  assert.strictEqual(botao.disabled, false);
  assert.strictEqual(botao.hasAttribute('disabled'), false);
  assert.strictEqual(botao.hasAttribute('hidden'), false);
  const desligado = el('button', { disabled: '' }, 'x');
  assert.strictEqual(desligado.disabled, true);
});

test('el: texto vindo da API fica como TEXTO (protecao contra XSS)', () => {
  const perigoso = '<img src=x onerror="window.invadido=true"><script>window.invadido=true</script>';
  const caixa = el('div', {}, perigoso);
  assert.strictEqual(caixa.textContent, perigoso);
  assert.strictEqual(caixa.querySelector('img'), null);
  assert.strictEqual(caixa.querySelector('script'), null);
  assert.strictEqual(caixa.children.length, 0);
});

// ----------------------------------------------------------------- mostrar() e mensagem()
test('mostrar: alterna o atributo hidden', () => {
  const caixa = novoContainer();
  mostrar(caixa, false);
  assert.strictEqual(caixa.hidden, true);
  mostrar(caixa, true);
  assert.strictEqual(caixa.hidden, false);
});

test('mensagem: mostra o texto e esconde quando vazio', () => {
  const p = novoContainer();
  mensagem(p, 'Algo deu errado');
  assert.strictEqual(p.textContent, 'Algo deu errado');
  assert.strictEqual(p.hidden, false);
  mensagem(p, '');
  assert.strictEqual(p.textContent, '');
  assert.strictEqual(p.hidden, true);
  mensagem(p, undefined);
  assert.strictEqual(p.hidden, true);
});

// ----------------------------------------------------------------- montarLista: os 4 estados
test('estado 1 CARREGANDO: aparece enquanto a requisicao nao termina', async () => {
  const container = novoContainer();
  let terminar;
  const pendente = new Promise((r) => { terminar = r; });
  const p = montarLista(container, { carregar: () => pendente, desenhar: () => el('i'), textoVazio: 'vazio' });
  assert.ok(container.querySelector('.estado.carregando'));
  assert.match(container.textContent, /Carregando/);
  terminar(['a']);
  await p;
  assert.strictEqual(container.querySelector('.estado.carregando'), null);
});

test('estado 2 DADOS: desenha um elemento por item, na ordem recebida', async () => {
  const container = novoContainer();
  await montarLista(container, {
    carregar: async () => [{ t: 'Primeiro' }, { t: 'Segundo' }, { t: 'Terceiro' }],
    desenhar: (item) => el('div', { class: 'linha' }, item.t),
    textoVazio: 'vazio',
  });
  assert.deepStrictEqual([...container.querySelectorAll('.linha')].map((n) => n.textContent),
    ['Primeiro', 'Segundo', 'Terceiro']);
  assert.strictEqual(container.querySelector('.estado'), null);
});

test('estado 3 VAZIO: mostra o texto de lista vazia', async () => {
  const container = novoContainer();
  await montarLista(container, {
    carregar: async () => [], desenhar: () => el('i'), textoVazio: 'Você ainda não registrou ocorrências.',
  });
  const vazio = container.querySelector('.estado.vazio');
  assert.ok(vazio);
  assert.strictEqual(vazio.textContent, 'Você ainda não registrou ocorrências.');
});

test('estado 4 ERRO: mostra a mensagem e o botao "Tentar de novo" refaz a busca', async () => {
  const container = novoContainer();
  let tentativas = 0;
  const carregar = async () => {
    tentativas++;
    if (tentativas === 1) throw new Error('Sem conexão com o servidor');
    return [{ t: 'Voltou' }];
  };
  await montarLista(container, { carregar, desenhar: (i) => el('div', { class: 'linha' }, i.t), textoVazio: 'vazio' });

  const erro = container.querySelector('.estado.erro');
  assert.ok(erro);
  assert.match(erro.textContent, /Não foi possível carregar: Sem conexão com o servidor/);
  const retry = erro.querySelector('button');
  assert.strictEqual(retry.textContent, 'Tentar de novo');

  retry.click();
  await aguardar(10);
  assert.strictEqual(tentativas, 2);
  assert.strictEqual(container.querySelector('.estado.erro'), null);
  assert.strictEqual(container.querySelector('.linha').textContent, 'Voltou');
});

test('montarLista: a mensagem de erro vinda do servidor tambem e exibida como texto', async () => {
  const container = novoContainer();
  await montarLista(container, {
    carregar: async () => { throw new Error('<b>falhou</b>'); }, desenhar: () => el('i'), textoVazio: 'vazio',
  });
  assert.strictEqual(container.querySelector('b'), null); // nao interpreta HTML
  assert.match(container.textContent, /<b>falhou<\/b>/);
});
