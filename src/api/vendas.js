import { badRequest, conflict, notFound, data, numero, texto, id, umDe } from './http.js';
import { carregarAnimais, parametros } from './animais.js';

const r2 = (n) => Math.round(n * 100) / 100;

function valorItem(item, venda, kg) {
  if (item.valor != null) return item.valor;
  if (item.peso_kg != null && venda.preco_arroba != null) return r2((item.peso_kg / kg) * venda.preco_arroba);
  return null;
}

export function calcularVenda(db, venda) {
  const kg = parametros(db).kg_por_arroba;
  const itens = db.all(`SELECT vi.*, a.numero, a.bottom, a.tipo, a.sexo, a.status animal_status FROM venda_itens vi
                        LEFT JOIN animais a ON a.id = vi.animal_id WHERE vi.venda_id = ? ORDER BY vi.remessa, vi.id`, venda.id)
    .map((i) => ({ ...i, arrobas: i.peso_kg != null ? r2(i.peso_kg / kg) : null, valor_calculado: valorItem(i, venda, kg) }));
  const remessas = {};
  for (const i of itens) {
    const r = (remessas[i.remessa] ??= { remessa: i.remessa, qtde: 0, peso_total: 0, valor_total: 0 });
    r.qtde += 1;
    r.peso_total += i.peso_kg ?? 0;
    r.valor_total += i.valor_calculado ?? 0;
  }
  const lista = Object.values(remessas).map((r) => ({
    ...r, peso_total: r2(r.peso_total), arrobas: r2(r.peso_total / kg), valor_total: r2(r.valor_total),
    peso_medio: r.qtde ? r2(r.peso_total / r.qtde) : null, valor_medio: r.qtde ? r2(r.valor_total / r.qtde) : null
  }));
  const qtde = itens.length || venda.qtde_informada || 0;
  const peso = itens.length ? lista.reduce((s, r) => s + r.peso_total, 0) : venda.peso_informado ?? 0;
  const valor = itens.length ? lista.reduce((s, r) => s + r.valor_total, 0) : venda.valor_total_informado ?? 0;
  return {
    itens,
    remessas: lista,
    totais: {
      qtde, peso_total: r2(peso), arrobas: r2(peso / kg), valor_total: r2(valor),
      peso_medio: qtde ? r2(peso / qtde) : null, valor_medio: qtde ? r2(valor / qtde) : null,
      arroba_media: qtde ? r2(peso / kg / qtde) : null
    }
  };
}

function validar(db, body) {
  const venda = {
    data: data(body.data, 'Data da venda', { obrigatorio: true }),
    modalidade: umDe(body.modalidade || 'VENDA', 'Modalidade', ['VENDA', 'CONTRATO', 'DOACAO']),
    comprador_id: id(body.comprador_id, 'Comprador'),
    fazenda_origem_id: id(body.fazenda_origem_id, 'Fazenda de origem'),
    fazenda_destino: texto(body.fazenda_destino, 'Fazenda de destino'),
    descricao: texto(body.descricao, 'Descrição'),
    nota_fiscal: texto(body.nota_fiscal, 'Nota fiscal'),
    gta: texto(body.gta, 'GTA'),
    preco_arroba: numero(body.preco_arroba, 'Preço da arroba', { min: 0 }),
    observacao: texto(body.observacao, 'Observação', { max: 2000 })
  };
  if (venda.comprador_id && !db.get('SELECT id FROM pessoas WHERE id = ?', venda.comprador_id)) throw badRequest('Comprador não encontrado.');
  const itens = (body.itens ?? []).map((i, n) => ({
    animal_id: id(i.animal_id, `Item ${n + 1}: animal`),
    remessa: Math.max(1, Math.trunc(numero(i.remessa, `Item ${n + 1}: remessa`) ?? 1)),
    peso_kg: numero(i.peso_kg, `Item ${n + 1}: peso`, { min: 0 }),
    valor: numero(i.valor, `Item ${n + 1}: valor`, { min: 0 }),
    observacao: texto(i.observacao, `Item ${n + 1}: observação`)
  }));
  const vistos = new Set();
  for (const i of itens) {
    if (!i.animal_id) continue;
    if (vistos.has(i.animal_id)) throw badRequest('O mesmo animal aparece duas vezes na venda.');
    vistos.add(i.animal_id);
    const a = db.get('SELECT status, numero, venda_id FROM animais WHERE id = ?', i.animal_id);
    if (!a) throw badRequest(`Animal ${i.animal_id} não encontrado.`);
    if (a.status !== 'ATIVO') throw badRequest(`Animal nº ${a.numero} já está baixado.`);
  }
  return { venda, itens };
}

