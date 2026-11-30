// Lista de ocorrencias: paginacao, filtros e a mudanca de status pelo agente.
import { api, sessao, mensagemDeErro } from '../api.js';
import { el, mostrar, mensagem, montarLista } from '../ui.js';
import { icone } from '../icones.js';
import { ROTULO_STATUS, formatarData } from '../formatar.js';
import { $, aviso } from './base.js';
import { abrirDetalhe } from './detalhe.js';

// ---------- ocorrencias (lista com os quatro estados) ----------
// O servidor e quem decide as transicoes validas (409 se nao for permitida). Esta tabela so
// evita mostrar botoes que levariam a um erro. Comentario e obrigatorio para resolver e rejeitar.
const ACOES_AGENTE = {
  aberta: [['em_analise', 'Iniciar análise'], ['rejeitada', 'Rejeitar']],
  em_analise: [['resolvida', 'Resolver'], ['rejeitada', 'Rejeitar']],
};
const COMENTARIO_OBRIGATORIO = ['resolvida', 'rejeitada'];
const ICONE_ACAO = { em_analise: 'iniciar', resolvida: 'ok', rejeitada: 'fechar' };

// Editar e remover ficam no formulario.js; o app.js liga os dois (evita um modulo importar o outro em circulo).
const acoesDoMorador = { editar: () => {}, remover: () => {} };
export function definirAcoesDoMorador(acoes) {
  Object.assign(acoesDoMorador, acoes);
}

const POR_PAGINA = 5;
let paginaAtual = 1;

// Carrega uma pagina da lista (a paginacao e feita no servidor). Sem argumento, recarrega a
// pagina em que o usuario esta; filtros e novos registros pedem { pagina: 1 }.
export function carregarOcorrencias({ pagina = paginaAtual } = {}) {
  const agente = sessao.usuario?.papel === 'agente';
  const filtros = new URLSearchParams({ limite: String(POR_PAGINA) });
  if (agente && $('filtro-status').value) filtros.set('status', $('filtro-status').value);
  if (agente && $('filtro-bairro').value) filtros.set('bairro', $('filtro-bairro').value);
  const filtrado = filtros.has('status') || filtros.has('bairro');
  let resposta = null;

  const lista = montarLista($('lista-ocorrencias'), {
    carregar: async () => {
      filtros.set('pagina', String(pagina));
      let r = await api(`/ocorrencias?${filtros}`);
      if (r.itens.length === 0 && r.total > 0 && r.pagina > r.totalPaginas) {
        // a pagina deixou de existir (ex.: o ultimo item dela foi removido): vai para a ultima
        filtros.set('pagina', String(r.totalPaginas));
        r = await api(`/ocorrencias?${filtros}`);
      }
      resposta = r;
      paginaAtual = r.pagina;
      return r.itens;
    },
    textoVazio: !agente ? 'Você ainda não registrou ocorrências.'
      : filtrado ? 'Nenhuma ocorrência com esses filtros.' : 'Nenhuma ocorrência registrada.',
    desenhar: (o) => desenharOcorrencia(o, agente),
  });
  return lista.then(() => desenharPaginacao(resposta));
}

// Controles "Anterior | Pagina X de Y | Proxima". So aparecem quando ha mais de uma pagina.
function desenharPaginacao(r) {
  const nav = $('paginacao');
  if (!r || r.totalPaginas <= 1) {
    nav.replaceChildren();
    mostrar(nav, false);
    return;
  }
  nav.replaceChildren(
    el('button', {
      type: 'button', class: 'secundario pequeno-btn', disabled: r.pagina <= 1 ? '' : null,
      onclick: () => carregarOcorrencias({ pagina: r.pagina - 1 }),
    }, icone('esquerda', 14), 'Anterior'),
    el('span', { class: 'pequeno', 'aria-live': 'polite' },
      `Página ${r.pagina} de ${r.totalPaginas} · ${r.total} ocorrência(s)`),
    el('button', {
      type: 'button', class: 'secundario pequeno-btn', disabled: r.pagina >= r.totalPaginas ? '' : null,
      onclick: () => carregarOcorrencias({ pagina: r.pagina + 1 }),
    }, 'Próxima', icone('direita', 14)));
  mostrar(nav, true);
}

