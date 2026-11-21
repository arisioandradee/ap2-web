// Testes do graficos.js: geometria e acessibilidade dos graficos em SVG.
import test from 'node:test';
import assert from 'node:assert';
import { prepararDom } from './ambiente.mjs';

prepararDom();
const { escalaMaxima, rosca, linhas, barras, barrasEmpilhadas, metas, legenda } =
  await import('../../publico/js/graficos.js');

test('escalaMaxima: arredonda para numeros redondos', () => {
  assert.strictEqual(escalaMaxima(0), 5);
  assert.strictEqual(escalaMaxima(5), 5);
  assert.strictEqual(escalaMaxima(7), 10);
  assert.strictEqual(escalaMaxima(13), 20);
  assert.strictEqual(escalaMaxima(21), 50);
  assert.strictEqual(escalaMaxima(120), 200);
});

test('rosca: uma fatia por status com valor, total no centro e descricao acessivel', () => {
  const s = rosca([
    { rotulo: 'Aberta', valor: 3, classe: 'aberta' },
    { rotulo: 'Resolvida', valor: 1, classe: 'resolvida' },
    { rotulo: 'Rejeitada', valor: 0, classe: 'rejeitada' },
  ]);
  assert.strictEqual(s.getAttribute('role'), 'img');
  assert.match(s.getAttribute('aria-label'), /Aberta 3/);
  assert.strictEqual(s.querySelectorAll('.rosca-fatia').length, 2); // a de valor 0 nao aparece
  assert.strictEqual(s.querySelector('.rosca-numero').textContent, '4');
});

test('rosca: sem dados mostra zero e nenhuma fatia', () => {
  const s = rosca([{ rotulo: 'Aberta', valor: 0, classe: 'aberta' }]);
  assert.strictEqual(s.querySelectorAll('.rosca-fatia').length, 0);
  assert.strictEqual(s.querySelector('.rosca-numero').textContent, '0');
  assert.match(s.getAttribute('aria-label'), /Nenhuma/);
});

test('linhas: duas series, pontos so onde ha valor e rotulos de data dd/mm', () => {
  const serie = [
    { dia: '2026-11-01', criadas: 2, resolvidas: 0 },
    { dia: '2026-11-02', criadas: 0, resolvidas: 1 },
    { dia: '2026-11-03', criadas: 4, resolvidas: 2 },
  ];
  const s = linhas(serie);
  assert.strictEqual(s.querySelectorAll('.traco').length, 2);
  assert.strictEqual(s.querySelectorAll('.ponto.criadas').length, 2);
  assert.strictEqual(s.querySelectorAll('.ponto.resolvidas').length, 2);
  assert.ok([...s.querySelectorAll('.eixo')].some((t) => t.textContent === '01/11'));
  assert.match(s.getAttribute('aria-label'), /6 criadas e 3 resolvidas/);
});

test('linhas: serie vazia de ocorrencias nao quebra', () => {
  const s = linhas([{ dia: '2026-11-01', criadas: 0, resolvidas: 0 }]);
  assert.strictEqual(s.querySelectorAll('.ponto').length, 0);
});

test('barras: largura proporcional ao valor e rotulo longo cortado', () => {
  const s = barras([{ rotulo: 'A', valor: 10 }, { rotulo: 'B', valor: 5 }, { rotulo: 'Nome muito comprido de categoria', valor: 0 }]);
  const [a, b] = [...s.querySelectorAll('.barra')].map((r) => Number(r.getAttribute('width')));
  assert.ok(a > b);
  assert.strictEqual(s.querySelectorAll('.barra').length, 2); // valor 0 sem barra
  assert.ok([...s.querySelectorAll('.barra-rotulo')].some((t) => t.textContent.endsWith('…')));
});

test('barrasEmpilhadas: um segmento por status com valor, com dica em cada um', () => {
  const s = barrasEmpilhadas([{
    rotulo: 'Centro',
    partes: [
      { rotulo: 'aberta(s)', valor: 2, classe: 'aberta' },
      { rotulo: 'resolvida(s)', valor: 0, classe: 'resolvida' },
      { rotulo: 'rejeitada(s)', valor: 1, classe: 'rejeitada' },
    ],
  }]);
  const segs = s.querySelectorAll('.segmento');
  assert.strictEqual(segs.length, 2);
  assert.match(segs[0].querySelector('title').textContent, /Centro: 2 aberta/);
});

test('metas: barra vermelha quando passa do prazo, verde quando nao, e marca do prazo', () => {
  const s = metas([
    { rotulo: 'Lixo', valor: 5, meta: 3 },
    { rotulo: 'Poda', valor: 2, meta: 20 },
    { rotulo: 'Buraco', valor: null, meta: 15 },
  ]);
  const barrasMeta = [...s.querySelectorAll('.barra')];
  assert.strictEqual(barrasMeta.length, 2);
  assert.ok(barrasMeta[0].classList.contains('rejeitada'));
  assert.ok(barrasMeta[1].classList.contains('resolvida'));
  assert.strictEqual(s.querySelectorAll('.meta-marca').length, 3);
  assert.ok([...s.querySelectorAll('.barra-valor')].some((t) => t.textContent === 'sem resolvidas'));
});

test('legenda: lista com a cor de cada item e o valor, quando houver', () => {
  const ul = legenda([{ rotulo: 'Aberta', classe: 'aberta', valor: 4 }, { rotulo: 'Resolvida', classe: 'resolvida' }], { horizontal: true });
  assert.ok(ul.classList.contains('horizontal'));
  assert.strictEqual(ul.querySelectorAll('li').length, 2);
  assert.strictEqual(ul.querySelector('li').textContent, 'Aberta · 4');
  assert.ok(ul.querySelector('.legenda-cor.aberta'));
});
