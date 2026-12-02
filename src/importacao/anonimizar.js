// Anonimiza um banco: troca nomes de fazendas, pessoas, proprietários, pastos,
// terceiros, animais e touros por nomes fictícios, gera brincos, registros e
// prefixos de criador falsos e remove documentos e contatos. A troca é
// consistente (o mesmo nome real vira sempre o mesmo fictício, inclusive em
// textos livres) e nenhum nome fictício reutiliza palavras dos nomes reais.

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().trim();
const palavras = (s) => semAcento(s).split(/[^A-Z0-9]+/).filter((t) => t.length >= 3);

function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRENOMES = ['Joaquim', 'Benedito', 'Osvaldo', 'Valdir', 'Ademar', 'Juvenal', 'Sebastião', 'Geraldo', 'Ivo', 'Nelson', 'Otávio', 'Rubens', 'Silas',
  'Tadeu', 'Wilson', 'Zeca', 'Aparecida', 'Benedita', 'Conceição', 'Dirce', 'Eunice', 'Filomena', 'Glória', 'Iolanda', 'Jandira', 'Laurinda', 'Nair',
  'Odete', 'Rosalina', 'Zuleica', 'Agenor', 'Bento', 'Cândido', 'Durval', 'Elpídio', 'Felisberto', 'Galdino', 'Hermes', 'Inácio', 'Jovino'];
const SOBRENOMES = ['Bittencourt', 'Quintela', 'Tavares', 'Vilela', 'Azambuja', 'Bragança', 'Cavalcanti', 'Drummond', 'Esteves', 'Falcone', 'Goulão',
  'Hollanda', 'Itaboraí', 'Jardim', 'Lustosa', 'Malheiros', 'Nabuco', 'Ornellas', 'Paranhos', 'Quaresma', 'Saldanha', 'Taunay', 'Uchoa',
  'Varela', 'Werneck', 'Xavier Leal', 'Zanetti', 'Aguirre', 'Bulhões', 'Figueiró', 'Amarante', 'Brasiliense', 'Cotrim'];
const EMPRESAS = ['Agropecuária', 'Comercial', 'Frigorífico', 'Pecuária', 'Agroindustrial', 'Agrícola', 'Casa Rural', 'Leilões', 'Genética'];
const LUGARES = ['Serra Alta', 'Água Limpa', 'Boa Vista', 'Pedra Branca', 'Bom Retiro', 'Ouro Fino', 'Primavera', 'Sol Nascente', 'Palmital', 'Recanto',
  'Alvorada', 'Bonanza', 'Canaã', 'Esperança', 'Fartura', 'Graúna', 'Horizonte', 'Ipanema', 'Jacutinga', 'Lajeado', 'Mangabeira', 'Novo Rumo',
  'Oriente', 'Pirapora', 'Quebracho', 'Remanso', 'Sossego', 'Tabocas', 'Umburana', 'Varjão', 'Xique-Xique', 'Ypê Roxo', 'Zabelê', 'Arapuá', 'Brejo Alegre'];
const PASTOS = ['CABECEIRA', 'BAIXADA', 'RETIRO', 'VÁRZEA', 'ESPIGÃO', 'GROTA', 'CHAPADA', 'PALMEIRA', 'IPÊ', 'JATOBÁ', 'AROEIRA', 'BURITI', 'CEDRO',
  'ANGICO', 'PEQUI', 'BARREIRO', 'TAQUARA', 'PEDREIRA', 'MANGUEIRA', 'CAJUEIRO', 'JACARANDÁ', 'PAINEIRA', 'COQUEIRO', 'GAMELEIRA', 'FIGUEIRA', 'SUCUPIRA',
  'BARRIGUDA', 'CANAFÍSTULA', 'GUARIROBA', 'MACAÚBA', 'BACURI', 'TAMBORIL', 'PITANGUEIRA', 'JEQUITIBÁ', 'CAMBARÁ', 'MOGNO', 'CARNAÚBA', 'ARAÇÁ',
  'GOIABEIRA', 'BAMBUZAL', 'CERRADINHO', 'VEREDA', 'TABULEIRO', 'CAATINGA', 'MANGABA', 'INGAZEIRO', 'TIMBÓ', 'JENIPAPO', 'CUPUAÇU', 'MURICI', 'CAJÁ',
  'UMBU', 'BABAÇU', 'LOBEIRA', 'CANELA', 'ALECRIM', 'LAVRADO', 'SAMAMBAIA', 'GUAPEVA', 'ARATICUM'];
