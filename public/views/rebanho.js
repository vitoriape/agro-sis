import { api, esc, fmt, getMeta, opcoes, cabecalho, qs, navegar, estado, abrirModal, tagSituacao, debounce, toast } from '../lib.js';
import { formAnimal } from './animal.js';

const COLUNAS = [
  { k: 'numero', t: 'Número', padrao: true },
  { k: 'bottom', t: 'Brinco eletrônico', padrao: true },
  { k: 'codigo', t: 'Código' },
  { k: 'nome', t: 'Nome' },
  { k: 'tipo', t: 'Tipo', padrao: true },
  { k: 'raca', t: 'Raça', padrao: true },
  { k: 'grau_sangue', t: 'Grau' },
  { k: 'idade_meses', t: 'Idade', padrao: true, r: (a) => esc(a.idade ?? '—') },
  { k: 'nascimento', t: 'Nascimento', r: (a) => fmt.data(a.nascimento) },
  { k: 'fazenda', t: 'Fazenda' },
  { k: 'piquete', t: 'Pasto', padrao: true },
  { k: 'lote', t: 'Lote', padrao: true },
  { k: 'proprietario', t: 'Proprietário', padrao: true },
  { k: 'situacao', t: 'Situação', padrao: true, r: (a) => tagSituacao(a.situacao) },
  { k: 'categoria', t: 'Categoria' },
  { k: 'inventario', t: 'Inventário', padrao: true },
  { k: 'ua', t: 'UA', num: true, r: (a) => fmt.num(a.ua, 2) },
  { k: 'peso_atual', t: 'Peso atual', num: true, padrao: true, r: (a) => (a.peso_atual ? `${fmt.num(a.peso_atual)} kg <span class="muted">(${fmt.num(a.peso_arroba, 2)} @)</span>` : '—') },
  { k: 'data_peso', t: 'Data do peso', r: (a) => fmt.data(a.data_peso) },
  { k: 'estrato_siapec', t: 'Estrato SIAPEC' },
  { k: 'entrada', t: 'Entrada', r: (a) => fmt.data(a.entrada) },
  { k: 'saida', t: 'Saída', r: (a) => (a.saida ? `${fmt.data(a.saida)} · ${esc(a.tipo_saida ?? '')}` : '—') }
];

const AGRUPAMENTOS = [
  ['lote', 'Lote'], ['piquete', 'Pasto'], ['fazenda', 'Fazenda'], ['categoria', 'Categoria'],
  ['inventario', 'Inventário'], ['situacao', 'Situação'], ['proprietario', 'Proprietário'], ['estrato_siapec', 'Estrato SIAPEC']
];

function colunasVisiveis() {
  try {
    const s = JSON.parse(localStorage.getItem('estancia-colunas') || 'null');
    if (Array.isArray(s) && s.length) return s;
  } catch { /* usa o padrão */ }
  return COLUNAS.filter((c) => c.padrao).map((c) => c.k);
}

const FILTROS = ['q', 'status', 'fazenda_id', 'piquete_id', 'lote_id', 'proprietario_id', 'categoria', 'situacao', 'sexo', 'tipo', 'flag', 'estrato_siapec', 'inventario', 'ids'];

