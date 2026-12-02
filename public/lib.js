// Utilitários compartilhados pelas telas.

export class ApiError extends Error {}

async function request(method, path, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, opts);
  } catch {
    throw new ApiError(`O servidor do Estância não está respondendo em ${location.host}. Inicie-o com iniciar.bat ou "npm start" e recarregue a página.`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.erro || `Erro ${res.status}`);
  return data;
}

export const api = {
  get: (path, params) => request('GET', path + qs(params)),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  del: (path) => request('DELETE', path)
};

export function qs(params) {
  if (!params) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
}

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const nf = (d) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmt = {
  num: (n, d = 0) => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '—' : nf(d).format(Number(n))),
  kg: (n) => (n == null ? '—' : nf(0).format(n) + ' kg'),
  arroba: (n) => (n == null ? '—' : nf(2).format(n) + ' @'),
  brl: (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })),
  pct: (n) => (n == null ? '—' : nf(1).format(n) + '%'),
  data: (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—'),
  mes: (ym) => {
    if (!ym) return '—';
    const [y, m] = ym.split('-');
    return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m) - 1] + '/' + y.slice(2);
  }
};

export function hojeIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function toast(msg, tipo = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast' + (tipo === 'erro' ? ' erro' : '');
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  el.textContent = msg;
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), tipo === 'erro' ? 7000 : 3500);
}

export function navegar(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

export function debounce(fn, ms = 250) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

// ---- metadados (listas de cadastro) -----------------------------------------

let metaCache = null;
export async function getMeta(forcar = false) {
  if (!metaCache || forcar) metaCache = await api.get('/api/meta');
  return metaCache;
}
export const invalidarMeta = () => { metaCache = null; };

/** Estado compartilhado entre telas (ex.: animais selecionados para um manejo). */
export const estado = { selecao: new Set() };

// ---- formulários ------------------------------------------------------------

export function opcoes(lista, { valor = 'id', rotulo = 'nome', selecionado, vazio } = {}) {
  const sel = selecionado == null ? '' : String(selecionado);
  let html = vazio !== undefined ? `<option value="">${esc(vazio)}</option>` : '';
  for (const item of lista) {
    const v = typeof item === 'object' ? item[valor] : item;
    const r = typeof item === 'object' ? (typeof rotulo === 'function' ? rotulo(item) : item[rotulo]) : item;
    html += `<option value="${esc(v)}"${String(v) === sel ? ' selected' : ''}>${esc(r)}</option>`;
  }
  return html;
}

/**
 * Gera campos a partir de definições:
 * { nome, rotulo, tipo: text|number|date|select|checkbox|textarea, opcoes (html), obrigatorio, largo, attrs, ajuda }
 */
export function campos(defs, valores = {}) {
  return defs.map((d) => {
    const v = valores[d.nome];
    const req = d.obrigatorio ? ' required' : '';
    const attrs = d.attrs ?? '';
    const cls = d.largo ? ' class="largo"' : '';
    const rot = `<span class="${d.obrigatorio ? 'obrig' : ''}">${esc(d.rotulo)}</span>`;
    if (d.tipo === 'checkbox') {
      return `<label class="check${d.largo ? ' largo' : ''}"><input type="checkbox" name="${d.nome}"${v ? ' checked' : ''} ${attrs}> ${esc(d.rotulo)}</label>`;
    }
    if (d.tipo === 'select') return `<label${cls}>${rot}<select name="${d.nome}"${req} ${attrs}>${d.opcoes}</select></label>`;
    if (d.tipo === 'textarea') return `<label${cls}>${rot}<textarea name="${d.nome}"${req} ${attrs}>${esc(v)}</textarea></label>`;
    const step = d.tipo === 'number' ? ` step="${d.step ?? 'any'}"` : '';
    const lista = d.lista ? ` list="${d.lista}"` : '';
    return `<label${cls}>${rot}<input type="${d.tipo ?? 'text'}" name="${d.nome}" value="${esc(v)}"${req}${step}${lista} ${attrs}>${d.ajuda ? `<small class="muted">${esc(d.ajuda)}</small>` : ''}</label>`;
  }).join('');
}

export function lerForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value === '' ? null : el.value;
  }
  return out;
}

