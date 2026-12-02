import { api, esc, fmt, getMeta, invalidarMeta, opcoes, campos, lerForm, cabecalho, abrirModal, confirmar, tentar, toast, estado, hojeIso, navegar } from '../lib.js';

const STATUS = { ABERTA: ['Aberta', 'info'], CONCLUIDA: ['Concluída', 'bom'], CANCELADA: ['Cancelada', 'ruim'] };
const tagStatus = (s) => `<span class="tag ${STATUS[s][1]}">${STATUS[s][0]}</span>`;

export async function render(el) {
  const vendas = await api.get('/api/vendas');
  const conc = vendas.filter((v) => v.status === 'CONCLUIDA');
  el.innerHTML = `
    ${cabecalho('Vendas', `${fmt.num(conc.length)} vendas concluídas · ${fmt.brl(conc.reduce((s, v) => s + v.valor_total, 0))} · ${fmt.num(conc.reduce((s, v) => s + v.qtde, 0))} cabeças`,
      '<a class="btn primario" href="#/vendas/nova">Nova venda</a>')}
    <section class="cartao sem-padding"><div class="tabela-wrap"><table>
      <thead><tr><th>Nº</th><th>Data</th><th>Comprador</th><th>Descrição</th><th>NF</th><th class="num">Cabeças</th><th class="num">Peso</th><th class="num">@</th><th class="num">R$/@</th><th class="num">Valor</th><th>Status</th></tr></thead>
      <tbody>${vendas.map((v) => `<tr class="clicavel" data-href="#/vendas/${v.id}"><td>${v.id}</td><td>${fmt.data(v.data)}</td><td>${esc(v.comprador ?? '—')}</td>
        <td>${esc(v.descricao ?? '')}</td><td>${esc(v.nota_fiscal ?? '')}</td><td class="num">${fmt.num(v.qtde)}</td><td class="num">${fmt.num(v.peso_total)} kg</td>
        <td class="num">${fmt.num(v.arrobas, 2)}</td><td class="num">${fmt.num(v.preco_arroba, 2)}</td><td class="num">${fmt.brl(v.valor_total)}</td><td>${tagStatus(v.status)}</td></tr>`).join('') || '<tr><td colspan="11" class="vazio">Nenhuma venda registrada.</td></tr>'}</tbody>
    </table></div></section>`;
  el.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
}

export async function detalhe(el, { args, params }) {
  const meta = await getMeta();
  if (args[0] === 'nova') return editor(el, meta, null, params);
  const r = await api.get(`/api/vendas/${args[0]}`);
  if (r.venda.status === 'ABERTA') return editor(el, meta, r, params);
  return relatorio(el, r);
}

