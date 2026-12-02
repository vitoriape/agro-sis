import { TIPOS, hoje } from '../domain/rebanho.js';
import { badRequest, notFound, data, numero, texto, id, flag, umDe, listaIds } from './http.js';
import { carregarAnimais, parametros, buscarAnimal } from './animais.js';

const ABERTOS = ['PROTOCOLADA', 'INSEMINADA', 'TRANSFERIDA', 'COBERTA', 'PRENHA'];

/**
 * Registra um manejo de curral sobre um conjunto de animais. Cada bloco é
 * opcional e todos são gravados numa única transação.
 */
export function registrarManejo(db, body) {
  const dia = data(body.data, 'Data do manejo', { obrigatorio: true });
  const ids = listaIds(body.animais, 'animais');
  const acoes = [];
  if (body.movimentacao && (body.movimentacao.lote_id || body.movimentacao.piquete_id)) acoes.push('MOVIMENTAÇÃO');
  if (body.pesagem) acoes.push('PESAGEM');
  if (Array.isArray(body.sanidade) && body.sanidade.length) acoes.push('SANIDADE');
  if (body.desmame) acoes.push('DESMAME');
  if (body.reproducao?.acao) acoes.push(body.reproducao.acao);
  if (body.descarte) acoes.push('DESCARTE');
  if (body.classificacao && Object.keys(body.classificacao).length) acoes.push('CLASSIFICAÇÃO');
  if (body.observacao) acoes.push('OBSERVAÇÃO');
  if (!acoes.length) throw badRequest('Escolha ao menos uma ação para o manejo.');

  return db.tx(() => {
    const animais = new Map();
    for (const aid of ids) {
      const a = db.get('SELECT * FROM animais WHERE id = ?', aid);
      if (!a) throw badRequest(`Animal ${aid} não encontrado.`);
      if (a.status !== 'ATIVO') throw badRequest(`Animal nº ${a.numero ?? aid} está baixado.`);
      animais.set(aid, a);
    }
    const opId = db.insert('operacoes', {
      tipo: acoes.join(' + '), data: dia, qtde: ids.length,
      descricao: texto(body.descricao, 'Descrição', { max: 300 })
    });

    if (acoes.includes('MOVIMENTAÇÃO')) mover(db, opId, dia, animais, body.movimentacao);
    if (body.pesagem) pesar(db, opId, dia, animais, body.pesagem);
    if (acoes.includes('SANIDADE')) tratar(db, opId, dia, animais, body.sanidade);
    if (body.desmame) desmamar(db, opId, dia, animais, body.desmame);
    if (body.reproducao?.acao) reproduzir(db, opId, dia, animais, body.reproducao);
    if (body.descarte) descartar(db, opId, dia, animais, body.descarte);
    if (acoes.includes('CLASSIFICAÇÃO')) classificar(db, dia, animais, body.classificacao);
    if (body.observacao) {
      const obs = texto(body.observacao, 'Observação', { obrigatorio: true });
      for (const aid of animais.keys()) db.insert('ocorrencias', { animal_id: aid, data: dia, categoria: 'OBSERVACAO', descricao: obs });
    }
    return resumoOperacao(db, opId);
  });
}

function mover(db, opId, dia, animais, mov) {
  const loteId = id(mov.lote_id, 'Lote de destino');
  const piqueteId = id(mov.piquete_id, 'Pasto de destino');
  let fazendaId = null;
  if (loteId && !db.get('SELECT id FROM lotes WHERE id = ?', loteId)) throw badRequest('Lote de destino não encontrado.');
  if (piqueteId) {
    const p = db.get('SELECT fazenda_id FROM piquetes WHERE id = ?', piqueteId);
    if (!p) throw badRequest('Pasto de destino não encontrado.');
    fazendaId = p.fazenda_id;
  }
  for (const [aid, a] of animais) {
    const destinoLote = loteId ?? a.lote_id;
    const destinoPiquete = piqueteId ?? a.piquete_id;
    db.insert('movimentacoes', {
      operacao_id: opId, animal_id: aid, data: dia,
      lote_origem_id: a.lote_id, lote_destino_id: destinoLote,
      piquete_origem_id: a.piquete_id, piquete_destino_id: destinoPiquete,
      observacao: texto(mov.observacao, 'Observação')
    });
    const upd = { lote_id: destinoLote, piquete_id: destinoPiquete };
    if (fazendaId) upd.fazenda_id = fazendaId;
    db.update('animais', aid, upd);
    Object.assign(a, upd);
  }
}

