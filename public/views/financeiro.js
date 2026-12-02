import { api, esc, fmt, getMeta, opcoes, campos, lerForm, cabecalho, abrirModal, confirmar, tentar, navegar, qs, hojeIso, datalist } from '../lib.js';
import { linhas } from '../charts.js';

const CATEGORIAS = {
  RECEITA: ['Venda de animais', 'Venda de leite', 'Arrendamento', 'Parceria', 'Outras receitas'],
  DESPESA: ['Nutrição', 'Sanidade', 'Mão de obra', 'Reprodução', 'Combustível', 'Manutenção', 'Compra de animais', 'Veterinário', 'Impostos e taxas', 'Outras despesas']
};

export async function render(el, { params }) {
  const ano = params.ano || String(new Date().getFullYear());
  const de = `${ano}-01-01`;
  const ate = `${ano}-12-31`;
  const [meta, resumo, lanc] = await Promise.all([
    getMeta(), api.get('/api/financeiro/resumo', { ano }),
    api.get('/api/lancamentos', { de, ate, tipo: params.tipo, pago: params.pago, categoria: params.categoria })
  ]);
  const anos = [...new Set([ano, String(new Date().getFullYear()), ...resumo.anos])].sort().reverse();
  const t = lanc.totais;
  const ir = (m) => navegar('#/financeiro' + qs({ ano, tipo: params.tipo, pago: params.pago, categoria: params.categoria, ...m }));
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
  const porMes = new Map(resumo.por_mes.map((m) => [m.mes, m]));

  el.innerHTML = `
    ${cabecalho('Financeiro', '', `
      <label style="flex-direction:row;align-items:center;gap:8px">Ano <select id="ano">${opcoes(anos, { selecionado: ano })}</select></label>
      <button class="btn primario" data-acao="novo">Novo lançamento</button>`)}
    <div class="grade g4 mb">
      <div class="cartao stat"><div class="rotulo">Receitas${filtrado(params) ? ' (filtro)' : ''}</div><div class="valor">${fmt.brl(t.receitas)}</div><div class="detalhe">a receber ${fmt.brl(t.a_receber)}</div></div>
      <div class="cartao stat"><div class="rotulo">Despesas${filtrado(params) ? ' (filtro)' : ''}</div><div class="valor">${fmt.brl(t.despesas)}</div><div class="detalhe">a pagar ${fmt.brl(t.a_pagar)}</div></div>
      <div class="cartao stat"><div class="rotulo">Resultado</div><div class="valor">${fmt.brl(t.saldo)}</div><div class="detalhe">${ano}</div></div>
      <div class="cartao stat"><div class="rotulo">Lançamentos</div><div class="valor">${fmt.num(lanc.rows.length)}</div><div class="detalhe">${fmt.num(lanc.rows.filter((r) => !r.pago).length)} em aberto</div></div>
    </div>
    <div class="grade g3 mb">
      <section class="cartao span2"><h2>Receitas e despesas por mês</h2><div id="g-mes" style="margin-top:10px"></div></section>
      <section class="cartao"><h2>Por categoria</h2><div class="tabela-wrap" style="margin-top:10px"><table><tbody>
        ${resumo.por_categoria.map((c) => `<tr class="clicavel" data-cat="${esc(c.categoria)}"><td><span class="tag ${c.tipo === 'RECEITA' ? 'bom' : 'atencao'}">${c.tipo === 'RECEITA' ? 'R' : 'D'}</span> ${esc(c.categoria)}</td><td class="num">${fmt.brl(c.total)}</td></tr>`).join('') || '<tr><td class="muted">Sem lançamentos.</td></tr>'}
      </tbody></table></div></section>
    </div>
    <form class="filtros" id="f">
      <label>Tipo<select name="tipo">${opcoes([{ id: 'RECEITA', nome: 'Receitas' }, { id: 'DESPESA', nome: 'Despesas' }], { vazio: 'Todos', selecionado: params.tipo })}</select></label>
      <label>Situação<select name="pago">${opcoes([{ id: '0', nome: 'Em aberto' }, { id: '1', nome: 'Pagos / recebidos' }], { vazio: 'Todos', selecionado: params.pago })}</select></label>
      <label>Categoria<select name="categoria">${opcoes(lanc.categorias, { vazio: 'Todas', selecionado: params.categoria })}</select></label>
    </form>
    <section class="cartao sem-padding"><div class="tabela-wrap"><table>
      <thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Pessoa</th><th>Vencimento</th><th class="num">Valor</th><th>Situação</th><th></th></tr></thead>
      <tbody>${lanc.rows.map((l) => `<tr><td>${fmt.data(l.data)}</td><td><span class="tag ${l.tipo === 'RECEITA' ? 'bom' : 'atencao'}">${l.tipo === 'RECEITA' ? 'Receita' : 'Despesa'}</span></td>
        <td>${esc(l.categoria)}</td><td class="quebra">${esc(l.descricao ?? '')}${l.venda_id ? ` <a class="small" href="#/vendas/${l.venda_id}">venda</a>` : ''}</td><td>${esc(l.pessoa ?? '')}</td>
        <td>${fmt.data(l.vencimento)}</td><td class="num">${fmt.brl(l.valor)}</td>
        <td>${l.pago ? `<span class="tag bom">${l.tipo === 'RECEITA' ? 'Recebido' : 'Pago'} ${fmt.data(l.data_pagamento)}</span>` : `<button class="btn pequeno" data-pagar="${l.id}">${l.tipo === 'RECEITA' ? 'Receber' : 'Pagar'}</button>`}</td>
        <td><div class="acoes"><button class="btn pequeno fantasma" data-editar="${l.id}">Editar</button>${l.venda_id ? '' : `<button class="btn pequeno fantasma" data-excluir="${l.id}" aria-label="Excluir">✕</button>`}</div></td></tr>`).join('') || '<tr><td colspan="9" class="vazio">Nenhum lançamento.</td></tr>'}</tbody>
    </table></div></section>`;

  linhas(el.querySelector('#g-mes'), [
    { nome: 'Receitas', pontos: meses.map((m) => ({ x: m, y: porMes.get(m)?.receitas ?? 0 })) },
    { nome: 'Despesas', pontos: meses.map((m) => ({ x: m, y: porMes.get(m)?.despesas ?? 0 })) }
  ], { formatoY: (v) => (v >= 1000 ? `R$ ${fmt.num(v / 1000, 0)} mil` : fmt.brl(v)), formatoX: fmt.mes, titulo: 'Receitas e despesas por mês' });

  el.querySelector('#ano').addEventListener('change', (e) => navegar('#/financeiro' + qs({ ano: e.target.value })));
  el.querySelector('#f').addEventListener('change', (e) => ir(Object.fromEntries(new FormData(e.currentTarget))));
  el.addEventListener('click', async (e) => {
    const recarregar = () => navegar(location.hash);
    const cat = e.target.closest('[data-cat]');
    if (cat) return ir({ categoria: cat.dataset.cat });
    if (e.target.closest('[data-acao="novo"]')) formLancamento(meta, null, recarregar);
    const ed = e.target.closest('[data-editar]');
    if (ed) formLancamento(meta, lanc.rows.find((l) => l.id === Number(ed.dataset.editar)), recarregar);
    const pg = e.target.closest('[data-pagar]');
    if (pg && await tentar(() => api.put(`/api/lancamentos/${pg.dataset.pagar}`, { pago: true, data_pagamento: hojeIso() }), 'Baixa registrada.')) recarregar();
    const ex = e.target.closest('[data-excluir]');
    if (ex && await confirmar('Excluir este lançamento?', { botao: 'Excluir' })) {
      if (await tentar(() => api.del(`/api/lancamentos/${ex.dataset.excluir}`), 'Lançamento excluído.')) recarregar();
    }
  });
}

