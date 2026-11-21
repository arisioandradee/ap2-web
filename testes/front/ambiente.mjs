// Ambiente de navegador simulado (jsdom) para testar os modulos do front sem abrir um browser.
// Cria document, localStorage e Event globais, que e o que ui.js e api.js esperam encontrar.
import { JSDOM } from 'jsdom';

export function prepararDom(html = '<!doctype html><html><body></body></html>') {
  const dom = new JSDOM(html, { url: 'http://localhost/' });
  const { window } = dom;
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.localStorage = window.localStorage;
  globalThis.Event = window.Event; // o document do jsdom so aceita eventos do proprio jsdom
  return dom;
}

// Resposta falsa de fetch: { ok, status, json() }
export function respostaFalsa(status, corpo) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (corpo === undefined) throw new Error('sem corpo');
      return corpo;
    },
  };
}

// Espera as tarefas pendentes (promises e timers) terminarem.
export const aguardar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
