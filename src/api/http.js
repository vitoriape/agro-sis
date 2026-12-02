// Roteador mínimo sobre node:http, sem dependências.

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const notFound = (msg = 'Registro não encontrado.') => new HttpError(404, msg);
export const conflict = (msg) => new HttpError(409, msg);

export function createRouter() {
  const routes = [];
  const add = (method) => (pattern, handler) => {
    const keys = [];
    const regex = new RegExp(
      '^' + pattern.replace(/\/:(\w+)/g, (_, k) => {
        keys.push(k);
        return '/([^/]+)';
      }) + '/?$'
    );
    routes.push({ method, regex, keys, handler });
  };
  return {
    get: add('GET'),
    post: add('POST'),
    put: add('PUT'),
    delete: add('DELETE'),
    match(method, pathname) {
      for (const r of routes) {
        if (r.method !== method) continue;
        const m = r.regex.exec(pathname);
        if (!m) continue;
        const params = {};
        r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
        return { handler: r.handler, params };
      }
      return null;
    }
  };
}

export async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 5_000_000) throw new HttpError(413, 'Corpo da requisição excede 5 MB.');
  }
  if (!body) return {};
  try {
    const value = JSON.parse(body);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw badRequest('Envie um objeto JSON.');
    return value;
  } catch {
    throw badRequest('JSON inválido.');
  }
}

// ---- validação de campos -------------------------------------------------

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function data(value, campo, { obrigatorio = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (obrigatorio) throw badRequest(`Informe ${campo}.`);
    return null;
  }
  const s = String(value);
  if (!ISO.test(s) || Number.isNaN(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) throw badRequest(`${campo}: data inválida (use AAAA-MM-DD).`);
  return s;
}

export function numero(value, campo, { obrigatorio = false, min = -Infinity } = {}) {
  if (value === undefined || value === null || value === '') {
    if (obrigatorio) throw badRequest(`Informe ${campo}.`);
    return null;
  }
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n)) throw badRequest(`${campo}: número inválido.`);
  if (n < min) throw badRequest(`${campo}: deve ser maior ou igual a ${min}.`);
  return n;
}

export function texto(value, campo, { obrigatorio = false, max = 500 } = {}) {
  if (value === undefined || value === null || String(value).trim() === '') {
    if (obrigatorio) throw badRequest(`Informe ${campo}.`);
    return null;
  }
  const s = String(value).trim();
  if (s.length > max) throw badRequest(`${campo}: máximo de ${max} caracteres.`);
  return s;
}

export function id(value, campo, opts) {
  const n = numero(value, campo, opts);
  if (n === null) return null;
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${campo}: identificador inválido.`);
  return n;
}

export function flag(value) {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'SIM' ? 1 : 0;
}

export function umDe(value, campo, opcoes, { obrigatorio = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (obrigatorio) throw badRequest(`Informe ${campo}.`);
    return null;
  }
  if (!opcoes.includes(value)) throw badRequest(`${campo}: valor inválido (${opcoes.join(', ')}).`);
  return value;
}

export function listaIds(value, campo) {
  if (!Array.isArray(value) || value.length === 0) throw badRequest(`Selecione ao menos um animal (${campo}).`);
  const ids = [...new Set(value.map((v) => id(v, campo, { obrigatorio: true })))];
  return ids;
}
