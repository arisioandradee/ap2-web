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
function montarFiltro({ autorId, status, bairro }) {
  const condicoes = [];
  const valores = [];
  if (autorId) { condicoes.push('o.autor_id = ?'); valores.push(autorId); }
  if (status)  { condicoes.push('o.status = ?');   valores.push(status); }
  if (bairro)  { condicoes.push('o.bairro = ?');   valores.push(bairro); }
  return { where: condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '', valores };
}

// Uma PAGINA da listagem. A ordem e estavel (data e id) para as paginas nao se repetirem.
function listar({ limite, deslocamento, ...filtros }) {
  const { where, valores } = montarFiltro(filtros);
  return db
    .prepare(`${SELECT_BASE} ${where} ORDER BY o.criado_em DESC, o.id DESC LIMIT ? OFFSET ?`)
    .all(...valores, limite, deslocamento);
}

// Total de registros com o mesmo filtro (para calcular quantas paginas existem).
function contar(filtros) {
  const { where, valores } = montarFiltro(filtros);
  return db.prepare(`SELECT COUNT(*) AS total FROM ocorrencias o ${where}`).get(...valores).total;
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
// "ignorarId" permite ignorar a propria ocorrencia ao editar (ids comecam em 1).
function existeAtivaDuplicada(autorId, categoriaId, endereco, ignorarId = 0) {
  return !!db
    .prepare(
      `SELECT 1 FROM ocorrencias
        WHERE autor_id = ? AND categoria_id = ? AND endereco = ?
          AND status IN ('aberta', 'em_analise') AND id <> ?`
    )
    .get(autorId, categoriaId, endereco, ignorarId);
}

function atualizar(id, { categoriaId, titulo, descricao, bairro, endereco }) {
  db.prepare(
    `UPDATE ocorrencias
        SET categoria_id = ?, titulo = ?, descricao = ?, bairro = ?, endereco = ?
      WHERE id = ?`
  ).run(categoriaId, titulo, descricao, bairro, endereco, id);
}

// Remove a ocorrencia e o historico dela juntos (ou nada).
const remover = db.transaction((id) => {
  db.prepare('DELETE FROM atualizacoes WHERE ocorrencia_id = ?').run(id);
  db.prepare('DELETE FROM ocorrencias WHERE id = ?').run(id);
});

// Muda o status e grava o historico na MESMA transacao: ou tudo, ou nada.
// O "AND status = ?" garante que ninguem alterou a ocorrencia entre a checagem do
// servico e a gravacao; se alterou, nada e gravado e a funcao devolve false.
// "finalizada" (resolvida/rejeitada) preenche resolvido_em.
const mudarStatusComHistorico = db.transaction(
  ({ id, agenteId, statusAnterior, statusNovo, comentario, finalizada }) => {
    const r = db
      .prepare(
        `UPDATE ocorrencias
            SET status = ?,
                resolvido_em = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE resolvido_em END
          WHERE id = ? AND status = ?`
      )
      .run(statusNovo, finalizada ? 1 : 0, id, statusAnterior);
    if (r.changes === 0) return false;

    db.prepare(
      `INSERT INTO atualizacoes (ocorrencia_id, agente_id, status_anterior, status_novo, comentario)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, agenteId, statusAnterior, statusNovo, comentario);
    return true;
  }
);

// Historico de mudancas de status de uma ocorrencia (JOIN com o agente que mudou).
function historico(ocorrenciaId) {
  return db
    .prepare(
      `SELECT a.id, a.status_anterior, a.status_novo, a.comentario, a.criado_em,
              a.agente_id, u.nome AS agente_nome
         FROM atualizacoes a
         JOIN usuarios u ON u.id = a.agente_id
        WHERE a.ocorrencia_id = ?
        ORDER BY a.id`
    )
    .all(ocorrenciaId);
}

// AGREGACAO 1: ocorrencias por bairro, com a contagem em cada status.
function relatorioPorBairro() {
  return db
    .prepare(
      `SELECT bairro,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'aberta'     THEN 1 ELSE 0 END) AS abertas,
              SUM(CASE WHEN status = 'em_analise' THEN 1 ELSE 0 END) AS em_analise,
              SUM(CASE WHEN status = 'resolvida'  THEN 1 ELSE 0 END) AS resolvidas,
              SUM(CASE WHEN status = 'rejeitada'  THEN 1 ELSE 0 END) AS rejeitadas
         FROM ocorrencias
        GROUP BY bairro
        ORDER BY total DESC, bairro`
    )
    .all();
}

// AGREGACAO 2: tempo medio de resolucao por categoria, comparado ao prazo da categoria.
// LEFT JOIN: categoria sem nenhuma ocorrencia resolvida continua aparecendo (resolvidas = 0).
// em_atraso: ocorrencias ainda ativas que ja passaram do prazo da categoria.
function relatorioTempoMedio() {
  return db
    .prepare(
      `SELECT c.id AS categoria_id, c.nome AS categoria, c.prazo_dias,
              COUNT(o.id) AS resolvidas,
              ROUND(AVG(julianday(o.resolvido_em) - julianday(o.criado_em)), 1) AS tempo_medio_dias,
              COALESCE(SUM(CASE WHEN julianday(o.resolvido_em) - julianday(o.criado_em) > c.prazo_dias
                                THEN 1 ELSE 0 END), 0) AS resolvidas_fora_do_prazo,
              (SELECT COUNT(*) FROM ocorrencias a
                WHERE a.categoria_id = c.id
                  AND a.status IN ('aberta', 'em_analise')
                  AND julianday('now') - julianday(a.criado_em) > c.prazo_dias) AS em_atraso
         FROM categorias c
         LEFT JOIN ocorrencias o ON o.categoria_id = c.id AND o.status = 'resolvida'
        GROUP BY c.id, c.nome, c.prazo_dias
        ORDER BY c.nome`
    )
    .all();
}

module.exports = {
  buscarPorId, listar, contar, inserir, existeAtivaDuplicada, atualizar, remover,
  mudarStatusComHistorico, historico, relatorioPorBairro, relatorioTempoMedio,
};
