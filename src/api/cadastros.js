import { ESPECIES, TIPOS, SITUACOES, CATEGORIAS, ESTRATOS_BOVINOS } from '../domain/rebanho.js';
import { badRequest, conflict, notFound, data, numero, texto, id, flag, umDe } from './http.js';
import { carregarAnimais, parametros, TIPOS_SAIDA } from './animais.js';

const t = (opts = {}) => ({ tipo: 'texto', ...opts });
const n = (opts = {}) => ({ tipo: 'numero', ...opts });
const d = (opts = {}) => ({ tipo: 'data', ...opts });
const ref = (tabela, opts = {}) => ({ tipo: 'id', tabela, ...opts });
const f = (padrao = 0) => ({ tipo: 'flag', padrao });
const e = (opcoes, opts = {}) => ({ tipo: 'enum', opcoes, ...opts });

export const ENTIDADES = {
  fazendas: {
    rotulo: 'Fazenda', ordem: 'nome',
    campos: { codigo: t({ obrigatorio: true, max: 10 }), nome: t({ obrigatorio: true }), endereco: t(), municipio: t(), uf: t({ max: 2 }), area_ha: n({ min: 0 }), ativa: f(1) },
    usos: [['animais', 'fazenda_id'], ['piquetes', 'fazenda_id'], ['vendas', 'fazenda_origem_id'], ['siapec_saldos', 'fazenda_id']]
  },
  piquetes: {
    rotulo: 'Pasto', ordem: 'nome',
    campos: { fazenda_id: ref('fazendas', { obrigatorio: true }), nome: t({ obrigatorio: true }), area_ha: n({ min: 0 }), latitude: n(), longitude: n(), ativo: f(1) },
    usos: [['animais', 'piquete_id'], ['movimentacoes', 'piquete_origem_id'], ['movimentacoes', 'piquete_destino_id']]
  },
  lotes: {
    rotulo: 'Lote', ordem: 'nome',
    campos: { nome: t({ obrigatorio: true }), descricao: t(), ativo: f(1) },
    usos: [['animais', 'lote_id'], ['movimentacoes', 'lote_origem_id'], ['movimentacoes', 'lote_destino_id']]
  },
  proprietarios: {
    rotulo: 'Proprietário', ordem: 'nome',
    campos: { nome: t({ obrigatorio: true }), parceiro: f(), pessoa_id: ref('pessoas'), ativo: f(1) },
    usos: [['animais', 'proprietario_id']]
  },
  pessoas: {
    rotulo: 'Pessoa', ordem: 'nome',
    campos: {
      nome: t({ obrigatorio: true }), papel: e(['CLIENTE', 'FORNECEDOR', 'CLIENTE/FORNECEDOR', 'PARCEIRO', 'VETERINARIO'], { obrigatorio: true }),
      tipo_pessoa: e(['PF', 'PJ']), documento: t({ max: 20 }), inscricao_estadual: t({ max: 20 }), fazenda: t(), cidade: t(), uf: t({ max: 2 }),
      telefone: t(), email: t(), observacao: t({ max: 1000 })
    },
    usos: [['vendas', 'comprador_id'], ['lancamentos', 'pessoa_id'], ['proprietarios', 'pessoa_id']]
  },
  parcerias: {
    rotulo: 'Parceria', ordem: 'inicio DESC',
    campos: {
      tipo: e(['PECUARIA', 'RURAL'], { obrigatorio: true }), proprietario_id: ref('proprietarios'), pessoa_id: ref('pessoas'),
      descricao: t({ obrigatorio: true }), item: t(), inicio: d(), fim: d(), motivo_encerramento: t(),
      qtde: n({ min: 0 }), peso_kg: n({ min: 0 }), observacao: t({ max: 1000 })
    },
    usos: []
  },
  estacoes: {
    rotulo: 'Estação de monta', ordem: 'inicio DESC',
    campos: { codigo: t({ obrigatorio: true, max: 10 }), inicio: d(), fim: d() },
    usos: [['protocolos', 'estacao_id'], ['reproducao', 'estacao_id']]
  },
  protocolos: {
    rotulo: 'Protocolo', ordem: 'data_d0 DESC, codigo',
    campos: {
      codigo: t({ obrigatorio: true, max: 30 }), tipo: e(['IATF', 'TE', 'MN', 'TOQUE', 'OUTRO'], { obrigatorio: true }),
      estacao_id: ref('estacoes'), data_d0: d(), data_d8: d(), data_iatf: d(), observacao: t({ max: 1000 })
    },
    usos: [['reproducao', 'protocolo_id']]
  }
};

