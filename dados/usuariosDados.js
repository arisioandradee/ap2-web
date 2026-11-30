// Camada de dados: SQL da tabela usuarios.

const db = require('./conexao');

// Camada de dados: SOMENTE SQL parametrizado (nunca concatenar valores).

/**
 * @param {string} email e-mail ja normalizado
 * @returns {object|undefined} o usuario com o hash da senha (uso exclusivo do login e do cadastro)
 */
function buscarPorEmail(email) {
  return db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
}

/**
 * @param {{nome: string, email: string, senhaHash: string, papel: string}} usuario
 * @returns {number} id criado
 * @throws {SqliteError} SQLITE_CONSTRAINT_UNIQUE se o e-mail ja existir
 */
function inserir({ nome, email, senhaHash, papel }) {
  const r = db
    .prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)')
    .run(nome, email, senhaHash, papel);
  return Number(r.lastInsertRowid);
}

/**
 * SEGURANCA: seleciona so colunas publicas; o hash da senha nao sai por aqui.
 *
 * @param {string} papel 'morador' ou 'agente'
 * @returns {object[]} usuarios do papel, em ordem de nome
 */
function listarPorPapel(papel) {
  return db
    .prepare('SELECT id, nome, email, criado_em FROM usuarios WHERE papel = ? ORDER BY nome')
    .all(papel);
}

module.exports = { buscarPorEmail, inserir, listarPorPapel };
