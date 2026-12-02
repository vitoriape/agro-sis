import { CATEGORIAS, hoje, tipoSugeridoPelaIdade, TIPOS } from '../domain/rebanho.js';
import { carregarAnimais, parametros, totais } from './animais.js';
import { GESTACAO_DIAS, somarDias } from './reproducao.js';
import { conferenciaSiapec } from './siapec.js';

const r2 = (n) => Math.round(n * 100) / 100;

export function painel(db, { fazenda_id } = {}) {
  const dia = hoje();
  const em30 = somarDias(dia, 30);
  const p = parametros(db);
  const ativos = carregarAnimais(db, { fazenda_id });

  const porCategoria = CATEGORIAS.map((categoria) => {
    const itens = ativos.filter((a) => a.categoria === categoria);
    return { categoria, qtde: itens.length, ua: r2(itens.reduce((s, a) => s + a.ua, 0)) };
  }).filter((c) => c.qtde);

  const porFazenda = db.all('SELECT id, codigo, nome, area_ha FROM fazendas ORDER BY nome').map((f) => {
    const itens = ativos.filter((a) => a.fazenda_id === f.id);
    const ua = r2(itens.reduce((s, a) => s + a.ua, 0));
    const area = f.area_ha || db.value('SELECT SUM(area_ha) FROM piquetes WHERE fazenda_id = ?', f.id) || null;
    return { ...f, cabecas: itens.length, ua, area_ha: area, ua_ha: area ? r2(ua / area) : null };
  }).filter((f) => f.cabecas);

  const porProprietario = {};
  for (const a of ativos) porProprietario[a.proprietario ?? '—'] = (porProprietario[a.proprietario ?? '—'] ?? 0) + 1;

  // Peso médio por mês (últimos 12 meses) e ganho médio diário
  const inicio = somarDias(dia, -365);
  const idsAtivos = new Set(ativos.map((a) => a.id));
  const pesagens = db.all('SELECT animal_id, data, peso_kg FROM pesagens WHERE data >= ? ORDER BY animal_id, data', inicio)
    .filter((x) => idsAtivos.has(x.animal_id));
  const categoriaDe = new Map(ativos.map((a) => [a.id, a.categoria]));
  const series = {};
  const porAnimal = new Map();
  for (const x of pesagens) {
    const cat = categoriaDe.get(x.animal_id);
    const m = ((series[cat] ??= {})[x.data.slice(0, 7)] ??= { pesagens: 0, soma: 0 });
    m.pesagens += 1;
    m.soma += x.peso_kg;
    if (!porAnimal.has(x.animal_id)) porAnimal.set(x.animal_id, []);
    porAnimal.get(x.animal_id).push(x);
  }
  const gmd = {};
  for (const [aid, lista] of porAnimal) {
    if (lista.length < 2) continue;
    const a = lista[0];
    const b = lista[lista.length - 1];
    const dias = (Date.parse(b.data) - Date.parse(a.data)) / 86400000;
    if (dias < 20) continue;
    const g = (gmd[categoriaDe.get(aid)] ??= { categoria: categoriaDe.get(aid), animais: 0, soma: 0 });
    g.animais += 1;
    g.soma += (b.peso_kg - a.peso_kg) / dias;
  }

  // Reprodução: estação mais recente
  const estacao = db.get('SELECT * FROM estacoes ORDER BY inicio DESC, codigo DESC LIMIT 1');
  let reproducao = null;
  if (estacao) {
    const c = db.get(`SELECT COUNT(*) total,
        SUM(CASE WHEN status IN ('PRENHA','PARIDA','PERDA','ABORTOU') THEN 1 ELSE 0 END) prenhas,
        SUM(CASE WHEN status IN ('PRENHA','PARIDA','PERDA','ABORTOU','VAZIA') THEN 1 ELSE 0 END) diagnosticadas,
        SUM(CASE WHEN status = 'PARIDA' THEN 1 ELSE 0 END) paridas
      FROM reproducao WHERE estacao_id = ?`, estacao.id);
    reproducao = { estacao: estacao.codigo, estacao_id: estacao.id, ...c, taxa_prenhez: c.diagnosticadas ? r2((c.prenhas / c.diagnosticadas) * 100) : null };
  }
  const situacoes = {};
  for (const a of ativos) if (a.sexo === 'F' && !TIPOS[a.tipo]?.cria) situacoes[a.situacao] = (situacoes[a.situacao] ?? 0) + 1;

  // Alertas
  const alertas = [];
  const desmamePendente = ativos.filter((a) => TIPOS[a.tipo]?.cria && !a.desmamado && a.idade_meses >= 8);
  if (desmamePendente.length) alertas.push({ tipo: 'desmame', nivel: 'atencao', qtde: desmamePendente.length, texto: `${desmamePendente.length} cria(s) com 8 meses ou mais ainda mamando`, filtro: { situacao: 'BM' } });
  const promover = ativos.filter((a) => tipoSugeridoPelaIdade(a) !== a.tipo);
  if (promover.length) alertas.push({ tipo: 'promover', nivel: 'info', qtde: promover.length, texto: `${promover.length} bezerro(a)(s) com 12 meses ou mais: promover para garrote/novilha`, acao: 'promover-fase' });
  const partos = db.value(`SELECT COUNT(*) FROM reproducao r JOIN animais a ON a.id = r.animal_id
      WHERE r.status = 'PRENHA' AND a.status = 'ATIVO' AND r.data_cobertura IS NOT NULL AND date(r.data_cobertura, '+${GESTACAO_DIAS} days') BETWEEN ? AND ?`, dia, em30);
  if (partos) alertas.push({ tipo: 'partos', nivel: 'info', qtde: partos, texto: `${partos} parto(s) previsto(s) nos próximos 30 dias`, rota: '#/reproducao/prenhas' });
  const descartes = db.value(`SELECT COUNT(DISTINCT d.animal_id) FROM descartes d JOIN animais a ON a.id = d.animal_id
      WHERE a.status = 'ATIVO' AND d.previsao IS NOT NULL AND d.previsao <= ?`, em30);
  if (descartes) alertas.push({ tipo: 'descarte', nivel: 'atencao', qtde: descartes, texto: `${descartes} descarte(s) com saída prevista até ${em30.split('-').reverse().join('/')}`, filtro: { flag: 'descarte' } });
  const ocorrencias = db.value('SELECT COUNT(*) FROM ocorrencias WHERE resolvida = 0 AND categoria = ?', 'VERIFICAR');
  if (ocorrencias) alertas.push({ tipo: 'ocorrencias', nivel: 'atencao', qtde: ocorrencias, texto: `${ocorrencias} ocorrência(s) a verificar`, rota: '#/ocorrencias' });
  const semFazenda = ativos.filter((a) => !a.fazenda_id).length;
  if (semFazenda) alertas.push({ tipo: 'localizacao', nivel: 'atencao', qtde: semFazenda, texto: `${semFazenda} animal(is) sem fazenda definida`, filtro: { fazenda_id: 'NENHUM' } });
  if (!fazenda_id) {
    const siapec = conferenciaSiapec(db, { referencia: dia, leve: true });
    const divergentes = siapec.fazendas.filter((f) => f.totais.divergencias);
    if (divergentes.length) alertas.push({ tipo: 'siapec', nivel: 'atencao', qtde: divergentes.length, texto: `SIAPEC: saldo declarado diverge do sistema em ${divergentes.map((f) => f.fazenda.codigo).join(', ')}`, rota: '#/siapec' });
  }

  return {
    data: dia,
    empresa: p.nome_empresa,
    totais: totais(ativos, p.kg_por_arroba),
    por_categoria: porCategoria,
    por_fazenda: porFazenda,
    por_proprietario: Object.entries(porProprietario).map(([proprietario, qtde]) => ({ proprietario, qtde })).sort((a, b) => b.qtde - a.qtde),
    // Peso médio mensal por categoria (as 4 categorias com mais pesagens)
    peso_por_mes: Object.entries(series)
      .map(([categoria, meses]) => ({
        categoria,
        pesagens: Object.values(meses).reduce((s, m) => s + m.pesagens, 0),
        pontos: Object.entries(meses).sort(([a], [b]) => a.localeCompare(b)).map(([mes, m]) => ({ mes, peso_medio: r2(m.soma / m.pesagens), pesagens: m.pesagens }))
      }))
      .sort((a, b) => b.pesagens - a.pesagens).slice(0, 4),
    gmd: Object.values(gmd).map((g) => ({ categoria: g.categoria, animais: g.animais, gmd: r2(g.soma / g.animais) })).sort((a, b) => b.animais - a.animais),
    reproducao,
    situacoes,
    alertas,
    agenda: db.all(`SELECT codigo, tipo, data_d0, data_d8, data_iatf FROM protocolos
                    WHERE (data_d8 BETWEEN ? AND ?) OR (data_iatf BETWEEN ? AND ?) OR (data_d0 BETWEEN ? AND ?) ORDER BY data_d0`, dia, em30, dia, em30, dia, em30),
    ultimos_manejos: db.all('SELECT * FROM operacoes ORDER BY data DESC, id DESC LIMIT 6'),
    ocorrencias_recentes: db.all(`SELECT o.id, o.data, o.descricao, a.numero, a.id animal_id FROM ocorrencias o LEFT JOIN animais a ON a.id = o.animal_id
                                  WHERE o.resolvida = 0 AND o.categoria = 'VERIFICAR' ORDER BY o.data DESC LIMIT 5`)
  };
}

/** Promove crias com 12+ meses para garrote/novilha. */
export function promoverFase(db) {
  return db.tx(() => {
    const dia = hoje();
    const lista = carregarAnimais(db, {}).filter((a) => tipoSugeridoPelaIdade(a) !== a.tipo);
    for (const a of lista) {
      const novo = tipoSugeridoPelaIdade(a);
      const upd = { tipo: novo, desmamado: 1 };
      if (novo === 'Novilha') Object.assign(upd, { situacao_prenhez: 'VAZIA', situacao_paridez: 'SOLTEIRA', recria: 1 });
      db.update('animais', a.id, upd);
      db.insert('historico', { animal_id: a.id, data: dia, tipo: 'Classificação', descricao: `Mudança de fase por idade: ${a.tipo} → ${novo}` });
    }
    return { promovidos: lista.length };
  });
}

export function registrar(router, db) {
  router.get('/api/painel', ({ query }) => painel(db, query));
  router.post('/api/rebanho/promover-fase', () => promoverFase(db));
}