async function editor(el, meta, existente, params) {
  const v = existente?.venda ?? { data: hojeIso(), modalidade: 'VENDA' };
  const kg = meta.parametros.kg_por_arroba;
  // itens: { animal_id, numero, bottom, tipo, categoria, remessa, peso_kg, valor }
  const itens = (existente?.itens ?? []).map((i) => ({ ...i }));
  if (params.selecao && estado.selecao.size) {
    const r = await api.get('/api/animais', { ids: [...estado.selecao].join(','), per: 1000 });
    for (const a of r.rows) if (!itens.some((i) => i.animal_id === a.id)) itens.push({ animal_id: a.id, numero: a.numero, bottom: a.bottom, tipo: a.tipo, categoria: a.categoria, remessa: 1, peso_kg: a.peso_atual });
    estado.selecao.clear();
  }
  const clientes = meta.pessoas.filter((p) => ['CLIENTE', 'CLIENTE/FORNECEDOR', 'PARCEIRO'].includes(p.papel));

  el.innerHTML = `
    ${cabecalho(existente ? `Venda nº ${v.id}` : 'Nova venda', existente ? tagStatus(v.status) : '', '', '<a href="#/vendas">Vendas</a> ›')}
    <form id="venda" novalidate>
      <section class="cartao mb"><h2>Dados da venda</h2><div class="grade-form" style="margin-top:12px">
        ${campos([
          { nome: 'data', rotulo: 'Data', tipo: 'date', obrigatorio: true },
          { nome: 'modalidade', rotulo: 'Modalidade', tipo: 'select', opcoes: opcoes([{ id: 'VENDA', nome: 'Venda' }, { id: 'CONTRATO', nome: 'Contrato / parceria' }, { id: 'DOACAO', nome: 'Doação' }], { selecionado: v.modalidade }) },
          { nome: 'comprador_id', rotulo: 'Comprador', tipo: 'select', opcoes: opcoes(clientes, { vazio: '—', selecionado: v.comprador_id }) },
          { nome: 'fazenda_origem_id', rotulo: 'Fazenda de origem', tipo: 'select', opcoes: opcoes(meta.fazendas, { vazio: '—', selecionado: v.fazenda_origem_id }) },
          { nome: 'fazenda_destino', rotulo: 'Fazenda de destino' },
          { nome: 'descricao', rotulo: 'Descrição (tipo de bovino / lote)' },
          { nome: 'preco_arroba', rotulo: `Preço da arroba (R$/@ de ${kg} kg)`, tipo: 'number' },
          { nome: 'nota_fiscal', rotulo: 'Nota fiscal' },
          { nome: 'gta', rotulo: 'GTA' },
          { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', largo: true }
        ], v)}
        <p class="largo" style="margin:0"><button type="button" class="btn pequeno" data-acao="nova-pessoa">+ Cadastrar comprador</button></p>
      </div></section>
      <section class="cartao mb"><header><h2>Animais e remessas</h2>
        <div class="acoes"><input id="leitura" placeholder="Número ou brinco + Enter" autocomplete="off" aria-label="Adicionar animal por número ou brinco">
          <button type="button" class="btn pequeno" data-acao="colar">Colar lista</button>
          <button type="button" class="btn pequeno" data-acao="item-avulso" title="Item sem cadastro individual (ex.: lote vendido por média)">+ Item sem cadastro</button></div></header>
        <div id="itens"></div></section>
      <div class="erro-form" id="erro" hidden></div>
      <div class="acoes">
        <button class="btn primario" data-acao="concluir" type="button">Concluir venda</button>
        <button class="btn" type="submit">Salvar rascunho</button>
        ${existente ? '<button class="btn" type="button" data-acao="cancelar">Cancelar venda</button><button class="btn perigo" type="button" data-acao="excluir">Excluir</button>' : ''}
      </div>
    </form>`;

  const form = el.querySelector('#venda');
  const itensEl = el.querySelector('#itens');
  const erro = el.querySelector('#erro');
  const mostrarErro = (m) => { erro.textContent = m; erro.hidden = !m; };

  function desenhar() {
    const preco = Number(form.elements.preco_arroba.value) || 0;
    const valor = (i) => (i.valor != null && i.valor !== '' ? Number(i.valor) : i.peso_kg ? (Number(i.peso_kg) / kg) * preco : 0);
    const remessas = [...new Set(itens.map((i) => Number(i.remessa) || 1))].sort((a, b) => a - b);
    const tot = (lista) => ({ n: lista.length, peso: lista.reduce((s, i) => s + (Number(i.peso_kg) || 0), 0), valor: lista.reduce((s, i) => s + valor(i), 0) });
    const geral = tot(itens);
    itensEl.innerHTML = itens.length ? `<div class="tabela-wrap" style="max-height:55vh"><table>
      <thead><tr><th>Número</th><th>Brinco eletrônico</th><th>Tipo</th><th>Remessa</th><th>Peso (kg)</th><th class="num">@</th><th>Valor (R$)</th><th></th></tr></thead>
      <tbody>${itens.map((i, k) => `<tr><td>${i.animal_id ? `<a href="#/animal/${i.animal_id}" target="_blank">${esc(i.numero ?? '—')}</a>` : '<span class="muted">sem cadastro</span>'}</td>
        <td class="small">${esc(i.bottom ?? '')}</td><td>${esc(i.tipo ?? '')}</td>
        <td><input type="number" min="1" step="1" data-k="${k}" data-c="remessa" value="${esc(i.remessa ?? 1)}" style="width:64px"></td>
        <td><input class="peso" type="number" step="any" min="0" data-k="${k}" data-c="peso_kg" value="${esc(i.peso_kg ?? '')}"></td>
        <td class="num">${i.peso_kg ? fmt.num(i.peso_kg / kg, 2) : '—'}</td>
        <td><input type="number" step="any" min="0" data-k="${k}" data-c="valor" value="${esc(i.valor ?? '')}" placeholder="${fmt.num(valor(i), 2)}" style="width:120px"></td>
        <td><button type="button" class="btn fantasma pequeno" data-remover="${k}" aria-label="Remover">✕</button></td></tr>`).join('')}</tbody>
      <tfoot>${remessas.length > 1 ? remessas.map((rm) => {
        const t = tot(itens.filter((i) => (Number(i.remessa) || 1) === rm));
        return `<tr><td colspan="3">${rm}ª remessa · ${t.n} cab.</td><td></td><td>${fmt.num(t.peso)} kg</td><td class="num">${fmt.num(t.peso / kg, 2)}</td><td>${fmt.brl(t.valor)}</td><td></td></tr>`;
      }).join('') : ''}
      <tr><td colspan="3">Total · ${geral.n} cab. · média ${geral.n ? fmt.num(geral.peso / geral.n, 1) : '—'} kg</td><td></td><td>${fmt.num(geral.peso)} kg</td><td class="num">${fmt.num(geral.peso / kg, 2)}</td><td>${fmt.brl(geral.valor)}</td><td></td></tr></tfoot>
      </table></div><p class="muted small">Valor vazio = peso ÷ ${kg} × preço da arroba. Peso padrão = última pesagem; ajuste com o peso da balança de embarque.</p>`
      : '<div class="vazio">Adicione os animais da venda pelo número/brinco, colando uma lista, ou selecione-os na tela Rebanho e clique em “Vender”.</div>';
  }
  const redesenhar = (() => { let t; return () => { clearTimeout(t); t = setTimeout(desenhar, 700); }; })();
  itensEl.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (k === undefined) return;
    itens[k][e.target.dataset.c] = e.target.value === '' ? null : e.target.value;
  });
  itensEl.addEventListener('change', () => desenhar());
  itensEl.addEventListener('click', (e) => {
    const rem = e.target.closest('[data-remover]');
    if (rem) { itens.splice(Number(rem.dataset.remover), 1); desenhar(); }
  });
  form.elements.preco_arroba.addEventListener('input', redesenhar);

  async function adicionar(termos) {
    termos = [...new Set(termos.map((t) => t.trim()).filter(Boolean))];
    if (!termos.length) return;
    const r = await api.get('/api/animais', { q: termos.length === 1 ? termos[0] : termos.join(' '), per: 1000 });
    let achados = r.rows;
    if (termos.length === 1) {
      const exato = achados.filter((a) => a.numero === termos[0] || a.bottom === termos[0]);
      achados = exato.length ? exato : achados.length === 1 ? achados : [];
      if (!achados.length) return toast(`Nenhum animal ativo único para “${termos[0]}”.`, 'erro');
    }
    for (const a of achados) if (!itens.some((i) => i.animal_id === a.id)) itens.push({ animal_id: a.id, numero: a.numero, bottom: a.bottom, tipo: a.tipo, remessa: 1, peso_kg: a.peso_atual });
    const achadosSet = new Set(achados.flatMap((a) => [a.numero, a.bottom, a.codigo]));
    const faltam = termos.filter((t) => !achadosSet.has(t));
    if (faltam.length && termos.length > 1) toast(`Não encontrados: ${faltam.slice(0, 10).join(', ')}`, 'erro');
    desenhar();
  }
  const leitura = el.querySelector('#leitura');
  leitura.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const t = leitura.value;
    leitura.value = '';
    await tentar(() => adicionar([t]));
  });

  const corpo = () => ({ ...lerForm(form), itens: itens.map((i) => ({ animal_id: i.animal_id, remessa: i.remessa, peso_kg: i.peso_kg, valor: i.valor })) });
  const salvar = async () => (existente ? api.put(`/api/vendas/${v.id}`, corpo()) : api.post('/api/vendas', corpo()));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    mostrarErro('');
    try {
      const r = await salvar();
      toast('Venda salva.');
      navegar(`#/vendas/${r.venda.id}`);
    } catch (err) { mostrarErro(err.message); }
  });
  el.addEventListener('click', async (e) => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (!acao) return;
    if (acao === 'concluir') {
      mostrarErro('');
      if (!itens.length) return mostrarErro('Inclua os animais vendidos.');
      const semPeso = itens.filter((i) => !i.peso_kg && !i.valor).length;
      const msg = `Concluir a venda de ${itens.length} item(ns)? Os animais serão baixados e a receita lançada no financeiro.${semPeso ? ` Atenção: ${semPeso} item(ns) sem peso nem valor.` : ''}`;
      if (!(await confirmar(msg, { botao: 'Concluir venda', perigo: false }))) return;
      try {
        const r = await salvar();
        await api.post(`/api/vendas/${r.venda.id}/concluir`);
        toast('Venda concluída.');
        navegar(`#/vendas/${r.venda.id}`);
      } catch (err) { mostrarErro(err.message); }
    }
    if (acao === 'cancelar' && await confirmar('Cancelar esta venda? Os animais continuam ativos.', { botao: 'Cancelar venda' })) {
      if (await tentar(() => api.post(`/api/vendas/${v.id}/cancelar`), 'Venda cancelada.')) navegar(`#/vendas/${v.id}`);
    }
    if (acao === 'excluir' && await confirmar('Excluir esta venda?', { botao: 'Excluir' })) {
      if (await tentar(() => api.del(`/api/vendas/${v.id}`), 'Venda excluída.')) location.hash = '#/vendas';
    }
    if (acao === 'colar') {
      abrirModal({
        titulo: 'Colar lista de animais', confirmar: 'Adicionar',
        html: '<label>Números ou brincos eletrônicos<textarea name="lista" style="min-height:200px"></textarea></label>',
        aoConfirmar: async (f) => adicionar(String(f.elements.lista.value).split(/[\s,;]+/))
      });
    }
    if (acao === 'item-avulso') {
      abrirModal({
        titulo: 'Item sem cadastro individual', confirmar: 'Adicionar',
        html: `<div class="grade-form">${campos([
          { nome: 'qtde', rotulo: 'Quantidade de cabeças', tipo: 'number', obrigatorio: true },
          { nome: 'peso_kg', rotulo: 'Peso por cabeça (kg)', tipo: 'number' },
          { nome: 'remessa', rotulo: 'Remessa', tipo: 'number' }
        ], { qtde: 1, remessa: 1 })}</div>`,
        aoConfirmar: (f) => {
          const d = lerForm(f);
          const n = Math.min(Number(d.qtde) || 1, 2000);
          for (let k = 0; k < n; k++) itens.push({ animal_id: null, remessa: d.remessa || 1, peso_kg: d.peso_kg });
          desenhar();
        }
      });
    }
    if (acao === 'nova-pessoa') {
      abrirModal({
        titulo: 'Novo comprador', confirmar: 'Cadastrar',
        html: `<div class="grade-form">${campos([
          { nome: 'nome', rotulo: 'Nome / razão social', obrigatorio: true },
          { nome: 'tipo_pessoa', rotulo: 'Tipo', tipo: 'select', opcoes: opcoes([{ id: 'PF', nome: 'Pessoa física' }, { id: 'PJ', nome: 'Pessoa jurídica' }]) },
          { nome: 'documento', rotulo: 'CPF / CNPJ' }, { nome: 'inscricao_estadual', rotulo: 'Inscrição estadual' },
          { nome: 'fazenda', rotulo: 'Fazenda' }, { nome: 'cidade', rotulo: 'Cidade' }, { nome: 'uf', rotulo: 'UF' }
        ])}</div>`,
        aoConfirmar: async (f) => {
          const p = await api.post('/api/cadastros/pessoas', { ...lerForm(f), papel: 'CLIENTE' });
          invalidarMeta();
          const m = await getMeta();
          form.elements.comprador_id.innerHTML = opcoes(m.pessoas.filter((x) => ['CLIENTE', 'CLIENTE/FORNECEDOR', 'PARCEIRO'].includes(x.papel)), { vazio: '—', selecionado: p.id });
        }
      });
    }
  });
  desenhar();
}

