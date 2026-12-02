import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { criarAnimal, carregarAnimais, buscarAnimal, atualizarAnimal, baixarAnimal, linhaDoTempo } from '../src/api/animais.js';
import { registrarManejo, registrarNascimento } from '../src/api/manejos.js';
import { salvarVenda, concluirVenda, reabrirVenda, detalharVenda } from '../src/api/vendas.js';
import { conferenciaSiapec, salvarSaldos } from '../src/api/siapec.js';
import { resumoEstacao } from '../src/api/reproducao.js';
import { carregarDemo } from '../src/demo.js';

let db;
let ids;
beforeEach(() => {
  db = openDb(':memory:');
  const faz = db.insert('fazendas', { codigo: 'T1', nome: 'Fazenda Teste', area_ha: 100 });
  ids = {
    faz,
    pasto1: db.insert('piquetes', { fazenda_id: faz, nome: 'PASTO 01', area_ha: 50 }),
    pasto2: db.insert('piquetes', { fazenda_id: faz, nome: 'PASTO 02', area_ha: 50 }),
    loteA: db.insert('lotes', { nome: 'LOTE A' }),
    loteB: db.insert('lotes', { nome: 'LOTE B' }),
    dono: db.insert('proprietarios', { nome: 'Dono' }),
    comprador: db.insert('pessoas', { nome: 'Comprador SA', papel: 'CLIENTE' }),
    estacao: db.insert('estacoes', { codigo: '24-25', inicio: '2024-10-01', fim: '2025-03-31' })
  };
});

const novaVaca = (numero, extra = {}) => criarAnimal(db, {
  tipo: 'Vaca', numero, raca: 'Nelore', nascimento: '2019-01-01', entrada: '2024-01-01',
  proprietario_id: ids.dono, piquete_id: ids.pasto1, lote_id: ids.loteA, ...extra
});

test('cadastro deriva fazenda do pasto e rejeita brinco duplicado', () => {
  const a = novaVaca('10', { bottom: '982000000000010', peso_kg: 450 });
  assert.equal(a.fazenda_id, ids.faz);
  assert.equal(a.situacao, 'VS');
  assert.equal(a.peso_atual, 450);
  assert.throws(() => novaVaca('11', { bottom: '982000000000010' }), /já pertence/);
});

test('manejo combinado move, pesa e trata numa única operação', () => {
  const a = novaVaca('1');
  const b = novaVaca('2');
  const r = registrarManejo(db, {
    data: '2024-05-10', descricao: 'Curral', animais: [a.id, b.id],
    movimentacao: { lote_id: ids.loteB, piquete_id: ids.pasto2 },
    pesagem: { motivo: 'Acompanhamento', pesos: { [a.id]: 480, [b.id]: 500 } },
    sanidade: [{ categoria: 'Vacina', produto: 'Raiva' }, { categoria: 'Vermífugo', produto: 'Ivermectina' }]
  });
  assert.equal(r.operacao.qtde, 2);
  assert.equal(r.operacao.tipo, 'MOVIMENTAÇÃO + PESAGEM + SANIDADE');
  assert.equal(r.por_categoria[0].peso_medio, 490);
  assert.equal(r.sanidade.length, 2);
  const depois = buscarAnimal(db, a.id);
  assert.equal(depois.lote_id, ids.loteB);
  assert.equal(depois.piquete_id, ids.pasto2);
  assert.equal(depois.peso_atual, 480);
  const tipos = linhaDoTempo(db, a.id).map((e) => e.tipo);
  assert.ok(tipos.includes('Movimentação') && tipos.includes('Pesagem') && tipos.includes('Sanidade'));
});

test('manejo é atômico: um erro desfaz tudo', () => {
  const a = novaVaca('1');
  assert.throws(() => registrarManejo(db, {
    data: '2024-05-10', animais: [a.id],
    movimentacao: { lote_id: ids.loteB },
    desmame: {} // vaca não é cria → erro
  }), /não é cria/);
  assert.equal(buscarAnimal(db, a.id).lote_id, ids.loteA);
  assert.equal(db.value('SELECT COUNT(*) FROM operacoes'), 0);
});

test('ciclo reprodutivo completo: D0, IATF, diagnóstico, parto e desmame', () => {
  const novilha = criarAnimal(db, { tipo: 'Novilha', numero: '50', nascimento: '2022-06-01', piquete_id: ids.pasto1, lote_id: ids.loteA, proprietario_id: ids.dono });
  const prot = db.insert('protocolos', { codigo: 'IATF I', tipo: 'IATF', estacao_id: ids.estacao, data_d0: '2024-10-10' });
  registrarManejo(db, { data: '2024-10-10', animais: [novilha.id], reproducao: { acao: 'PROTOCOLO', protocolo_id: prot } });
  registrarManejo(db, { data: '2024-10-20', animais: [novilha.id], reproducao: { acao: 'COBERTURA', tipo_cobertura: 'IA', protocolo_id: prot, touro: 'Touro X' } });
  assert.equal(buscarAnimal(db, novilha.id).situacao, 'IAs');
  registrarManejo(db, { data: '2024-11-20', animais: [novilha.id], reproducao: { acao: 'DIAGNÓSTICO', protocolo_id: prot, diagnosticos: { [novilha.id]: 'PRENHA' }, sexagens: { [novilha.id]: 'FEMEA' } } });
  assert.equal(buscarAnimal(db, novilha.id).situacao, 'PS');

  const resumo = resumoEstacao(db, ids.estacao);
  assert.equal(resumo.geral.prenhas, 1);
  assert.equal(resumo.geral.taxa_prenhez, 100);
  assert.equal(resumo.por_mes.find((m) => m.mes === '2025-08').previstos, 1);

  const cria = registrarNascimento(db, { mae_id: novilha.id, data: '2025-07-30', sexo: 'F', peso_kg: 30 });
  assert.equal(cria.tipo, 'Bezerra');
  assert.equal(cria.pai, 'Touro X');
  assert.equal(cria.lote_id, ids.loteA);
  const mae = buscarAnimal(db, novilha.id);
  assert.equal(mae.tipo, 'Vaca');
  assert.equal(mae.situacao, 'VP');
  assert.equal(db.value('SELECT status FROM reproducao WHERE animal_id = ?', novilha.id), 'PARIDA');

  registrarManejo(db, { data: '2026-03-01', animais: [cria.id], desmame: { pesos: { [cria.id]: 210 } } });
  assert.equal(buscarAnimal(db, cria.id).situacao, 'BD');
  assert.equal(buscarAnimal(db, cria.id).peso_atual, 210);
  assert.equal(buscarAnimal(db, novilha.id).situacao, 'VS');
});

