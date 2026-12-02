// Verifica a sintaxe de todos os arquivos JavaScript do projeto.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const arquivos = [];
for (const dir of ['src', 'public', 'scripts', 'tests']) {
  for (const f of fs.readdirSync(path.join(raiz, dir), { recursive: true })) {
    if (String(f).endsWith('.js')) arquivos.push(path.join(raiz, dir, String(f)));
  }
}
for (const f of arquivos) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
console.log(`${arquivos.length} arquivos verificados.`);
