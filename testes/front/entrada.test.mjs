// Testes da tela de entrada: regras da senha (senha.js) e ondas de luz do fundo (entrada.js).
import test from 'node:test';
import assert from 'node:assert';
import { prepararDom } from './ambiente.mjs';

prepararDom();
const { avaliarSenha, TAMANHO_MINIMO } = await import('../../publico/js/senha.js');
const { desenharTrilhas } = await import('../../publico/js/entrada.js');

// ----------------------------------------------------------------- avaliarSenha
test('avaliarSenha: vazia ou nao-texto nao atende nenhuma regra', () => {
  for (const entrada of ['', undefined, null, 12345678, {}]) {
    assert.deepStrictEqual(avaliarSenha(entrada), { tamanho: false, letra: false, numero: false, valida: false });
  }
});

test('avaliarSenha: cada requisito e avaliado separadamente', () => {
  assert.deepStrictEqual(avaliarSenha('abc'), { tamanho: false, letra: true, numero: false, valida: false });
  assert.deepStrictEqual(avaliarSenha('12345678'), { tamanho: true, letra: false, numero: true, valida: false });
  assert.deepStrictEqual(avaliarSenha('abcdefgh'), { tamanho: true, letra: true, numero: false, valida: false });
  assert.deepStrictEqual(avaliarSenha('abc1'), { tamanho: false, letra: true, numero: true, valida: false });
});

test('avaliarSenha: 8+ caracteres com letra e numero e valida (o mesmo que o servidor exige)', () => {
  assert.strictEqual(TAMANHO_MINIMO, 8);
  assert.strictEqual(avaliarSenha('Senha123').valida, true);
  assert.strictEqual(avaliarSenha('abcdefg1').valida, true);
  assert.strictEqual(avaliarSenha('abcdef1').valida, false); // so 7 caracteres
  assert.strictEqual(avaliarSenha('senha com espaço 9').valida, true);
});

test('avaliarSenha: acentos contam como caractere, mas nao como letra A-Z (igual ao servidor)', () => {
  assert.strictEqual(avaliarSenha('ççççççç1').letra, false);
  assert.strictEqual(avaliarSenha('ççççççç1a').valida, true);
});

// ----------------------------------------------------------------- desenharTrilhas
const novoSvg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');

test('desenharTrilhas: monta 8 ondas, cada uma com 4 fios e 4 brilhos', () => {
  const svg = novoSvg();
  desenharTrilhas(svg);
  const ondas = svg.querySelectorAll('g.onda-flutua');
  assert.strictEqual(ondas.length, 8);
  for (const onda of ondas) {
    assert.strictEqual(onda.querySelectorAll('path').length, 8);          // 4 fios + 4 brilhos
    assert.strictEqual(onda.querySelectorAll('path.onda-luz').length, 4); // brilhos animados
  }
});

test('desenharTrilhas: duracao, atraso e cor vao por CSSOM (nada de style="" no HTML)', () => {
  const svg = novoSvg();
  desenharTrilhas(svg);
  const [primeira, segunda] = svg.querySelectorAll('g.onda-flutua');
  assert.match(primeira.style.animationDuration, /^\d+s$/);
  assert.strictEqual(primeira.style.animationDelay, '0s');            // a primeira comeca sem atraso
  assert.match(segunda.style.animationDelay, /^-[\d.]+s$/);           // as demais "adiantadas" (atraso negativo)
  assert.ok(primeira.style.color);
  const luz = svg.querySelector('path.onda-luz');
  assert.strictEqual(luz.getAttribute('pathLength'), '1');
  assert.match(luz.style.animationDuration, /^\d+s$/);
});

test('desenharTrilhas: chamar de novo nao duplica as ondas; elemento ausente nao quebra', () => {
  const svg = novoSvg();
  desenharTrilhas(svg);
  const total = svg.childElementCount;
  desenharTrilhas(svg);
  assert.strictEqual(svg.childElementCount, total);
  assert.doesNotThrow(() => desenharTrilhas(null));
});