function pesar(db, opId, dia, animais, pesagem) {
  const pesos = pesagem.pesos ?? {};
  const motivo = texto(pesagem.motivo, 'Motivo da pesagem') ?? 'Acompanhamento';
  let n = 0;
  for (const aid of animais.keys()) {
    const kg = numero(pesos[aid], 'Peso', { min: 0 });
    if (!kg) continue;
    if (kg > 2000) throw badRequest(`Peso de ${kg} kg fora do esperado (animal ${animais.get(aid).numero ?? aid}).`);
    db.insert('pesagens', { operacao_id: opId, animal_id: aid, data: dia, peso_kg: kg, motivo });
    n += 1;
  }
  if (!n) throw badRequest('Informe o peso de ao menos um animal.');
}

function tratar(db, opId, dia, animais, itens) {
  for (const item of itens) {
    const reg = {
      categoria: texto(item.categoria, 'Categoria do tratamento', { obrigatorio: true }),
      produto: texto(item.produto, 'Produto', { obrigatorio: true }),
      marca: texto(item.marca, 'Marca'),
      lote_produto: texto(item.lote_produto, 'Lote do produto'),
      dose: texto(item.dose, 'Dose')
    };
    for (const aid of animais.keys()) db.insert('sanidade', { operacao_id: opId, animal_id: aid, data: dia, ...reg });
  }
}

function desmamar(db, opId, dia, animais, desm) {
  const pesos = desm.pesos ?? {};
  for (const [aid, a] of animais) {
    if (!TIPOS[a.tipo]?.cria) throw badRequest(`Animal nº ${a.numero ?? aid} (${a.tipo}) não é cria para desmame.`);
    const kg = numero(pesos[aid], 'Peso de desmame', { min: 0 });
    db.insert('desmames', { operacao_id: opId, animal_id: aid, data: dia, peso_kg: kg });
    if (kg) db.insert('pesagens', { operacao_id: opId, animal_id: aid, data: dia, peso_kg: kg, motivo: 'Desmame' });
    db.update('animais', aid, { desmamado: 1 });
    if (a.mae_id) {
      const maeAindaComCria = db.get(
        'SELECT id FROM animais WHERE mae_id = ? AND desmamado = 0 AND status = ? AND id <> ?', a.mae_id, 'ATIVO', aid);
      if (!maeAindaComCria) db.run("UPDATE animais SET situacao_paridez = 'SOLTEIRA' WHERE id = ? AND situacao_paridez = 'PARIDA'", a.mae_id);
    }
  }
}

function cicloAberto(db, animalId, protocoloId) {
  if (protocoloId) {
    const c = db.get(`SELECT * FROM reproducao WHERE animal_id = ? AND protocolo_id = ? ORDER BY id DESC LIMIT 1`, animalId, protocoloId);
    if (c) return c;
  }
  return db.get(`SELECT * FROM reproducao WHERE animal_id = ? AND status IN (${ABERTOS.map(() => '?').join(',')})
                 ORDER BY COALESCE(data_cobertura, data_d0, data_diagnostico) DESC, id DESC LIMIT 1`, animalId, ...ABERTOS);
}

