import { notFound } from './http.js';
import { carregarAnimais } from './animais.js';

export const GESTACAO_DIAS = 285;

export function somarDias(iso, dias) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function taxa(a, b) {
  return b ? Math.round((a / b) * 1000) / 10 : null;
}

function contar(rows) {
  const c = { total: rows.length, refugos: 0, servidas: 0, diagnosticadas: 0, prenhas: 0, vazias: 0, abortos: 0, paridas: 0, pendentes: 0 };
  for (const r of rows) {
    if (r.status === 'REFUGO') { c.refugos += 1; continue; }
    if (r.data_cobertura || ['INSEMINADA', 'TRANSFERIDA', 'COBERTA'].includes(r.status)) c.servidas += 1;
    // Prenhez diagnosticada inclui as que depois abortaram (abortos é um subconjunto)
    if (['PRENHA', 'PARIDA', 'PERDA', 'ABORTOU'].includes(r.status)) c.prenhas += 1;
    if (r.status === 'PARIDA') c.paridas += 1;
    if (r.status === 'VAZIA') c.vazias += 1;
    if (r.status === 'ABORTOU') c.abortos += 1;
    if (['PRENHA', 'VAZIA', 'ABORTOU', 'PARIDA', 'PERDA'].includes(r.status)) c.diagnosticadas += 1;
    if (['PROTOCOLADA', 'INSEMINADA', 'TRANSFERIDA', 'COBERTA'].includes(r.status)) c.pendentes += 1;
  }
  c.taxa_prenhez = taxa(c.prenhas, c.diagnosticadas);
  c.taxa_servico = taxa(c.servidas, c.total - c.refugos);
  return c;
}

export function resumoEstacao(db, estacaoId) {
  const est = db.get('SELECT * FROM estacoes WHERE id = ?', estacaoId);
  if (!est) throw notFound('Estação não encontrada.');
  const ciclos = db.all(`SELECT r.*, p.codigo protocolo, p.tipo protocolo_tipo, a.numero, a.tipo animal_tipo, pr.nome proprietario
                         FROM reproducao r JOIN animais a ON a.id = r.animal_id
                         LEFT JOIN protocolos p ON p.id = r.protocolo_id
                         LEFT JOIN proprietarios pr ON pr.id = a.proprietario_id
                         WHERE r.estacao_id = ?`, estacaoId);

  const porProtocolo = new Map();
  for (const c of ciclos) {
    const k = c.protocolo ?? 'Sem protocolo';
    if (!porProtocolo.has(k)) porProtocolo.set(k, { protocolo: k, protocolo_id: c.protocolo_id, tipo: c.protocolo_tipo ?? 'MN', ciclos: [] });
    porProtocolo.get(k).ciclos.push(c);
  }
  const protocolos = [...porProtocolo.values()].map((p) => {
    const d0 = p.ciclos.map((c) => c.data_d0).filter(Boolean).sort()[0] ?? null;
    return { protocolo: p.protocolo, protocolo_id: p.protocolo_id, tipo: p.tipo, data_d0: d0, ...contar(p.ciclos) };
  }).sort((a, b) => String(a.data_d0 ?? '9').localeCompare(String(b.data_d0 ?? '9')));

  const porTipo = {};
  for (const p of porProtocolo.values()) (porTipo[p.tipo] ??= []).push(...p.ciclos);
  const motivosRefugo = {};
  for (const c of ciclos) if (c.status === 'REFUGO') motivosRefugo[c.motivo_refugo ?? 'Não informado'] = (motivosRefugo[c.motivo_refugo ?? 'Não informado'] ?? 0) + 1;

  // Nascimentos e previsões de parto por mês
  const meses = {};
  const mes = (iso) => (meses[iso.slice(0, 7)] ??= { mes: iso.slice(0, 7), nascidos_f: 0, nascidos_m: 0, previstos: 0, desmamados: 0 });
  for (const c of ciclos) {
    if (c.status === 'PARIDA' && c.produto_id) {
      const cria = db.get('SELECT sexo, nascimento FROM animais WHERE id = ?', c.produto_id);
      if (cria?.nascimento) mes(cria.nascimento)[cria.sexo === 'F' ? 'nascidos_f' : 'nascidos_m'] += 1;
    }
    if (c.status === 'PRENHA' && c.data_cobertura) mes(somarDias(c.data_cobertura, GESTACAO_DIAS)).previstos += 1;
  }
  const crias = ciclos.filter((c) => c.produto_id).map((c) => c.produto_id);
  if (crias.length) {
    for (const d of db.all(`SELECT data FROM desmames WHERE animal_id IN (${crias.map(() => '?').join(',')})`, ...crias)) mes(d.data).desmamados += 1;
  }

  return {
    estacao: est,
    geral: contar(ciclos),
    por_tipo: Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, contar(v)])),
    protocolos,
    refugos: Object.entries(motivosRefugo).map(([motivo, qtde]) => ({ motivo, qtde })).sort((a, b) => b.qtde - a.qtde),
    por_mes: Object.values(meses).sort((a, b) => a.mes.localeCompare(b.mes)),
    touros: db.all(`SELECT touro, MAX(raca_cobertura) raca, COUNT(*) servicos,
                      SUM(CASE WHEN status IN ('PRENHA','PARIDA','PERDA','ABORTOU') THEN 1 ELSE 0 END) prenhas,
                      SUM(CASE WHEN status IN ('PRENHA','PARIDA','PERDA','ABORTOU','VAZIA') THEN 1 ELSE 0 END) diagnosticadas
                    FROM reproducao WHERE estacao_id = ? AND touro IS NOT NULL GROUP BY 1 ORDER BY 3 DESC LIMIT 30`, estacaoId)
      .map((t) => ({ ...t, taxa_prenhez: taxa(t.prenhas, t.diagnosticadas) }))
  };
}

