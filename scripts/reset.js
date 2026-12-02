import { lockDatabase } from '../src/maintenance.js';
// Apaga o banco e recria o esquema vazio (sem dados de demonstração).
import { defaultDbPath, openDb, removeDbFiles } from '../src/db.js';

const dbPath = defaultDbPath();
lockDatabase(dbPath);
removeDbFiles(dbPath);
openDb(dbPath).close();
console.log(`Banco recriado vazio em ${dbPath}`);