function reproduzir(db, opId, dia, animais, rep) {
  const acao = umDe(rep.acao, 'Ação reprodutiva', ['PROTOCOLO', 'COBERTURA', 'DIAGNÓSTICO'], { obrigatorio: true });
  const protocoloId = id(rep.protocolo_id, 'Protocolo');
  const protocolo = protocoloId ? db.get('SELECT * FROM protocolos WHERE id = ?', protocoloId) : null;
  if (protocoloId && !protocolo) throw badRequest('Protocolo não encontrado.');
  const refugos = rep.refugos ?? {};
  for (const [aid, a] of animais) {
    if (a.sexo !== 'F' || TIPOS[a.tipo]?.cria) throw badRequest(`Animal nº ${a.numero ?? aid} não é matriz.`);
    const motivoRefugo = texto(refugos[aid], 'Motivo do refugo');
    if (acao === 'PROTOCOLO') {
      if (!protocolo) throw badRequest('Escolha o protocolo (D0).');
      db.insert('reproducao', {
        operacao_id: opId, animal_id: aid, protocolo_id: protocoloId, estacao_id: protocolo.estacao_id,
        data_d0: dia, status: motivoRefugo ? 'REFUGO' : 'PROTOCOLADA', motivo_refugo: motivoRefugo
      });
    } else if (acao === 'COBERTURA') {
      const tipoCob = umDe(rep.tipo_cobertura, 'Tipo de cobertura', ['IA', 'TE', 'MONTA'], { obrigatorio: true });
      const status = motivoRefugo ? 'REFUGO' : { IA: 'INSEMINADA', TE: 'TRANSFERIDA', MONTA: 'COBERTA' }[tipoCob];
      const touro = texto(rep.touros?.[aid] ?? rep.touro, 'Touro / sêmen / embrião');
      const reg = { status, data_cobertura: motivoRefugo ? null : dia, touro, raca_cobertura: texto(rep.raca_cobertura, 'Raça'), motivo_refugo: motivoRefugo, operacao_id: opId };
      const ciclo = cicloAberto(db, aid, protocoloId);
      if (ciclo && ['PROTOCOLADA', 'INSEMINADA', 'TRANSFERIDA', 'COBERTA'].includes(ciclo.status) && !ciclo.data_diagnostico) {
        db.update('reproducao', ciclo.id, reg);
      } else {
        db.insert('reproducao', { animal_id: aid, protocolo_id: protocoloId, estacao_id: protocolo?.estacao_id ?? estacaoDaData(db, dia), ...reg });
      }
      if (!motivoRefugo && tipoCob !== 'MONTA') {
        db.update('animais', aid, { situacao_prenhez: tipoCob === 'IA' ? 'INSEMINADA' : 'TRANSFERIDA' });
      }
    } else {
      const diag = (rep.diagnosticos ?? {})[aid] ?? rep.diagnostico;
      const status = umDe(diag, `Diagnóstico do animal nº ${a.numero ?? aid}`, ['PRENHA', 'VAZIA', 'ABORTOU', 'REFUGO'], { obrigatorio: true });
      const sexagem = umDe((rep.sexagens ?? {})[aid] || null, 'Sexagem', ['MACHO', 'FEMEA']);
      const reg = { status, data_diagnostico: dia, sexagem, operacao_id: opId };
      if (status === 'REFUGO') reg.motivo_refugo = motivoRefugo;
      const ciclo = cicloAberto(db, aid, protocoloId);
      if (ciclo) db.update('reproducao', ciclo.id, reg);
      else db.insert('reproducao', { animal_id: aid, protocolo_id: protocoloId, estacao_id: protocolo?.estacao_id ?? estacaoDaData(db, dia), ...reg });
      db.update('animais', aid, { situacao_prenhez: status === 'PRENHA' ? 'PRENHA' : 'VAZIA' });
    }
  }
}

export function estacaoDaData(db, dia) {
  return db.value('SELECT id FROM estacoes WHERE ? BETWEEN inicio AND fim ORDER BY inicio DESC LIMIT 1', dia) ?? null;
}

function descartar(db, opId, dia, animais, d) {
  const reg = {
    previsao: data(d.previsao, 'Previsão de saída'),
    tipo: texto(d.tipo, 'Tipo de descarte') ?? 'VENDA',
    motivo: texto(d.motivo, 'Motivo do descarte', { obrigatorio: true }),
    observacao: texto(d.observacao, 'Observação')
  };
  for (const aid of animais.keys()) {
    db.insert('descartes', { operacao_id: opId, animal_id: aid, data_decisao: dia, ...reg });
    db.update('animais', aid, { descarte: 1 });
  }
}

function classificar(db, dia, animais, c) {
  const upd = {};
  for (const k of ['recria', 'receptora', 'descarte', 'leiteira']) if (k in c) upd[k] = flag(c[k]);
  if ('prova' in c) upd.prova = texto(c.prova, 'Prova');
  if ('tipo' in c && c.tipo) {
    if (!TIPOS[c.tipo]) throw badRequest('Tipo inválido.');
    upd.tipo = c.tipo;
  }
  if ('proprietario_id' in c && c.proprietario_id) upd.proprietario_id = id(c.proprietario_id, 'Proprietário');
  const desc = Object.entries(upd).map(([k, v]) => `${k}: ${v === 1 ? 'sim' : v === 0 ? 'não' : v}`).join('; ');
  for (const [aid, a] of animais) {
    const u = { ...upd };
    if (u.tipo && TIPOS[u.tipo].especie !== a.especie) throw badRequest(`Tipo ${u.tipo} não corresponde à espécie do animal nº ${a.numero}.`);
    if (u.tipo) {
      u.sexo = TIPOS[u.tipo].sexo;
      if (u.sexo === 'F' && !TIPOS[u.tipo].cria && !a.situacao_prenhez) Object.assign(u, { situacao_prenhez: 'VAZIA', situacao_paridez: 'SOLTEIRA' });
      if (u.sexo === 'M' || TIPOS[u.tipo].cria) Object.assign(u, { situacao_prenhez: null, situacao_paridez: null });
    }
    db.update('animais', aid, u);
    db.insert('historico', { animal_id: aid, data: dia, tipo: 'Classificação', descricao: desc });
  }
}

