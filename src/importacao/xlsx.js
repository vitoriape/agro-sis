// Leitor mínimo de .xlsx/.xlsm sem dependências: lê o ZIP com node:zlib e
// extrai os valores das células (macros nunca são executadas).
import fs from 'node:fs';
import zlib from 'node:zlib';

function lerZip(arquivo) {
  const buf = fs.readFileSync(arquivo);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error(`${arquivo}: não é um arquivo .xlsx válido.`);
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entradas = new Map();
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error(`${arquivo}: diretório ZIP corrompido.`);
    const metodo = buf.readUInt16LE(p + 10);
    const tamanho = buf.readUInt32LE(p + 20);
    const nomeLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const comentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.toString('utf8', p + 46, p + 46 + nomeLen);
    entradas.set(nome, { metodo, tamanho, local });
    p += 46 + nomeLen + extraLen + comentLen;
  }
  return {
    nomes: [...entradas.keys()],
    ler(nome) {
      const e = entradas.get(nome);
      if (!e) return null;
      const inicio = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
      const dados = buf.subarray(inicio, inicio + e.tamanho);
      const bruto = e.metodo === 0 ? dados : zlib.inflateRawSync(dados);
      return bruto.toString('utf8');
    }
  };
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodificar(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENT[e] ?? m;
  });
}
function textos(xml) {
  let out = '';
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += m[1];
  return decodificar(out);
}
function attr(s, nome) {
  const m = new RegExp(`\\b${nome}="([^"]*)"`).exec(s);
  return m ? m[1] : null;
}
function coluna(ref) {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

export function serialParaData(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  return d.toISOString().slice(0, 10);
}

export function abrirPlanilha(arquivo) {
  const zip = lerZip(arquivo);
  const compartilhadas = [];
  const ss = zip.ler('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) compartilhadas.push(textos(m[1]));

  const estilosData = new Set();
  const st = zip.ler('xl/styles.xml');
  if (st) {
    const formatos = new Map();
    for (const m of st.matchAll(/<numFmt\s([^>]*)\/?>/g)) formatos.set(Number(attr(m[1], 'numFmtId')), decodificar(attr(m[1], 'formatCode') ?? ''));
    const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(st)?.[1] ?? '';
    let i = 0;
    for (const m of xfs.matchAll(/<xf\s([^>]*?)\/?>/g)) {
      const id = Number(attr(m[1], 'numFmtId') ?? 0);
      const cod = (formatos.get(id) ?? '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
      if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (/[dy]/i.test(cod) && !/[#0]/.test(cod))) estilosData.add(i);
      i += 1;
    }
  }

  const wb = zip.ler('xl/workbook.xml');
  const rels = zip.ler('xl/_rels/workbook.xml.rels');
  const alvo = new Map();
  for (const m of rels.matchAll(/<Relationship\s([^>]*)\/?>/g)) alvo.set(attr(m[1], 'Id'), attr(m[1], 'Target'));
  const abas = new Map();
  for (const m of wb.matchAll(/<sheet\s([^>]*)\/?>/g)) {
    let t = alvo.get(attr(m[1], 'r:id'));
    t = t.startsWith('/') ? t.slice(1) : 'xl/' + t;
    abas.set(decodificar(attr(m[1], 'name')), t);
  }

  return {
    abas: [...abas.keys()],
    /** Linhas da aba como arrays (índice = coluna). */
    linhas(nome) {
      const caminho = abas.get(nome);
      if (!caminho) return null;
      const xml = zip.ler(caminho);
      const linhas = [];
      for (const lm of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const linha = [];
        if (lm[1]) {
          for (const cm of lm[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            const a = cm[1];
            const corpo = cm[2] ?? '';
            const t = attr(a, 't');
            let v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1];
            let valor = null;
            if (t === 's' && v !== undefined) valor = compartilhadas[Number(v)];
            else if (t === 'inlineStr') valor = textos(corpo);
            else if (t === 'str' || t === 'e') valor = v !== undefined ? decodificar(v) : null;
            else if (t === 'b') valor = v === '1';
            else if (v !== undefined) {
              const n = Number(v);
              valor = Number.isFinite(n) ? (estilosData.has(Number(attr(a, 's') ?? 0)) && n > 1 && n < 80000 ? serialParaData(n) : n) : v;
            }
            if (valor !== null && valor !== '') linha[coluna(attr(a, 'r') ?? 'A')] = valor;
          }
        }
        linhas.push(linha);
      }
      return linhas;
    },
    /** Linhas como objetos usando a primeira linha não vazia como cabeçalho. */
    registros(nome) {
      const linhas = this.linhas(nome);
      if (!linhas) return null;
      const i = linhas.findIndex((l) => l.filter((x) => x != null).length > 1);
      if (i < 0) return [];
      const cab = linhas[i].map((c) => (c == null ? null : String(c).trim()));
      return linhas.slice(i + 1).filter((l) => l.some((x) => x != null)).map((l) => {
        const o = {};
        cab.forEach((c, k) => { if (c) o[c] = l[k] ?? null; });
        return o;
      });
    }
  };
}