export async function render(el, { params }) {
  const meta = await getMeta();
  const f = Object.fromEntries(FILTROS.map((k) => [k, params[k] ?? '']));
  if (!f.status) f.status = 'ATIVO';
  const agrupar = params.agrupar || '';
  const sort = params.sort || (agrupar ? 'cabecas' : 'numero');
  const dir = params.dir || (agrupar ? 'desc' : 'asc');
  const page = Number(params.page) || 1;
  const per = Number(params.per) || 50;
  const ir = (mudancas) => navegar('#/rebanho' + qs({ ...f, agrupar, sort, dir, per: per === 50 ? '' : per, ...mudancas, status: (mudancas.status ?? f.status) === 'ATIVO' ? '' : mudancas.status ?? f.status }));

  const piquetes = meta.piquetes.filter((p) => !f.fazenda_id || String(p.fazenda_id) === f.fazenda_id);
  const filtrosAtivos = FILTROS.filter((k) => k !== 'status' && f[k]).length;

  el.innerHTML = `
    ${cabecalho('Rebanho', '', `
      <a class="btn" href="/api/animais.csv${qs({ ...f, sort, dir })}" download>Exportar CSV</a>
      <button class="btn" data-acao="colunas">Colunas</button>
      <button class="btn primario" data-acao="novo">Novo animal</button>`)}
    <div class="cartao mb">
      <form class="filtros" id="filtros" style="margin:0">
        <label>Buscar<input type="search" name="q" value="${esc(f.q)}" placeholder="Número, brinco, nome… ou cole vários números"></label>
        <label>Status<select name="status">${opcoes([['ATIVO', 'Ativos'], ['BAIXADO', 'Baixados'], ['TODOS', 'Todos']].map(([id, nome]) => ({ id, nome })), { selecionado: f.status })}</select></label>
        <label>Fazenda<select name="fazenda_id">${opcoes(meta.fazendas, { vazio: 'Todas', selecionado: f.fazenda_id })}<option value="NENHUM"${f.fazenda_id === 'NENHUM' ? ' selected' : ''}>(sem fazenda)</option></select></label>
        <label>Pasto<select name="piquete_id">${opcoes(piquetes, { vazio: 'Todos', selecionado: f.piquete_id, rotulo: (p) => `${p.fazenda_codigo} · ${p.nome}` })}</select></label>
        <label>Lote<select name="lote_id">${opcoes(meta.lotes, { vazio: 'Todos', selecionado: f.lote_id })}<option value="NENHUM"${f.lote_id === 'NENHUM' ? ' selected' : ''}>(sem lote)</option></select></label>
        <label>Proprietário<select name="proprietario_id">${opcoes(meta.proprietarios, { vazio: 'Todos', selecionado: f.proprietario_id })}</select></label>
        <label>Categoria<select name="categoria">${opcoes(meta.categorias, { vazio: 'Todas', selecionado: f.categoria })}</select></label>
        <label>Situação<select name="situacao">${opcoes(Object.entries(meta.situacoes).map(([id, nome]) => ({ id, nome: `${id} — ${nome}` })), { vazio: 'Todas', selecionado: f.situacao })}</select></label>
        <label>Sexo<select name="sexo">${opcoes([{ id: 'F', nome: 'Fêmeas' }, { id: 'M', nome: 'Machos' }], { vazio: 'Ambos', selecionado: f.sexo })}</select></label>
        <label>Marcação<select name="flag">${opcoes([['descarte', 'Descarte'], ['recria', 'Recria'], ['receptora', 'Receptora'], ['leiteira', 'Leiteira'], ['prova', 'Prova'], ['sem_peso', 'Sem pesagem']].map(([id, nome]) => ({ id, nome })), { vazio: 'Qualquer', selecionado: f.flag })}</select></label>
        ${f.estrato_siapec || f.inventario || f.tipo || f.ids ? `<span class="tag destaque">${esc(f.estrato_siapec || f.inventario || f.tipo || 'seleção específica')}</span>` : ''}
        ${filtrosAtivos ? '<button type="button" class="btn fantasma" data-acao="limpar">Limpar filtros</button>' : ''}
      </form>
    </div>
    <div class="cabecalho" style="margin-bottom:10px">
      <div class="acoes">
        <div class="segmentado" role="group" aria-label="Modo de exibição">
          <button type="button" data-modo="" aria-pressed="${!agrupar}">Animais</button>
          <button type="button" data-modo="lote" aria-pressed="${!!agrupar}">Agrupado</button>
        </div>
        ${agrupar ? `<label style="flex-direction:row;align-items:center;gap:8px">por <select id="agrupar">${opcoes(AGRUPAMENTOS.map(([id, nome]) => ({ id, nome })), { selecionado: agrupar })}</select></label>` : ''}
      </div>
      <div class="muted small" id="resumo"></div>
    </div>
    <div class="cartao sem-padding" id="lista"><div class="vazio">Carregando…</div></div>
    <div id="barra"></div>`;

  // ---- filtros ----
  const form = el.querySelector('#filtros');
  form.addEventListener('change', (e) => {
    if (e.target.name === 'q') return;
    const dados = Object.fromEntries(new FormData(form));
    if (e.target.name === 'fazenda_id') dados.piquete_id = '';
    ir({ ...dados, page: '' });
  });
  form.querySelector('[name=q]').addEventListener('input', debounce((e) => ir({ q: e.target.value, page: '' }), 450));
  form.addEventListener('submit', (e) => e.preventDefault());

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-acao], [data-modo], th.ord, tr[data-id], tr[data-grupo], [data-pagina]');
    if (!b) return;
    if (b.dataset.modo !== undefined) return ir({ agrupar: b.dataset.modo, sort: '', dir: '', page: '' });
    if (b.matches('th.ord')) {
      const k = b.dataset.k;
      return ir({ sort: k, dir: sort === k && dir === 'asc' ? 'desc' : 'asc', page: '' });
    }
    if (b.dataset.pagina) return ir({ page: b.dataset.pagina });
    if (b.matches('tr[data-grupo]')) return ir(JSON.parse(b.dataset.grupo));
    if (b.matches('tr[data-id]')) {
      if (e.target.closest('input[type=checkbox]')) return;
      location.hash = `#/animal/${b.dataset.id}`;
      return;
    }
    const acao = b.dataset.acao;
    if (acao === 'limpar') navegar('#/rebanho' + qs({ agrupar }));
    if (acao === 'novo') formAnimal(meta, null, (a) => { location.hash = `#/animal/${a.id}`; });
    if (acao === 'colunas') escolherColunas(() => navegar(location.hash));
    if (acao === 'selecionar-todos') {
      const ids = await todosIds(f);
      ids.forEach((i) => estado.selecao.add(i));
      atualizarSelecao();
      el.querySelectorAll('tbody input[type=checkbox]').forEach((c) => { c.checked = true; c.closest('tr').classList.add('selecionado'); });
    }
    if (acao === 'limpar-selecao') {
      estado.selecao.clear();
      el.querySelectorAll('tbody input[type=checkbox], thead input[type=checkbox]').forEach((c) => { c.checked = false; });
      el.querySelectorAll('tr.selecionado').forEach((tr) => tr.classList.remove('selecionado'));
      atualizarSelecao();
    }
    if (acao === 'manejar') location.hash = '#/manejos/novo';
    if (acao === 'vender') location.hash = '#/vendas/nova?selecao=1';
    if (acao === 'ver-selecao') ir({ ids: [...estado.selecao].join(','), page: '' });
  });
  el.querySelector('#agrupar')?.addEventListener('change', (e) => ir({ agrupar: e.target.value }));

  const barra = el.querySelector('#barra');
  function atualizarSelecao() {
    const n = estado.selecao.size;
    barra.innerHTML = n ? `<div class="barra-selecao"><span><strong>${fmt.num(n)}</strong> animal(is) selecionado(s)</span>
      <div class="acoes"><button class="btn pequeno" data-acao="ver-selecao">Ver seleção</button>
      <button class="btn pequeno" data-acao="limpar-selecao">Limpar</button>
      <button class="btn pequeno" data-acao="vender">Vender</button>
      <button class="btn pequeno primario" data-acao="manejar">Registrar manejo</button></div></div>` : '';
  }
  atualizarSelecao();

  const lista = el.querySelector('#lista');
  const resumo = el.querySelector('#resumo');
  const filtrosApi = { ...f, status: f.status };
  if (agrupar) {
    const r = await api.get('/api/animais/grupos', { ...filtrosApi, por: agrupar, sort, dir });
    resumo.innerHTML = linhaTotais(r.totais) + ` · ${fmt.num(r.grupos.length)} grupo(s)`;
    const campoFiltro = { lote: 'lote_id', piquete: 'piquete_id', fazenda: 'fazenda_id', proprietario: 'proprietario_id' }[agrupar];
    const ths = [['grupo', AGRUPAMENTOS.find((a) => a[0] === agrupar)[1]], ['cabecas', 'Cabeças', 1], ['femeas', 'Fêmeas', 1], ['machos', 'Machos', 1],
      ['ua', 'UA', 1], ['peso_medio', 'Peso médio', 1], ['peso_total', 'Peso total', 1], ['arrobas', 'Arrobas', 1]];
    lista.innerHTML = r.grupos.length ? `<div class="tabela-wrap"><table><thead><tr>
      ${ths.map(([k, t, n]) => `<th class="ord${n ? ' num' : ''}" data-k="${k}" aria-sort="${sort === k ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}">${t}</th>`).join('')}
      ${agrupar === 'lote' ? '<th>Pastos</th>' : ''}</tr></thead><tbody>
      ${r.grupos.map((g) => {
        const filtro = campoFiltro ? { [campoFiltro]: g.grupo_id ?? 'NENHUM' } : { [agrupar]: g.grupo };
        return `<tr class="clicavel" data-grupo='${esc(JSON.stringify({ ...filtro, agrupar: '', sort: '', dir: '', page: '' }))}'>
          <td><strong>${esc(g.grupo)}</strong></td><td class="num">${fmt.num(g.cabecas)}</td><td class="num">${fmt.num(g.femeas)}</td><td class="num">${fmt.num(g.machos)}</td>
          <td class="num">${fmt.num(g.ua, 2)}</td><td class="num">${g.peso_medio ? fmt.num(g.peso_medio) + ' kg' : '—'}</td>
          <td class="num">${g.peso_total ? fmt.num(g.peso_total) + ' kg' : '—'}</td><td class="num">${fmt.num(g.arrobas, 2)}</td>
          ${agrupar === 'lote' ? `<td class="quebra small">${esc(g.piquetes.join(', '))}</td>` : ''}</tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="num">${fmt.num(r.totais.cabecas)}</td><td class="num">${fmt.num(r.totais.femeas)}</td><td class="num">${fmt.num(r.totais.machos)}</td>
        <td class="num">${fmt.num(r.totais.ua, 2)}</td><td class="num">${r.totais.peso_medio ? fmt.num(r.totais.peso_medio) + ' kg' : '—'}</td>
        <td class="num">${fmt.num(r.totais.peso_total)} kg</td><td class="num">${fmt.num(r.totais.arrobas, 2)}</td>${agrupar === 'lote' ? '<td></td>' : ''}</tr></tfoot>
      </table></div>` : '<div class="vazio">Nenhum animal com esses filtros.</div>';
    return;
  }

  const r = await api.get('/api/animais', { ...filtrosApi, sort, dir, page, per });
  resumo.innerHTML = linhaTotais(r.totais);
  const visiveis = colunasVisiveis();
  const cols = COLUNAS.filter((c) => visiveis.includes(c.k));
  const paginas = Math.max(1, Math.ceil(r.total / per));
  lista.innerHTML = r.rows.length ? `
    <div class="tabela-wrap" style="max-height:70vh"><table>
      <thead><tr><th style="width:32px"><input type="checkbox" id="sel-pagina" aria-label="Selecionar animais desta página"></th>
        ${cols.map((c) => `<th class="ord${c.num ? ' num' : ''}" data-k="${c.k}" aria-sort="${sort === c.k ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}">${c.t}</th>`).join('')}</tr></thead>
      <tbody>${r.rows.map((a) => `<tr class="clicavel${estado.selecao.has(a.id) ? ' selecionado' : ''}" data-id="${a.id}">
        <td><input type="checkbox" data-sel="${a.id}" aria-label="Selecionar animal ${esc(a.numero ?? a.id)}"${estado.selecao.has(a.id) ? ' checked' : ''}></td>
        ${cols.map((c) => `<td${c.num ? ' class="num"' : ''}>${c.r ? c.r(a) : esc(a[c.k] ?? '—')}${c.k === 'numero' && a.status === 'BAIXADO' ? ' <span class="tag ruim">baixado</span>' : ''}${c.k === 'numero' && a.descarte && a.status === 'ATIVO' ? ' <span class="tag atencao">descarte</span>' : ''}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
    <div class="paginacao">
      <span>${fmt.num((page - 1) * per + 1)}–${fmt.num(Math.min(page * per, r.total))} de ${fmt.num(r.total)}
        · <button class="btn fantasma pequeno" data-acao="selecionar-todos">Selecionar todos os ${fmt.num(r.total)}</button></span>
      <span class="acoes">
        <select id="per" aria-label="Itens por página">${opcoes([50, 100, 200, 500], { selecionado: per })}</select>
        <button class="btn pequeno" data-pagina="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
        <span>${page} / ${paginas}</span>
        <button class="btn pequeno" data-pagina="${page + 1}" ${page >= paginas ? 'disabled' : ''}>Próxima ›</button>
      </span>
    </div>` : '<div class="vazio">Nenhum animal com esses filtros.</div>';

  lista.querySelector('#per')?.addEventListener('change', (e) => ir({ per: e.target.value, page: '' }));
  lista.addEventListener('change', (e) => {
    if (e.target.id === 'sel-pagina') {
      lista.querySelectorAll('[data-sel]').forEach((c) => {
        c.checked = e.target.checked;
        marcar(Number(c.dataset.sel), c.checked, c.closest('tr'));
      });
    } else if (e.target.dataset.sel) {
      marcar(Number(e.target.dataset.sel), e.target.checked, e.target.closest('tr'));
    }
    atualizarSelecao();
  });
  function marcar(id, sim, tr) {
    if (sim) estado.selecao.add(id);
    else estado.selecao.delete(id);
    tr.classList.toggle('selecionado', sim);
  }
}

function linhaTotais(t) {
  return `<strong>${fmt.num(t.cabecas)}</strong> cabeças · ${fmt.num(t.femeas)} F / ${fmt.num(t.machos)} M · ${fmt.num(t.ua, 1)} UA
    · peso médio ${t.peso_medio ? fmt.num(t.peso_medio) + ' kg' : '—'} · ${fmt.num(t.arrobas, 1)} @`;
}

async function todosIds(f) {
  const ids = [];
  for (let page = 1; ; page++) {
    const r = await api.get('/api/animais', { ...f, per: 1000, page });
    ids.push(...r.rows.map((a) => a.id));
    if (ids.length >= r.total || !r.rows.length) break;
  }
  if (ids.length > 2000) toast(`${ids.length} animais selecionados.`);
  return ids;
}

function escolherColunas(depois) {
  const atuais = colunasVisiveis();
  abrirModal({
    titulo: 'Colunas da lista',
    html: `<div class="grade-form">${COLUNAS.map((c) => `<label class="check"><input type="checkbox" name="${c.k}"${atuais.includes(c.k) ? ' checked' : ''}> ${esc(c.t)}</label>`).join('')}</div>`,
    confirmar: 'Aplicar',
    extras: '<button type="button" class="btn fantasma" data-padrao>Restaurar padrão</button>',
    aoAbrir: (m) => m.el.querySelector('[data-padrao]').addEventListener('click', () => {
      try { localStorage.removeItem('estancia-colunas'); } catch { /* opcional */ }
      m.fechar();
      depois();
    }),
    aoConfirmar: (form) => {
      const escolhidas = COLUNAS.filter((c) => form.elements[c.k].checked).map((c) => c.k);
      if (!escolhidas.length) throw new Error('Escolha ao menos uma coluna.');
      try { localStorage.setItem('estancia-colunas', JSON.stringify(escolhidas)); } catch { /* opcional */ }
      depois();
    }
  });
}