// ---- nascimento -------------------------------------------------------------

export function registrarNascimento(db, body) {
  return db.tx(() => {
    const maeId = id(body.mae_id, 'Mãe', { obrigatorio: true });
    const mae = db.get('SELECT * FROM animais WHERE id = ?', maeId);
    if (!mae) throw notFound('Mãe não encontrada.');
    if (mae.sexo !== 'F' || TIPOS[mae.tipo]?.cria) throw badRequest('A mãe precisa ser uma matriz.');
    const dia = data(body.data, 'Data do nascimento', { obrigatorio: true });
    const sexo = umDe(body.sexo, 'Sexo', ['M', 'F'], { obrigatorio: true });
    const tipos = {
      BO: ['Bezerra', 'Bezerro'], MB: ['Mini Bezerra', 'Mini Bezerro'], EQ: ['Potra', 'Potro'], OV: ['Cordeira', 'Cordeiro']
    }[mae.especie];
    const ciclo = db.get(`SELECT * FROM reproducao WHERE animal_id = ? AND status IN ('PRENHA','INSEMINADA','TRANSFERIDA','COBERTA')
                          ORDER BY id DESC LIMIT 1`, maeId);
    const cria = {
      tipo: sexo === 'F' ? tipos[0] : tipos[1], especie: mae.especie, sexo,
      numero: texto(body.numero, 'Número'), bottom: texto(body.bottom, 'Brinco eletrônico'),
      raca: texto(body.raca, 'Raça') ?? mae.raca, grau_sangue: texto(body.grau_sangue, 'Grau de sangue'),
      pai: texto(body.pai, 'Pai') ?? ciclo?.touro ?? null,
      mae: mae.numero ?? mae.codigo, mae_id: maeId, nascimento: dia, entrada: dia, tipo_entrada: 'Nascimento',
      proprietario_id: id(body.proprietario_id, 'Proprietário') ?? mae.proprietario_id,
      fazenda_id: mae.fazenda_id, piquete_id: mae.piquete_id, lote_id: mae.lote_id,
      desmamado: 0, observacao: texto(body.observacao, 'Observação')
    };
    if (!cria.numero && !cria.bottom) cria.numero = `${mae.numero ?? mae.id}-${dia.slice(2, 4)}`;
    const criaId = db.insert('animais', cria);
    db.insert('historico', { animal_id: criaId, data: dia, tipo: 'Cadastro', descricao: `Nascimento — filho(a) de nº ${mae.numero ?? mae.id}` });
    const peso = numero(body.peso_kg, 'Peso ao nascer', { min: 0 });
    if (peso) db.insert('pesagens', { animal_id: criaId, data: dia, peso_kg: peso, motivo: 'Nascimento' });
    if (ciclo) db.update('reproducao', ciclo.id, { status: 'PARIDA', produto_id: criaId, data_parto: dia });
    else db.insert('reproducao', { animal_id: maeId, estacao_id: estacaoDaData(db, dia), status: 'PARIDA', produto_id: criaId, data_parto: dia });
    db.update('animais', maeId, {
      situacao_paridez: 'PARIDA', situacao_prenhez: 'VAZIA',
      tipo: mae.tipo === 'Novilha' ? 'Vaca' : mae.tipo, recria: 0
    });
    if (mae.tipo === 'Novilha') db.insert('historico', { animal_id: maeId, data: dia, tipo: 'Classificação', descricao: 'Primeiro parto: Novilha → Vaca' });
    return buscarAnimal(db, criaId);
  });
}

// ---- consulta ---------------------------------------------------------------

