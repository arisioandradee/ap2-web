// Camada de dados: SQL da tabela categorias.
// SEGURANCA: os valores sempre vao em "?" (consulta parametrizada), o que impede injecao de SQL.

const db = require('./conexao');

/**
 * @returns {object[]} categorias em ordem de nome
 */
function listar() {
  return db.prepare('SELECT id, nome, prazo_dias FROM categorias ORDER BY nome').all();
}

/**
 * @param {number} id
 * @returns {object|undefined} a categoria, se existir
 */
function buscarPorId(id) {
  return db.prepare('SELECT id, nome, prazo_dias FROM categorias WHERE id = ?').get(id);
}

/**
 * @param {{nome: string, prazoDias: number}} categoria
 * @returns {number} id criado
 * @throws {SqliteError} SQLITE_CONSTRAINT_UNIQUE se o nome ja existir
 */
function inserir({ nome, prazoDias }) {
  const r = db.prepare('INSERT INTO categorias (nome, prazo_dias) VALUES (?, ?)').run(nome, prazoDias);
  return Number(r.lastInsertRowid);
}

/**
 * @param {number} id
 * @param {{nome: string, prazoDias: number}} categoria novos valores
 * @returns {void}
 * @throws {SqliteError} SQLITE_CONSTRAINT_UNIQUE se o nome ja existir
 */
function atualizar(id, { nome, prazoDias }) {
  db.prepare('UPDATE categorias SET nome = ?, prazo_dias = ? WHERE id = ?').run(nome, prazoDias, id);
}

/**
 * @param {number} id
 * @returns {void}
 * @throws {SqliteError} SQLITE_CONSTRAINT_FOREIGNKEY se houver ocorrencias apontando para ela
 */
function remover(id) {
  db.prepare('DELETE FROM categorias WHERE id = ?').run(id);
}

/**
 * @param {number} id id da categoria
 * @returns {number} quantas ocorrencias usam a categoria
 */
function contarOcorrencias(id) {
  return db.prepare('SELECT COUNT(*) AS total FROM ocorrencias WHERE categoria_id = ?').get(id).total;
}

module.exports = { listar, buscarPorId, inserir, atualizar, remover, contarOcorrencias };
