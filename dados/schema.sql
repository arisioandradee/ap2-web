-- Modelo de dados do Zela (SQLite). Idempotente: pode rodar varias vezes.
-- Datas: DATETIME guardado como texto ISO, com CHECK que rejeita data invalida.

CREATE TABLE IF NOT EXISTS usuarios (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nome        TEXT     NOT NULL,
  email       TEXT     NOT NULL UNIQUE,
  senha_hash  TEXT     NOT NULL,
  papel       TEXT     NOT NULL CHECK (papel IN ('morador', 'agente')),
  criado_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categorias (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nome        TEXT    NOT NULL UNIQUE,
  prazo_dias  INTEGER NOT NULL CHECK (prazo_dias > 0)
);

CREATE TABLE IF NOT EXISTS ocorrencias (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  autor_id      INTEGER  NOT NULL REFERENCES usuarios (id),
  categoria_id  INTEGER  NOT NULL REFERENCES categorias (id),
  titulo        TEXT     NOT NULL CHECK (length(titulo) BETWEEN 5 AND 100),
  descricao     TEXT     NOT NULL CHECK (length(descricao) BETWEEN 10 AND 1000),
  bairro        TEXT     NOT NULL,
  endereco      TEXT     NOT NULL,
  status        TEXT     NOT NULL DEFAULT 'aberta'
                CHECK (status IN ('aberta', 'em_analise', 'resolvida', 'rejeitada')),
  criado_em     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP CHECK (datetime(criado_em) IS NOT NULL),
  resolvido_em  DATETIME CHECK (resolvido_em IS NULL OR datetime(resolvido_em) IS NOT NULL)
);

-- Historico de mudancas de status (quem mudou, de que para que, com qual comentario).
CREATE TABLE IF NOT EXISTS atualizacoes (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  ocorrencia_id    INTEGER  NOT NULL REFERENCES ocorrencias (id),
  agente_id        INTEGER  NOT NULL REFERENCES usuarios (id),
  status_anterior  TEXT     NOT NULL,
  status_novo      TEXT     NOT NULL,
  comentario       TEXT,
  criado_em        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- REGRA NO BANCO: o mesmo morador nao mantem duas ocorrencias ATIVAS da mesma
-- categoria no mesmo endereco. Parcial (WHERE): resolvida/rejeitada liberam o endereco.
CREATE UNIQUE INDEX IF NOT EXISTS ux_ocorrencia_ativa_duplicada
  ON ocorrencias (autor_id, categoria_id, endereco)
  WHERE status IN ('aberta', 'em_analise');

CREATE INDEX IF NOT EXISTS ix_ocorrencias_autor ON ocorrencias (autor_id);
CREATE INDEX IF NOT EXISTS ix_ocorrencias_bairro ON ocorrencias (bairro);
CREATE INDEX IF NOT EXISTS ix_atualizacoes_ocorrencia ON atualizacoes (ocorrencia_id);
