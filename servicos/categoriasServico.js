// Camada de servico: regras das categorias de ocorrencia e seus prazos.

const categorias = require('../dados/categoriasDados');
const { ErroApp } = require('./erros');

/**
 * Valida os campos de uma categoria.
 *
 * @param {{nome: string, prazoDias: number}} corpo corpo recebido
 * @returns {{nome: string, prazoDias: number}} campos limpos
 * @throws {ErroApp} 400 com a lista de problemas
 */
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

/**
 * Busca a categoria e falha se ela nao existir.
 *
 * @param {number} id id da categoria
 * @returns {object} a categoria encontrada
 * @throws {ErroApp} 404 se nao existir
 */
function exigirExistente(id) {
  const c = categorias.buscarPorId(id);
  if (!c) throw new ErroApp(404, 'Categoria não encontrada');
  return c;
}

/**
 * Executa uma gravacao e traduz o nome repetido em erro de negocio.
 * O UNIQUE do banco garante a regra mesmo com duas requisicoes simultaneas; sem esta traducao seria um 500.
 *
 * @param {Function} operacao gravacao a executar
 * @returns {*} o retorno da operacao
 * @throws {ErroApp} 409 se ja existir categoria com o mesmo nome
 */
function gravarComNomeUnico(operacao) {
  try {
    return operacao();
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, 'Já existe uma categoria com esse nome');
    throw e;
  }
}

/**
 * @returns {object[]} todas as categorias, em ordem de nome
 */
const listar = () => categorias.listar();
/**
 * @param {number} id id da categoria
 * @returns {object} a categoria
 * @throws {ErroApp} 404 se nao existir
 */
const obter = (id) => exigirExistente(id);

/**
 * Cria uma categoria.
 *
 * @param {{nome: string, prazoDias: number}} corpo corpo recebido
 * @returns {object} a categoria criada
 * @throws {ErroApp} 400 campos invalidos; 409 nome repetido
 */
function criar(corpo) {
  const dados = validar(corpo);
  return gravarComNomeUnico(() => categorias.buscarPorId(categorias.inserir(dados)));
}

/**
 * Altera o nome e o prazo de uma categoria.
 *
 * @param {number} id id da categoria
 * @param {{nome: string, prazoDias: number}} corpo novos valores
 * @returns {object} a categoria atualizada
 * @throws {ErroApp} 400 campos invalidos; 404 nao existe; 409 nome repetido
 */
function atualizar(id, corpo) {
  exigirExistente(id);
  const dados = validar(corpo);
  gravarComNomeUnico(() => categorias.atualizar(id, dados));
  return categorias.buscarPorId(id);
}

/**
 * Remove uma categoria sem uso.
 * REGRA R8: categoria com ocorrencias nao pode ser removida (preserva o historico e o relatorio).
 *
 * @param {number} id id da categoria
 * @returns {void}
 * @throws {ErroApp} 404 nao existe; 409 se houver ocorrencias na categoria
 */
function remover(id) {
  exigirExistente(id);
  // REGRA R8 verificada aqui (a chave estrangeira do banco e a ultima barreira).
  if (categorias.contarOcorrencias(id) > 0)
    throw new ErroApp(409, 'Categoria possui ocorrências e não pode ser removida');
  categorias.remover(id);
}

module.exports = { listar, obter, criar, atualizar, remover };
