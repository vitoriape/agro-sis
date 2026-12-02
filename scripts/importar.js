import { lockDatabase, replaceDatabase } from '../src/maintenance.js';
// Substitui o banco pelos dados das planilhas da fazenda.
// Uso: npm run importar -- "C:\pasta\com\as\planilhas" [--data-siapec=AAAA-MM-DD]
import fs from 'node:fs';
import path from 'node:path';
import { defaultDbPath, openDb, removeDbFiles, rootDir } from '../src/db.js';
import { importarPlanilhas } from '../src/importacao/planilhas.js';
import { anonimizar } from '../src/importacao/anonimizar.js';

const args = process.argv.slice(2);
const pasta = path.resolve(args.find((a) => !a.startsWith('--')) ?? rootDir);
const dataSiapec = args.find((a) => a.startsWith('--data-siapec='))?.split('=')[1];
const anonimo = args.includes('--anonimizar');
if (!fs.existsSync(pasta)) {
  console.error(`Pasta não encontrada: ${pasta}`);
  process.exit(1);
}
if (dataSiapec && (!/^\d{4}-\d{2}-\d{2}$/.test(dataSiapec) || Number.isNaN(Date.parse(dataSiapec)) || new Date(dataSiapec).toISOString().slice(0, 10) !== dataSiapec)) {
  console.error('--data-siapec deve estar no formato AAAA-MM-DD.');
  process.exit(1);
}

const dbPath = defaultDbPath();
lockDatabase(dbPath);
const temp = dbPath + '.importando';
removeDbFiles(temp);
const inicio = Date.now();
let rel;
let db;
try {
  db = openDb(temp);
  console.log(`Lendo planilhas de ${pasta}…`);
  rel = importarPlanilhas(db, pasta, { dataSiapec });
  if (anonimo) {
    console.log('Anonimizando nomes, documentos e identificações…');
    // --termos=arquivo: nomes adicionais a trocar (um por linha, "REAL" ou "REAL=FICTÍCIO")
    const arqTermos = args.find((a) => a.startsWith('--termos='))?.slice('--termos='.length);
    const termosExtras = arqTermos
      ? fs.readFileSync(arqTermos, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split('=').map((x) => x.trim()))
      : [];
    rel.anonimizacao = anonimizar(db, { apelidos: rel.apelidos ?? [], termosExtras }).relatorio;
    delete rel.apelidos;
  }
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  db.close();
  db = null;
} catch (error) {
  if (db) db.close();
  removeDbFiles(temp);
  console.error(`\nImportação cancelada: ${error.message}`);
  process.exit(1);
}
// Só troca o banco atual depois que a importação terminou sem erros
const backup = replaceDatabase(temp, dbPath);
if (backup) console.log(`Backup anterior preservado em ${backup}`);

console.log(`\nImportação concluída em ${((Date.now() - inicio) / 1000).toFixed(1)} s → ${dbPath}\n`);
console.log('Arquivos:', Object.values(rel.arquivos).join(', '));
if (rel.data_siapec) console.log(`Saldo SIAPEC registrado com data de ${rel.data_siapec} (ajuste com --data-siapec=AAAA-MM-DD).`);
console.log('\nRegistros importados:');
for (const [k, n] of Object.entries(rel.contagens)) console.log(`  ${k.padEnd(28)} ${String(n).padStart(7)}`);
if (Object.keys(rel.ignorados).length) {
  console.log('\nLinhas ignoradas:');
  for (const [aba, motivos] of Object.entries(rel.ignorados)) {
    for (const [motivo, n] of Object.entries(motivos)) console.log(`  ${aba}: ${n} — ${motivo}`);
  }
}
if (rel.anonimizacao) {
  console.log('\nAnonimização:');
  for (const [k, n] of Object.entries(rel.anonimizacao)) console.log(`  ${k.padEnd(40)} ${String(n).padStart(7)}`);
}
if (rel.avisos.length) {
  console.log('\nAvisos:');
  for (const a of rel.avisos) console.log(`  - ${a}`);
}
const relatorio = path.join(path.dirname(dbPath), `importacao-${new Date().toISOString().slice(0, 10)}.json`);
fs.writeFileSync(relatorio, JSON.stringify(rel, null, 2));
console.log(`\nRelatório salvo em ${relatorio}`);
