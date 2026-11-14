const db = require('./conexao');

function listar() {
  return db.prepare('SELECT id, nome, prazo_dias FROM categorias ORDER BY nome').all();
}

function buscarPorId(id) {
  return db.prepare('SELECT id, nome, prazo_dias FROM categorias WHERE id = ?').get(id);
}

module.exports = { listar, buscarPorId };
