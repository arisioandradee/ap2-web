// Graficos em SVG puro, sem biblioteca. As cores vem de classes CSS (variaveis --st-*),
// porque o CSP do servidor nao aceita estilo inline. Cada funcao recebe dados simples e
// devolve um <svg> pronto, com titulo e descricao para leitores de tela.
const NS = 'http://www.w3.org/2000/svg';

function svg(tag, atributos = {}, ...filhos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, String(v));
  for (const f of filhos) n.append(f);
  return n;
}

function texto(conteudo, atributos) {
  const t = svg('text', atributos);
  t.textContent = conteudo;
  return t;
}

function raiz(largura, altura, descricao, classe) {
  const s = svg('svg', {
    viewBox: `0 0 ${largura} ${altura}`, class: `grafico ${classe}`, role: 'img', 'aria-label': descricao,
  });
  const t = svg('title');
  t.textContent = descricao;
  s.append(t);
  return s;
}

// Arredonda o maximo para cima, para a escala ficar em numeros "redondos" (5, 10, 20, 50...).
export function escalaMaxima(valor) {
  if (valor <= 5) return 5;
  const pot = 10 ** Math.floor(Math.log10(valor));
  for (const m of [1, 2, 5, 10]) if (valor <= m * pot) return m * pot;
  return valor;
}

// ---------------------------------------------------------------- rosca (por status)
// fatias: [{ rotulo, valor, classe }]
export function rosca(fatias, { centro = 'ocorrências' } = {}) {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  const descricao = total
    ? `Ocorrências por status: ${fatias.map((f) => `${f.rotulo} ${f.valor}`).join(', ')}.`
    : 'Nenhuma ocorrência para mostrar.';
  const s = raiz(200, 200, descricao, 'rosca');
  s.append(svg('circle', { class: 'rosca-fundo', cx: 100, cy: 100, r: R }));
  let acumulado = 0;
  if (total) {
    for (const f of fatias) {
      if (!f.valor) continue;
      const parte = (f.valor / total) * C;
      // a fatia comeca no topo (-90 graus) e segue no sentido horario
      s.append(svg('circle', {
        class: `rosca-fatia ${f.classe}`, cx: 100, cy: 100, r: R,
        'stroke-dasharray': `${Math.max(parte - 2, 0.5)} ${C}`,
        'stroke-dashoffset': -acumulado,
        transform: 'rotate(-90 100 100)',
      }));
      acumulado += parte;
    }
  }
  s.append(texto(String(total), { class: 'rosca-numero', x: 100, y: 102, 'text-anchor': 'middle' }));
  s.append(texto(centro, { class: 'rosca-legenda', x: 100, y: 124, 'text-anchor': 'middle' }));
  return s;
}

