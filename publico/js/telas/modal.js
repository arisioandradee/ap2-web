// Cartao no meio da tela (<dialog>), usado nos cadastros: abre, fecha e limpa o formulario.
import { focarSeMouse } from './base.js';

// aoFechar: o que limpar quando o cartao fecha, por qualquer caminho (botao, Esc ou clique no fundo).
export function criarModal(dialog, aoFechar = () => {}) {
  function abrir(campoComFoco) {
    if (!dialog.open) dialog.showModal();
    if (campoComFoco) focarSeMouse(campoComFoco);
  }
  function fechar() {
    if (dialog.open) dialog.close();
    aoFechar();
  }

  dialog.querySelectorAll('[data-fechar]').forEach((botao) => botao.addEventListener('click', fechar));
  // Esc: o navegador fecha o dialog sozinho; aqui so limpamos o formulario
  dialog.addEventListener('cancel', () => aoFechar());
  // clique no fundo escuro fecha (so se o clique comecou fora do cartao, para nao perder texto ao arrastar)
  let cliqueNoFundo = false;
  dialog.addEventListener('mousedown', (ev) => { cliqueNoFundo = ev.target === dialog; });
  dialog.addEventListener('click', (ev) => {
    if (cliqueNoFundo && ev.target === dialog) fechar();
  });

  return { abrir, fechar };
}