export function registrar(router, db) {
  router.get('/api/reproducao/estacoes', () => db.all('SELECT * FROM estacoes ORDER BY inicio DESC, codigo DESC').map((e) => ({
    ...e,
    ...contar(db.all('SELECT status, data_cobertura FROM reproducao WHERE estacao_id = ?', e.id)),
    protocolos: db.value('SELECT COUNT(*) FROM protocolos WHERE estacao_id = ?', e.id)
  })));
  router.get('/api/reproducao/estacoes/:id', ({ params }) => resumoEstacao(db, Number(params.id)));
  router.get('/api/reproducao/protocolos/:id', ({ params }) => {
    const p = db.get('SELECT p.*, e.codigo estacao FROM protocolos p LEFT JOIN estacoes e ON e.id = p.estacao_id WHERE p.id = ?', Number(params.id));
    if (!p) throw notFound('Protocolo não encontrado.');
    const ciclos = db.all(`SELECT r.*, a.numero, a.bottom, a.tipo, a.raca, pr.nome proprietario FROM reproducao r
                           JOIN animais a ON a.id = r.animal_id LEFT JOIN proprietarios pr ON pr.id = a.proprietario_id
                           WHERE r.protocolo_id = ? ORDER BY a.numero`, p.id);
    return { protocolo: p, resumo: contar(ciclos), ciclos };
  });
  router.get('/api/reproducao/prenhas', () => {
    const prenhas = carregarAnimais(db, { situacao: 'PS|PP' });
    const ciclos = new Map(db.all(`SELECT r.animal_id, r.data_cobertura, r.touro, r.sexagem, p.codigo protocolo FROM reproducao r
                                   LEFT JOIN protocolos p ON p.id = r.protocolo_id WHERE r.status = 'PRENHA' ORDER BY r.id`)
      .map((c) => [c.animal_id, c]));
    return prenhas.map((a) => {
      const c = ciclos.get(a.id);
      return {
        id: a.id, numero: a.numero, tipo: a.tipo, lote: a.lote, proprietario: a.proprietario,
        protocolo: c?.protocolo ?? null, touro: c?.touro ?? null, sexagem: c?.sexagem ?? null,
        data_cobertura: c?.data_cobertura ?? null,
        parto_previsto: c?.data_cobertura ? somarDias(c.data_cobertura, GESTACAO_DIAS) : null
      };
    }).sort((a, b) => String(a.parto_previsto ?? '9').localeCompare(String(b.parto_previsto ?? '9')));
  });
}
