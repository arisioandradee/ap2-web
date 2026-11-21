const db = require('./conexao');

// Camada de dados: SOMENTE SQL parametrizado (nunca concatenar valores).

function buscarPorEmail(email) {
  return db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
}

function inserir({ nome, email, senhaHash, papel }) {
  const r = db
    .prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)')
    .run(nome, email, senhaHash, papel);
  return Number(r.lastInsertRowid);
}

// Somente colunas publicas: o hash da senha nunca sai da camada de dados por aqui.
function listarPorPapel(papel) {
  return db
    .prepare('SELECT id, nome, email, criado_em FROM usuarios WHERE papel = ? ORDER BY nome')
    .all(papel);
}

module.exports = { buscarPorEmail, inserir, listarPorPapel };
