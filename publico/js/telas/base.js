// Atalhos usados por todas as telas.
import { mensagem } from '../ui.js';

export const $ = (id) => document.getElementById(id);

// foco no primeiro campo, so em telas com mouse (no celular abriria o teclado sem a pessoa pedir)
export function focarSeMouse(campo) {
  if (window.matchMedia('(hover: hover)').matches) campo.focus();
}

// Mostra o resultado de uma acao (verde se deu certo, vermelho se nao) no paragrafo indicado.
export function aviso(id, texto, sucesso = false) {
  const p = $(id);
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}
