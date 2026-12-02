import { derivar, hoje, TIPOS, UA_PADRAO, arrobas } from '../domain/rebanho.js';
import { badRequest, conflict, notFound, data, numero, texto, id, flag, umDe } from './http.js';

export function parametros(db) {
  const p = { ...UA_PADRAO, kg_por_arroba: 30 };
  for (const row of db.all('SELECT chave, valor FROM parametros')) {
    const n = Number(row.valor);
    p[row.chave] = Number.isFinite(n) && row.valor.trim() !== '' ? n : row.valor;
  }
  return p;
}

const BASE_SQL = `
  SELECT a.*, l.nome AS lote, pq.nome AS piquete, f.nome AS fazenda, f.codigo AS fazenda_codigo,
         pr.nome AS proprietario, pr.parceiro AS proprietario_parceiro,
         ps.peso_kg AS peso_atual, ps.data AS data_peso
  FROM animais a
  LEFT JOIN lotes l ON l.id = a.lote_id
  LEFT JOIN piquetes pq ON pq.id = a.piquete_id
  LEFT JOIN fazendas f ON f.id = a.fazenda_id
  LEFT JOIN proprietarios pr ON pr.id = a.proprietario_id
  LEFT JOIN pesagens ps ON ps.id = (
    SELECT id FROM pesagens WHERE animal_id = a.id ORDER BY data DESC, id DESC LIMIT 1)`;
// Mesma consulta sem o último peso (mais rápida para contagens como a do SIAPEC)
const BASE_SQL_SEM_PESO = BASE_SQL
  .replace('ps.peso_kg AS peso_atual, ps.data AS data_peso', 'NULL AS peso_atual, NULL AS data_peso')
  .replace(/\s*LEFT JOIN pesagens ps[\s\S]*$/, '');