// ---------------------------------------------------------------- linhas (por dia)
// serie: [{ dia: 'YYYY-MM-DD', criadas, resolvidas }]
export function linhas(serie, { largura = 640 } = {}) {
  const L = largura, A = 210;
  const m = { e: 34, d: 12, t: 12, b: 28 };
  const w = L - m.e - m.d;
  const h = A - m.t - m.b;
  const maximo = escalaMaxima(Math.max(1, ...serie.flatMap((p) => [p.criadas, p.resolvidas])));
  const totC = serie.reduce((s, p) => s + p.criadas, 0);
  const totR = serie.reduce((s, p) => s + p.resolvidas, 0);
  const s = raiz(L, A,
    `Ocorrências por dia nos últimos ${serie.length} dias: ${totC} criadas e ${totR} resolvidas.`, 'linhas');

  const x = (i) => m.e + (serie.length === 1 ? w / 2 : (i * w) / (serie.length - 1));
  const y = (v) => m.t + h - (v / maximo) * h;

  // grade horizontal: divisoes inteiras (4 ou 5)
  const divisoes = maximo % 4 === 0 ? 4 : 5;
  for (let i = 0; i <= divisoes; i++) {
    const valor = (maximo / divisoes) * i;
    const yy = y(valor);
    s.append(svg('line', { class: 'grade-linha', x1: m.e, x2: L - m.d, y1: yy, y2: yy }));
    s.append(texto(String(Number.isInteger(valor) ? valor : valor.toFixed(1)),
      { class: 'eixo', x: m.e - 6, y: yy + 4, 'text-anchor': 'end' }));
  }
  // rotulos do eixo X: no maximo 6, para nao amontoar
  const passo = Math.max(1, Math.ceil(serie.length / Math.max(4, Math.floor(L / 100))));
  serie.forEach((p, i) => {
    if (i % passo !== 0 && i !== serie.length - 1) return;
    const [, mes, dia] = p.dia.split('-');
    s.append(texto(`${dia}/${mes}`, { class: 'eixo', x: x(i), y: A - 8, 'text-anchor': 'middle' }));
  });

  const caminho = (campo) => serie.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[campo]).toFixed(1)}`).join(' ');
  const base = m.t + h;
  // area suave sob as "criadas" + as duas linhas
  s.append(svg('path', {
    class: 'area criadas', d: `${caminho('criadas')} L${x(serie.length - 1).toFixed(1)} ${base} L${x(0).toFixed(1)} ${base} Z`,
  }));
  s.append(svg('path', { class: 'traco criadas', d: caminho('criadas') }));
  s.append(svg('path', { class: 'traco resolvidas', d: caminho('resolvidas') }));
  // pontos com dica (title) ao passar o mouse
  serie.forEach((p, i) => {
    for (const campo of ['criadas', 'resolvidas']) {
      if (!p[campo]) continue;
      const ponto = svg('circle', { class: `ponto ${campo}`, cx: x(i), cy: y(p[campo]), r: 2.8 });
      const t = svg('title');
      t.textContent = `${p.dia.split('-').reverse().join('/')}: ${p[campo]} ${campo === 'criadas' ? 'criada(s)' : 'resolvida(s)'}`;
      ponto.append(t);
      s.append(ponto);
    }
  });
  return s;
}

// ---------------------------------------------------------------- barras horizontais
// itens: [{ rotulo, valor, classe? }]
export function barras(itens, { unidade = '', largura = 400 } = {}) {
  const L = largura, linhaA = 28, mR = 34;
  const mL = L >= 500 ? 150 : 118;
  const maximo = escalaMaxima(Math.max(1, ...itens.map((i) => i.valor)));
  const A = Math.max(linhaA, itens.length * linhaA);
  const s = raiz(L, A, `Gráfico de barras: ${itens.map((i) => `${i.rotulo} ${i.valor}${unidade}`).join(', ')}.`, 'barras');
  itens.forEach((it, i) => {
    const y = i * linhaA;
    const comp = ((L - mL - mR) * it.valor) / maximo;
    s.append(texto(it.rotulo.length > 18 ? `${it.rotulo.slice(0, 17)}…` : it.rotulo,
      { class: 'barra-rotulo', x: mL - 10, y: y + 18, 'text-anchor': 'end' }));
    s.append(svg('rect', { class: 'barra-fundo', x: mL, y: y + 10, width: L - mL - mR, height: 8, rx: 4 }));
    if (it.valor > 0) {
      s.append(svg('rect', { class: `barra ${it.classe ?? ''}`.trim(), x: mL, y: y + 10, width: Math.max(comp, 8), height: 8, rx: 4 }));
    }
    s.append(texto(`${it.valor}${unidade}`, { class: 'barra-valor', x: mL + Math.max(comp, 8) + 8, y: y + 18 }));
  });
  return s;
}

// ---------------------------------------------------------------- barras empilhadas (por status)
// itens: [{ rotulo, partes: [{ rotulo, valor, classe }] }]
export function barrasEmpilhadas(itens, { largura = 440 } = {}) {
  const linhaA = 26, mL = 118, mR = 30, L = largura;
  const totais = itens.map((i) => i.partes.reduce((s, p) => s + p.valor, 0));
  const maximo = Math.max(1, ...totais);
  const A = Math.max(linhaA, itens.length * linhaA);
  const s = raiz(L, A,
    `Ocorrências por bairro e status: ${itens.map((it, i) => `${it.rotulo} ${totais[i]}`).join(', ')}.`, 'empilhadas');
  itens.forEach((it, i) => {
    const y = i * linhaA;
    const util = L - mL - mR;
    s.append(texto(it.rotulo.length > 18 ? `${it.rotulo.slice(0, 17)}…` : it.rotulo,
      { class: 'barra-rotulo', x: mL - 10, y: y + 17, 'text-anchor': 'end' }));
    let x = mL;
    for (const p of it.partes) {
      if (!p.valor) continue;
      const w = (util * p.valor) / maximo;
      const r = svg('rect', { class: `segmento ${p.classe}`, x, y: y + 9, width: Math.max(w - 1.5, 2), height: 8, rx: 2 });
      const t = svg('title');
      t.textContent = `${it.rotulo}: ${p.valor} ${p.rotulo}`;
      r.append(t);
      s.append(r);
      x += w;
    }
    s.append(texto(String(totais[i]), { class: 'barra-valor', x: x + 8, y: y + 17 }));
  });
  return s;
}

// ---------------------------------------------------------------- prazo x tempo medio
// itens: [{ rotulo, valor (dias ou null), meta (prazo em dias) }]
export function metas(itens, { largura = 440 } = {}) {
  const linhaA = 28, mL = 118, mR = 62, L = largura;
  const maximo = escalaMaxima(Math.max(1, ...itens.flatMap((i) => [i.valor ?? 0, i.meta])));
  const A = Math.max(linhaA, itens.length * linhaA);
  const util = L - mL - mR;
  const s = raiz(L, A,
    `Tempo médio de resolução contra o prazo: ${itens.map((i) => `${i.rotulo} ${i.valor ?? 'sem resolvidas'} de ${i.meta} dias`).join('; ')}.`,
    'metas');
  itens.forEach((it, i) => {
    const y = i * linhaA;
    const xm = mL + (util * it.meta) / maximo;
    s.append(texto(it.rotulo.length > 18 ? `${it.rotulo.slice(0, 17)}…` : it.rotulo,
      { class: 'barra-rotulo', x: mL - 10, y: y + 18, 'text-anchor': 'end' }));
    s.append(svg('rect', { class: 'barra-fundo', x: mL, y: y + 10, width: util, height: 8, rx: 4 }));
    if (it.valor !== null && it.valor > 0) {
      const estourou = it.valor > it.meta;
      s.append(svg('rect', {
        class: `barra ${estourou ? 'rejeitada' : 'resolvida'}`, x: mL, y: y + 10,
        width: Math.max((util * it.valor) / maximo, 8), height: 8, rx: 4,
      }));
    }
    // marca do prazo
    s.append(svg('line', { class: 'meta-marca', x1: xm, x2: xm, y1: y + 6, y2: y + 22 }));
    s.append(texto(it.valor === null ? 'sem resolvidas' : `${String(it.valor).replace('.', ',')} d`,
      { class: 'barra-valor', x: L - mR + 8, y: y + 18 }));
  });
  return s;
}

// Legenda simples: [{ rotulo, classe }] -> <ul> com bolinhas coloridas pelas mesmas classes.
export function legenda(itens, { horizontal = false } = {}) {
  const ul = document.createElement('ul');
  ul.className = horizontal ? 'legenda horizontal' : 'legenda';
  for (const i of itens) {
    const li = document.createElement('li');
    const bolinha = document.createElement('span');
    bolinha.className = `legenda-cor ${i.classe}`;
    li.append(bolinha, `${i.rotulo}${i.valor !== undefined ? ` · ${i.valor}` : ''}`);
    ul.append(li);
  }
  return ul;
}
