import { ESTRATOS_BOVINOS, estratoSiapec, hoje } from '../domain/rebanho.js';
import { badRequest, data, id, numero } from './http.js';
import { carregarAnimais } from './animais.js';
import { somarDias } from './reproducao.js';

/** Bovinos que estavam no rebanho em uma data, com idade calculada naquela data. */
export function rebanhoNaData(db, dia, filtros = {}) {
  return carregarAnimais(db, { ...filtros, status: 'TODOS', referencia: dia, semPeso: true }).filter((a) =>
    (a.especie === 'BO' || a.especie === 'MB') &&
    (a.entrada ?? a.nascimento ?? '0000') <= dia &&
    (!a.nascimento || a.nascimento <= dia) &&
    (a.status === 'ATIVO' || (a.saida && a.saida > dia)));
}

/**
 * Conciliação SIAPEC por fazenda:
 *  - declarado: último saldo informado até a data de referência;
 *  - sistema_na_declaracao: rebanho do sistema na data daquela declaração (conciliação);
 *  - sistema: rebanho na data de referência (o que declarar agora);
 *  - entram/saem: animais que mudam de faixa etária nos próximos `dias`.
 */
export function conferenciaSiapec(db, { referencia = hoje(), proprietario_id, dias = 30, leve = false } = {}) {
  const filtros = proprietario_id ? { proprietario_id } : {};
  const atuais = rebanhoNaData(db, referencia, filtros);
  const futuro = somarDias(referencia, Number(dias) || 30);
  const cacheDatas = new Map();
  const naData = (dia) => {
    if (!cacheDatas.has(dia)) cacheDatas.set(dia, rebanhoNaData(db, dia, filtros));
    return cacheDatas.get(dia);
  };
  const resultado = [];
  for (const f of db.all('SELECT id, codigo, nome FROM fazendas ORDER BY nome')) {
    const daFazenda = atuais.filter((a) => a.fazenda_id === f.id);
    const dataDecl = db.value('SELECT MAX(data_referencia) FROM siapec_saldos WHERE fazenda_id = ? AND data_referencia <= ?', f.id, referencia) ?? null;
    const declarados = new Map(dataDecl
      ? db.all('SELECT estrato, saldo FROM siapec_saldos WHERE fazenda_id = ? AND data_referencia = ?', f.id, dataDecl).map((s) => [s.estrato, s.saldo])
      : []);
    if (!daFazenda.length && !declarados.size) continue;
    // Contagens em uma única passada por animal
    const conta = (mapa, k) => mapa.set(k, (mapa.get(k) ?? 0) + 1);
    const sistemaPor = new Map();
    const saemPor = new Map();
    const entramPor = new Map();
    for (const a of daFazenda) {
      conta(sistemaPor, a.estrato_siapec);
      if (!leve) {
        const depois = estratoSiapec(a, futuro);
        if (depois !== a.estrato_siapec) {
          conta(saemPor, a.estrato_siapec);
          conta(entramPor, depois);
        }
      }
    }
    const declPor = new Map();
    if (dataDecl) for (const a of naData(dataDecl)) if (a.fazenda_id === f.id) conta(declPor, a.estrato_siapec);
    const estratos = new Set([...ESTRATOS_BOVINOS, ...sistemaPor.keys(), ...declarados.keys()]);
    const ordem = (e) => (ESTRATOS_BOVINOS.includes(e) ? ESTRATOS_BOVINOS.indexOf(e) : 99);
    const linhas = [...estratos].sort((a, b) => ordem(a) - ordem(b)).map((estrato) => {
      const sistema = sistemaPor.get(estrato) ?? 0;
      const declarado = dataDecl ? declarados.get(estrato) ?? 0 : null;
      const sistemaDecl = dataDecl ? declPor.get(estrato) ?? 0 : null;
      return {
        estrato,
        declarado,
        sistema_na_declaracao: sistemaDecl,
        divergencia: dataDecl ? sistemaDecl - declarado : null,
        sistema,
        ajuste: dataDecl ? sistema - declarado : null,
        saem: saemPor.get(estrato) ?? 0,
        entram: entramPor.get(estrato) ?? 0
      };
    });
    const soma = (k) => linhas.reduce((s, l) => s + (l[k] ?? 0), 0);
    resultado.push({
      fazenda: f,
      data_declaracao: dataDecl,
      linhas,
      totais: {
        declarado: dataDecl ? soma('declarado') : null,
        sistema_na_declaracao: dataDecl ? soma('sistema_na_declaracao') : null,
        sistema: soma('sistema'),
        divergencias: linhas.filter((l) => l.divergencia).length
      }
    });
  }
  return { referencia, horizonte: futuro, fazendas: resultado };
}

export function salvarSaldos(db, body) {
  const fazendaId = id(body.fazenda_id, 'Fazenda', { obrigatorio: true });
  if (!db.get('SELECT id FROM fazendas WHERE id = ?', fazendaId)) throw badRequest('Fazenda não encontrada.');
  const dia = data(body.data_referencia, 'Data da declaração', { obrigatorio: true });
  const saldos = body.saldos ?? {};
  if (typeof saldos !== 'object' || !Object.keys(saldos).length) throw badRequest('Informe os saldos declarados.');
  return db.tx(() => {
    for (const [estrato, valor] of Object.entries(saldos)) {
      const n = numero(valor, `Saldo de ${estrato}`, { min: 0 });
      if (n === null) continue;
      db.run(`INSERT INTO siapec_saldos (fazenda_id, estrato, saldo, data_referencia) VALUES (?, ?, ?, ?)
              ON CONFLICT (fazenda_id, estrato, data_referencia) DO UPDATE SET saldo = excluded.saldo`,
      fazendaId, String(estrato).slice(0, 80), Math.trunc(n), dia);
    }
    return { ok: true };
  });
}

export function registrar(router, db) {
  router.get('/api/siapec', ({ query }) => conferenciaSiapec(db, {
    referencia: data(query.referencia, 'Referência') ?? hoje(), proprietario_id: query.proprietario_id, dias: query.dias
  }));
  router.put('/api/siapec/saldos', ({ body }) => salvarSaldos(db, body));
  router.get('/api/siapec/declaracoes', () => db.all(`SELECT s.fazenda_id, f.nome fazenda, s.data_referencia, SUM(s.saldo) total
    FROM siapec_saldos s JOIN fazendas f ON f.id = s.fazenda_id GROUP BY 1,2,3 ORDER BY 3 DESC`));
}
