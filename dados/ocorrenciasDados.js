// Camada de dados: SQL das ocorrencias e do historico (JOIN, agregacoes e transacoes).
// SEGURANCA: nenhum valor e concatenado no SQL. Onde ha ${...}, o que entra e um pedaco de texto FIXO
// escrito neste arquivo (SELECT base ou condicao com "?"); os valores vao sempre em separado.

const db = require('./conexao');

// SELECT base com JOIN (ocorrencia + autor + categoria).
const SELECT_BASE = `
  SELECT o.id, o.titulo, o.descricao, o.bairro, o.endereco, o.status,
         o.criado_em, o.resolvido_em,
         o.autor_id, u.nome AS autor_nome,
         o.categoria_id, c.nome AS categoria_nome, c.prazo_dias
    FROM ocorrencias o
    JOIN usuarios u   ON u.id = o.autor_id
    JOIN categorias c ON c.id = o.categoria_id`;

/**
 * Uma ocorrencia com o nome do autor e os dados da categoria (JOIN).
 *
 * @param {number} id
 * @returns {object|undefined} a ocorrencia, se existir
 */
function buscarPorId(id) {
  return db.prepare(`${SELECT_BASE} WHERE o.id = ?`).get(id);
}

/**
 * Monta o WHERE dos filtros opcionais.
 * SEGURANCA: os pedacos de SQL sao fixos; o que vem do usuario vai apenas para a lista de valores ("?").
 *
 * @param {{autorId?: number, status?: string, bairro?: string}} filtros
 * @returns {{where: string, valores: Array}} clausula e valores na mesma ordem
 */
function montarFiltro({ autorId, status, bairro }) {
  const condicoes = [];
  const valores = [];
  if (autorId) { condicoes.push('o.autor_id = ?'); valores.push(autorId); }
  if (status)  { condicoes.push('o.status = ?');   valores.push(status); }
  if (bairro)  { condicoes.push('o.bairro = ?');   valores.push(bairro); }
  return { where: condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '', valores };
}

/**
 * Uma pagina da listagem. A ordem e estavel (data e id) para as paginas nao se repetirem.
 *
 * @param {{limite: number, deslocamento: number, autorId?: number, status?: string, bairro?: string}} opcoes
 * @returns {object[]} ocorrencias da pagina
 */
function listar({ limite, deslocamento, ...filtros }) {
  const { where, valores } = montarFiltro(filtros);
  return db
    .prepare(`${SELECT_BASE} ${where} ORDER BY o.criado_em DESC, o.id DESC LIMIT ? OFFSET ?`)
    .all(...valores, limite, deslocamento);
}

/**
 * @param {{autorId?: number, status?: string, bairro?: string}} filtros os mesmos da listagem
 * @returns {number} total de registros, para calcular as paginas
 */
function contar(filtros) {
  const { where, valores } = montarFiltro(filtros);
  return db.prepare(`SELECT COUNT(*) AS total FROM ocorrencias o ${where}`).get(...valores).total;
}

/**
 * @param {{autorId: number, categoriaId: number, titulo: string, descricao: string, bairro: string, endereco: string}} dados
 * @returns {number} id criado
 * @throws {SqliteError} SQLITE_CONSTRAINT_UNIQUE se violar o indice de ocorrencia ativa duplicada
 */
