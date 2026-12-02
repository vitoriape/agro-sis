import { api, esc, debounce, getMeta, toast } from './lib.js';
import * as painel from './views/painel.js';
import * as rebanho from './views/rebanho.js';
import * as animal from './views/animal.js';
import * as manejos from './views/manejos.js';
import * as reproducao from './views/reproducao.js';
import * as vendas from './views/vendas.js';
import * as siapec from './views/siapec.js';
import * as ocorrencias from './views/ocorrencias.js';
import * as financeiro from './views/financeiro.js';
import * as cadastros from './views/cadastros.js';
import * as configuracoes from './views/configuracoes.js';

// [padrão, módulo, função] — a primeira rota que casar é renderizada.
const ROTAS = [
  [/^painel$/, painel, 'render'],
  [/^rebanho$/, rebanho, 'render'],
  [/^animal\/(\d+)$/, animal, 'render'],
  [/^manejos$/, manejos, 'render'],
  [/^manejos\/novo$/, manejos, 'novo'],
  [/^manejos\/(\d+)$/, manejos, 'detalhe'],
  [/^reproducao$/, reproducao, 'render'],
  [/^reproducao\/prenhas$/, reproducao, 'prenhas'],
  [/^reproducao\/estacao\/(\d+)$/, reproducao, 'estacao'],
  [/^reproducao\/protocolo\/(\d+)$/, reproducao, 'protocolo'],
  [/^vendas$/, vendas, 'render'],
  [/^vendas\/(\d+|nova)$/, vendas, 'detalhe'],
  [/^siapec$/, siapec, 'render'],
  [/^ocorrencias$/, ocorrencias, 'render'],
  [/^financeiro$/, financeiro, 'render'],
  [/^cadastros\/(\w+)$/, cadastros, 'render'],
  [/^configuracoes$/, configuracoes, 'render']
];

const main = document.getElementById('conteudo');
let renderizando = 0;

async function rotear() {
  const [caminho, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  if (!caminho) {
    location.replace('#/painel');
    return;
  }
  const params = Object.fromEntries(new URLSearchParams(query));
  const id = ++renderizando;
  for (const [re, mod, fn] of ROTAS) {
    const m = re.exec(caminho);
    if (!m) continue;
    marcarNav(caminho);
    fecharMenu();
    main.innerHTML = '<div class="vazio">Carregando…</div>';
    try {
      const el = document.createElement('div');
      await mod[fn](el, { args: m.slice(1), params, ativo: () => id === renderizando });
      if (id !== renderizando) return;
      main.replaceChildren(el);
      main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } catch (err) {
      console.error(err);
      if (id === renderizando) main.innerHTML = `<div class="cartao"><h2>Não foi possível abrir esta tela</h2><p class="muted">${esc(err.message)}</p></div>`;
    }
    atualizarContadores();
    return;
  }
  main.innerHTML = '<div class="cartao"><h2>Página não encontrada</h2><p><a href="#/painel">Voltar ao painel</a></p></div>';
}

function marcarNav(caminho) {
  const base = caminho.split('/')[0];
  const mapa = { animal: 'rebanho' };
  const alvoCad = caminho.startsWith('cadastros/') ? ({ piquetes: 'fazendas', proprietarios: 'pessoas', estacoes: 'reproducao', protocolos: 'reproducao' }[caminho.split('/')[1]] ?? caminho.split('/')[1]) : null;
  for (const a of document.querySelectorAll('.lateral nav a')) {
    const r = a.dataset.rota;
    const ativo = alvoCad ? (r === `cadastros/${alvoCad}` || (alvoCad === 'reproducao' && r === 'reproducao')) : r === (mapa[base] ?? base);
    a.classList.toggle('ativo', ativo);
    if (ativo) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

async function atualizarContadores() {
  try {
    const lista = await api.get('/api/ocorrencias', { resolvida: '0', categoria: 'VERIFICAR' });
    const el = document.getElementById('cont-ocorrencias');
    el.textContent = lista.length;
    el.hidden = !lista.length;
  } catch { /* contador é opcional */ }
}

// ---- busca global ---------------------------------------------------------------
const busca = document.getElementById('busca-input');
const resultados = document.getElementById('busca-resultados');
let foco = -1;
const buscar = debounce(async () => {
  const q = busca.value.trim();
  if (!q) { resultados.hidden = true; return; }
  try {
    const r = await api.get('/api/animais', { q, status: 'TODOS', per: 8, sort: 'numero' });
    foco = -1;
    resultados.innerHTML = r.rows.length
      ? r.rows.map((a) => `<a href="#/animal/${a.id}" role="option"><strong>${esc(a.numero ?? '—')}</strong>
          <span>${esc(a.tipo)} · ${esc(a.lote ?? 'sem lote')}${a.status === 'BAIXADO' ? ' · <em>baixado</em>' : ''}</span>
          <small>${esc(a.bottom ?? '')}</small></a>`).join('') +
        (r.total > 8 ? `<a href="#/rebanho?q=${encodeURIComponent(q)}&status=TODOS"><small>Ver todos os ${r.total} resultados…</small></a>` : '')
      : '<div class="vazio">Nenhum animal encontrado.</div>';
    resultados.hidden = false;
  } catch (err) {
    toast(err.message, 'erro');
  }
}, 200);
busca.addEventListener('input', buscar);
busca.addEventListener('keydown', (e) => {
  const itens = [...resultados.querySelectorAll('a')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    foco = Math.max(0, Math.min(itens.length - 1, foco + (e.key === 'ArrowDown' ? 1 : -1)));
    itens.forEach((a, i) => a.classList.toggle('foco', i === foco));
  } else if (e.key === 'Escape') {
    resultados.hidden = true;
  }
});
document.getElementById('busca-global').addEventListener('submit', (e) => {
  e.preventDefault();
  const itens = [...resultados.querySelectorAll('a')];
  const alvo = itens[foco] ?? (itens.length === 1 ? itens[0] : null);
  if (alvo) location.hash = alvo.getAttribute('href');
  else if (busca.value.trim()) location.hash = `#/rebanho?q=${encodeURIComponent(busca.value.trim())}&status=TODOS`;
  resultados.hidden = true;
  busca.blur();
});
resultados.addEventListener('click', () => { resultados.hidden = true; busca.value = ''; });
document.addEventListener('click', (e) => { if (!e.target.closest('.busca')) resultados.hidden = true; });
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select, dialog')) {
    e.preventDefault();
    busca.focus();
  }
});

// ---- tema e menu --------------------------------------------------------------
document.getElementById('alternar-tema').addEventListener('click', () => {
  const escuro = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  const novo = escuro ? 'light' : 'dark';
  document.documentElement.dataset.theme = novo;
  try { localStorage.setItem('estancia-tema', novo); } catch { /* opcional */ }
});
const lateral = document.getElementById('lateral');
const botaoMenu = document.getElementById('abrir-menu');
botaoMenu.addEventListener('click', () => {
  const aberto = lateral.classList.toggle('aberta');
  botaoMenu.setAttribute('aria-expanded', String(aberto));
});
function fecharMenu() {
  lateral.classList.remove('aberta');
  botaoMenu.setAttribute('aria-expanded', 'false');
}

window.addEventListener('hashchange', rotear);
getMeta().then((m) => { document.getElementById('empresa').textContent = m.empresa || 'ERP agropecuário'; }).catch(() => {});
rotear();
