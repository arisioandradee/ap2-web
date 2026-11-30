// Testes das regras da senha (senha.js), usadas na tela de criar conta.
import test from 'node:test';
import assert from 'node:assert';
import { prepararDom } from './ambiente.mjs';

prepararDom();
const { avaliarSenha, TAMANHO_MINIMO } = await import('../../publico/js/senha.js');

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
