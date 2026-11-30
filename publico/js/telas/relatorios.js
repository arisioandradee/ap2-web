// Relatorios do agente: por bairro e tempo medio contra o prazo.
import { api } from '../api.js';
import { el, montarLista } from '../ui.js';
import { barrasEmpilhadas, metas, legenda } from '../graficos.js';
import { ROTULO_STATUS, CLASSES_STATUS, numeroBR } from '../formatar.js';
import { $ } from './base.js';

// ---------- relatorios (agente) ----------
// Largura em que o grafico sera desenhado: a do cartao, para o texto nao ser ampliado.
const larguraDe = (id) => Math.round(Math.min(640, Math.max(340, $(id).clientWidth || 440)));

export function carregarRelatorios() {
  let maximo = 1;
  const porBairro = montarLista($('rel-bairros'), {
    carregar: async () => {
      const linhas = await api('/relatorios/por-bairro');
      maximo = Math.max(1, ...linhas.map((l) => l.total));
      $('rel-grafico-bairros').replaceChildren(
        barrasEmpilhadas(linhas.map((l) => ({ rotulo: l.bairro, partes: [
          { rotulo: 'aberta(s)', valor: l.abertas, classe: 'aberta' },
          { rotulo: 'em análise', valor: l.em_analise, classe: 'em_analise' },
          { rotulo: 'resolvida(s)', valor: l.resolvidas, classe: 'resolvida' },
          { rotulo: 'rejeitada(s)', valor: l.rejeitadas, classe: 'rejeitada' },
        ] })), { largura: larguraDe('rel-grafico-bairros') }),
        legenda(CLASSES_STATUS.map((c) => ({ rotulo: ROTULO_STATUS[c], classe: c })), { horizontal: true }));
      return linhas;
    },
    textoVazio: 'Ainda não há ocorrências para o relatório.',
    desenhar: (b) => el('div', { class: 'linha' },
      el('div', { class: 'rel-info' },
        el('strong', {}, b.bairro),
        el('div', { class: 'pequeno' },
          `${b.total} no total · ${b.abertas} aberta(s) · ${b.em_analise} em análise · ` +
          `${b.resolvidas} resolvida(s) · ${b.rejeitadas} rejeitada(s)`))),
  });

  const tempoMedio = montarLista($('rel-tempo'), {
    carregar: async () => {
      const cats = await api('/relatorios/tempo-medio');
      $('rel-grafico-tempo').replaceChildren(
        metas(cats.map((c) => ({ rotulo: c.categoria, valor: c.tempo_medio_dias, meta: c.prazo_dias })), { largura: larguraDe('rel-grafico-tempo') }),
        legenda([{ rotulo: 'Dentro do prazo', classe: 'dentro' }, { rotulo: 'Acima do prazo', classe: 'acima' }], { horizontal: true }));
      return cats;
    },
    textoVazio: 'Nenhuma categoria cadastrada.',
    desenhar: (c) => {
      const acimaDaMedia = c.tempo_medio_dias !== null && c.tempo_medio_dias > c.prazo_dias;
      const alertas = [];
      if (acimaDaMedia) alertas.push('média acima do prazo');
      if (c.resolvidas_fora_do_prazo > 0) alertas.push(`${c.resolvidas_fora_do_prazo} resolvida(s) fora do prazo`);
      if (c.em_atraso > 0) alertas.push(`${c.em_atraso} em atraso`);
      return el('div', { class: 'linha' },
        el('div', { class: 'rel-info' },
          el('strong', {}, c.categoria),
          el('div', { class: 'pequeno' },
            `Prazo de ${c.prazo_dias} dias · ${c.resolvidas} resolvida(s) · ` +
            `tempo médio: ${c.tempo_medio_dias === null ? 'sem resolvidas' : `${numeroBR(c.tempo_medio_dias)} dias`}`),
          el('div', { class: 'situacao' }, alertas.length ? `Atenção: ${alertas.join(' · ')}` : 'Sem atrasos')));
    },
  });
  return Promise.all([porBairro, tempoMedio]);
}
