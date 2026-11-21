// Conjunto de icones (SVG de linha, estilo unico). Cada icone e um unico desenho de 24x24 que
// usa a cor do texto (currentColor), entao muda de cor junto com o botao ou o cartao.
const NS = 'http://www.w3.org/2000/svg';

const DESENHOS = {
  mais: 'M12 5v14M5 12h14',
  editar: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
  lixeira: 'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14M10 11v6M14 11v6',
  iniciar: 'M8 5.5v13l11-6.5-11-6.5z',
  ok: 'M20 6L9 17l-5-5',
  fechar: 'M6 6l12 12M18 6L6 18',
  esquerda: 'M15 18l-6-6 6-6',
  direita: 'M9 18l6-6-6-6',
  limpar: 'M3 6h18M7 12h10M10 18h4',
  atualizar: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  alerta: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  caixa: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6l3.5-7z',
  relogio: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  lista: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 12h6M9 16h4M10 3h4a1 1 0 0 1 1 1v2H9V4a1 1 0 0 1 1-1z',
  grafico: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  tag: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 8a.5.5 0 1 0 0-.01',
  pessoas: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  pino: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  salvar: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8',
  tendencia: 'M3 17l6-6 4 4 8-8M15 7h6v6',
};

// icone("editar") -> <svg> pronto para colocar dentro de um botao ou cartao
export function icone(nome, tamanho = 16) {
  const caminho = DESENHOS[nome];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ic');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(tamanho));
  svg.setAttribute('height', String(tamanho));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (caminho) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', caminho);
    svg.append(p);
  }
  return svg;
}

export const NOMES_DE_ICONES = Object.keys(DESENHOS);
