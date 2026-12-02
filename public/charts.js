// Gráficos em SVG puro. Paleta categórica em ordem fixa (--series-1..4),
// validada para daltonismo nos temas claro e escuro.
import { esc, fmt } from './lib.js';

const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];

function dica(container) {
  let el = container.querySelector('.dica');
  if (!el) {
    el = document.createElement('div');
    el.className = 'dica';
    el.hidden = true;
    container.append(el);
  }
  return el;
}

function medirTexto(texto, tamanho = 11.5) {
  return String(texto).length * tamanho * 0.56;
}

/** Barras horizontais de uma série (magnitude). dados: [{ rotulo, valor, detalhe, href }] */
export function barrasH(container, dados, { formato = (v) => fmt.num(v), cor = SERIES[0], altura = 22 } = {}) {
  if (!dados.length) {
    container.innerHTML = '<div class="vazio">Sem dados.</div>';
    return;
  }
  const largura = 560;
  const rotuloW = Math.min(190, Math.max(...dados.map((d) => medirTexto(d.rotulo))) + 12);
  const valorW = Math.max(...dados.map((d) => medirTexto(formato(d.valor)))) + 12;
  const max = Math.max(...dados.map((d) => d.valor), 1);
  const escala = (v) => ((largura - rotuloW - valorW) * v) / max;
  const gap = 8;
  const h = dados.length * (altura + gap);
  const barras = dados.map((d, i) => {
    const y = i * (altura + gap);
    const w = Math.max(escala(d.valor), d.valor > 0 ? 3 : 0);
    const r = Math.min(4, w / 2);
    // Ponta arredondada só no fim da barra (lado oposto à linha de base)
    const path = w > 0
      ? `M${rotuloW},${y} h${w - r} a${r},${r} 0 0 1 ${r},${r} v${altura - 2 * r} a${r},${r} 0 0 1 -${r},${r} h-${w - r} z`
      : '';
    return `<g class="marca" data-i="${i}" ${d.href ? `data-href="${esc(d.href)}" style="cursor:pointer"` : ''}>
      <rect x="0" y="${y - gap / 2}" width="${largura}" height="${altura + gap}" fill="transparent"/>
      <text x="${rotuloW - 10}" y="${y + altura / 2 + 4}" text-anchor="end">${esc(d.rotulo)}</text>
      <path d="${path}" fill="${cor}"/>
      <text class="valor-rotulo" x="${rotuloW + w + 6}" y="${y + altura / 2 + 4}">${esc(formato(d.valor))}</text>
    </g>`;
  }).join('');
  container.classList.add('grafico');
  container.innerHTML = `<svg viewBox="0 -4 ${largura} ${h + 4}" role="img" aria-label="Gráfico de barras">${barras}</svg>`;
  const tip = dica(container);
  container.querySelectorAll('.marca').forEach((g) => {
    const d = dados[Number(g.dataset.i)];
    g.addEventListener('mousemove', (e) => {
      const box = container.getBoundingClientRect();
      tip.innerHTML = `<b>${esc(d.rotulo)}</b>${esc(formato(d.valor))}${d.detalhe ? ' · ' + esc(d.detalhe) : ''}`;
      tip.style.left = `${e.clientX - box.left}px`;
      tip.style.top = `${e.clientY - box.top}px`;
      tip.hidden = false;
    });
    g.addEventListener('mouseleave', () => { tip.hidden = true; });
    if (d.href) g.addEventListener('click', () => { location.hash = d.href; });
  });
}

/**
 * Linhas (evolução no tempo). series: [{ nome, pontos: [{ x, y }] }] com x ordenável (ex.: AAAA-MM).
 * Máximo de 4 séries; legenda + rótulo no fim de cada linha + tooltip com cruz.
 */
