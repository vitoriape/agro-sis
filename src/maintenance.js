// Exclusão mútua entre o servidor e os comandos de manutenção do banco local.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { defaultDbPath, openDb } from './db.js';

export function lockDatabase(dbPath = defaultDbPath()) {
  const file = path.resolve(dbPath) + '.lock';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const owner = JSON.stringify({ pid: process.pid, token: randomUUID() });
  let fd;
  try { fd = fs.openSync(file, 'wx'); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let pid;
    try { pid = JSON.parse(fs.readFileSync(file, 'utf8')).pid; } catch { /* Não remover bloqueios incompletos. */ }
    if (Number.isSafeInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); }
      catch (probe) {
        if (probe.code === 'ESRCH') throw new Error(`Bloqueio de processo encerrado: ${file}. Com o servidor fechado, remova esse arquivo antes de tentar novamente.`);
      }
    }
    throw new Error('O banco está em uso ou possui um bloqueio pendente. Feche o servidor antes de importar, recriar ou carregar a demonstração.');
  }
  try { fs.writeFileSync(fd, owner); }
  catch (error) { fs.closeSync(fd); fs.unlinkSync(file); throw error; }
  fs.closeSync(fd);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    process.removeListener('exit', release);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === owner) fs.unlinkSync(file);
  };
  process.once('exit', release);
  return release;
}

// O chamador mantém lockDatabase durante a operação inteira de importação.
export function replaceDatabase(staged, target) {
  let backup = null;
  if (fs.existsSync(target)) {
    const db = openDb(target);
    try {
      const result = db.get('PRAGMA wal_checkpoint(TRUNCATE)');
      if (result.busy) throw new Error('Outro processo mantém o banco aberto; a importação não substituiu o destino.');
    } finally { db.close(); }
    backup = `${target}.antes-importacao-${Date.now()}-${randomUUID()}.bak`;
    fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
  }
  // Mesmo diretório/volume: a substituição não apaga o banco antigo primeiro.
  // Se rename falhar, o banco anterior continua no destino e o backup é mantido.
  fs.renameSync(staged, target);
  return backup;
}
