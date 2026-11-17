const categorias = require('../dados/categoriasDados');
const { ErroApp } = require('./erros');

function validar(corpo) {
  const { nome, prazoDias } = corpo || {};
  const erros = [];
  if (typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 60)
    erros.push('nome deve ter de 2 a 60 caracteres');
  if (!Number.isInteger(prazoDias) || prazoDias < 1 || prazoDias > 365)
    erros.push('prazoDias deve ser inteiro entre 1 e 365');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);
  return { nome: nome.trim(), prazoDias };
}

function exigirExistente(id) {
  const c = categorias.buscarPorId(id);
  if (!c) throw new ErroApp(404, 'Categoria não encontrada');
  return c;
}

// O nome e UNIQUE no banco: a violacao vira 409 em vez de 500.
function gravarComNomeUnico(operacao) {
  try {
    return operacao();
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, 'Já existe uma categoria com esse nome');
    throw e;
  }
}

const listar = () => categorias.listar();
const obter = (id) => exigirExistente(id);

function criar(corpo) {
  const dados = validar(corpo);
  return gravarComNomeUnico(() => categorias.buscarPorId(categorias.inserir(dados)));
}

function atualizar(id, corpo) {
  exigirExistente(id);
  const dados = validar(corpo);
  gravarComNomeUnico(() => categorias.atualizar(id, dados));
  return categorias.buscarPorId(id);
}

// REGRA: nao se remove categoria que ja tem ocorrencias (preserva o historico e o relatorio).
function remover(id) {
  exigirExistente(id);
  if (categorias.contarOcorrencias(id) > 0)
    throw new ErroApp(409, 'Categoria possui ocorrências e não pode ser removida');
  categorias.remover(id);
}

module.exports = { listar, obter, criar, atualizar, remover };