function desenharOcorrencia(o, agente) {
  const linha = el('div', { class: 'linha' },
    el('div', { class: 'rel-info' },
      el('button', { type: 'button', class: 'link-titulo', onclick: () => abrirDetalhe(o.id) }, o.titulo),
      el('div', { class: 'pequeno' },
        `${o.categoria_nome} · ${o.bairro} · ${o.endereco} · ${formatarData(o.criado_em)}` +
        (agente ? ` · ${o.autor_nome}` : ''))),
    el('span', { class: `selo ${o.status}` }, ROTULO_STATUS[o.status] || o.status));

  // Morador: so pode alterar a propria ocorrencia enquanto aberta. O servidor confere
  // (403 se nao for dele, 409 se ja nao estiver aberta); o botao so evita o clique inutil.
  if (!agente && o.status === 'aberta') {
    linha.append(el('div', { class: 'acoes' },
      el('button', { type: 'button', class: 'secundario pequeno-btn', onclick: () => acoesDoMorador.editar(o) }, icone('editar', 14), 'Editar'),
      el('button', { type: 'button', class: 'perigo pequeno-btn', onclick: () => acoesDoMorador.remover(o) }, icone('lixeira', 14), 'Remover')));
  }

  const acoes = agente ? ACOES_AGENTE[o.status] : null;
  if (acoes) {
    const painel = el('div', { class: 'acao-status', hidden: '' });
    linha.append(el('div', { class: 'acoes' },
      ...acoes.map(([novoStatus, rotulo]) =>
        el('button', {
          type: 'button',
          class: novoStatus === 'rejeitada' ? 'perigo pequeno-btn' : 'pequeno-btn',
          onclick: () => abrirPainelStatus(painel, o, novoStatus, rotulo),
        }, icone(ICONE_ACAO[novoStatus], 14), rotulo))));
    linha.append(painel);
  }
  return linha;
}

// Formulario inline da linha: comentario + confirmar. O resultado vem do servidor.
function abrirPainelStatus(painel, ocorrencia, novoStatus, rotulo) {
  const obrigatorio = COMENTARIO_OBRIGATORIO.includes(novoStatus);
  const comentario = el('textarea', {
    rows: '2', maxlength: '500',
    placeholder: obrigatorio ? 'Explique a resposta ou o motivo (mínimo 5 caracteres)' : 'Comentário (opcional)',
  });
  const erro = el('p', { class: 'erro', role: 'alert', hidden: '' });
  const confirmar = el('button', { type: 'button' }, icone('ok', 15), `Confirmar: ${rotulo.toLowerCase()}`);
  const cancelar = el('button', { type: 'button', class: 'secundario', onclick: () => {
    painel.hidden = true; painel.replaceChildren();
  } }, 'Cancelar');

  confirmar.addEventListener('click', async () => {
    // Protecao contra clique duplo.
    confirmar.disabled = true;
    try {
      await api(`/ocorrencias/${ocorrencia.id}/status`, {
        metodo: 'PATCH', corpo: { status: novoStatus, comentario: comentario.value },
      });
      aviso('msg-agente', `"${ocorrencia.titulo}": ${ROTULO_STATUS[novoStatus].toLowerCase()}.`, true);
      await carregarOcorrencias();
    } catch (e) {
      mensagem(erro, mensagemDeErro(e)); // 400 sem justificativa, 409 transicao invalida...
      confirmar.disabled = false;
    }
  });

  painel.replaceChildren(
    el('label', {}, obrigatorio ? 'Comentário (obrigatório)' : 'Comentário', comentario),
    erro,
    el('div', { class: 'acoes' }, confirmar, cancelar));
  painel.hidden = false;
  comentario.focus();
}

export function voltarParaLista() {
  const papel = sessao.usuario?.papel;
  mostrar($('bloco-detalhe'), false);
  mostrar($('cartao-lista'), true);
  mostrar($('bloco-agente'), papel === 'agente');
  carregarOcorrencias();
}
$('btn-voltar').addEventListener('click', voltarParaLista);

// ---------- filtros do agente ----------
export async function carregarBairros() {
  const sel = $('filtro-bairro');
  const atual = sel.value;
  try {
    const bairros = await api('/relatorios/por-bairro');
    sel.replaceChildren(
      el('option', { value: '' }, 'Todos'),
      ...bairros.map((b) => el('option', { value: b.bairro }, `${b.bairro} (${b.total})`)));
    sel.value = [...sel.options].some((op) => op.value === atual) ? atual : '';
  } catch (e) {
    aviso('msg-agente', `Não foi possível carregar os bairros: ${e.message}`);
  }
}

// Mudou o filtro: volta para a primeira pagina.
$('filtro-status').addEventListener('change', () => carregarOcorrencias({ pagina: 1 }));
$('filtro-bairro').addEventListener('change', () => carregarOcorrencias({ pagina: 1 }));
$('form-filtros').addEventListener('submit', (ev) => ev.preventDefault());
$('btn-limpar-filtros').addEventListener('click', () => {
  $('filtro-status').value = '';
  $('filtro-bairro').value = '';
  carregarOcorrencias({ pagina: 1 });
});