function validar(db, ent, body, parcial) {
  const out = {};
  for (const [campo, def] of Object.entries(ent.campos)) {
    if (parcial && !(campo in body)) continue;
    const v = body[campo];
    const rot = campo.replace(/_id$/, '').replace(/_/g, ' ');
    if (def.tipo === 'texto') out[campo] = texto(v, rot, def);
    else if (def.tipo === 'numero') out[campo] = numero(v, rot, def);
    else if (def.tipo === 'data') out[campo] = data(v, rot, def);
    else if (def.tipo === 'flag') out[campo] = v === undefined ? def.padrao : flag(v);
    else if (def.tipo === 'enum') out[campo] = umDe(v || null, rot, def.opcoes, def);
    else if (def.tipo === 'id') {
      out[campo] = id(v, rot, def);
      if (out[campo] && !db.get(`SELECT id FROM ${def.tabela} WHERE id = ?`, out[campo])) throw badRequest(`${rot}: registro não encontrado.`);
    }
  }
  if (out.uf) out.uf = out.uf.toUpperCase();
  if (out.codigo && ent === ENTIDADES.fazendas) out.codigo = out.codigo.toUpperCase();
  return out;
}

function traduzErro(error, ent) {
  if (String(error.message).includes('UNIQUE')) throw conflict(`Já existe ${ent.rotulo.toLowerCase()} com esse nome/código.`);
  throw error;
}

function listar(db, nome) {
  const ent = ENTIDADES[nome];
  const rows = db.all(`SELECT * FROM ${nome} ORDER BY ${ent.ordem}`);
  if (['fazendas', 'piquetes', 'lotes', 'proprietarios'].includes(nome)) {
    const col = { fazendas: 'fazenda_id', piquetes: 'piquete_id', lotes: 'lote_id', proprietarios: 'proprietario_id' }[nome];
    const ativos = carregarAnimais(db, {});
    const porId = new Map();
    for (const a of ativos) {
      const k = a[col];
      if (!k) continue;
      const g = porId.get(k) ?? { cabecas: 0, ua: 0 };
      g.cabecas += 1;
      g.ua += a.ua;
      porId.set(k, g);
    }
    return rows.map((r) => {
      const g = porId.get(r.id) ?? { cabecas: 0, ua: 0 };
      const ua = Math.round(g.ua * 100) / 100;
      return { ...r, cabecas: g.cabecas, ua, ua_ha: r.area_ha ? Math.round((ua / r.area_ha) * 100) / 100 : null };
    });
  }
  return rows;
}