export function resumoOperacao(db, opId) {
  const op = db.get('SELECT * FROM operacoes WHERE id = ?', opId);
  if (!op) throw notFound('Manejo não encontrado.');
  const tabelas = ['movimentacoes', 'pesagens', 'sanidade', 'reproducao', 'desmames', 'descartes'];
  const ids = new Set();
  for (const t of tabelas) for (const r of db.all(`SELECT animal_id FROM ${t} WHERE operacao_id = ?`, opId)) ids.add(r.animal_id);
  const animais = ids.size ? carregarAnimais(db, { status: 'TODOS', ids: [...ids].join(',') }) : [];
  const pesos = new Map(db.all('SELECT animal_id, peso_kg FROM pesagens WHERE operacao_id = ?', opId).map((p) => [p.animal_id, p.peso_kg]));
  const kg = parametros(db).kg_por_arroba;

  const porCategoria = {};
  for (const a of animais) {
    const c = (porCategoria[a.categoria] ??= { categoria: a.categoria, qtde: 0, pesados: 0, peso_total: 0, por_proprietario: {} });
    c.qtde += 1;
    c.por_proprietario[a.proprietario ?? '—'] = (c.por_proprietario[a.proprietario ?? '—'] ?? 0) + 1;
    if (pesos.has(a.id)) {
      c.pesados += 1;
      c.peso_total += pesos.get(a.id);
    }
  }
  for (const c of Object.values(porCategoria)) {
    c.peso_medio = c.pesados ? Math.round((c.peso_total / c.pesados) * 10) / 10 : null;
    c.arroba_media = c.peso_medio ? Math.round((c.peso_medio / kg) * 100) / 100 : null;
  }
  return {
    operacao: op,
    por_categoria: Object.values(porCategoria).sort((a, b) => b.qtde - a.qtde),
    sanidade: db.all('SELECT categoria, produto, marca, COUNT(*) qtde FROM sanidade WHERE operacao_id = ? GROUP BY 1,2,3', opId),
    reproducao: db.all(`SELECT r.status, p.codigo protocolo, COUNT(*) qtde FROM reproducao r LEFT JOIN protocolos p ON p.id = r.protocolo_id
                        WHERE r.operacao_id = ? GROUP BY 1,2 ORDER BY 3 DESC`, opId),
    refugos: db.all('SELECT motivo_refugo motivo, COUNT(*) qtde FROM reproducao WHERE operacao_id = ? AND status = ? GROUP BY 1', opId, 'REFUGO'),
    destinos: db.all(`SELECT l.nome lote, p.nome piquete, COUNT(*) qtde FROM movimentacoes m
                      LEFT JOIN lotes l ON l.id = m.lote_destino_id LEFT JOIN piquetes p ON p.id = m.piquete_destino_id
                      WHERE m.operacao_id = ? GROUP BY 1,2`, opId),
    animais: animais.map((a) => ({ id: a.id, numero: a.numero, bottom: a.bottom, tipo: a.tipo, categoria: a.categoria, proprietario: a.proprietario, lote: a.lote, peso: pesos.get(a.id) ?? null }))
  };
}

export function registrar(router, db) {
  router.get('/api/manejos', ({ query }) => {
    const per = Math.min(Number(query.per) || 50, 500);
    const page = Math.max(Number(query.page) || 1, 1);
    const where = [];
    const args = [];
    if (query.tipo) { where.push('tipo LIKE ?'); args.push(`%${query.tipo}%`); }
    if (query.de) { where.push('data >= ?'); args.push(query.de); }
    if (query.ate) { where.push('data <= ?'); args.push(query.ate); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    return {
      total: db.value(`SELECT COUNT(*) FROM operacoes ${w}`, ...args),
      rows: db.all(`SELECT * FROM operacoes ${w} ORDER BY data DESC, id DESC LIMIT ? OFFSET ?`, ...args, per, (page - 1) * per),
      page, per
    };
  });
  router.get('/api/manejos/:id', ({ params }) => resumoOperacao(db, Number(params.id)));
  router.post('/api/manejos', ({ body }) => registrarManejo(db, body));
  router.post('/api/nascimentos', ({ body }) => registrarNascimento(db, body));
  router.get('/api/sanidade/produtos', () => db.all(
    'SELECT categoria, produto, marca, COUNT(*) usos, MAX(data) ultimo FROM sanidade GROUP BY 1,2,3 ORDER BY usos DESC LIMIT 200'));
  router.get('/api/sanidade', ({ query }) => {
    const de = query.de || '0000-00-00';
    const ate = query.ate || '9999-12-31';
    return {
      por_produto: db.all(`SELECT categoria, produto, COUNT(*) aplicacoes, COUNT(DISTINCT animal_id) animais, MIN(data) primeira, MAX(data) ultima
                           FROM sanidade WHERE data BETWEEN ? AND ? GROUP BY 1,2 ORDER BY aplicacoes DESC`, de, ate),
      por_mes: db.all(`SELECT substr(data,1,7) mes, categoria, COUNT(*) aplicacoes FROM sanidade WHERE data BETWEEN ? AND ?
                       GROUP BY 1,2 ORDER BY 1`, de, ate)
    };
  });
}
