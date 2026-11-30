// Camada de dados: abre o banco SQLite e garante o esquema (schema.sql).

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// DB_FILE=':memory:' e usado nos testes automatizados.
const arquivo = process.env.DB_FILE || path.join(__dirname, 'zela.db');

const db = new Database(arquivo);
db.pragma('foreign_keys = ON'); // SQLite so respeita FK se ligarmos isto
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

module.exports = db;