export function datalist(id, valores) {
  return `<datalist id="${id}">${valores.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
}

// ---- modal --------------------------------------------------------------------

/**
 * Abre um diálogo. `aoConfirmar(form, modal)` pode lançar erro: a mensagem é
 * exibida no topo e o diálogo continua aberto.
 */
export function abrirModal({ titulo, html, largo = false, confirmar = 'Salvar', cancelar = 'Cancelar', perigo = false, aoConfirmar, aoAbrir, extras = '' }) {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal' + (largo ? ' largo' : '');
  dlg.innerHTML = `
    <form method="dialog" novalidate>
      <header><h2>${esc(titulo)}</h2><button type="button" class="icone" data-fechar aria-label="Fechar"><svg><use href="#i-fechar"/></svg></button></header>
      <div class="corpo"><div class="erro-form" hidden></div>${html}</div>
      <footer>${extras}${cancelar ? `<button type="button" class="btn" data-fechar>${esc(cancelar)}</button>` : ''}
        ${aoConfirmar ? `<button type="submit" class="btn ${perigo ? 'perigo' : 'primario'}">${esc(confirmar)}</button>` : ''}</footer>
    </form>`;
  document.body.append(dlg);
  const form = dlg.querySelector('form');
  const erro = dlg.querySelector('.erro-form');
  const fechar = () => { dlg.close(); dlg.remove(); };
  const modal = {
    el: dlg, form, fechar,
    erro(msg) { erro.textContent = msg; erro.hidden = !msg; if (msg) erro.scrollIntoView({ block: 'nearest' }); }
  };
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) fechar(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!aoConfirmar) return fechar();
    const invalido = [...form.elements].find((el) => el.willValidate && !el.checkValidity());
    if (invalido) {
      modal.erro(`Preencha corretamente: ${invalido.closest('label')?.querySelector('span')?.textContent ?? invalido.name}`);
      invalido.focus();
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      modal.erro('');
      const r = await aoConfirmar(form, modal);
      if (r !== false) fechar();
    } catch (err) {
      modal.erro(err.message);
    } finally {
      btn.disabled = false;
    }
  });
  dlg.showModal();
  aoAbrir?.(modal);
  dlg.querySelector('input:not([type=hidden]), select, textarea')?.focus();
  return modal;
}

export function confirmar(mensagem, { titulo = 'Confirmar', botao = 'Confirmar', perigo = true } = {}) {
  return new Promise((resolve) => {
    let ok = false;
    const m = abrirModal({
      titulo, html: `<p>${esc(mensagem)}</p>`, confirmar: botao, perigo,
      aoConfirmar: () => { ok = true; }
    });
    const obs = new MutationObserver(() => {
      if (!m.el.isConnected) { obs.disconnect(); resolve(ok); }
    });
    obs.observe(document.body, { childList: true });
  });
}

/** Executa uma ação assíncrona exibindo erro em toast. */
export async function tentar(fn, sucesso) {
  try {
    const r = await fn();
    if (sucesso) toast(sucesso);
    return r;
  } catch (err) {
    toast(err.message, 'erro');
    return undefined;
  }
}

export function tagSituacao(sit) {
  const cls = { PS: 'bom', PP: 'bom', IAs: 'info', IAp: 'info', TEs: 'info', TEp: 'info', VS: 'atencao', VP: 'atencao' }[sit] ?? '';
  return `<span class="tag ${cls}" title="${esc(SITUACAO_NOME[sit] ?? '')}">${esc(sit)}</span>`;
}
export const SITUACAO_NOME = {
  VS: 'Vazia solteira', VP: 'Vazia parida', PS: 'Prenha solteira', PP: 'Prenha parida', IAs: 'Inseminada solteira',
  IAp: 'Inseminada parida', TEs: 'Transferida solteira', TEp: 'Transferida parida', TG: 'Macho adulto', BM: 'Mamando', BD: 'Desmamado(a)'
};

export function cabecalho(titulo, subtitulo = '', acoes = '', migalha = '') {
  return `<div class="cabecalho"><div>${migalha ? `<div class="migalha">${migalha}</div>` : ''}<h1>${esc(titulo)}</h1>${subtitulo ? `<p>${subtitulo}</p>` : ''}</div><div class="acoes">${acoes}</div></div>`;
}

export function vazio(msg) {
  return `<div class="vazio">${esc(msg)}</div>`;
}
