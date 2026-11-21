// Testes das funcoes puras de formatacao e de prazo (publico/js/formatar.js).
import test from 'node:test';
import assert from 'node:assert';
import {
  ROTULO_STATUS, ROTULO_PAPEL, iniciaisDe, formatarData, paraData, formatarDataHora, numeroBR, descreverPrazo,
} from '../../publico/js/formatar.js';

test('iniciaisDe: primeira e ultima palavra do nome, em maiusculas (avatar)', () => {
  assert.strictEqual(iniciaisDe('Maria Moradora'), 'MM');
  assert.strictEqual(iniciaisDe('Carla de Souza Agente'), 'CA');
  assert.strictEqual(iniciaisDe('  joão   morador  '), 'JM');
  assert.strictEqual(iniciaisDe('Paulo'), 'PA');       // uma palavra: as duas primeiras letras
  assert.strictEqual(iniciaisDe('Z'), 'ZZ');
});

test('iniciaisDe: nome vazio ou invalido nao quebra', () => {
  for (const entrada of ['', '   ', null, undefined]) assert.strictEqual(iniciaisDe(entrada), '?');
});

test('ROTULO_PAPEL: nome amigavel de cada papel', () => {
  assert.deepStrictEqual(ROTULO_PAPEL, { morador: 'Morador', agente: 'Agente da prefeitura' });
});

test('formatarData: "AAAA-MM-DD hh:mm:ss" vira "DD/MM/AAAA"', () => {
  assert.strictEqual(formatarData('2026-11-14 10:00:00'), '14/11/2026');
  assert.strictEqual(formatarData('2026-01-05'), '05/01/2026');
});

test('paraData: o texto do banco e UTC (independe do fuso da maquina)', () => {
  assert.strictEqual(paraData('2026-11-14 10:00:00').toISOString(), '2026-11-14T10:00:00.000Z');
});

test('formatarDataHora: formato brasileiro com data e hora', () => {
  assert.match(formatarDataHora('2026-11-14 13:00:00'), /^14\/11\/2026,? \d{2}:\d{2}$/);
});

test('numeroBR: uma casa decimal com virgula', () => {
  assert.strictEqual(numeroBR(4), '4,0');
  assert.strictEqual(numeroBR(25), '25,0');
  assert.strictEqual(numeroBR('3.26'), '3,3');
});

test('ROTULO_STATUS cobre os quatro status do banco', () => {
  assert.deepStrictEqual(Object.keys(ROTULO_STATUS), ['aberta', 'em_analise', 'resolvida', 'rejeitada']);
  assert.strictEqual(ROTULO_STATUS.em_analise, 'Em análise');
});

// ---- descreverPrazo: "agora" fixo para o resultado nao depender do dia em que o teste roda
const AGORA = Date.UTC(2026, 10, 14, 13, 0, 0); // 14/11/2026 13:00 UTC
const base = { criado_em: '2026-11-10 13:00:00', resolvido_em: null, status: 'aberta' }; // criada ha 4 dias

test('descreverPrazo: ocorrencia ativa dentro do prazo mostra quantos dias restam', () => {
  const r = descreverPrazo({ ...base, prazo_dias: 7 }, AGORA);
  assert.strictEqual(r.texto, 'Prazo de 7 dias: 4 decorrido(s), restam 3.');
  assert.strictEqual(r.classe, '');
});

test('descreverPrazo: no ultimo dia do prazo ainda nao esta em atraso', () => {
  const r = descreverPrazo({ ...base, prazo_dias: 4 }, AGORA);
  assert.strictEqual(r.texto, 'Prazo de 4 dias: 4 decorrido(s), restam 0.');
  assert.strictEqual(r.classe, '');
});

test('descreverPrazo: ocorrencia ativa que passou do prazo esta em atraso', () => {
  const r = descreverPrazo({ ...base, status: 'em_analise', prazo_dias: 3 }, AGORA);
  assert.strictEqual(r.texto, 'Em atraso: 4 dias decorridos (prazo de 3).');
  assert.strictEqual(r.classe, 'atrasada');
});

test('descreverPrazo: resolvida dentro e fora do prazo', () => {
  const resolvida = { ...base, status: 'resolvida', resolvido_em: '2026-11-14 13:00:00' }; // 4 dias
  const dentro = descreverPrazo({ ...resolvida, prazo_dias: 5 }, AGORA);
  assert.match(dentro.texto, /Resolvida em 4 dia\(s\).*\(dentro do prazo\)/);
  assert.strictEqual(dentro.classe, 'ok');
  const fora = descreverPrazo({ ...resolvida, prazo_dias: 3 }, AGORA);
  assert.match(fora.texto, /\(fora do prazo\)/);
  assert.strictEqual(fora.classe, 'atrasada');
});

test('descreverPrazo: rejeitada informa so o tempo, sem julgar o prazo', () => {
  const r = descreverPrazo(
    { ...base, status: 'rejeitada', resolvido_em: '2026-11-12 13:00:00', prazo_dias: 1 }, AGORA);
  assert.strictEqual(r.texto, 'Rejeitada após 2 dia(s).');
  assert.strictEqual(r.classe, '');
});

test('descreverPrazo: sem "agora" usa o relogio real (ocorrencia criada agora esta no prazo)', () => {
  const criada = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const r = descreverPrazo({ criado_em: criada, resolvido_em: null, status: 'aberta', prazo_dias: 7 });
  assert.match(r.texto, /^Prazo de 7 dias: 0 decorrido\(s\), restam 7\.$/);
});