function relatorio(el, r) {
  const v = r.venda;
  const t = r.totais;
  const linha = (rot, val) => `<tr><th style="width:38%">${esc(rot)}</th><td>${esc(val ?? '—')}</td></tr>`;
  el.innerHTML = `
    ${cabecalho(`Venda nº ${v.id}`, tagStatus(v.status), `
      <button class="btn" onclick="print()">Imprimir relatório</button>
      ${v.status === 'CONCLUIDA' ? '<button class="btn" data-acao="reabrir">Reabrir venda</button>' : ''}`, '<a href="#/vendas">Vendas</a> ›')}
    <div class="cartao relatorio-venda">
      <h2 style="text-align:center;margin-bottom:4px">RELATÓRIO DE ${v.modalidade === 'DOACAO' ? 'DOAÇÃO' : v.modalidade === 'CONTRATO' ? 'ENCERRAMENTO DE CONTRATO' : 'VENDA'} DE BOVINOS</h2>
      <p class="muted" style="text-align:center;margin:0 0 16px">${esc(r.empresa)}</p>
      <div class="grade g2 mb">
        <table>${linha('Fazenda de origem', v.fazenda_origem)}${linha('Data', fmt.data(v.data))}${linha('Descrição', v.descricao)}${linha('Modalidade', v.modalidade)}${linha('Nota fiscal', v.nota_fiscal)}${linha('GTA', v.gta)}</table>
        <table>${linha('Comprador', v.comprador)}${linha('CPF / CNPJ', v.comprador_documento)}${linha('Inscrição estadual', v.comprador_ie)}${linha('Cidade', v.comprador_cidade ? `${v.comprador_cidade}/${v.comprador_uf ?? ''}` : null)}${linha('Fazenda de destino', v.fazenda_destino)}${linha('Preço da arroba', v.preco_arroba != null ? fmt.brl(v.preco_arroba) : null)}</table>
      </div>
      <div class="grade g4 mb">
        <div class="stat cartao"><div class="rotulo">Cabeças</div><div class="valor">${fmt.num(t.qtde)}</div></div>
        <div class="stat cartao"><div class="rotulo">Peso total</div><div class="valor">${fmt.num(t.peso_total)} kg</div><div class="detalhe">média ${fmt.num(t.peso_medio, 1)} kg</div></div>
        <div class="stat cartao"><div class="rotulo">Arrobas</div><div class="valor">${fmt.num(t.arrobas, 2)}</div><div class="detalhe">média ${fmt.num(t.arroba_media, 2)} @/cab.</div></div>
        <div class="stat cartao"><div class="rotulo">Valor total</div><div class="valor">${fmt.brl(t.valor_total)}</div><div class="detalhe">média ${fmt.brl(t.valor_medio)}/cab.</div></div>
      </div>
      ${r.remessas.length ? `<h3>Remessas</h3><div class="tabela-wrap mb"><table><thead><tr><th>Remessa</th><th class="num">Cabeças</th><th class="num">Peso total</th><th class="num">Peso médio</th><th class="num">@</th><th class="num">Valor</th><th class="num">Valor médio</th></tr></thead>
        <tbody>${r.remessas.map((m) => `<tr><td>${m.remessa}ª</td><td class="num">${fmt.num(m.qtde)}</td><td class="num">${fmt.num(m.peso_total)} kg</td><td class="num">${fmt.num(m.peso_medio, 1)} kg</td><td class="num">${fmt.num(m.arrobas, 2)}</td><td class="num">${fmt.brl(m.valor_total)}</td><td class="num">${fmt.brl(m.valor_medio)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${r.estratos.length ? `<h3>Idade (estratos SIAPEC)</h3><div class="tabela-wrap mb"><table><tbody>${r.estratos.map((s) => `<tr><td>${esc(s.estrato)}</td><td class="num">${fmt.num(s.qtde)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${r.itens.length ? `<h3>Pesagem e numeração</h3><div class="tabela-wrap"><table><thead><tr><th>#</th><th>Número</th><th>Brinco eletrônico</th><th>Categoria</th><th>Idade</th><th>Proprietário</th><th>Remessa</th><th class="num">Peso</th><th class="num">@</th><th class="num">Valor</th></tr></thead>
        <tbody>${r.itens.map((i, k) => `<tr><td>${k + 1}</td><td>${i.animal_id ? `<a href="#/animal/${i.animal_id}">${esc(i.numero ?? '—')}</a>` : '—'}</td><td>${esc(i.bottom ?? '')}</td><td>${esc(i.categoria ?? '')}</td><td>${esc(i.idade ?? '')}</td><td>${esc(i.proprietario ?? '')}</td>
          <td>${i.remessa}ª</td><td class="num">${fmt.num(i.peso_kg, 1)}</td><td class="num">${fmt.num(i.arrobas, 2)}</td><td class="num">${fmt.brl(i.valor_calculado)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${v.observacao ? `<p style="margin-top:14px"><strong>Observação:</strong> ${esc(v.observacao)}</p>` : ''}
    </div>`;
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-acao="reabrir"]') && await confirmar('Reabrir a venda? Os animais voltam a ficar ativos e a receita é removida do financeiro.', { botao: 'Reabrir', perigo: false })) {
      if (await tentar(() => api.post(`/api/vendas/${v.id}/reabrir`), 'Venda reaberta.')) navegar(location.hash);
    }
  });
}
