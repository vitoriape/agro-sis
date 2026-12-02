import { lockDatabase } from '../src/maintenance.js';
// Apaga o banco e carrega os dados de demonstração.
import { defaultDbPath, openDb, removeDbFiles } from '../src/db.js';
import { carregarDemo } from '../src/demo.js';

const dbPath = defaultDbPath();
lockDatabase(dbPath);
removeDbFiles(dbPath);
const db = openDb(dbPath);
const inicio = Date.now();
const r = carregarDemo(db);
db.close();
console.log(`Demonstração carregada: ${r.animais} animais em ${((Date.now() - inicio) / 1000).toFixed(1)} s (${dbPath}).`);
