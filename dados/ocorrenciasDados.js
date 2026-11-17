const db = require('./conexao');

// Camada de dados: SOMENTE SQL parametrizado (nunca concatenar valores).

// SELECT base com JOIN (ocorrencia + autor + categoria).
const SELECT_BASE = `
  SELECT o.id, o.titulo, o.descricao, o.bairro, o.endereco, o.status,
         o.criado_em, o.resolvido_em,
         o.autor_id, u.nome AS autor_nome,
         o.categoria_id, c.nome AS categoria_nome, c.prazo_dias
    FROM ocorrencias o
    JOIN usuarios u   ON u.id = o.autor_id
    JOIN categorias c ON c.id = o.categoria_id`;

function buscarPorId(id) {
  return db.prepare(`${SELECT_BASE} WHERE o.id = ?`).get(id);
}

// Filtros opcionais. Os FRAGMENTOS de SQL sao fixos; so os VALORES vao em "?".
function listar({ autorId, status, bairro }) {
  const condicoes = [];
  const valores = [];
  if (autorId) { condicoes.push('o.autor_id = ?'); valores.push(autorId); }
  if (status)  { condicoes.push('o.status = ?');   valores.push(status); }
  if (bairro)  { condicoes.push('o.bairro = ?');   valores.push(bairro); }
  const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
  return db.prepare(`${SELECT_BASE} ${where} ORDER BY o.criado_em DESC, o.id DESC`).all(...valores);
}

function inserir({ autorId, categoriaId, titulo, descricao, bairro, endereco }) {
  const r = db
    .prepare(
      `INSERT INTO ocorrencias (autor_id, categoria_id, titulo, descricao, bairro, endereco)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(autorId, categoriaId, titulo, descricao, bairro, endereco);
  return Number(r.lastInsertRowid);
}

// Ja existe ocorrencia ATIVA (aberta ou em analise) do mesmo autor, na mesma categoria e endereco?
function existeAtivaDuplicada(autorId, categoriaId, endereco) {
  return !!db
    .prepare(
      `SELECT 1 FROM ocorrencias
        WHERE autor_id = ? AND categoria_id = ? AND endereco = ?
          AND status IN ('aberta', 'em_analise')`
    )
    .get(autorId, categoriaId, endereco);
}

// TODO: atualizar, atualizarStatus (com registro em "atualizacoes"
// dentro de uma transacao), remover, historico, relatorios (agregacao).

module.exports = { buscarPorId, listar, inserir, existeAtivaDuplicada };
