// Detalhes visuais da tela de entrada: as ondas de luz do fundo da vitrine.
// As animacoes sao definidas em css/entrada.css; aqui so montamos o SVG. Duracao, atraso e cor sao
// aplicados por CSSOM (elemento.style), que o CSP do servidor permite (so bloqueia style="" no HTML).
const NS = 'http://www.w3.org/2000/svg';
const TONS = ['#2dd4bf', '#5eead4', '#14b8a6', '#99f6e4', '#2dd4bf', '#5eead4', '#ccfbf1', '#14b8a6'];
const FIOS = 4; // fios por onda

function criar(tag, atributos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, String(v));
  return n;
}

function onda(k, cor) {
  const y = 70 + k * 92;
  const amplitude = 70 + (k % 3) * 22;
  const sinal = k % 2 === 0 ? 1 : -1;
  const grupo = criar('g', { class: 'onda-flutua' });
  grupo.style.animationDuration = `${11 + (k % 4) * 2}s`;
  grupo.style.animationDelay = `${-k * 1.7}s`;
  grupo.style.color = cor;

  for (let i = 0; i < FIOS; i++) {
    const o = i * 9;
    const d = `M-120 ${y + o} C 140 ${y + o - amplitude * sinal}, 330 ${y + o + amplitude * sinal}, 560 ${y + o} ` +
      `S 900 ${y + o - amplitude * sinal * 0.8}, 1120 ${y + o + 10}`;
    // fio fixo, bem fino...
    grupo.append(criar('path', { d, stroke: 'currentColor', 'stroke-width': 1, 'stroke-opacity': 0.2 + i * 0.03 }));
    // ...e um brilho que corre por ele
    const luz = criar('path', {
      d, pathLength: 1, stroke: 'currentColor', 'stroke-width': 1.5 - i * 0.2,
      'stroke-opacity': 0.85, 'stroke-linecap': 'round', class: 'onda-luz',
    });
    luz.style.animationDuration = `${9 + ((k * 3 + i) % 6)}s`;
    luz.style.animationDelay = `${-(k * 1.3 + i * 0.9)}s`;
    grupo.append(luz);
  }
  return grupo;
}

export function desenharTrilhas(svg) {
  if (!svg || svg.childElementCount > 0) return; // desenha uma vez so
  TONS.forEach((cor, k) => svg.append(onda(k, cor)));
}
