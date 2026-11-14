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

module.exports = { buscarPorEmail, inserir };
