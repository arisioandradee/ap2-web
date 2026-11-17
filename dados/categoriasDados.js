const db = require('./conexao');

function listar() {
  return db.prepare('SELECT id, nome, prazo_dias FROM categorias ORDER BY nome').all();
}

function buscarPorId(id) {
  return db.prepare('SELECT id, nome, prazo_dias FROM categorias WHERE id = ?').get(id);
}

function inserir({ nome, prazoDias }) {
  const r = db.prepare('INSERT INTO categorias (nome, prazo_dias) VALUES (?, ?)').run(nome, prazoDias);
  return Number(r.lastInsertRowid);
}

function atualizar(id, { nome, prazoDias }) {
  db.prepare('UPDATE categorias SET nome = ?, prazo_dias = ? WHERE id = ?').run(nome, prazoDias, id);
}

function remover(id) {
  db.prepare('DELETE FROM categorias WHERE id = ?').run(id);
}

function contarOcorrencias(id) {
  return db.prepare('SELECT COUNT(*) AS total FROM ocorrencias WHERE categoria_id = ?').get(id).total;
}

module.exports = { listar, buscarPorId, inserir, atualizar, remover, contarOcorrencias };