export function linhas(container, series, { formatoY = (v) => fmt.num(v), formatoX = (x) => x, titulo = 'Gráfico de linhas', eixoX, compacto = false } = {}) {
  series = series.slice(0, 4).filter((s) => s.pontos.length);
  if (!series.length) {
    container.innerHTML = '<div class="vazio">Sem dados no período.</div>';
    return;
  }
  const xs = eixoX ?? [...new Set(series.flatMap((s) => s.pontos.map((p) => p.x)))].sort();
  const ys = series.flatMap((s) => s.pontos.map((p) => p.y));
  const maxY = niceMax(Math.max(...ys));
  const [W, H, ml, mr, mt, mb] = compacto ? [320, 170, 48, 56, 10, 24] : [600, 240, 44, 120, 10, 26];
  const px = (x) => ml + (xs.length === 1 ? (W - ml - mr) / 2 : (xs.indexOf(x) * (W - ml - mr)) / (xs.length - 1));
  const py = (y) => mt + (H - mt - mb) * (1 - y / maxY);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxY * f);
  let svg = ticks.map((t) => `<line class="grade-linha" x1="${ml}" x2="${W - mr}" y1="${py(t)}" y2="${py(t)}"/><text x="${ml - 6}" y="${py(t) + 4}" text-anchor="end">${esc(formatoY(t))}</text>`).join('');
  const passo = Math.ceil(xs.length / (compacto ? 3 : 8));
  const mostrarX = (i) => (compacto ? i === 0 || i === xs.length - 1 || (xs.length > 4 && i === Math.floor((xs.length - 1) / 2)) : i === xs.length - 1 || (i % passo === 0 && xs.length - 1 - i >= passo));
  svg += xs.map((x, i) => (mostrarX(i) ? `<text x="${px(x)}" y="${H - 6}" text-anchor="middle">${esc(formatoX(x))}</text>` : '')).join('');

  // Rótulos finais: afastados verticalmente para não colidirem
  const finais = series.map((s, i) => ({ i, y: py(s.pontos[s.pontos.length - 1].y), s }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < finais.length; k++) if (finais[k].y - finais[k - 1].y < 14) finais[k].y = finais[k - 1].y + 14;

  series.forEach((s, i) => {
    const d = s.pontos.map((p, k) => `${k ? 'L' : 'M'}${px(p.x)},${py(p.y)}`).join(' ');
    svg += `<path d="${d}" fill="none" stroke="${SERIES[i]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const ult = s.pontos[s.pontos.length - 1];
    svg += `<circle cx="${px(ult.x)}" cy="${py(ult.y)}" r="4" fill="${SERIES[i]}" stroke="var(--surface)" stroke-width="2"/>`;
  });
  for (const f of finais) {
    const ult = f.s.pontos[f.s.pontos.length - 1];
    svg += `<text class="valor-rotulo" x="${px(ult.x) + 8}" y="${f.y + 4}">${esc(formatoY(ult.y))}</text>`;
  }
  svg += `<line class="cruz" x1="0" x2="0" y1="${mt}" y2="${H - mb}" stroke="var(--border-strong)" visibility="hidden"/>`;
  svg += `<rect class="alvo" x="${ml}" y="${mt}" width="${W - ml - mr}" height="${H - mt - mb}" fill="transparent"/>`;

  const legenda = `<div class="legenda">${series.map((s, i) => `<span><i style="background:${SERIES[i]}"></i>${esc(s.nome)}</span>`).join('')}</div>`;
  const tabela = `<details class="tabela-dados"><summary>Ver dados em tabela</summary><div class="tabela-wrap"><table>
    <thead><tr><th>Período</th>${series.map((s) => `<th class="num">${esc(s.nome)}</th>`).join('')}</tr></thead>
    <tbody>${xs.map((x) => `<tr><td>${esc(formatoX(x))}</td>${series.map((s) => `<td class="num">${esc(formatoY(s.pontos.find((p) => p.x === x)?.y ?? null))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  container.classList.add('grafico');
  container.innerHTML = `${legenda}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titulo)}">${svg}</svg>${tabela}`;

  const svgEl = container.querySelector('svg');
  const cruz = svgEl.querySelector('.cruz');
  const tip = dica(container);
  svgEl.querySelector('.alvo').addEventListener('mousemove', (e) => {
    const box = svgEl.getBoundingClientRect();
    const xv = ((e.clientX - box.left) / box.width) * W;
    const x = xs.reduce((m, c) => (Math.abs(px(c) - xv) < Math.abs(px(m) - xv) ? c : m), xs[0]);
    cruz.setAttribute('x1', px(x));
    cruz.setAttribute('x2', px(x));
    cruz.setAttribute('visibility', 'visible');
    const linhasTip = series.map((s, i) => {
      const p = s.pontos.find((q) => q.x === x);
      return p ? `<div><i style="display:inline-block;width:10px;height:3px;background:${SERIES[i]};margin-right:6px;vertical-align:middle"></i>${esc(s.nome)}: <b style="display:inline">${esc(formatoY(p.y))}</b></div>` : '';
    }).join('');
    const cbox = container.getBoundingClientRect();
    tip.innerHTML = `<b>${esc(formatoX(x))}</b>${linhasTip}`;
    tip.style.left = `${(px(x) / W) * box.width + box.left - cbox.left}px`;
    tip.style.top = `${box.top - cbox.top + 20}px`;
    tip.hidden = false;
  });
  svgEl.querySelector('.alvo').addEventListener('mouseleave', () => {
    cruz.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  });
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Barra segmentada (partes de um todo) com legenda. partes: [{ rotulo, valor, cor }] */
export function barraSegmentada(partes) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (!total) return '<div class="muted small">Sem dados.</div>';
  return `<div class="barra-seg" role="img" aria-label="${esc(partes.map((p) => `${p.rotulo}: ${p.valor}`).join(', '))}">
      ${partes.filter((p) => p.valor).map((p) => `<span style="width:${(p.valor / total) * 100}%;background:${p.cor}" title="${esc(p.rotulo)}: ${p.valor}"></span>`).join('')}
    </div>
    <div class="legenda" style="margin-top:8px">${partes.map((p) => `<span><i style="background:${p.cor};height:8px;width:8px;border-radius:2px"></i>${esc(p.rotulo)} <b>${fmt.num(p.valor)}</b> <span class="muted">(${fmt.pct((p.valor / total) * 100)})</span></span>`).join('')}</div>`;
}

export const CORES = { s1: SERIES[0], s2: SERIES[1], s3: SERIES[2], s4: SERIES[3], neutro: 'var(--border-strong)' };