export function salvarVenda(db, body, vendaId = null) {
  return db.tx(() => {
    const { venda, itens } = validar(db, body);
    if (vendaId) {
      const atual = db.get('SELECT status FROM vendas WHERE id = ?', vendaId);
      if (!atual) throw notFound('Venda não encontrada.');
      if (atual.status !== 'ABERTA') throw conflict('Somente vendas abertas podem ser alteradas. Reabra a venda primeiro.');
      db.update('vendas', vendaId, venda);
      db.run('DELETE FROM venda_itens WHERE venda_id = ?', vendaId);
    } else {
      vendaId = db.insert('vendas', venda);
    }
    for (const i of itens) db.insert('venda_itens', { venda_id: vendaId, ...i });
    return detalharVenda(db, vendaId);
  });
}

export function detalharVenda(db, vendaId) {
  const venda = db.get(`SELECT v.*, p.nome comprador, p.documento comprador_documento, p.inscricao_estadual comprador_ie,
                          p.cidade comprador_cidade, p.uf comprador_uf, f.nome fazenda_origem
                        FROM vendas v LEFT JOIN pessoas p ON p.id = v.comprador_id
                        LEFT JOIN fazendas f ON f.id = v.fazenda_origem_id WHERE v.id = ?`, vendaId);
  if (!venda) throw notFound('Venda não encontrada.');
  const calc = calcularVenda(db, venda);
  const ids = calc.itens.filter((i) => i.animal_id).map((i) => i.animal_id);
  const derivados = ids.length ? new Map(carregarAnimais(db, { status: 'TODOS', ids: ids.join(',') }).map((a) => [a.id, a])) : new Map();
  calc.itens = calc.itens.map((i) => {
    const a = derivados.get(i.animal_id);
    return { ...i, categoria: a?.categoria ?? null, estrato_siapec: a?.estrato_siapec ?? null, idade: a?.idade ?? null, proprietario: a?.proprietario ?? null };
  });
  const estratos = {};
  for (const i of calc.itens) if (i.estrato_siapec) estratos[i.estrato_siapec] = (estratos[i.estrato_siapec] ?? 0) + 1;
  return { venda, ...calc, estratos: Object.entries(estratos).map(([estrato, qtde]) => ({ estrato, qtde })), empresa: parametros(db).nome_empresa };
}

export function concluirVenda(db, vendaId) {
  return db.tx(() => {
    const det = detalharVenda(db, vendaId);
    const v = det.venda;
    if (v.status !== 'ABERTA') throw conflict('A venda não está aberta.');
    if (!det.itens.length) throw badRequest('Inclua ao menos um animal ou item na venda.');
    const tipoSaida = { VENDA: 'Venda', CONTRATO: 'Contrato', DOACAO: 'Doação' }[v.modalidade];
    for (const i of det.itens) {
      if (!i.animal_id) continue;
      const a = db.get('SELECT status, numero FROM animais WHERE id = ?', i.animal_id);
      if (a.status !== 'ATIVO') throw conflict(`Animal nº ${a.numero} já foi baixado.`);
      db.update('animais', i.animal_id, {
        status: 'BAIXADO', saida: v.data, tipo_saida: tipoSaida, destino_saida: v.comprador ?? v.fazenda_destino,
        valor_saida: i.valor_calculado, venda_id: vendaId, atualizado_em: new Date().toISOString()
      });
      db.insert('historico', { animal_id: i.animal_id, data: v.data, tipo: 'Baixa', descricao: `${tipoSaida} nº ${vendaId}${v.comprador ? ' para ' + v.comprador : ''}` });
    }
    if (v.modalidade !== 'DOACAO' && det.totais.valor_total > 0) {
      db.insert('lancamentos', {
        data: v.data, tipo: 'RECEITA', categoria: 'Venda de animais', centro_custo: 'Pecuária',
        descricao: `Venda nº ${vendaId}${v.descricao ? ' — ' + v.descricao : ''}${v.comprador ? ' — ' + v.comprador : ''}`,
        valor: det.totais.valor_total, pessoa_id: v.comprador_id, venda_id: vendaId, vencimento: v.data, pago: 0
      });
    }
    db.update('vendas', vendaId, { status: 'CONCLUIDA' });
    return detalharVenda(db, vendaId);
  });
}

