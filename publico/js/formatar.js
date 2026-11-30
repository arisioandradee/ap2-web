// Funcoes puras de formatacao e de calculo de prazo. Ficam separadas do app.js (que mexe no DOM)
// para poderem ser testadas sem navegador (ver testes/front).

export const ROTULO_STATUS = {
  aberta: 'Aberta',
  em_analise: 'Em análise',
  resolvida: 'Resolvida',
  rejeitada: 'Rejeitada',
};

// Ordem em que os status aparecem nos graficos e legendas.
export const CLASSES_STATUS = ['aberta', 'em_analise', 'resolvida', 'rejeitada'];

export const ROTULO_PAPEL = {
  morador: 'Morador',
  agente: 'Agente da prefeitura',
};

// "Maria da Silva" -> "MS" (primeira e ultima palavra); "Maria" -> "MA"; vazio -> "?"
export function iniciaisDe(nome) {
  const palavras = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return '?';
  const primeira = palavras[0];
  const ultima = palavras.length > 1 ? palavras[palavras.length - 1] : primeira.slice(1) || primeira;
  return (primeira[0] + ultima[0]).toUpperCase();
}

export const DIA_MS = 86400000;

// "2026-11-14 10:00:00" -> "14/11/2026" (so a data, como veio do banco)
export function formatarData(texto) {
  const [a, m, d] = texto.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

// O banco guarda "2026-11-14 10:00:00" em UTC; convertemos para o horario local ao exibir.
export const paraData = (texto) => new Date(`${texto.replace(' ', 'T')}Z`);

export const formatarDataHora = (texto) =>
  paraData(texto).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// 4 -> "4,0" (uma casa decimal, no formato brasileiro)
export const numeroBR = (n) =>
  Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Situacao do prazo da categoria (mesma conta do relatorio de tempo medio).
// "agora" e um parametro so para os testes poderem fixar a data.
export function descreverPrazo(o, agora = Date.now()) {
  const criada = paraData(o.criado_em);
  if (o.resolvido_em) {
    const dias = Math.max(0, Math.round((paraData(o.resolvido_em) - criada) / DIA_MS));
    if (o.status === 'rejeitada') return { texto: `Rejeitada após ${dias} dia(s).`, classe: '' };
    const dentro = dias <= o.prazo_dias;
    return {
      texto: `Resolvida em ${dias} dia(s); prazo da categoria: ${o.prazo_dias} dias (${dentro ? 'dentro do prazo' : 'fora do prazo'}).`,
      classe: dentro ? 'ok' : 'atrasada',
    };
  }
  const dias = Math.floor((agora - criada) / DIA_MS);
  const restam = o.prazo_dias - dias;
  return restam >= 0
    ? { texto: `Prazo de ${o.prazo_dias} dias: ${dias} decorrido(s), restam ${restam}.`, classe: '' }
    : { texto: `Em atraso: ${dias} dias decorridos (prazo de ${o.prazo_dias}).`, classe: 'atrasada' };
}
