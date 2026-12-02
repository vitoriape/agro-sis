import { api, esc, fmt, getMeta, opcoes, cabecalho, tentar, navegar, qs } from '../lib.js';
import { barrasH, linhas, barraSegmentada, CORES } from '../charts.js';

export async function render(el, { params }) {
  const [meta, p] = await Promise.all([getMeta(), api.get('/api/painel', { fazenda_id: params.fazenda_id })]);
  const t = p.totais;
  const r = p.reproducao;
  const sit = p.situacoes;
  const prenhas = (sit.PS ?? 0) + (sit.PP ?? 0);
  const servidas = (sit.IAs ?? 0) + (sit.IAp ?? 0) + (sit.TEs ?? 0) + (sit.TEp ?? 0);
  const vazias = (sit.VS ?? 0) + (sit.VP ?? 0);
  const filtroFazenda = `<label>Fazenda<select id="f-fazenda">${opcoes(meta.fazendas, { vazio: 'Todas as fazendas', selecionado: params.fazenda_id })}</select></label>`;

  el.innerHTML = `
    ${cabecalho('Painel', fmt.data(p.data), `<div class="filtros" style="margin:0">${filtroFazenda}</div>`)}
    <div class="grade g4 mb">
      <div class="cartao stat"><div class="rotulo">Cabeças ativas</div><div class="valor">${fmt.num(t.cabecas)}</div>
        <div class="detalhe">${fmt.num(t.femeas)} fêmeas · ${fmt.num(t.machos)} machos</div></div>
      <div class="cartao stat"><div class="rotulo">Unidades animais</div><div class="valor">${fmt.num(t.ua, 1)} UA</div>
        <div class="detalhe">${p.por_fazenda.map((f) => `${esc(f.codigo)}: ${f.ua_ha != null ? fmt.num(f.ua_ha, 2) + ' UA/ha' : fmt.num(f.ua, 1) + ' UA'}`).join(' · ') || '—'}</div></div>
      <div class="cartao stat"><div class="rotulo">Peso médio (última pesagem)</div><div class="valor">${fmt.num(t.peso_medio)} kg</div>
        <div class="detalhe">${fmt.arroba(t.peso_medio ? t.peso_medio / meta.parametros.kg_por_arroba : null)} · ${fmt.num(t.arrobas, 0)} @ no rebanho</div></div>
      <div class="cartao stat"><div class="rotulo">Taxa de prenhez${r ? ' · estação ' + esc(r.estacao) : ''}</div>
        <div class="valor">${r ? fmt.pct(r.taxa_prenhez) : '—'}</div>
        <div class="detalhe">${r ? `${fmt.num(r.prenhas)} prenhas de ${fmt.num(r.diagnosticadas)} diagnosticadas` : 'Nenhuma estação cadastrada'}</div></div>
    </div>

    <div class="grade g3 mb">
      <section class="cartao span2"><header><h2>Rebanho por categoria</h2><a class="btn pequeno" href="#/rebanho?agrupar=categoria">Ver inventário</a></header>
        <div id="g-categorias"></div></section>
      <section class="cartao"><header><h2>Pendências</h2></header>
        <div class="alertas">${p.alertas.length ? p.alertas.map((a, i) => `
          <div class="alerta ${a.nivel}"><span class="marcador" aria-hidden="true">${a.nivel === 'atencao' ? '!' : 'i'}</span>
            <span>${esc(a.texto)}</span>
            ${a.acao ? `<button class="btn pequeno" data-acao="${esc(a.acao)}">Promover</button>` : ''}
            ${a.filtro ? `<a class="btn pequeno" href="#/rebanho${qs(a.filtro)}">Ver</a>` : ''}
            ${a.rota ? `<a class="btn pequeno" href="${esc(a.rota)}">Ver</a>` : ''}
          </div>`).join('') : '<p class="muted">Nada pendente. 👍</p>'}</div>
        ${p.agenda.length ? `<h3 style="margin:16px 0 8px">Agenda reprodutiva (30 dias)</h3>
          <ul class="tempo compacta">${p.agenda.map((a) => `<li><time>${fmt.data(a.data_d0)}</time><span class="tipo">${esc(a.codigo)}</span>
            <span class="desc small">D0 ${fmt.data(a.data_d0)} · D8 ${fmt.data(a.data_d8)}${a.data_iatf ? ' · IA ' + fmt.data(a.data_iatf) : ''}</span></li>`).join('')}</ul>` : ''}
      </section>
    </div>

    <div class="grade g3 mb">
      <section class="cartao span2"><header><h2>Peso médio mensal por categoria</h2><span class="muted small">últimos 12 meses</span></header>
        <div id="g-peso"></div></section>
      <section class="cartao"><header><h2>Situação das matrizes</h2></header>
        ${barraSegmentada([
          { rotulo: 'Prenhas', valor: prenhas, cor: CORES.s1 },
          { rotulo: 'Inseminadas/transferidas', valor: servidas, cor: CORES.s2 },
          { rotulo: 'Vazias', valor: vazias, cor: CORES.neutro }
        ])}
        <h3 style="margin:18px 0 8px">Ganho médio diário (GMD)</h3>
        <div class="tabela-wrap"><table><thead><tr><th>Categoria</th><th class="num">Animais</th><th class="num">kg/dia</th></tr></thead>
          <tbody>${p.gmd.map((g) => `<tr><td>${esc(g.categoria)}</td><td class="num">${fmt.num(g.animais)}</td><td class="num">${fmt.num(g.gmd, 2)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Sem pesagens suficientes.</td></tr>'}</tbody></table></div>
      </section>
    </div>

    <div class="grade g3">
      <section class="cartao"><header><h2>Lotação por fazenda</h2><a class="btn pequeno" href="#/cadastros/fazendas">Pastos</a></header>
        <div class="tabela-wrap"><table><thead><tr><th>Fazenda</th><th class="num">Cabeças</th><th class="num">UA</th><th class="num">UA/ha</th></tr></thead>
        <tbody>${p.por_fazenda.map((f) => `<tr class="clicavel" data-href="#/rebanho?fazenda_id=${f.id}&agrupar=piquete"><td>${esc(f.nome)}</td><td class="num">${fmt.num(f.cabecas)}</td><td class="num">${fmt.num(f.ua, 1)}</td><td class="num">${fmt.num(f.ua_ha, 2)}</td></tr>`).join('')}</tbody></table></div>
        <h3 style="margin:16px 0 8px">Por proprietário</h3>
        <div class="tabela-wrap"><table><tbody>${p.por_proprietario.map((x) => `<tr><td>${esc(x.proprietario)}</td><td class="num">${fmt.num(x.qtde)}</td></tr>`).join('')}</tbody></table></div>
      </section>
      <section class="cartao"><header><h2>Últimos manejos</h2><a class="btn pequeno primario" href="#/manejos/novo">Novo manejo</a></header>
        <ul class="tempo compacta">${p.ultimos_manejos.map((m) => `<li><time>${fmt.data(m.data)}</time><span class="tipo"><a href="#/manejos/${m.id}">${fmt.num(m.qtde)} animais</a></span>
          <span class="desc small">${esc(m.descricao || m.tipo)}<br><span class="muted">${esc(m.tipo)}</span></span></li>`).join('') || '<li class="muted">Nenhum manejo registrado.</li>'}</ul>
      </section>
      <section class="cartao"><header><h2>Ocorrências a verificar</h2><a class="btn pequeno" href="#/ocorrencias">Todas</a></header>
        <ul class="tempo compacta">${p.ocorrencias_recentes.map((o) => `<li><time>${fmt.data(o.data)}</time><span class="tipo">${o.animal_id ? `<a href="#/animal/${o.animal_id}">nº ${esc(o.numero ?? '—')}</a>` : '—'}</span>
          <span class="desc small">${esc(o.descricao)}</span></li>`).join('') || '<li class="muted">Nenhuma ocorrência aberta.</li>'}</ul>
      </section>
    </div>`;

  barrasH(el.querySelector('#g-categorias'), p.por_categoria.map((c) => ({
    rotulo: c.categoria, valor: c.qtde, detalhe: `${fmt.num(c.ua, 1)} UA`,
    href: `#/rebanho${qs({ categoria: c.categoria, fazenda_id: params.fazenda_id })}`
  })), { formato: (v) => `${fmt.num(v)} cab.` });
  linhas(el.querySelector('#g-peso'), p.peso_por_mes.map((s) => ({ nome: s.categoria, pontos: s.pontos.map((pt) => ({ x: pt.mes, y: pt.peso_medio })) })),
    { eixoX: mesesEntre(p.peso_por_mes.flatMap((s) => s.pontos.map((pt) => pt.mes))), formatoY: (v) => `${fmt.num(v)} kg`, formatoX: fmt.mes, titulo: 'Peso médio mensal por categoria' });

  el.querySelector('#f-fazenda').addEventListener('change', (e) => navegar(`#/painel${qs({ fazenda_id: e.target.value })}`));
  el.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
    const b = e.target.closest('[data-acao="promover-fase"]');
    if (b) {
      const r2 = await tentar(() => api.post('/api/rebanho/promover-fase'), 'Fases atualizadas pela idade.');
      if (r2) navegar(location.hash);
    }
  });
}

function mesesEntre(lista) {
  if (!lista.length) return undefined;
  const ord = [...lista].sort();
  const out = [];
  let [y, m] = ord[0].split('-').map(Number);
  const fim = ord[ord.length - 1];
  for (let k = 0; k < 120; k++) {
    const atual = `${y}-${String(m).padStart(2, '0')}`;
    out.push(atual);
    if (atual >= fim) break;
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}