const filtrado = (p) => p.tipo || p.pago || p.categoria;

function formLancamento(meta, atual, depois) {
  const v = atual ?? { data: hojeIso(), tipo: 'DESPESA', centro_custo: 'Pecuária' };
  const daVenda = !!atual?.venda_id;
  abrirModal({
    titulo: atual ? 'Editar lançamento' : 'Novo lançamento',
    html: `${daVenda ? '<p class="muted small">Lançamento gerado por uma venda: data, tipo e valor são definidos pela venda.</p>' : ''}
      <div class="grade-form">${campos([
        { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', obrigatorio: true, opcoes: opcoes([{ id: 'DESPESA', nome: 'Despesa' }, { id: 'RECEITA', nome: 'Receita' }], { selecionado: v.tipo }), attrs: daVenda ? 'disabled' : '' },
        { nome: 'data', rotulo: 'Data', tipo: 'date', obrigatorio: true, attrs: daVenda ? 'disabled' : '' },
        { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', obrigatorio: true, attrs: daVenda ? 'disabled' : 'min="0"' },
        { nome: 'categoria', rotulo: 'Categoria', obrigatorio: true, lista: 'l-cat' },
        { nome: 'centro_custo', rotulo: 'Centro de custo' },
        { nome: 'pessoa_id', rotulo: 'Pessoa', tipo: 'select', opcoes: opcoes(meta.pessoas, { vazio: '—', selecionado: v.pessoa_id }) },
        { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'date' },
        { nome: 'pago', rotulo: 'Pago / recebido', tipo: 'checkbox' },
        { nome: 'data_pagamento', rotulo: 'Data do pagamento', tipo: 'date' },
        { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea', largo: true }
      ], v)}</div>${datalist('l-cat', [...CATEGORIAS.DESPESA, ...CATEGORIAS.RECEITA])}`,
    aoConfirmar: async (form) => {
      const d = lerForm(form);
      if (atual) await api.put(`/api/lancamentos/${atual.id}`, d);
      else await api.post('/api/lancamentos', d);
      depois();
    }
  });
}
