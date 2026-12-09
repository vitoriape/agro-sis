import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDb, rootDir } from './db.js';
import { lockDatabase } from './maintenance.js';
import { createRouter, HttpError, readJson } from './api/http.js';
import * as animais from './api/animais.js';
import * as manejos from './api/manejos.js';
import * as reproducao from './api/reproducao.js';
import * as vendas from './api/vendas.js';
import * as siapec from './api/siapec.js';
import * as cadastros from './api/cadastros.js';
import * as painel from './api/painel.js';

const publicDir = path.join(rootDir, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2'
};

export function createApp(db) {
  const router = createRouter();
  router.get('/api/health', () => ({ ok: true, banco: path.basename(db.path), animais: db.value('SELECT COUNT(*) FROM animais') }));
  for (const mod of [animais, manejos, reproducao, vendas, siapec, cadastros, painel]) mod.registrar(router, db);

  return async function handle(req, res) {
    try {
      const url = requestUrl(req);

      if (url.pathname.startsWith('/api/')) {
        const match = router.match(req.method, url.pathname);
        if (!match) throw new HttpError(404, 'Rota não encontrada.');
        if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
          // Exige JSON em escritas: impede que formulários de outros sites acionem a API local.
          const ct = req.headers['content-type'] ?? '';
          if (req.method !== 'DELETE' && !ct.includes('application/json')) throw new HttpError(415, 'Envie JSON.');
        }
        const body = ['POST', 'PUT'].includes(req.method) ? await readJson(req) : {};
        const query = Object.fromEntries(url.searchParams);
        const result = await match.handler({ params: match.params, query, body, req });
        if (result && result.__raw !== undefined) {
          res.writeHead(200, {
            'Content-Type': result.contentType,
            'Content-Disposition': `attachment; filename="${result.filename}"`,
            'Cache-Control': 'no-store'
          });
          res.end(result.__raw);
          return;
        }
        sendJson(res, 200, result ?? { ok: true });
        return;
      }
      serveStatic(url.pathname, res);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error(error);
      const message = status === 500 ? traduzirErroInterno(error) : error.message;
      sendJson(res, status, { erro: message, detalhes: error.details });
    }
  };
}

function requestUrl(req) {
  let origin;
  try { origin = new URL(`http://${req.headers.host}`); }
  catch { throw new HttpError(400, 'Host inválido.'); }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
      || origin.username || origin.password || origin.pathname !== '/') {
    throw new HttpError(403, 'Acesso permitido somente pelo endereço local.');
  }
  if ((req.headers.origin && req.headers.origin !== origin.origin)
      || req.headers['sec-fetch-site'] === 'cross-site') {
    throw new HttpError(403, 'Origem da requisição não permitida.');
  }
  try {
    const url = new URL(req.url, origin);
    if (url.origin !== origin.origin) throw new Error('origin');
    decodeURIComponent(url.pathname);
    return url;
  } catch { throw new HttpError(400, 'Endereço de requisição inválido.'); }
}

function traduzirErroInterno(error) {
  const msg = String(error?.message ?? '');
  if (msg.includes('FOREIGN KEY')) return 'Operação bloqueada: há registros vinculados.';
  if (msg.includes('CHECK constraint')) return 'Valor fora do permitido.';
  if (msg.includes('UNIQUE')) return 'Registro duplicado.';
  return 'Erro interno. Veja o terminal do servidor.';
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function serveStatic(pathname, res) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(publicDir, rel);
  if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const index = path.join(publicDir, 'index.html');
    res.writeHead(pathname.includes('.') ? 404 : 200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
    res.end(pathname.includes('.') ? 'Não encontrado' : fs.readFileSync(index));
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}

async function main() {
  const releaseLock = lockDatabase();
  const db = openDb();
  const vazio = db.value('SELECT COUNT(*) FROM fazendas') === 0;
  if (vazio && (process.env.AGROSIS_DEMO ?? process.env.ESTANCIA_DEMO) !== '0') {
    const { carregarDemo } = await import('./demo.js');
    const r = carregarDemo(db);
    console.log(`Banco novo: dados de demonstração carregados (${r.animais} animais).`);
  }
  const port = Number(process.env.PORT) || 3080;
  const server = createServer(createApp(db));
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') console.error(`A porta ${port} já está em uso. Defina outra em PORT no arquivo .env.`);
    else console.error(err);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`AgroSIS rodando em http://localhost:${port}`);
    console.log(`Banco de dados: ${db.path}`);
  });
  const sair = () => {
    server.close();
    db.close();
    releaseLock();
    process.exit(0);
  };
  process.on('SIGINT', sair);
  process.on('SIGTERM', sair);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
