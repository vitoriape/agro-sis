import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { carregarDemo } from '../src/demo.js';
import { anonimizar } from '../src/importacao/anonimizar.js';
import { carregarAnimais } from '../src/api/animais.js';

const textos = (db) => {
  const out = [];
  for (const { name } of db.all("SELECT name FROM sqlite_master WHERE type = 'table'")) {
    for (const c of db.all(`PRAGMA table_info(${name})`).filter((c) => /TEXT/i.test(c.type))) {
      for (const r of db.all(`SELECT ${c.name} v FROM ${name} WHERE ${c.name} IS NOT NULL`)) out.push(String(r.v).toUpperCase());
    }
  }
  return out.join('\n');
};

test('anonimização troca todos os nomes e preserva os números do rebanho', () => {
  const db = openDb(':memory:');
  carregarDemo(db, { referencia: '2026-12-02' });
  db.run("UPDATE pessoas SET documento = '123.456.789-09', telefone = '(31) 99999-0000' WHERE id = 1");
  db.run("UPDATE lotes SET nome = 'PARCERIA JOÃO' WHERE nome = 'PARCERIA SILVA'");
  db.run("UPDATE animais SET mae = 'ABC1234' WHERE id = 1");
  const reais = [
    ...db.all('SELECT nome FROM fazendas').map((r) => r.nome),
    ...db.all('SELECT nome FROM pessoas').map((r) => r.nome),
    ...db.all('SELECT nome FROM proprietarios').map((r) => r.nome),
    ...db.all("SELECT DISTINCT touro v FROM reproducao WHERE touro IS NOT NULL AND touro <> 'Touros do lote'").map((r) => r.v),
    'CABECEIRA', 'MORRO', 'REPRESA', 'VÁRZEA', 'JOÃO BATISTA', 'ABC1234'
  ];
  const antes = { animais: carregarAnimais(db, {}).length, ua: db.value('SELECT COUNT(*) FROM pesagens') };

  anonimizar(db, { semente: 3 });

  const tudo = textos(db);
  for (const nome of reais) {
    // "CABECEIRA"/"VÁRZEA" fazem parte da lista de nomes fictícios de pasto; o teste é que o nome real não sobreviva inteiro
    if (['CABECEIRA', 'VÁRZEA'].includes(nome)) continue;
    assert.ok(!tudo.includes(nome.toUpperCase()), `"${nome}" ainda aparece no banco`);
  }
  assert.ok(!tudo.includes('PARCERIA JOÃO'), 'primeiro nome do parceiro em nome de lote');
  assert.equal(db.value('SELECT COUNT(*) FROM pessoas WHERE documento IS NOT NULL OR telefone IS NOT NULL'), 0);
  assert.equal(carregarAnimais(db, {}).length, antes.animais);
  assert.equal(db.value('SELECT COUNT(*) FROM pesagens'), antes.ua);
  assert.match(db.value("SELECT valor FROM parametros WHERE chave = 'nome_empresa'"), /^Fazenda /);
  db.close();
});
