// Detalhe de uma ocorrencia, com o prazo e a linha do tempo.
import { api, mensagemDeErro } from '../api.js';
import { el, mostrar, montarLista } from '../ui.js';
import { ROTULO_STATUS, formatarDataHora, descreverPrazo } from '../formatar.js';
import { $ } from './base.js';

// ---------- detalhe da ocorrencia e linha do tempo ----------
function desenharEvento(h) {
  return el('div', { class: 'evento' },
    el('strong', {}, `${ROTULO_STATUS[h.status_anterior]} → ${ROTULO_STATUS[h.status_novo]}`),
    el('div', { class: 'pequeno' }, `${formatarDataHora(h.criado_em)} · ${h.agente_nome}`),
    ...(h.comentario ? [el('div', { class: 'comentario' }, h.comentario)] : []));
}

export async function abrirDetalhe(id) {
  mostrar($('cartao-lista'), false);
  mostrar($('bloco-agente'), false);
  mostrar($('bloco-detalhe'), true);
  window.scrollTo(0, 0);

  const area = $('detalhe-conteudo');
  area.replaceChildren(el('div', { class: 'estado carregando' }, 'Carregando…'));
  $('linha-do-tempo').replaceChildren();
  try {
    const o = await api(`/ocorrencias/${id}`); // 403 se nao for do morador; 404 se nao existe
    const prazo = descreverPrazo(o);
    area.replaceChildren(
      el('div', { class: 'detalhe-cabecalho' },
        el('h2', {}, o.titulo),
        el('span', { class: `selo ${o.status}` }, ROTULO_STATUS[o.status])),
      el('div', { class: 'pequeno' }, `${o.categoria_nome} · ${o.bairro} · ${o.endereco}`),
      el('div', { class: 'pequeno' }, `Registrada em ${formatarDataHora(o.criado_em)} por ${o.autor_nome}`),
      el('div', { class: `prazo ${prazo.classe}`.trim() }, prazo.texto),
      el('p', { class: 'descricao' }, o.descricao));
    await montarLista($('linha-do-tempo'), {
      carregar: () => api(`/ocorrencias/${id}/historico`),
      textoVazio: 'Ainda sem movimentações da prefeitura.',
      desenhar: desenharEvento,
    });
  } catch (e) {
    area.replaceChildren(el('div', { class: 'estado erro' }, `Não foi possível abrir a ocorrência: ${mensagemDeErro(e)}`));
  }
}
