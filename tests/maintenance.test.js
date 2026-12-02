import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {openDb} from '../src/db.js';
import {lockDatabase,replaceDatabase} from '../src/maintenance.js';

function temp(t) {
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'agro-sis-review-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true,maxRetries:10,retryDelay:50}));
  return path.join(folder,'farm.db');
}

test('bloqueio impede manutenção por outro processo e libera após fechar',t=>{
  const file=temp(t),release=lockDatabase(file);
  try {
    const module=pathToFileURL(path.resolve('src/maintenance.js')).href;
    const child=spawnSync(process.execPath,['--input-type=module','-e',`import {lockDatabase} from ${JSON.stringify(module)};lockDatabase(${JSON.stringify(file)});`],{encoding:'utf8'});
    assert.notEqual(child.status,0);
    assert.match(child.stderr,/banco está em uso/);
    assert.ok(fs.existsSync(file+'.lock'));
  } finally {release();}
  assert.ok(!fs.existsSync(file+'.lock'));
  lockDatabase(file)();
});

test('importação preserva cópia íntegra e substitui o banco preparado',t=>{
  const file=temp(t),staged=file+'.importando';
  let db=openDb(file);db.run("INSERT INTO fazendas(codigo,nome) VALUES ('OLD','Original')");db.close();
  db=openDb(staged);db.run("INSERT INTO fazendas(codigo,nome) VALUES ('NEW','Imported')");db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();
  const release=lockDatabase(file);
  try {
    const backup=replaceDatabase(staged,file);
    const old=openDb(backup),current=openDb(file);
    try {assert.equal(old.value('SELECT codigo FROM fazendas'),'OLD');assert.equal(current.value('SELECT codigo FROM fazendas'),'NEW');}
    finally {old.close();current.close();}
  } finally {release();}
});

test('falha na substituição não apaga o banco anterior',t=>{
  const file=temp(t);const db=openDb(file);db.run("INSERT INTO fazendas(codigo,nome) VALUES ('OLD','Original')");db.close();
  assert.throws(()=>replaceDatabase(file+'.missing',file));
  const original=openDb(file);
  try {assert.equal(original.value('SELECT codigo FROM fazendas'),'OLD');}finally {original.close();}
});
