// Helpers de interface. Tudo e montado com textContent (nunca innerHTML com
// dado vindo da API) para evitar XSS.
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

// OS QUATRO ESTADOS DE TELA: carregando -> (erro | vazio | dados).
// carregar: async () => array;  desenhar: (item) => Node
export async function montarLista(container, { carregar, desenhar, textoVazio }) {
  container.replaceChildren(el('div', { class: 'estado carregando' }, 'Carregando…'));
  try {
    const itens = await carregar();
    if (!itens.length) {
      container.replaceChildren(el('div', { class: 'estado vazio' }, textoVazio));
      return;
    }
    container.replaceChildren(...itens.map(desenhar));
  } catch (e) {
    container.replaceChildren(
      el('div', { class: 'estado erro' },
        `Não foi possível carregar: ${e.message} `,
        el('button', { class: 'secundario', onclick: () => montarLista(container, { carregar, desenhar, textoVazio }) }, 'Tentar de novo'))
    );
  }
}