test('venda: conclusão baixa os animais e lança a receita; reabrir desfaz', () => {
  const a = novaVaca('1');
  const b = novaVaca('2');
  const v = salvarVenda(db, {
    data: '2024-06-01', comprador_id: ids.comprador, preco_arroba: 300,
    itens: [{ animal_id: a.id, remessa: 1, peso_kg: 450 }, { animal_id: b.id, remessa: 2, peso_kg: 480 }]
  });
  assert.equal(v.totais.arrobas, 31);
  assert.equal(v.totais.valor_total, 9300);
  assert.equal(v.remessas.length, 2);

  concluirVenda(db, v.venda.id);
  assert.equal(buscarAnimal(db, a.id).status, 'BAIXADO');
  assert.equal(buscarAnimal(db, a.id).tipo_saida, 'Venda');
  assert.equal(db.value('SELECT valor FROM lancamentos WHERE venda_id = ?', v.venda.id), 9300);
  assert.throws(() => salvarVenda(db, { data: '2024-06-02', itens: [{ animal_id: a.id }] }), /já está baixado/);

  reabrirVenda(db, v.venda.id);
  assert.equal(buscarAnimal(db, a.id).status, 'ATIVO');
  assert.equal(db.value('SELECT COUNT(*) FROM lancamentos WHERE venda_id = ?', v.venda.id), 0);
  assert.equal(detalharVenda(db, v.venda.id).venda.status, 'ABERTA');
});

test('edição gera histórico e movimentação; baixa tira o animal do rebanho ativo', () => {
  const a = novaVaca('1');
  atualizarAnimal(db, a.id, { lote_id: ids.loteB, descarte: true });
  assert.equal(db.value('SELECT COUNT(*) FROM movimentacoes WHERE animal_id = ?', a.id), 1);
  assert.match(db.value('SELECT descricao FROM historico WHERE animal_id = ? ORDER BY id DESC', a.id), /Descarte 0 → 1/);
  assert.equal(buscarAnimal(db, a.id).categoria, 'DESCARTE');
  baixarAnimal(db, a.id, { data: '2024-07-01', tipo_saida: 'Morte', causa_saida: 'Raio' });
  assert.equal(carregarAnimais(db, {}).length, 0);
  assert.equal(carregarAnimais(db, { status: 'BAIXADO' }).length, 1);
});

test('SIAPEC concilia o declarado com o rebanho na data da declaração', () => {
  const a = novaVaca('1');
  novaVaca('2');
  const bez = criarAnimal(db, { tipo: 'Bezerro', numero: '3', nascimento: '2024-04-01', entrada: '2024-04-01', piquete_id: ids.pasto1 });
  salvarSaldos(db, { fazenda_id: ids.faz, data_referencia: '2024-06-01', saldos: { 'BOVINO,FEMEA,ACIMA DE 36 MESES': 2, 'BOVINO,MACHO,0 A 12 MESES': 1 } });
  baixarAnimal(db, a.id, { data: '2024-08-01', tipo_saida: 'Morte' });
  const r = conferenciaSiapec(db, { referencia: '2025-05-01' });
  const linhas = Object.fromEntries(r.fazendas[0].linhas.map((l) => [l.estrato, l]));
  assert.equal(r.fazendas[0].totais.divergencias, 0);
  assert.equal(linhas['BOVINO,FEMEA,ACIMA DE 36 MESES'].sistema, 1);
  assert.equal(linhas['BOVINO,FEMEA,ACIMA DE 36 MESES'].ajuste, -1);
  assert.equal(linhas['BOVINO,MACHO,13 A 24 MESES'].sistema, 1, `bezerro ${bez.id} passou de faixa`);
});

test('dados de demonstração carregam de forma consistente', () => {
  const r = carregarDemo(db, { referencia: '2026-12-02' });
  assert.ok(r.animais > 300);
  const ativos = carregarAnimais(db, {});
  assert.ok(ativos.every((a) => a.fazenda_id), 'todo animal ativo tem fazenda');
  assert.ok(db.value("SELECT COUNT(*) FROM vendas WHERE status = 'CONCLUIDA'") >= 1);
  assert.ok(db.value("SELECT COUNT(*) FROM reproducao WHERE status = 'PARIDA'") > 50);
});
