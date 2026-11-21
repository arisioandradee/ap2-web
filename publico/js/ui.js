// Helpers de interface. Tudo e montado com textContent (nunca innerHTML com
// dado vindo da API) para evitar XSS.
import { icone } from './icones.js';

export function el(tag, atributos = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === null || v === undefined || v === false) continue; // atributo ausente (ex.: disabled: null)
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const f of filhos) n.append(f);
  return n;
}

export function mostrar(elemento, visivel) {
  elemento.hidden = !visivel;
}

export function mensagem(elemento, texto) {
  elemento.textContent = texto || '';
  elemento.hidden = !texto;
}

// ---------------------------------------------------------------- estados de tela
// Carregando: esqueleto que "respira" no lugar do conteudo (o texto fica so para leitores de tela).
export function estadoCarregando(linhas = 3, classeBloco = 'esqueleto-linha') {
  return el('div', { class: 'estado carregando', role: 'status' },
    el('span', { class: 'somente-leitor' }, 'Carregando…'),
    el('div', { class: 'esqueleto', 'aria-hidden': 'true' },
      ...Array.from({ length: linhas }, () => el('div', { class: classeBloco }))));
}

// Vazio: icone + texto explicando o que fazer.
export function estadoVazio(texto, nomeIcone = 'caixa') {
  return el('div', { class: 'estado vazio' }, el('div', { class: 'estado-icone' }, icone(nomeIcone, 22)), texto);
}

// Erro: icone, o motivo e um botao para tentar de novo.
export function estadoErro(mensagemDeErro, aoTentarDeNovo) {
  return el('div', { class: 'estado erro' },
    el('div', { class: 'estado-icone' }, icone('alerta', 22)),
    el('span', {}, `Não foi possível carregar: ${mensagemDeErro}`),
    el('button', { type: 'button', class: 'secundario pequeno-btn', onclick: aoTentarDeNovo },
      icone('atualizar', 14), 'Tentar de novo'));
}

// OS QUATRO ESTADOS DE TELA: carregando -> (erro | vazio | dados).
// carregar: async () => array;  desenhar: (item) => Node
export async function montarLista(container, { carregar, desenhar, textoVazio }) {
  container.replaceChildren(estadoCarregando());
  try {
    const itens = await carregar();
    if (!itens.length) {
      container.replaceChildren(estadoVazio(textoVazio));
      return;
    }
    container.replaceChildren(...itens.map(desenhar));
  } catch (e) {
    container.replaceChildren(
      estadoErro(e.message, () => montarLista(container, { carregar, desenhar, textoVazio })));
  }
}
