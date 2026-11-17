const ocorrencias = require('../dados/ocorrenciasDados');
const categorias = require('../dados/categoriasDados');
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

// POST /ocorrencias (morador)
// REGRA: o mesmo morador nao mantem duas ocorrencias ATIVAS da mesma categoria no mesmo
// endereco (409). O indice ux_ocorrencia_ativa_duplicada do banco e a ultima barreira
// caso duas requisicoes cheguem ao mesmo tempo.
function criar(usuario, corpo) {
  const { categoriaId, titulo, descricao, bairro, endereco } = corpo || {};

  const erros = [];
  if (!Number.isInteger(categoriaId)) erros.push('categoriaId deve ser inteiro');
  if (typeof titulo !== 'string' || titulo.trim().length < 5 || titulo.trim().length > 100)
    erros.push('titulo deve ter de 5 a 100 caracteres');
  if (typeof descricao !== 'string' || descricao.trim().length < 10 || descricao.trim().length > 1000)
    erros.push('descricao deve ter de 10 a 1000 caracteres');
  if (typeof bairro !== 'string' || bairro.trim().length < 2 || bairro.trim().length > 60)
    erros.push('bairro deve ter de 2 a 60 caracteres');
  if (typeof endereco !== 'string' || endereco.trim().length < 5 || endereco.trim().length > 150)
    erros.push('endereco deve ter de 5 a 150 caracteres');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);

  if (!categorias.buscarPorId(categoriaId)) throw new ErroApp(400, 'Categoria inexistente');

  // Normaliza o endereco para a comparacao funcionar ("Rua A,  10" == "rua a, 10").
  const enderecoNormalizado = endereco.trim().replace(/\s+/g, ' ').toLowerCase();
  const dados = {
    autorId: usuario.sub, // vem do TOKEN verificado, nunca do corpo
    categoriaId,
    titulo: titulo.trim(),
    descricao: descricao.trim(),
    bairro: bairro.trim(),
    endereco: enderecoNormalizado,
  };

  const mensagemDuplicada = 'Você já tem uma ocorrência em aberto dessa categoria nesse endereço';
  if (ocorrencias.existeAtivaDuplicada(dados.autorId, categoriaId, enderecoNormalizado))
    throw new ErroApp(409, mensagemDuplicada);

  try {
    return ocorrencias.buscarPorId(ocorrencias.inserir(dados));
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, mensagemDuplicada);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// PENDENTE: as funcoes abaixo ainda nao foram implementadas (respondem 501).
// ---------------------------------------------------------------------------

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
