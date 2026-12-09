// Banco embarcado: um único arquivo SQLite aberto pelo módulo nativo node:sqlite.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(here, '..');
const migrationsDir = path.join(here, 'migrations');

export function defaultDbPath() {
  const configured = process.env.AGROSIS_DB || process.env.ESTANCIA_DB;
  if (configured) return path.resolve(rootDir, configured);
  return path.join(rootDir, 'data', 'estancia.db');
}

/** Abre (criando se preciso) o banco e aplica as migrações pendentes. */
export function openDb(dbPath = defaultDbPath()) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON');
  if (dbPath !== ':memory:') raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA busy_timeout = 5000');
  const db = wrap(raw, dbPath);
  migrate(db);
  return db;
}

export function removeDbFiles(dbPath = defaultDbPath()) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = dbPath + suffix;
    if (!fs.existsSync(file)) continue;
    try {
      fs.unlinkSync(file);
    } catch (error) {
      if (error.code === 'EBUSY' || error.code === 'EPERM') {
        console.error(`O banco ${dbPath} está em uso. Feche o servidor (Ctrl+C na janela do AgroSIS) e tente de novo.`);
        process.exit(1);
      }
      throw error;
    }
  }
}

function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    nome TEXT PRIMARY KEY, aplicada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  const applied = new Set(db.all('SELECT nome FROM schema_migrations').map((r) => r.nome));
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    db.tx(() => {
      db.exec(sql);
      db.run('INSERT INTO schema_migrations (nome) VALUES (?)', file);
    });
  }
}

function wrap(raw, dbPath) {
  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) {
      s = raw.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };
  const plain = (row) => (row ? { ...row } : row);
  let depth = 0;
  const db = {
    path: dbPath,
    raw,
    exec: (sql) => raw.exec(sql),
    all: (sql, ...params) => stmt(sql).all(...norm(params)).map(plain),
    get: (sql, ...params) => plain(stmt(sql).get(...norm(params))),
    run: (sql, ...params) => {
      const r = stmt(sql).run(...norm(params));
      return { changes: Number(r.changes), id: Number(r.lastInsertRowid) };
    },
    value: (sql, ...params) => {
      const row = stmt(sql).get(...norm(params));
      return row ? Object.values(row)[0] : undefined;
    },
    /** Executa fn dentro de uma transação (aninhável via savepoints). */
    tx(fn) {
      const name = `sp${depth}`;
      raw.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${name}`);
      depth += 1;
      try {
        const result = fn();
        depth -= 1;
        raw.exec(depth === 0 ? 'COMMIT' : `RELEASE ${name}`);
        return result;
      } catch (error) {
        depth -= 1;
        raw.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${name}; RELEASE ${name}`);
        throw error;
      }
    },
    /** Insere um objeto em uma tabela; retorna o id criado. */
    insert(table, obj) {
      const cols = Object.keys(obj);
      const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
      return db.run(sql, ...cols.map((c) => obj[c])).id;
    },
    update(table, id, obj) {
      const cols = Object.keys(obj);
      if (!cols.length) return 0;
      const sql = `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`;
      return db.run(sql, ...cols.map((c) => obj[c]), id).changes;
    },
    close: () => raw.close()
  };
  return db;
}

// node:sqlite não aceita undefined nem booleanos como parâmetros.
function norm(params) {
  return params.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}
