// Visao geral: numeros e graficos (agente ve tudo; morador ve so o que e dele).
import { api, sessao } from '../api.js';
import { el, mostrar, estadoCarregando, estadoVazio, estadoErro } from '../ui.js';
import { icone } from '../icones.js';
import { rosca, linhas, barras, legenda } from '../graficos.js';
import { ROTULO_STATUS, CLASSES_STATUS, numeroBR } from '../formatar.js';
import { $ } from './base.js';

// ---------- visao geral: numeros e graficos (agente ve tudo; morador ve so o que e dele) ----------
function cartaoKpi(classe, nomeIcone, numero, rotulo) {
  return el('div', { class: `kpi ${classe}` },
    el('div', { class: 'kpi-icone' }, icone(nomeIcone, 20)),
    el('div', {}, el('strong', { class: 'kpi-numero' }, String(numero)), el('span', { class: 'kpi-rotulo' }, rotulo)));
}

function cartaoGrafico(titulo, subtitulo, ...conteudo) {
  return el('div', { class: 'cartao cartao-grafico' },
    el('h2', {}, titulo), subtitulo ? el('p', { class: 'cartao-sub' }, subtitulo) : '', ...conteudo);
}

export function montarVisaoGeral(resumo, serie, agente, larguraTotal = 700) {
  const frag = document.createDocumentFragment();
  // os graficos sao desenhados na largura real do cartao (o CSS usa 2 colunas a partir de 1100px)
  const duasColunas = window.matchMedia('(min-width: 1100px)').matches;
  const limitar = (v, min, max) => Math.round(Math.min(max, Math.max(min, v)));
  const larguraBarras = limitar((duasColunas ? (larguraTotal - 18) / 2 : larguraTotal) - 42, 340, 900);
  const larguraLinhas = limitar(larguraTotal - 42, 360, 1800);
  const p = resumo.porStatus;
  frag.append(el('div', { class: 'kpis' },
    cartaoKpi('', 'lista', resumo.total, agente ? 'ocorrências no total' : 'registradas por você'),
    cartaoKpi('aberta', 'pino', p.aberta, 'abertas'),
    cartaoKpi('em_analise', 'relogio', p.em_analise, 'em análise'),
    cartaoKpi('resolvida', 'ok', p.resolvida, 'resolvidas'),
    cartaoKpi('atraso', 'alerta', resumo.emAtraso, 'em atraso'),
    cartaoKpi('', 'tendencia', resumo.tempoMedioDias === null ? '—' : numeroBR(resumo.tempoMedioDias), 'dias, tempo médio')));

  const fatias = CLASSES_STATUS.map((c) => ({ rotulo: ROTULO_STATUS[c], valor: p[c], classe: c }));
  const paineis = el('div', { class: 'paineis' });
  paineis.append(cartaoGrafico('Situação das ocorrências', 'Como estão distribuídas agora.',
    el('div', { class: 'rosca-bloco' }, rosca(fatias), legenda(fatias))));
  paineis.append(cartaoGrafico('Por categoria', 'Quantidade de ocorrências em cada tipo de problema.',
    resumo.porCategoria.length
      ? barras(resumo.porCategoria.map((c) => ({ rotulo: c.categoria, valor: c.total })), { largura: larguraBarras })
      : estadoVazio('Nenhuma categoria cadastrada.')));
  paineis.append(el('div', { class: 'painel-largo' }, cartaoGrafico(
    `Últimos ${serie.length} dias`, 'Ocorrências criadas e resolvidas por dia.',
    linhas(serie, { largura: larguraLinhas }),
    legenda([{ rotulo: 'Criadas', classe: 'criadas' }, { rotulo: 'Resolvidas', classe: 'resolvidas' }], { horizontal: true }),
  )));
  frag.append(paineis);
  return frag;
}

export async function carregarGeral() {
  const agente = sessao.usuario?.papel === 'agente';
  mostrar($('btn-geral-nova'), !agente); // so o morador registra ocorrencias
  $('geral-titulo').textContent = agente ? 'Visão geral' : 'Minha visão geral';
  $('geral-desc').textContent = agente
    ? 'Um retrato do atendimento da prefeitura: status, prazos e ritmo das últimas semanas.'
    : 'Um resumo das ocorrências que você registrou e do que a prefeitura já resolveu.';
  const alvo = $('geral-conteudo');
  alvo.replaceChildren(estadoCarregando(3, 'esqueleto-bloco'));
  try {
    const [resumo, serie] = await Promise.all([api('/ocorrencias/resumo'), api('/ocorrencias/serie?dias=30')]);
    alvo.replaceChildren(montarVisaoGeral(resumo, serie, agente, alvo.clientWidth || undefined));
  } catch (e) {
    alvo.replaceChildren(estadoErro(e.message, carregarGeral));
  }
}