const PASTOS_GENERICOS = new Set(['SEDE', 'MATERNIDADE', 'CORREDOR', 'CAPINEIRA', 'ESTACAO', 'HARAS', 'CURRAL', 'PIQUETE', 'BAIA', 'LINHA', 'PRAIA', 'TRIANGULO']);
const TOUROS = ['Ébano', 'Faraó', 'Sultão', 'Trovão', 'Barão', 'Cacique', 'Netuno', 'Orion', 'Atlas', 'Bravo', 'Condor', 'Dínamo', 'Falcão', 'Gavião',
  'Hércules', 'Ícaro', 'Júpiter', 'Leão', 'Marfim', 'Nobre', 'Pégaso', 'Quartzo', 'Rubi', 'Titã', 'Urano', 'Vulcão', 'Xerife', 'Zorro', 'Apolo', 'Bisão'];
const FEMEAS = ['Aurora', 'Brisa', 'Duquesa', 'Esmeralda', 'Fortuna', 'Gaivota', 'Harmonia', 'Iracema', 'Jóia', 'Morena', 'Neblina', 'Pérola',
  'Rainha', 'Serena', 'Tulipa', 'Valsa', 'Zafira', 'Acácia', 'Begônia', 'Camélia', 'Dália', 'Gardênia', 'Hortênsia', 'Magnólia', 'Orquídea'];
const SUFIXOS = ['FIV', 'TE', 'PO', 'da Vereda', 'do Lajeado'];

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ACENTOS = { A: '[AÁÀÂÃ]', E: '[EÉÊ]', I: '[IÍ]', O: '[OÓÔÕ]', U: '[UÚÜ]', C: '[CÇ]' };
const padraoFlexivel = (termo) => [...semAcento(termo).replace(/\.\s+/g, '.').replace(/\s+/g, ' ')]
  .map((ch) => (ch === ' ' ? '\\s+' : ch === '.' ? '\\.\\s*' : ACENTOS[ch] ?? escapar(ch))).join('');

/** Troca termos reais (sem diferenciar acentos/caixa) por fictícios em textos livres. */
function criarSubstituidor(pares) {
  const lista = [...pares.entries()].filter(([k]) => semAcento(k).length >= 2).sort((a, b) => semAcento(b[0]).length - semAcento(a[0]).length);
  if (!lista.length) return (s) => s;
  const chave = (s) => semAcento(s).replace(/[\s.]+/g, '');
  const mapa = new Map(lista.map(([k, v]) => [chave(k), v]));
  const re = new RegExp(`(?<![\\p{L}\\d])(${lista.map(([k]) => padraoFlexivel(k)).join('|')})(?![\\p{L}\\d])`, 'giu');
  return (texto) => {
    if (typeof texto !== 'string') return texto;
    return texto.replace(re, (m) => {
      const novo = mapa.get(chave(m)) ?? m;
      return m === m.toUpperCase() && m !== m.toLowerCase() ? novo.toUpperCase() : novo;
    });
  };
}

