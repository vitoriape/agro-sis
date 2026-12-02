import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/server.js';
import { importarPlanilhas } from '../src/importacao/planilhas.js';

let server;
let base;
let db;
before(async () => {
  db = openDb(':memory:');
  server = createServer(createApp(db));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  db.close();
});

const json = (method, url, body) => fetch(base + url, {
  method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
});

test('saúde, página inicial e rotas desconhecidas', async () => {
  assert.equal((await (await fetch(base + '/api/health')).json()).ok, true);
  const html = await (await fetch(base + '/')).text();
  assert.match(html, /<title>Estância<\/title>/);
  assert.equal((await fetch(base + '/api/nada')).status, 404);
  const fuga = await fetch(base + '/..%2Fsrc%2Fdb.js');
  assert.equal(fuga.status, 404, 'arquivos fora de public/ não são servidos');
});

test('escritas exigem JSON e validam os dados', async () => {
  const semJson = await fetch(base + '/api/cadastros/lotes', { method: 'POST', body: 'nome=x' });
  assert.equal(semJson.status, 415);
  const invalido = await json('POST', '/api/animais', { tipo: 'Dragão', numero: '1' });
  assert.equal(invalido.status, 400);
  assert.match((await invalido.json()).erro, /Tipo de animal inválido/);
});

test('CRUD de cadastro e animal pela API', async () => {
  const faz = await (await json('POST', '/api/cadastros/fazendas', { codigo: 'ab', nome: 'Fazenda A' })).json();
  assert.equal(faz.codigo, 'AB');
  assert.equal((await json('POST', '/api/cadastros/fazendas', { codigo: 'AB', nome: 'Outra' })).status, 409);
  const pasto = await (await json('POST', '/api/cadastros/piquetes', { fazenda_id: faz.id, nome: 'P1', area_ha: 10 })).json();
  const a = await (await json('POST', '/api/animais', { tipo: 'Touro', numero: '77', piquete_id: pasto.id })).json();
  assert.equal(a.fazenda_id, faz.id);
  assert.equal(a.ua, 1.8);
  const lista = await (await fetch(base + '/api/animais?q=77')).json();
  assert.equal(lista.total, 1);
  const pastos = await (await fetch(base + '/api/cadastros/piquetes')).json();
  assert.equal(pastos[0].ua_ha, 0.18);
  assert.equal((await fetch(base + `/api/cadastros/fazendas/${faz.id}`, { method: 'DELETE' })).status, 409);
  const csv = await (await fetch(base + '/api/animais.csv')).text();
  assert.match(csv, /Número;Brinco eletrônico/);
});

// Importação das planilhas reais: só roda se ESTANCIA_PLANILHAS apontar para a pasta.
test('importação das planilhas', { skip: !process.env.ESTANCIA_PLANILHAS && 'defina ESTANCIA_PLANILHAS para testar' }, () => {
  const tmp = path.join(os.tmpdir(), `estancia-teste-${process.pid}.db`);
  const banco = openDb(tmp);
  try {
    const rel = importarPlanilhas(banco, process.env.ESTANCIA_PLANILHAS);
    assert.ok(rel.contagens['animais ativos'] > 0);
    const naoAchados = rel.ignorados['MANE (movimentações)']?.['animal não encontrado'] ?? 0;
    assert.ok(naoAchados / rel.contagens['movimentações'] < 0.01, 'menos de 1% das movimentações sem animal');
  } finally {
    banco.close();
    for (const s of ['', '-wal', '-shm']) fs.rmSync(tmp + s, { force: true });
  }
});


test('rejeita origens externas e Host de DNS rebinding sem alterar o banco', async () => {
  const antes = db.value('SELECT COUNT(*) FROM fazendas');
  const origem = await fetch(base + '/api/cadastros/fazendas', {
    method:'POST', headers:{'Content-Type':'application/json',Origin:'https://outside.example'},
    body:JSON.stringify({codigo:'XX',nome:'Não inserir'})
  });
  assert.equal(origem.status,403);
  const {request} = await import('node:http');
  const rebinding = await new Promise((resolve,reject) => {
    const req=request(base+'/api/health',{headers:{Host:'outside.example'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
    req.on('error',reject);req.end();
  });
  assert.equal(rebinding,403);
  assert.equal(db.value('SELECT COUNT(*) FROM fazendas'),antes);
  assert.equal((await fetch(base+'/api/health',{headers:{Origin:base}})).status,200);
});

test('JSON não objeto, datas inexistentes e URL malformada retornam 400', async () => {
  for(const body of ['null','[]','false']) {
    const result=await fetch(base+'/api/cadastros/fazendas',{method:'POST',headers:{'Content-Type':'application/json'},body});
    assert.equal(result.status,400);
  }
  for(const dia of ['2026-02-30','2025-02-29','2026-01-01junk']) {
    const result=await json('POST','/api/vendas',{data:dia,itens:[]});
    assert.equal(result.status,400);
  }
  assert.equal((await json('POST','/api/vendas',{data:'2024-02-29',itens:[]})).status,200);
  assert.equal((await fetch(base+'/%ZZ')).status,400);
  assert.equal((await fetch(base+'/api/health')).status,200);
});