export function reabrirVenda(db, vendaId) {
  return db.tx(() => {
    const v = db.get('SELECT * FROM vendas WHERE id = ?', vendaId);
    if (!v) throw notFound('Venda não encontrada.');
    if (v.status !== 'CONCLUIDA') throw conflict('Somente vendas concluídas podem ser reabertas.');
    if (db.get('SELECT id FROM lancamentos WHERE venda_id = ? AND pago = 1', vendaId)) {
      throw conflict('A receita desta venda já foi marcada como recebida. Desmarque o recebimento no financeiro antes de reabrir.');
    }
    for (const a of db.all('SELECT id FROM animais WHERE venda_id = ?', vendaId)) {
      db.update('animais', a.id, { status: 'ATIVO', saida: null, tipo_saida: null, destino_saida: null, valor_saida: null, venda_id: null });
      db.insert('historico', { animal_id: a.id, data: v.data, tipo: 'Cadastro', descricao: `Venda nº ${vendaId} reaberta; animal reativado` });
    }
    db.run('DELETE FROM lancamentos WHERE venda_id = ?', vendaId);
    db.update('vendas', vendaId, { status: 'ABERTA' });
    return detalharVenda(db, vendaId);
  });
}

export function registrar(router, db) {
  router.get('/api/vendas', ({ query }) => {
    const where = [];
    const args = [];
    if (query.status) { where.push('v.status = ?'); args.push(query.status); }
    if (query.ano) { where.push("substr(v.data,1,4) = ?"); args.push(String(query.ano)); }
    const vendas = db.all(`SELECT v.*, p.nome comprador FROM vendas v LEFT JOIN pessoas p ON p.id = v.comprador_id
                           ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY v.data DESC, v.id DESC`, ...args);
    return vendas.map((v) => ({ ...v, ...calcularVenda(db, v).totais }));
  });
  router.get('/api/vendas/:id', ({ params }) => detalharVenda(db, Number(params.id)));
  router.post('/api/vendas', ({ body }) => salvarVenda(db, body));
  router.put('/api/vendas/:id', ({ params, body }) => salvarVenda(db, body, Number(params.id)));
  router.post('/api/vendas/:id/concluir', ({ params }) => concluirVenda(db, Number(params.id)));
  router.post('/api/vendas/:id/reabrir', ({ params }) => reabrirVenda(db, Number(params.id)));
  router.post('/api/vendas/:id/cancelar', ({ params }) => {
    const v = db.get('SELECT status FROM vendas WHERE id = ?', Number(params.id));
    if (!v) throw notFound('Venda não encontrada.');
    if (v.status !== 'ABERTA') throw conflict('Somente vendas abertas podem ser canceladas.');
    db.update('vendas', Number(params.id), { status: 'CANCELADA' });
    return detalharVenda(db, Number(params.id));
  });
  router.delete('/api/vendas/:id', ({ params }) => {
    const v = db.get('SELECT status FROM vendas WHERE id = ?', Number(params.id));
    if (!v) throw notFound('Venda não encontrada.');
    if (v.status === 'CONCLUIDA') throw conflict('Reabra a venda antes de excluí-la.');
    db.run('DELETE FROM vendas WHERE id = ?', Number(params.id));
    return { ok: true };
  });
}