export function registrar(router, db) {
  router.get('/api/cadastros/:entidade', ({ params }) => {
    if (!ENTIDADES[params.entidade]) throw notFound('Cadastro desconhecido.');
    return listar(db, params.entidade);
  });
  router.post('/api/cadastros/:entidade', ({ params, body }) => {
    const ent = ENTIDADES[params.entidade];
    if (!ent) throw notFound('Cadastro desconhecido.');
    try {
      const novo = db.insert(params.entidade, validar(db, ent, body, false));
      return db.get(`SELECT * FROM ${params.entidade} WHERE id = ?`, novo);
    } catch (err) {
      return traduzErro(err, ent);
    }
  });
  router.put('/api/cadastros/:entidade/:id', ({ params, body }) => {
    const ent = ENTIDADES[params.entidade];
    if (!ent) throw notFound('Cadastro desconhecido.');
    const rid = Number(params.id);
    if (!db.get(`SELECT id FROM ${params.entidade} WHERE id = ?`, rid)) throw notFound();
    try {
      db.update(params.entidade, rid, validar(db, ent, body, true));
    } catch (err) {
      traduzErro(err, ent);
    }
    if (params.entidade === 'piquetes' && body.fazenda_id) {
      db.run('UPDATE animais SET fazenda_id = ? WHERE piquete_id = ?', Number(body.fazenda_id), rid);
    }
    return db.get(`SELECT * FROM ${params.entidade} WHERE id = ?`, rid);
  });
  router.delete('/api/cadastros/:entidade/:id', ({ params }) => {
    const ent = ENTIDADES[params.entidade];
    if (!ent) throw notFound('Cadastro desconhecido.');
    const rid = Number(params.id);
    for (const [tabela, col] of ent.usos) {
      const usos = db.value(`SELECT COUNT(*) FROM ${tabela} WHERE ${col} = ?`, rid);
      if (usos) throw conflict(`${ent.rotulo} em uso (${usos} registro(s) em ${tabela}). Desative em vez de excluir.`);
    }
    db.run(`DELETE FROM ${params.entidade} WHERE id = ?`, rid);
    return { ok: true };
  });

  router.get('/api/meta', () => {
    const p = parametros(db);
    return {
      empresa: p.nome_empresa,
      parametros: p,
      especies: ESPECIES,
      tipos: TIPOS,
      situacoes: SITUACOES,
      categorias: CATEGORIAS,
      estratos: ESTRATOS_BOVINOS,
      tipos_saida: TIPOS_SAIDA,
      fazendas: db.all('SELECT id, codigo, nome, ativa FROM fazendas ORDER BY nome'),
      piquetes: db.all('SELECT p.id, p.nome, p.fazenda_id, f.codigo fazenda_codigo, p.ativo FROM piquetes p JOIN fazendas f ON f.id = p.fazenda_id ORDER BY f.codigo, p.nome'),
      lotes: db.all('SELECT id, nome, ativo FROM lotes ORDER BY nome'),
      proprietarios: db.all('SELECT id, nome, parceiro, ativo FROM proprietarios ORDER BY parceiro, nome'),
      pessoas: db.all('SELECT id, nome, papel, documento FROM pessoas ORDER BY nome'),
      estacoes: db.all('SELECT * FROM estacoes ORDER BY inicio DESC, codigo DESC'),
      protocolos: db.all('SELECT p.*, e.codigo estacao FROM protocolos p LEFT JOIN estacoes e ON e.id = p.estacao_id ORDER BY p.data_d0 DESC, p.codigo'),
      racas: db.all('SELECT raca, COUNT(*) n FROM animais WHERE raca IS NOT NULL GROUP BY raca ORDER BY n DESC').map((r) => r.raca),
      motivos_pesagem: ['Acompanhamento', 'Protocolo Reprodutivo', 'Apartação', 'Desmame', 'Venda', 'Compra', 'Controle Sanitário', 'Transferência', 'Entrada Gado de Parceria'],
      categorias_sanidade: ['Vacina', 'Vermífugo', 'Antiparasitário', 'Brinco', 'Repelente', 'Suplemento', 'Hormônio', 'Medicamento'],
      motivos_descarte: ['ABORTO', 'SCORE', 'ÍNDICE REPRODUTIVO', 'IDADE', 'APRUMOS', 'ÚBERE', 'TEMPERAMENTO'],
      motivos_refugo: ['CISTO', 'FOLÍCULO', 'CÉRVIX DEFEITUOSA', 'CORPO LÚTEO AUSENTE', 'ABORTADA', 'SCORE BAIXO', 'INFECÇÃO']
    };
  });

  router.put('/api/parametros', ({ body }) => {
    db.tx(() => {
      for (const [chave, valor] of Object.entries(body ?? {})) {
        if (!db.get('SELECT chave FROM parametros WHERE chave = ?', chave)) throw badRequest(`Parâmetro desconhecido: ${chave}`);
        if (chave !== 'nome_empresa' && !(Number(valor) > 0)) throw badRequest(`${chave}: informe um número positivo.`);
        db.run('UPDATE parametros SET valor = ? WHERE chave = ?', String(valor).trim(), chave);
      }
    });
    return db.all('SELECT * FROM parametros ORDER BY chave');
  });
  router.get('/api/parametros', () => db.all('SELECT * FROM parametros ORDER BY chave'));

  // ---- ocorrências ----------------------------------------------------------
  router.get('/api/ocorrencias', ({ query }) => {
    const where = [];
    const args = [];
    if (query.resolvida === '0' || query.resolvida === '1') { where.push('o.resolvida = ?'); args.push(Number(query.resolvida)); }
    if (query.categoria) { where.push('o.categoria = ?'); args.push(query.categoria); }
    if (query.q) { where.push('(o.descricao LIKE ? OR a.numero LIKE ? OR a.bottom LIKE ?)'); args.push(`%${query.q}%`, `%${query.q}%`, `%${query.q}%`); }
    return db.all(`SELECT o.*, a.numero, a.bottom, a.tipo, a.status animal_status, l.nome lote FROM ocorrencias o
                   LEFT JOIN animais a ON a.id = o.animal_id LEFT JOIN lotes l ON l.id = a.lote_id
                   ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.resolvida, o.data DESC, o.id DESC LIMIT 1000`, ...args);
  });
  router.post('/api/ocorrencias', ({ body }) => {
    const animalId = id(body.animal_id, 'Animal');
    if (animalId && !db.get('SELECT id FROM animais WHERE id = ?', animalId)) throw badRequest('Animal não encontrado.');
    const novo = db.insert('ocorrencias', {
      animal_id: animalId, data: data(body.data, 'Data', { obrigatorio: true }),
      categoria: umDe(body.categoria || 'VERIFICAR', 'Categoria', ['VERIFICAR', 'OBSERVACAO']),
      descricao: texto(body.descricao, 'Descrição', { obrigatorio: true, max: 1000 })
    });
    return db.get('SELECT * FROM ocorrencias WHERE id = ?', novo);
  });
  router.put('/api/ocorrencias/:id', ({ params, body }) => {
    const oid = Number(params.id);
    const atual = db.get('SELECT * FROM ocorrencias WHERE id = ?', oid);
    if (!atual) throw notFound();
    const upd = {};
    if ('descricao' in body) upd.descricao = texto(body.descricao, 'Descrição', { obrigatorio: true, max: 1000 });
    if ('resolvida' in body) {
      upd.resolvida = flag(body.resolvida);
      upd.resolucao = upd.resolvida ? texto(body.resolucao, 'Resolução', { max: 1000 }) : null;
      upd.data_resolucao = upd.resolvida ? data(body.data_resolucao, 'Data da resolução') ?? new Date().toISOString().slice(0, 10) : null;
    }
    db.update('ocorrencias', oid, upd);
    return db.get('SELECT * FROM ocorrencias WHERE id = ?', oid);
  });
  router.delete('/api/ocorrencias/:id', ({ params }) => {
    db.run('DELETE FROM ocorrencias WHERE id = ?', Number(params.id));
    return { ok: true };
  });

  // ---- financeiro -----------------------------------------------------------
  const filtroLanc = (query) => {
    const where = [];
    const args = [];
    if (query.de) { where.push('l.data >= ?'); args.push(query.de); }
    if (query.ate) { where.push('l.data <= ?'); args.push(query.ate); }
    if (query.tipo) { where.push('l.tipo = ?'); args.push(query.tipo); }
    if (query.categoria) { where.push('l.categoria = ?'); args.push(query.categoria); }
    if (query.pago === '0' || query.pago === '1') { where.push('l.pago = ?'); args.push(Number(query.pago)); }
    return { w: where.length ? 'WHERE ' + where.join(' AND ') : '', args };
  };
  router.get('/api/lancamentos', ({ query }) => {
    const { w, args } = filtroLanc(query);
    const rows = db.all(`SELECT l.*, p.nome pessoa FROM lancamentos l LEFT JOIN pessoas p ON p.id = l.pessoa_id ${w} ORDER BY l.data DESC, l.id DESC`, ...args);
    const soma = (tipo, pago) => rows.filter((r) => r.tipo === tipo && (pago === undefined || r.pago === pago)).reduce((s, r) => s + r.valor, 0);
    return {
      rows,
      totais: { receitas: soma('RECEITA'), despesas: soma('DESPESA'), saldo: soma('RECEITA') - soma('DESPESA'), a_receber: soma('RECEITA', 0), a_pagar: soma('DESPESA', 0) },
      categorias: db.all('SELECT DISTINCT categoria FROM lancamentos ORDER BY 1').map((r) => r.categoria)
    };
  });
  router.get('/api/financeiro/resumo', ({ query }) => {
    const ano = String(query.ano || new Date().getFullYear());
    return {
      ano,
      por_mes: db.all(`SELECT substr(data,1,7) mes, SUM(CASE WHEN tipo='RECEITA' THEN valor ELSE 0 END) receitas,
                       SUM(CASE WHEN tipo='DESPESA' THEN valor ELSE 0 END) despesas FROM lancamentos
                       WHERE substr(data,1,4) = ? GROUP BY 1 ORDER BY 1`, ano),
      por_categoria: db.all(`SELECT tipo, categoria, SUM(valor) total, COUNT(*) qtde FROM lancamentos WHERE substr(data,1,4) = ?
                             GROUP BY 1,2 ORDER BY 1, 3 DESC`, ano),
      anos: db.all('SELECT DISTINCT substr(data,1,4) ano FROM lancamentos ORDER BY 1 DESC').map((r) => r.ano)
    };
  });
  const validarLanc = (body, parcial = false) => {
    const out = {};
    const has = (k) => !parcial || k in body;
    if (has('data')) out.data = data(body.data, 'Data', { obrigatorio: true });
    if (has('tipo')) out.tipo = umDe(body.tipo, 'Tipo', ['RECEITA', 'DESPESA'], { obrigatorio: true });
    if (has('categoria')) out.categoria = texto(body.categoria, 'Categoria', { obrigatorio: true });
    if (has('centro_custo')) out.centro_custo = texto(body.centro_custo, 'Centro de custo');
    if (has('descricao')) out.descricao = texto(body.descricao, 'Descrição');
    if (has('valor')) out.valor = numero(body.valor, 'Valor', { obrigatorio: true, min: 0 });
    if (has('pessoa_id')) out.pessoa_id = id(body.pessoa_id, 'Pessoa');
    if (has('vencimento')) out.vencimento = data(body.vencimento, 'Vencimento');
    if (has('pago')) {
      out.pago = flag(body.pago);
      out.data_pagamento = out.pago ? data(body.data_pagamento, 'Data do pagamento') ?? new Date().toISOString().slice(0, 10) : null;
    }
    return out;
  };
  router.post('/api/lancamentos', ({ body }) => {
    const novo = db.insert('lancamentos', validarLanc(body));
    return db.get('SELECT * FROM lancamentos WHERE id = ?', novo);
  });
  router.put('/api/lancamentos/:id', ({ params, body }) => {
    const lid = Number(params.id);
    const atual = db.get('SELECT * FROM lancamentos WHERE id = ?', lid);
    if (!atual) throw notFound();
    const upd = validarLanc(body, true);
    if (atual.venda_id) {
      for (const k of ['valor', 'tipo', 'data']) {
        if (k in upd && upd[k] !== atual[k]) throw conflict('Lançamento gerado por venda: altere a venda, não o lançamento.');
      }
    }
    db.update('lancamentos', lid, upd);
    return db.get('SELECT * FROM lancamentos WHERE id = ?', lid);
  });
  router.delete('/api/lancamentos/:id', ({ params }) => {
    const atual = db.get('SELECT venda_id FROM lancamentos WHERE id = ?', Number(params.id));
    if (!atual) throw notFound();
    if (atual.venda_id) throw conflict('Lançamento gerado por venda: reabra a venda para removê-lo.');
    db.run('DELETE FROM lancamentos WHERE id = ?', Number(params.id));
    return { ok: true };
  });
}
