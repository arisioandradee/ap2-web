const ocorrencias = require('../dados/ocorrenciasDados');
const { ErroApp, naoImplementado } = require('./erros');

const STATUS = ['aberta', 'em_analise', 'resolvida', 'rejeitada'];

// IMPLEMENTADO (exemplo do padrao): o morador so enxerga o que e dele;
// o agente enxerga tudo. O filtro vem do TOKEN, nunca de parametro da requisicao.
function listar(usuario, { status, bairro } = {}) {
  if (status && !STATUS.includes(status)) throw new ErroApp(400, 'status inválido');
  return ocorrencias.listar({
    autorId: usuario.papel === 'morador' ? usuario.sub : undefined,
    status,
    bairro,
  });
}

// ---------------------------------------------------------------------------
// PENDENTE: cada funcao abaixo e uma tarefa da equipe (veja as issues no CHECKLIST).
// ---------------------------------------------------------------------------

// POST /ocorrencias (morador)
// - validar titulo (5-100), descricao (10-1000), bairro, endereco, categoriaId existente (400)
// - normalizar o endereco (minusculas, sem espacos nas pontas) antes de gravar
// - REGRA: ocorrencia ativa duplicada (mesmo autor + categoria + endereco) -> 409
//   (o indice ux_ocorrencia_ativa_duplicada do banco e a ultima barreira)
// - autorId vem do token (usuario.sub), nunca do corpo
function criar(_usuario, _corpo) { naoImplementado(); }

// PUT /ocorrencias/:id (morador)
// - REGRA: so o autor edita (403) e somente enquanto estiver "aberta" (409)
function atualizar(_usuario, _id, _corpo) { naoImplementado(); }

// PATCH /ocorrencias/:id/status (agente)
// - REGRA: o status so avanca: aberta -> em_analise -> resolvida | rejeitada;
//   resolvida e rejeitada sao finais (409 para qualquer outra transicao)
// - REGRA: rejeitar exige comentario/justificativa (400); resolver exige comentario de resposta
// - gravar em "atualizacoes" e preencher resolvido_em, tudo em UMA transacao
function mudarStatus(_usuario, _id, _corpo) { naoImplementado(); }

// DELETE /ocorrencias/:id (morador)
// - REGRA: so o autor remove (403) e somente se estiver "aberta" (409)
function remover(_usuario, _id) { naoImplementado(); }

// GET /ocorrencias/:id e GET /ocorrencias/:id/historico
// - morador so ve a propria (403 para as de outros); agente ve todas
function obter(_usuario, _id) { naoImplementado(); }
function historico(_usuario, _id) { naoImplementado(); }

// GET /relatorios/por-bairro e GET /relatorios/tempo-medio (agente)
// - AGREGACAO: GROUP BY bairro/status e media de (resolvido_em - criado_em) por categoria,
//   destacando as que estouraram o prazo da categoria
function relatorioPorBairro() { naoImplementado(); }
function relatorioTempoMedio() { naoImplementado(); }

module.exports = {
  listar, criar, atualizar, mudarStatus, remover, obter, historico,
  relatorioPorBairro, relatorioTempoMedio,
};