/** Lista animais com campos derivados. Filtros por SQL e, para derivados, em memória. */
export function carregarAnimais(db, f = {}) {
  const where = [];
  const args = [];
  const status = f.status ?? 'ATIVO';
  if (status !== 'TODOS') {
    where.push('a.status = ?');
    args.push(status);
  }
  for (const [campo, col] of [
    ['fazenda_id', 'a.fazenda_id'], ['lote_id', 'a.lote_id'], ['piquete_id', 'a.piquete_id'],
    ['proprietario_id', 'a.proprietario_id'], ['especie', 'a.especie'], ['sexo', 'a.sexo'],
    ['tipo', 'a.tipo'], ['raca', 'a.raca']
  ]) {
    if (f[campo] !== undefined && f[campo] !== null && f[campo] !== '') {
      if (f[campo] === 'NENHUM') {
        where.push(`${col} IS NULL`);
      } else {
        where.push(`${col} = ?`);
        args.push(f[campo]);
      }
    }
  }
  if (f.ids) {
    const ids = String(f.ids).split(',').map(Number).filter(Number.isInteger);
    where.push(`a.id IN (${ids.map(() => '?').join(',') || 'NULL'})`);
    args.push(...ids);
  }
  if (f.q) {
    const termos = String(f.q).trim().split(/[\s,;]+/).filter(Boolean);
    if (termos.length > 1) {
      // Lista de números colada (ex.: leitura de curral): correspondência exata
      const ph = termos.map(() => '?').join(',');
      where.push(`(a.numero IN (${ph}) OR a.bottom IN (${ph}) OR a.codigo IN (${ph}))`);
      args.push(...termos, ...termos, ...termos);
    } else {
      const like = `%${termos[0] ?? ''}%`;
      where.push('(a.numero LIKE ? OR a.bottom LIKE ? OR a.codigo LIKE ? OR a.nome LIKE ? OR a.brinco_visual LIKE ? OR a.registro LIKE ?)');
      args.push(like, like, like, like, like, like);
    }
  }
  const sql = `${f.semPeso ? BASE_SQL_SEM_PESO : BASE_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
  const params = parametros(db);
  const ref = f.referencia || hoje();
  let rows = db.all(sql, ...args).map((a) => derivar(a, { parametros: params, referencia: ref }));

  for (const campo of ['categoria', 'situacao', 'estrato_siapec', 'inventario']) {
    if (f[campo]) {
      const valores = String(f[campo]).split('|');
      rows = rows.filter((r) => valores.includes(r[campo]));
    }
  }
  if (f.flag) {
    for (const fl of String(f.flag).split(',')) {
      if (['recria', 'receptora', 'descarte', 'leiteira'].includes(fl)) rows = rows.filter((r) => r[fl]);
      if (fl === 'sem_peso') rows = rows.filter((r) => r.peso_atual == null);
      if (fl === 'prova') rows = rows.filter((r) => r.prova);
    }
  }
  return rows;
}

const ORDENAVEIS = new Set([
  'numero', 'codigo', 'bottom', 'tipo', 'sexo', 'raca', 'idade_meses', 'nascimento', 'lote', 'piquete',
  'fazenda', 'proprietario', 'situacao', 'categoria', 'inventario', 'ua', 'peso_atual', 'data_peso',
  'estrato_siapec', 'entrada', 'saida', 'tipo_saida', 'nome'
]);

export function ordenar(rows, sort = 'numero', dir = 'asc') {
  if (!ORDENAVEIS.has(sort)) sort = 'numero';
  const mult = dir === 'desc' ? -1 : 1;
  const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
  return rows.sort((a, b) => {
    const va = a[sort];
    const vb = b[sort];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mult;
    return collator.compare(String(va), String(vb)) * mult;
  });
}

export function totais(rows, kgPorArroba = 30) {
  const comPeso = rows.filter((r) => r.peso_atual != null);
  const pesoTotal = comPeso.reduce((s, r) => s + r.peso_atual, 0);
  return {
    cabecas: rows.length,
    femeas: rows.filter((r) => r.sexo === 'F').length,
    machos: rows.filter((r) => r.sexo === 'M').length,
    ua: round(rows.reduce((s, r) => s + r.ua, 0)),
    com_peso: comPeso.length,
    peso_total: round(pesoTotal),
    peso_medio: comPeso.length ? round(pesoTotal / comPeso.length) : null,
    arrobas: arrobas(pesoTotal, kgPorArroba)
  };
}

const AGRUPAVEIS = { lote: 'lote', piquete: 'piquete', fazenda: 'fazenda', categoria: 'categoria',
  inventario: 'inventario', proprietario: 'proprietario', situacao: 'situacao', estrato_siapec: 'estrato_siapec' };

export function agrupar(rows, por = 'lote', kgPorArroba = 30) {
  const campo = AGRUPAVEIS[por] ?? 'lote';
  const grupos = new Map();
  for (const r of rows) {
    const chave = r[campo] ?? '(sem ' + por + ')';
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(r);
  }
  return [...grupos.entries()].map(([grupo, itens]) => {
    const piquetes = [...new Set(itens.map((i) => i.piquete).filter(Boolean))];
    const ref = itens.find((i) => i[campo + '_id'])?.[campo + '_id'] ?? null;
    return { grupo, grupo_id: ref, piquetes, ...totais(itens, kgPorArroba) };
  });
}

function round(n) {
  return Math.round(n * 100) / 100;
}

export function buscarAnimal(db, animalId) {
  const row = db.get(`${BASE_SQL} WHERE a.id = ?`, animalId);
  if (!row) throw notFound('Animal não encontrado.');
  return derivar(row, { parametros: parametros(db) });
}

export function linhaDoTempo(db, animalId) {
  const ev = [];
  for (const m of db.all(`
      SELECT m.*, lo.nome lo, ld.nome ld, po.nome po, pd.nome pd
      FROM movimentacoes m
      LEFT JOIN lotes lo ON lo.id = m.lote_origem_id LEFT JOIN lotes ld ON ld.id = m.lote_destino_id
      LEFT JOIN piquetes po ON po.id = m.piquete_origem_id LEFT JOIN piquetes pd ON pd.id = m.piquete_destino_id
      WHERE m.animal_id = ?`, animalId)) {
    const partes = [];
    if (m.lote_destino_id !== m.lote_origem_id) partes.push(`Lote: ${m.lo ?? '—'} → ${m.ld ?? '—'}`);
    if (m.piquete_destino_id !== m.piquete_origem_id) partes.push(`Pasto: ${m.po ?? '—'} → ${m.pd ?? '—'}`);
    ev.push({ data: m.data, tipo: 'Movimentação', descricao: partes.join(' · ') || 'Movimentação', obs: m.observacao, operacao_id: m.operacao_id });
  }
  for (const p of db.all('SELECT * FROM pesagens WHERE animal_id = ?', animalId)) {
    ev.push({ data: p.data, tipo: 'Pesagem', descricao: `${fmt(p.peso_kg)} kg (${fmt(p.peso_kg / 30)} @)${p.motivo ? ' — ' + p.motivo : ''}`, obs: p.observacao, operacao_id: p.operacao_id });
  }
  for (const s of db.all('SELECT * FROM sanidade WHERE animal_id = ?', animalId)) {
    ev.push({ data: s.data, tipo: 'Sanidade', descricao: `${s.categoria}: ${s.produto}${s.marca ? ' (' + s.marca + ')' : ''}${s.dose ? ' — ' + s.dose : ''}`, obs: s.observacao, operacao_id: s.operacao_id });
  }
  for (const r of db.all(`SELECT r.*, p.codigo protocolo, e.codigo estacao FROM reproducao r
      LEFT JOIN protocolos p ON p.id = r.protocolo_id LEFT JOIN estacoes e ON e.id = r.estacao_id
      WHERE r.animal_id = ?`, animalId)) {
    const dataEv = r.data_parto || r.data_diagnostico || r.data_cobertura || r.data_d0;
    const det = [r.protocolo ?? 'Monta', r.status];
    if (r.touro) det.push(`Cobertura: ${r.touro}`);
    if (r.sexagem) det.push(`Sexagem: ${r.sexagem}`);
    if (r.motivo_refugo) det.push(`Refugo: ${r.motivo_refugo}`);
    ev.push({ data: dataEv, tipo: 'Reprodução', descricao: det.join(' · '), obs: r.observacao, operacao_id: r.operacao_id });
  }
  for (const d of db.all('SELECT * FROM desmames WHERE animal_id = ?', animalId)) {
    ev.push({ data: d.data, tipo: 'Desmame', descricao: d.peso_kg ? `Desmamado com ${fmt(d.peso_kg)} kg` : 'Desmamado', obs: d.observacao, operacao_id: d.operacao_id });
  }
  for (const d of db.all('SELECT * FROM descartes WHERE animal_id = ?', animalId)) {
    ev.push({ data: d.data_decisao, tipo: 'Descarte', descricao: `Decisão de descarte${d.motivo ? ': ' + d.motivo : ''}${d.previsao ? ' — previsão ' + d.previsao : ''}`, obs: d.observacao, operacao_id: d.operacao_id });
  }
  for (const o of db.all('SELECT * FROM ocorrencias WHERE animal_id = ?', animalId)) {
    ev.push({ data: o.data, tipo: o.categoria === 'OBSERVACAO' ? 'Observação' : 'Ocorrência', descricao: o.descricao + (o.resolvida ? ` (resolvida${o.resolucao ? ': ' + o.resolucao : ''})` : ''), ocorrencia_id: o.id, resolvida: !!o.resolvida });
  }
  for (const h of db.all('SELECT * FROM historico WHERE animal_id = ?', animalId)) {
    ev.push({ data: h.data, tipo: h.tipo, descricao: h.descricao });
  }
  for (const c of db.all('SELECT id, numero, tipo, nascimento FROM animais WHERE mae_id = ?', animalId)) {
    if (c.nascimento) ev.push({ data: c.nascimento, tipo: 'Parto', descricao: `Cria ${c.tipo} nº ${c.numero ?? '—'}`, animal_id: c.id });
  }
  return ev.filter((e) => e.data).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
}

const fmt = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

// ---- escrita ----------------------------------------------------------------

const CAMPOS_TEXTO = ['codigo', 'numero', 'brinco_visual', 'bottom', 'raca', 'grau_sangue', 'nome', 'registro',
  'pai', 'mae', 'tipo_entrada', 'fornecedor', 'fazenda_origem', 'contrato', 'prova', 'observacao'];

export function validarAnimal(db, body, atual = null) {
  const out = {};
  const tipo = body.tipo ?? atual?.tipo;
  if (!tipo || !TIPOS[tipo]) throw badRequest('Tipo de animal inválido.');
  out.tipo = tipo;
  out.especie = TIPOS[tipo].especie;
  out.sexo = TIPOS[tipo].sexo;
  for (const c of CAMPOS_TEXTO) if (c in body) out[c] = texto(body[c], c);
  if ('nascimento' in body) out.nascimento = data(body.nascimento, 'Nascimento');
  if ('entrada' in body) out.entrada = data(body.entrada, 'Entrada');
  if ('valor_aquisicao' in body) out.valor_aquisicao = numero(body.valor_aquisicao, 'Valor de aquisição', { min: 0 });
  for (const c of ['proprietario_id', 'fazenda_id', 'piquete_id', 'lote_id', 'mae_id']) {
    if (c in body) out[c] = id(body[c], c);
  }
  for (const c of ['recria', 'receptora', 'descarte', 'leiteira', 'desmamado']) if (c in body) out[c] = flag(body[c]);
  if (TIPOS[tipo].sexo === 'F' && !TIPOS[tipo].cria) {
    if ('situacao_prenhez' in body || !atual?.situacao_prenhez) {
      out.situacao_prenhez = umDe(body.situacao_prenhez || null, 'Situação de prenhez', ['VAZIA', 'PRENHA', 'INSEMINADA', 'TRANSFERIDA']) ?? 'VAZIA';
    }
    if ('situacao_paridez' in body || !atual?.situacao_paridez) {
      out.situacao_paridez = umDe(body.situacao_paridez || null, 'Situação de paridez', ['SOLTEIRA', 'PARIDA']) ?? 'SOLTEIRA';
    }
  } else {
    out.situacao_prenhez = null;
    out.situacao_paridez = null;
  }
  if (!atual && !('desmamado' in body)) out.desmamado = TIPOS[tipo].cria ? 0 : 1;

  const piquete = out.piquete_id ?? (out.piquete_id === null ? null : atual?.piquete_id);
  if (piquete) {
    const p = db.get('SELECT fazenda_id FROM piquetes WHERE id = ?', piquete);
    if (!p) throw badRequest('Pasto não encontrado.');
    out.fazenda_id = p.fazenda_id;
  }
  for (const [c, t] of [['lote_id', 'lotes'], ['fazenda_id', 'fazendas'], ['proprietario_id', 'proprietarios'], ['mae_id', 'animais']]) {
    if (out[c] && !db.get(`SELECT id FROM ${t} WHERE id = ?`, out[c])) throw badRequest(`${c}: registro não encontrado.`);
  }
  if (!out.numero && !atual?.numero && !out.bottom && !atual?.bottom) throw badRequest('Informe o número ou o brinco eletrônico.');
  const bottom = out.bottom ?? atual?.bottom;
  if (bottom) {
    const dup = db.get("SELECT id, numero FROM animais WHERE bottom = ? AND status = 'ATIVO' AND id <> ?", bottom, atual?.id ?? 0);
    if (dup) throw conflict(`Brinco eletrônico ${bottom} já pertence ao animal nº ${dup.numero ?? dup.id}.`);
  }
  return out;
}

export function criarAnimal(db, body) {
  return db.tx(() => {
    const dados = validarAnimal(db, body);
    const dataEntrada = dados.entrada ?? dados.nascimento ?? hoje();
    if (!dados.entrada) dados.entrada = dataEntrada;
    const novoId = db.insert('animais', dados);
    db.insert('historico', { animal_id: novoId, data: dataEntrada, tipo: 'Cadastro', descricao: `Entrada no rebanho (${dados.tipo_entrada ?? 'cadastro'})` });
    const peso = numero(body.peso_kg, 'Peso', { min: 0 });
    if (peso) db.insert('pesagens', { animal_id: novoId, data: dataEntrada, peso_kg: peso, motivo: 'Entrada' });
    return buscarAnimal(db, novoId);
  });
}

const ROTULOS = {
  tipo: 'Tipo', numero: 'Número', bottom: 'Brinco eletrônico', lote_id: 'Lote', piquete_id: 'Pasto',
  proprietario_id: 'Proprietário', recria: 'Recria', receptora: 'Receptora', descarte: 'Descarte',
  situacao_prenhez: 'Prenhez', situacao_paridez: 'Paridez', desmamado: 'Desmamado', raca: 'Raça', nascimento: 'Nascimento'
};

export function atualizarAnimal(db, animalId, body) {
  return db.tx(() => {
    const atual = db.get('SELECT * FROM animais WHERE id = ?', animalId);
    if (!atual) throw notFound('Animal não encontrado.');
    const dados = validarAnimal(db, body, atual);
    const mudou = Object.keys(dados).filter((k) => (dados[k] ?? null) !== (atual[k] ?? null));
    if (!mudou.length) return buscarAnimal(db, animalId);
    const dia = hoje();
    if (mudou.includes('lote_id') || mudou.includes('piquete_id')) {
      db.insert('movimentacoes', {
        animal_id: animalId, data: dia,
        lote_origem_id: atual.lote_id, lote_destino_id: dados.lote_id !== undefined ? dados.lote_id : atual.lote_id,
        piquete_origem_id: atual.piquete_id, piquete_destino_id: dados.piquete_id !== undefined ? dados.piquete_id : atual.piquete_id,
        observacao: 'Alteração pelo cadastro'
      });
    }
    const descritos = mudou.filter((k) => ROTULOS[k] && !['lote_id', 'piquete_id'].includes(k));
    if (descritos.length) {
      db.insert('historico', {
        animal_id: animalId, data: dia, tipo: 'Cadastro',
        descricao: 'Alterado: ' + descritos.map((k) => `${ROTULOS[k]} ${atual[k] ?? '—'} → ${dados[k] ?? '—'}`).join('; ')
      });
    }
    db.update('animais', animalId, { ...Object.fromEntries(mudou.map((k) => [k, dados[k]])), atualizado_em: new Date().toISOString() });
    return buscarAnimal(db, animalId);
  });
}

export function excluirAnimal(db, animalId) {
  return db.tx(() => {
    if (!db.get('SELECT id FROM animais WHERE id = ?', animalId)) throw notFound('Animal não encontrado.');
    if (db.get('SELECT id FROM venda_itens WHERE animal_id = ?', animalId)) {
      throw conflict('O animal faz parte de uma venda. Remova-o da venda ou registre uma baixa.');
    }
    db.run('UPDATE animais SET mae_id = NULL WHERE mae_id = ?', animalId);
    db.run('UPDATE reproducao SET produto_id = NULL WHERE produto_id = ?', animalId);
    db.run('DELETE FROM animais WHERE id = ?', animalId);
    return { ok: true };
  });
}

export const TIPOS_SAIDA = ['Morte', 'Venda', 'Doação', 'Fuga', 'Contrato', 'Abate', 'Baixa'];

export function baixarAnimal(db, animalId, body) {
  return db.tx(() => {
    const atual = db.get('SELECT * FROM animais WHERE id = ?', animalId);
    if (!atual) throw notFound('Animal não encontrado.');
    if (atual.status === 'BAIXADO') throw conflict('O animal já está baixado.');
    const dia = data(body.data, 'Data da baixa', { obrigatorio: true });
    const tipo = umDe(body.tipo_saida, 'Tipo de saída', TIPOS_SAIDA, { obrigatorio: true });
    const causa = texto(body.causa_saida, 'Causa');
    db.update('animais', animalId, {
      status: 'BAIXADO', saida: dia, tipo_saida: tipo, causa_saida: causa,
      destino_saida: texto(body.destino_saida, 'Destino'),
      valor_saida: numero(body.valor_saida, 'Valor', { min: 0 }),
      atualizado_em: new Date().toISOString()
    });
    db.insert('historico', { animal_id: animalId, data: dia, tipo: 'Baixa', descricao: `${tipo}${causa ? ': ' + causa : ''}` });
    return buscarAnimal(db, animalId);
  });
}

export function reativarAnimal(db, animalId) {
  return db.tx(() => {
    const atual = db.get('SELECT * FROM animais WHERE id = ?', animalId);
    if (!atual) throw notFound('Animal não encontrado.');
    if (atual.status !== 'BAIXADO') throw conflict('O animal já está ativo.');
    if (atual.venda_id) throw conflict('Baixa gerada por venda: reabra a venda para reverter.');
    db.update('animais', animalId, { status: 'ATIVO', saida: null, tipo_saida: null, causa_saida: null, destino_saida: null, valor_saida: null });
    db.insert('historico', { animal_id: animalId, data: hoje(), tipo: 'Cadastro', descricao: 'Baixa revertida; animal reativado' });
    return buscarAnimal(db, animalId);
  });
}

// ---- CSV ------------------------------------------------------------------

const COLUNAS_CSV = [
  ['numero', 'Número'], ['bottom', 'Brinco eletrônico'], ['codigo', 'Código'], ['tipo', 'Tipo'], ['sexo', 'Sexo'],
  ['raca', 'Raça'], ['grau_sangue', 'Grau de sangue'], ['nascimento', 'Nascimento'], ['idade', 'Idade'],
  ['fazenda', 'Fazenda'], ['piquete', 'Pasto'], ['lote', 'Lote'], ['proprietario', 'Proprietário'],
  ['situacao', 'Situação'], ['categoria', 'Categoria'], ['inventario', 'Inventário'], ['ua', 'UA'],
  ['peso_atual', 'Peso atual (kg)'], ['peso_arroba', 'Peso atual (@)'], ['data_peso', 'Data do peso'],
  ['estrato_siapec', 'Estrato SIAPEC'], ['status', 'Status'], ['saida', 'Saída'], ['tipo_saida', 'Tipo de saída']
];

export function csv(rows) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const linhas = [COLUNAS_CSV.map(([, t]) => t).join(';')];
  for (const r of rows) linhas.push(COLUNAS_CSV.map(([c]) => esc(r[c])).join(';'));
  return '﻿' + linhas.join('\r\n');
}

export function registrar(router, db) {
  router.get('/api/animais', ({ query }) => {
    const p = parametros(db);
    const rows = ordenar(carregarAnimais(db, query), query.sort, query.dir);
    const per = Math.min(Math.max(Number(query.per) || 50, 1), 1000);
    const page = Math.max(Number(query.page) || 1, 1);
    return {
      total: rows.length, page, per,
      totais: totais(rows, p.kg_por_arroba),
      rows: rows.slice((page - 1) * per, page * per)
    };
  });
  router.get('/api/animais/grupos', ({ query }) => {
    const p = parametros(db);
    const rows = carregarAnimais(db, query);
    const grupos = agrupar(rows, query.por, p.kg_por_arroba);
    const sort = query.sort || 'cabecas';
    const dir = query.dir === 'asc' ? 1 : -1;
    grupos.sort((a, b) => (typeof a[sort] === 'number' ? (a[sort] - b[sort]) * dir : String(a[sort]).localeCompare(String(b[sort]), 'pt-BR') * dir));
    return { grupos, totais: totais(rows, p.kg_por_arroba) };
  });
  router.get('/api/animais.csv', ({ query }) => {
    const rows = ordenar(carregarAnimais(db, query), query.sort, query.dir);
    return { __raw: csv(rows), contentType: 'text/csv; charset=utf-8', filename: `rebanho-${hoje()}.csv` };
  });
  router.get('/api/animais/:id', ({ params }) => {
    const animal = buscarAnimal(db, Number(params.id));
    const crias = db.all('SELECT id, numero, tipo, sexo, nascimento, status FROM animais WHERE mae_id = ? ORDER BY nascimento DESC', animal.id);
    const mae = animal.mae_id ? db.get('SELECT id, numero, tipo FROM animais WHERE id = ?', animal.mae_id) : null;
    const pesagens = db.all('SELECT data, peso_kg FROM pesagens WHERE animal_id = ? ORDER BY data', animal.id);
    return { animal, mae, crias, pesagens, linha_do_tempo: linhaDoTempo(db, animal.id) };
  });
  router.post('/api/animais', ({ body }) => criarAnimal(db, body));
  router.put('/api/animais/:id', ({ params, body }) => atualizarAnimal(db, Number(params.id), body));
  router.delete('/api/animais/:id', ({ params }) => excluirAnimal(db, Number(params.id)));
  router.post('/api/animais/:id/baixa', ({ params, body }) => baixarAnimal(db, Number(params.id), body));
  router.post('/api/animais/:id/reativar', ({ params }) => reativarAnimal(db, Number(params.id)));
}