function inserir({ autorId, categoriaId, titulo, descricao, bairro, endereco }) {
  const r = db
    .prepare(
      `INSERT INTO ocorrencias (autor_id, categoria_id, titulo, descricao, bairro, endereco)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(autorId, categoriaId, titulo, descricao, bairro, endereco);
  return Number(r.lastInsertRowid);
}

/**
 * Procura ocorrencia ATIVA (aberta ou em analise) do mesmo autor, categoria e endereco.
 *
 * @param {number} autorId
 * @param {number} categoriaId
 * @param {string} endereco endereco ja normalizado
 * @param {number} [ignorarId=0] ocorrencia a ignorar ao editar (os ids comecam em 1)
 * @returns {boolean} true se ja existir
 */
function existeAtivaDuplicada(autorId, categoriaId, endereco, ignorarId = 0) {
  return !!db
    .prepare(
      `SELECT 1 FROM ocorrencias
        WHERE autor_id = ? AND categoria_id = ? AND endereco = ?
          AND status IN ('aberta', 'em_analise') AND id <> ?`
    )
    .get(autorId, categoriaId, endereco, ignorarId);
}

/**
 * @param {number} id
 * @param {{categoriaId: number, titulo: string, descricao: string, bairro: string, endereco: string}} dados
 * @returns {void}
 * @throws {SqliteError} SQLITE_CONSTRAINT_UNIQUE se virar uma duplicata ativa
 */
function atualizar(id, { categoriaId, titulo, descricao, bairro, endereco }) {
  db.prepare(
    `UPDATE ocorrencias
        SET categoria_id = ?, titulo = ?, descricao = ?, bairro = ?, endereco = ?
      WHERE id = ?`
  ).run(categoriaId, titulo, descricao, bairro, endereco, id);
}

/**
 * Apaga o historico e a ocorrencia na mesma transacao: ou os dois, ou nenhum.
 *
 * @param {number} id
 * @returns {void}
 */
const remover = db.transaction((id) => {
  db.prepare('DELETE FROM atualizacoes WHERE ocorrencia_id = ?').run(id);
  db.prepare('DELETE FROM ocorrencias WHERE id = ?').run(id);
});

/**
 * REGRA R7: muda o status e grava o historico na MESMA transacao.
 * O "AND status = ?" existe para o caso de duas pessoas mudarem ao mesmo tempo: se o status ja nao
 * for o que o servico conferiu, nada e gravado.
 *
 * @param {{id: number, agenteId: number, statusAnterior: string, statusNovo: string, comentario: string|null, finalizada: boolean}} mudanca
 * "finalizada" (resolvida ou rejeitada) preenche resolvido_em
 * @returns {boolean} false se a ocorrencia mudou no meio do caminho
 */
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

/**
 * Historico de uma ocorrencia, com o nome do agente de cada mudanca (JOIN).
 *
 * @param {number} ocorrenciaId
 * @returns {object[]} mudancas em ordem de criacao
 */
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

/**
 * AGREGACAO: ocorrencias por bairro, com a contagem em cada status (GROUP BY + SUM).
 *
 * @returns {object[]} bairros do que tem mais para o que tem menos
 */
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

/**
 * AGREGACAO: tempo medio de resolucao por categoria, comparado ao prazo.
 * LEFT JOIN para a categoria sem nenhuma resolvida continuar aparecendo (resolvidas = 0).
 * "em_atraso" conta as ainda ativas que passaram do prazo.
 *
 * @returns {object[]} uma linha por categoria
 */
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

// ---------------------------------------------------------------- resumo e serie (graficos)
// Todas aceitam { autorId }: com autorId (morador) so contam as dele; sem, contam tudo (agente).
// Os fragmentos de SQL sao fixos; so os VALORES vao em "?".

/**
 * Contagem por status, ocorrencias em atraso, tempo medio e total por categoria.
 *
 * @param {{autorId?: number}} opcoes com autorId (morador) conta so as dele
 * @returns {{porStatus: object[], emAtraso: number, tempoMedioDias: number|null, porCategoria: object[]}}
 */
function resumo({ autorId } = {}) {
  const valores = autorId ? [autorId] : [];
  const e = autorId ? ' AND o.autor_id = ?' : '';           // acrescenta ao WHERE que ja existe
  const onde = autorId ? ' WHERE o.autor_id = ?' : '';      // abre um WHERE novo

  const porStatus = db
    .prepare(`SELECT o.status, COUNT(*) AS total FROM ocorrencias o${onde} GROUP BY o.status`)
    .all(...valores);

  const emAtraso = db
    .prepare(
      `SELECT COUNT(*) AS n
         FROM ocorrencias o JOIN categorias c ON c.id = o.categoria_id
        WHERE o.status IN ('aberta', 'em_analise')
          AND julianday('now') - julianday(o.criado_em) > c.prazo_dias${e}`
    )
    .get(...valores).n;

  const tempoMedioDias = db
    .prepare(
      `SELECT ROUND(AVG(julianday(o.resolvido_em) - julianday(o.criado_em)), 1) AS media
         FROM ocorrencias o WHERE o.status = 'resolvida'${e}`
    )
    .get(...valores).media;

  // LEFT JOIN: categoria sem nenhuma ocorrencia continua aparecendo (total 0)
  const porCategoria = db
    .prepare(
      `SELECT c.nome AS categoria, COUNT(o.id) AS total
         FROM categorias c
         LEFT JOIN ocorrencias o ON o.categoria_id = c.id${autorId ? ' AND o.autor_id = ?' : ''}
        GROUP BY c.id, c.nome
        ORDER BY total DESC, c.nome`
    )
    .all(...valores);

  return { porStatus, emAtraso, tempoMedioDias, porCategoria };
}

/**
 * Quantas ocorrencias foram criadas e quantas resolvidas em cada dia (datas em UTC).
 *
 * @param {{autorId?: number, desde: string}} opcoes "desde" no formato AAAA-MM-DD
 * @returns {{criadas: object[], resolvidas: object[]}} somente os dias com movimento
 */
function serieDiaria({ autorId, desde } = {}) {
  const e = autorId ? ' AND o.autor_id = ?' : '';
  const criadas = db
    .prepare(
      `SELECT date(o.criado_em) AS dia, COUNT(*) AS total FROM ocorrencias o
        WHERE date(o.criado_em) >= ?${e} GROUP BY dia`
    )
    .all(desde, ...(autorId ? [autorId] : []));
  const resolvidas = db
    .prepare(
      `SELECT date(o.resolvido_em) AS dia, COUNT(*) AS total FROM ocorrencias o
        WHERE o.status = 'resolvida' AND date(o.resolvido_em) >= ?${e} GROUP BY dia`
    )
    .all(desde, ...(autorId ? [autorId] : []));
  return { criadas, resolvidas };
}

module.exports = {
  buscarPorId, listar, contar, inserir, existeAtivaDuplicada, atualizar, remover,
  mudarStatusComHistorico, historico, relatorioPorBairro, relatorioTempoMedio,
  resumo, serieDiaria,
};