const COLUNAS_NOMES = [
  ['fazendas', 'nome'], ['fazendas', 'endereco'], ['pessoas', 'nome'], ['pessoas', 'fazenda'], ['proprietarios', 'nome'], ['piquetes', 'nome'],
  ['animais', 'fornecedor'], ['animais', 'fazenda_origem'], ['animais', 'destino_saida'], ['animais', 'contrato'], ['animais', 'nome'],
  ['animais', 'pai'], ['animais', 'mae'], ['reproducao', 'touro'], ['vendas', 'fazenda_destino'], ['parcerias', 'descricao']
];
const GENERICOS = /^(NASCIMENTO|COMPRA|DESCONHECID|N[AÃ]O IDENTIFICAD|N[AÃ]O POSSUI|ABATE|APREENS|APARECIMENTO|PARCERIA|-|#)/;

export function anonimizar(db, { semente = 7, termosExtras = [], apelidos = [] } = {}) {
  const rnd = prng(semente);
  const escolher = (l) => l[Math.floor(rnd() * l.length)];
  // Palavras que aparecem em qualquer nome real: nenhum nome fictício pode usá-las
  const proibidas = new Set();
  for (const [t, c] of COLUNAS_NOMES) for (const r of db.all(`SELECT DISTINCT ${c} v FROM ${t} WHERE ${c} IS NOT NULL`)) palavras(r.v).forEach((p) => proibidas.add(p));
  const livre = (nome) => palavras(nome).every((p) => !proibidas.has(p));
  const usados = new Set();
  const gerar = (criar) => {
    for (let i = 0; i < 4000; i++) {
      const n = criar(i);
      if (livre(n) && !usados.has(semAcento(n))) { usados.add(semAcento(n)); return n; }
    }
    throw new Error('Não foi possível gerar um nome fictício único.');
  };
  const pessoaNome = () => gerar(() => `${escolher(PRENOMES)} ${escolher(SOBRENOMES)}`);
  const empresaNome = () => gerar(() => `${escolher(EMPRESAS)} ${escolher(SOBRENOMES)}${rnd() < 0.5 ? ' Ltda' : ''}`);
  const lugarNome = () => gerar((i) => (i < 300 ? escolher(LUGARES) : `${escolher(LUGARES)} ${i}`));
  const touroNome = () => gerar((i) => `${escolher(TOUROS)} ${escolher(SUFIXOS)}${i > 200 ? ' ' + i : ''}`);
  const femeaNome = () => gerar((i) => `${escolher(FEMEAS)} ${escolher(SUFIXOS)}${i > 200 ? ' ' + i : ''}`);

  const termos = new Map(); // termo real → fictício (para textos livres)
  const abreviar = (real, ficticio) => {
    // "Mario André" → "M. ANDRÉ" / "M.ANDRÉ"
    const pr = String(real).trim().split(/\s+/);
    const pf = String(ficticio).trim().split(/\s+/);
    if (pr.length >= 2) termos.set(`${pr[0][0]}. ${pr.slice(1).join(' ')}`, pf.length >= 2 ? `${pf[0][0]}. ${pf.slice(1).join(' ')}` : String(ficticio));
  };
  const rel = {};
  const conta = (k, n = 1) => { rel[k] = (rel[k] ?? 0) + n; };

  return db.tx(() => {
    // ---- fazendas ----------------------------------------------------------------------------
    const codigos = new Set();
    for (const f of db.all('SELECT * FROM fazendas ORDER BY id')) {
      const lugar = lugarNome();
      let codigo = lugar.split(/[\s-]+/).map((p) => semAcento(p)[0]).join('').slice(0, 3);
      if (codigo.length < 2) codigo = semAcento(lugar).slice(0, 2);
      while (codigos.has(codigo)) codigo += String(codigos.size);
      codigos.add(codigo);
      const curto = f.nome.replace(/^fazenda\s+(d[aoe]s?\s+)?/i, '');
      termos.set(f.nome, `Fazenda ${lugar}`);
      termos.set(curto, lugar);
      abreviar(curto, lugar);
      if (semAcento(f.codigo).length >= 2) termos.set(f.codigo, codigo);
      db.update('fazendas', f.id, { nome: `Fazenda ${lugar}`, codigo, endereco: null, municipio: null, uf: null });
      conta('fazendas');
    }
    // ---- pessoas e proprietários -----------------------------------------------------------------
    const ehEmpresa = (nome) => /LTDA|S\/?A\b|EIRELI|\bME\b|COMERCI|FRIGOR|AGROPEC|AGRO\b|DISTRIBUIDOR|ASSOCIA|BANCO|LEIL|FAZENDAS|AGRICOLA|PECUARIA|PARTICIPA/i.test(semAcento(nome));
    for (const p of db.all('SELECT * FROM pessoas ORDER BY id')) {
      const novo = p.tipo_pessoa === 'PJ' || ehEmpresa(p.nome) ? empresaNome() : pessoaNome();
      termos.set(p.nome, novo);
      abreviar(p.nome, novo);
      db.update('pessoas', p.id, { nome: novo, documento: null, inscricao_estadual: null, telefone: null, email: null, fazenda: null, cidade: null, uf: null, observacao: null });
      conta('pessoas');
    }
    for (const p of db.all('SELECT * FROM proprietarios ORDER BY id')) {
      const existente = [...termos.entries()].find(([k]) => semAcento(k) === semAcento(p.nome))?.[1];
      const novo = existente ?? (p.parceiro ? pessoaNome() : lugarNome());
      termos.set(p.nome, novo);
      abreviar(p.nome, novo);
      db.update('proprietarios', p.id, { nome: novo });
      conta('proprietários');
    }
    for (const [real, ficticio] of termosExtras) termos.set(real, ficticio || femeaNome().split(' ')[0].toUpperCase());

    // ---- pastos ----------------------------------------------------------------------------------
    const bases = new Map();
    const pastosLivres = PASTOS.filter(livre);
    for (const p of db.all('SELECT * FROM piquetes ORDER BY id')) {
      const m = /^(.*?)\s*(\d+)?$/.exec(p.nome.trim());
      const base = (m[1] || p.nome).trim();
      const numero = m[2] ?? '';
      let novaBase;
      if (/DESCONHECIDO|PERDID|LOCALIZAR/.test(semAcento(base))) novaBase = 'NÃO IDENTIFICADO';
      else if (PASTOS_GENERICOS.has(semAcento(base))) novaBase = base;
      else {
        if (!bases.has(semAcento(base))) {
          const i = bases.size;
          bases.set(semAcento(base), i < pastosLivres.length ? pastosLivres[i] : `PASTO ${i + 1}`);
          if (semAcento(base).length >= 4) termos.set(base, bases.get(semAcento(base)));
        }
        novaBase = bases.get(semAcento(base));
      }
      let nome = numero ? `${novaBase} ${numero}` : novaBase;
      for (let k = 2; db.get('SELECT id FROM piquetes WHERE fazenda_id = ? AND nome = ? AND id <> ?', p.fazenda_id, nome, p.id); k++) nome = `${novaBase} ${numero}${numero ? '-' : ''}${k}`;
      db.update('piquetes', p.id, { nome, latitude: null, longitude: null });
      conta('pastos');
    }

    // ---- terceiros (fornecedores, origens, compradores, destinos): troca o valor inteiro --------
    const terceiros = new Map();
    const terceiro = (v) => {
      if (v === null || v === undefined) return v;
      const k = semAcento(v);
      if (GENERICOS.test(k)) return v;
      const conhecido = [...termos.entries()].find(([t]) => semAcento(t) === k)?.[1];
      if (conhecido) return /^[^a-z]*$/.test(v) ? conhecido.toUpperCase() : conhecido;
      if (!terceiros.has(k)) {
        const novo = /FAZ|SITIO|ESTANCIA|RANCHO|CHACARA|HARAS|GRANJA/.test(k) ? `Fazenda ${lugarNome()}` : ehEmpresa(v) ? empresaNome() : pessoaNome();
        terceiros.set(k, novo);
        termos.set(v, novo);
        abreviar(v, novo);
      }
      const novo = terceiros.get(k);
      return /^[^a-z]*$/.test(v) ? novo.toUpperCase() : novo;
    };
    for (const a of db.all('SELECT id, fornecedor, fazenda_origem, destino_saida FROM animais')) {
      const upd = { fornecedor: terceiro(a.fornecedor), fazenda_origem: terceiro(a.fazenda_origem), destino_saida: terceiro(a.destino_saida) };
      if (upd.fornecedor !== a.fornecedor || upd.fazenda_origem !== a.fazenda_origem || upd.destino_saida !== a.destino_saida) db.update('animais', a.id, upd);
    }
    for (const v of db.all('SELECT id, fazenda_destino FROM vendas WHERE fazenda_destino IS NOT NULL')) db.update('vendas', v.id, { fazenda_destino: terceiro(v.fazenda_destino) });
    conta('terceiros (fornecedores, origens e destinos)', terceiros.size);

    // ---- touros, sêmen, embriões e nomes de animais -------------------------------------------------
    const genetica = new Map();
    const mapearGenetica = (v, femea = false) => {
      if (v === null || v === undefined || v === '') return v;
      const s = String(v).trim();
      if (/^\d+$/.test(s) || /^(TOUROS? DO LOTE|TOURO DE REPASSE|DESCONHECID|#)/.test(semAcento(s))) return s;
      if (/^[A-Z]{2,5}\s?\d+$/i.test(s)) return null; // número de outro criador: tratado nos prefixos
      if (!genetica.has(semAcento(s))) genetica.set(semAcento(s), /\sX\s/i.test(s) ? `${femeaNome()} x ${touroNome()}` : femea ? femeaNome() : touroNome());
      return genetica.get(semAcento(s));
    };
    for (const r of db.all('SELECT id, touro FROM reproducao WHERE touro IS NOT NULL')) db.update('reproducao', r.id, { touro: mapearGenetica(r.touro) });

    // Prefixos de criador em números (ex.: ABC1234): troca por códigos fictícios
    const prefixos = new Map();
    // Siglas que não são de criador (espécie, protocolo, nota fiscal, situação, UF…)
    const PROPRIOS = new Set(['BO', 'MB', 'EQ', 'EQE', 'OV', 'RG', 'SN', 'BOSN', 'TE', 'MN', 'TQ', 'TI', 'NF', 'NFE', 'PO', 'CO', 'GTA', 'DG', 'IA',
      'IATF', 'RE', 'PA', 'PP', 'PS', 'VS', 'VP', 'TG', 'BM', 'BD', 'MG', 'RJ', 'SP', 'ES', 'GO', 'MT', 'MS', 'BA', 'KG', 'UA', 'CNPJ', 'CPF', 'PIX', 'TED']);
    let iPref = 0;
    // descobrir=true só nas colunas de identificação do animal; em textos livres só troca siglas já conhecidas
    const trocarPrefixo = (v, descobrir = false) => {
      if (typeof v !== 'string') return v;
      return v.replace(/(?<![A-Za-z])([A-Za-z]{2,5})(\s?)(\d{2,})/g, (m, original, esp, dig) => {
        const pre = original.toUpperCase();
        if (PROPRIOS.has(pre)) return m;
        if (!prefixos.has(pre)) {
          if (!descobrir) return m;
          let cod;
          do { cod = 'Q' + String.fromCharCode(65 + (iPref % 26)) + String.fromCharCode(65 + Math.floor(iPref / 26) % 26); iPref += 1; } while (proibidas.has(cod));
          prefixos.set(pre, cod);
          if (pre.length >= 3) termos.set(pre, cod);
        }
        return `${prefixos.get(pre)}${esp}${dig}`;
      });
    };

    let brincosGerados = 0;
    const brincos = new Map();
    for (const a of db.all('SELECT id, nome, pai, mae, registro, bottom, codigo, numero, brinco_visual, sexo FROM animais')) {
      const upd = {};
      if (a.nome) upd.nome = mapearGenetica(a.nome, a.sexo === 'F');
      if (a.pai) upd.pai = mapearGenetica(a.pai) ?? trocarPrefixo(a.pai, true);
      if (a.mae) upd.mae = mapearGenetica(a.mae, true) ?? trocarPrefixo(a.mae, true);
      if (a.registro) upd.registro = `RG ${String(100000 + a.id)}`;
      if (a.numero) upd.numero = trocarPrefixo(terceiroEmNumero(a.numero), true);
      if (a.brinco_visual) upd.brinco_visual = trocarPrefixo(terceiroEmNumero(a.brinco_visual), true);
      if (a.codigo && !/^[Ff]?\d{12,}$/.test(a.codigo)) {
        // Código legado: espécie + sigla do criador + número (ex.: BOABC123F)
        upd.codigo = a.codigo.replace(/^(BO|MB|EQ|OV)([A-Z]{2,5})(?=\s?\d)/, (m, esp, pre) => esp + (PROPRIOS.has(pre) ? pre : trocarPrefixo(`${pre}00`, true).slice(0, -2)));
      }
      if (a.bottom) {
        const novo = `982000${String(500000000 + a.id).padStart(9, '0')}`;
        brincos.set(a.bottom, novo);
        if (a.codigo && /^[Ff]?\d{12,}$/.test(a.codigo)) { brincos.set(a.codigo.toUpperCase(), `F${novo}`); upd.codigo = `F${novo}`; }
        upd.bottom = novo;
        brincosGerados += 1;
      }
      for (const k of Object.keys(upd)) if (upd[k] === a[k]) delete upd[k];
      if (Object.keys(upd).length) db.update('animais', a.id, upd);
    }
    function terceiroEmNumero(v) {
      // Números como "S/B M. ANDRÉ" citam o proprietário: aplica as trocas de nomes
      return /[A-Za-z]{4,}/.test(v) ? criarSubstituidor(termos)(v) : v;
    }
    for (const [real, ficticio] of genetica) {
      if (real.length >= 3) termos.set(real, ficticio);
      // "Inca do Castanheiro" também é citado só como "INCA"
      const curto = /^([A-Z]{3,})\s+D[AOE]S?\s+\S/.exec(real)?.[1];
      if (curto && !termos.has(curto)) termos.set(curto, ficticio.split(/\s+/)[0]);
    }
    // Pessoas citadas só pelo primeiro nome ("PARCERIA LEONARDO", "lista do BRUNO") ou por apelido
    const NAO_NOMES = new Set(['FAZENDA', 'FAZENDAS', 'SITIO', 'SANTA', 'SANTO', 'AGRO', 'AGROPECUARIA', 'COMERCIAL', 'DISTRIBUIDORA', 'FRIGORIFICO',
      'GRANJA', 'HARAS', 'RANCHO', 'ESTANCIA', 'CHACARA', 'ASSOCIACAO', 'BANCO', 'CASA', 'GRUPO', 'ELITE', 'VALE', 'MATO', 'MONTE', 'CAMPO',
      'PORTO', 'ALTO', 'ALTA', 'BELA', 'BELO', 'NOVA', 'NOVO', 'SERRA', 'LAGOA', 'PEDRA', 'PONTE', 'VILA', 'ALDEIA', 'TRES', 'DOIS', 'CINCO', 'LOTE', 'GADO',
      'SAO', 'BOM', 'BOA', 'RIO', 'BARRA', 'CORREGO', 'RIBEIRAO', 'RETIRO', 'SANTOS', 'TERRA', 'VERDE', 'NOSSA', 'SENHORA', 'PARCERIA', 'LEILOES', 'GENETICA']);
    for (const [real, ficticio] of [...termos.entries()]) {
      const pr = String(real).trim().split(/\s+/);
      const prim = semAcento(pr[0]);
      if (pr.length < 2 || prim.length < 4 || NAO_NOMES.has(prim) || /\d/.test(prim) || termos.has(pr[0])) continue;
      if (![...termos.keys()].some((k) => semAcento(k) === prim)) termos.set(pr[0], String(ficticio).split(/\s+/)[0]);
    }
    for (const [apelido, nomeCompleto] of apelidos) {
      const alvo = [...termos.entries()].find(([k]) => semAcento(k) === semAcento(nomeCompleto))?.[1];
      termos.set(apelido, alvo ? String(alvo).split(/\s+/)[0] : pessoaNome().split(' ')[0]);
    }
    conta('brincos eletrônicos regenerados', brincosGerados);
    conta('nomes de touros, embriões e animais', genetica.size);
    conta('prefixos de criador', prefixos.size);

    // ---- textos livres em todas as tabelas --------------------------------------------------------
    termos.set('PLANILHA', 'LISTA');
    const substituir = criarSubstituidor(termos);
    const tagReal = /\b[Ff]?982\d{12}\b/g;
    const limpar = (s) => (typeof s === 'string'
      ? trocarPrefixo(substituir(s)).replace(tagReal, (t) => brincos.get(t.toUpperCase()) ?? brincos.get(t.replace(/^[Ff]/, '')) ?? 'brinco não identificado')
      : s);
    const colunas = {
      lotes: ['nome', 'descricao'], animais: ['contrato', 'causa_saida', 'observacao', 'prova', 'mae', 'pai'],
      operacoes: ['descricao'], movimentacoes: ['observacao'], pesagens: ['observacao'], sanidade: ['observacao'],
      reproducao: ['observacao', 'motivo_refugo'], desmames: ['observacao'], descartes: ['observacao', 'motivo'],
      ocorrencias: ['descricao', 'resolucao'], vendas: ['descricao', 'observacao'], venda_itens: ['observacao'],
      lancamentos: ['descricao', 'centro_custo', 'categoria'], historico: ['descricao'], parcerias: ['descricao', 'observacao', 'motivo_encerramento', 'item']
    };
    for (const [tabela, cols] of Object.entries(colunas)) {
      for (const row of db.all(`SELECT id, ${cols.join(', ')} FROM ${tabela}`)) {
        const upd = {};
        for (const c of cols) {
          const novo = limpar(row[c]);
          if (novo !== row[c]) upd[c] = novo;
        }
        if (!Object.keys(upd).length) continue;
        if (tabela === 'lotes' && upd.nome) {
          let nome = upd.nome;
          for (let k = 2; db.get('SELECT id FROM lotes WHERE nome = ? AND id <> ?', nome, row.id); k++) nome = `${upd.nome} ${k}`;
          upd.nome = nome;
        }
        db.update(tabela, row.id, upd);
        conta(`textos alterados (${tabela})`);
      }
    }
    const principal = db.get('SELECT nome FROM proprietarios WHERE parceiro = 0 ORDER BY id LIMIT 1');
    db.run("UPDATE parametros SET valor = ? WHERE chave = 'nome_empresa'", principal ? `Fazenda ${principal.nome}` : 'Estância');
    return { relatorio: rel };
  });
}
