import { api, esc, fmt, getMeta, invalidarMeta, opcoes, campos, lerForm, cabecalho, estado, hojeIso, tentar, toast, abrirModal, datalist, qs, navegar, tagSituacao, debounce } from '../lib.js';

// ---- histórico --------------------------------------------------------------------
export async function render(el, { params }) {
  const page = Number(params.page) || 1;
  const r = await api.get('/api/manejos', { tipo: params.tipo, de: params.de, ate: params.ate, page, per: 50 });
  const paginas = Math.max(1, Math.ceil(r.total / 50));
  el.innerHTML = `
    ${cabecalho('Manejos', '', '<a class="btn primario" href="#/manejos/novo">Novo manejo</a>')}
    <form class="filtros" id="f">
      <label>Ação<select name="tipo">${opcoes(['MOVIMENTAÇÃO', 'PESAGEM', 'SANIDADE', 'DESMAME', 'PROTOCOLO', 'COBERTURA', 'DIAGNÓSTICO', 'DESCARTE', 'CLASSIFICAÇÃO', 'OBSERVAÇÃO'], { vazio: 'Todas', selecionado: params.tipo })}</select></label>
      <label>De<input type="date" name="de" value="${esc(params.de ?? '')}"></label>
      <label>Até<input type="date" name="ate" value="${esc(params.ate ?? '')}"></label>
    </form>
    <div class="cartao sem-padding">${r.rows.length ? `<div class="tabela-wrap"><table>
      <thead><tr><th>Data</th><th>Descrição</th><th>Ações</th><th class="num">Animais</th></tr></thead>
      <tbody>${r.rows.map((m) => `<tr class="clicavel" data-href="#/manejos/${m.id}"><td>${fmt.data(m.data)}</td><td>${esc(m.descricao ?? '—')}</td>
        <td>${m.tipo.split(' + ').map((t) => `<span class="tag">${esc(t)}</span>`).join(' ')}</td><td class="num">${fmt.num(m.qtde)}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="paginacao"><span>${fmt.num(r.total)} manejo(s)</span><span class="acoes">
      <a class="btn pequeno" href="#/manejos${qs({ ...params, page: page - 1 })}" ${page <= 1 ? 'hidden' : ''}>‹ Anterior</a>
      <span>${page} / ${paginas}</span>
      <a class="btn pequeno" href="#/manejos${qs({ ...params, page: page + 1 })}" ${page >= paginas ? 'hidden' : ''}>Próxima ›</a></span></div>`
    : '<div class="vazio">Nenhum manejo registrado ainda. Comece em “Novo manejo”.</div>'}</div>`;
  el.querySelector('#f').addEventListener('change', (e) => navegar('#/manejos' + qs(Object.fromEntries(new FormData(e.currentTarget)))));
  el.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
}

// ---- novo manejo ------------------------------------------------------------------
const ACOES = [
  ['movimentacao', 'Movimentação', 'Trocar de lote e/ou pasto'],
  ['pesagem', 'Pesagem', 'Peso individual de cada animal'],
  ['sanidade', 'Sanidade', 'Vacinas, vermífugos, brincos…'],
  ['desmame', 'Desmame', 'Bezerros(as) desmamados(as)'],
  ['reproducao', 'Reprodução', 'D0, inseminação/TE/monta ou diagnóstico'],
  ['descarte', 'Descarte', 'Decisão de descarte com motivo'],
  ['classificacao', 'Classificação', 'Recria, receptora, prova, tipo…'],
  ['observacao', 'Observação', 'Anotação para todos os animais']
];

export async function novo(el) {
  const meta = await getMeta();
  const produtos = await api.get('/api/sanidade/produtos').catch(() => []);
  const animais = new Map(); // id -> registro do animal
  const valores = { peso: {}, diag: {}, sexagem: {}, refugo: {}, touro: {} };

  if (estado.selecao.size) {
    const ids = [...estado.selecao];
    for (let i = 0; i < ids.length; i += 500) {
      const r = await api.get('/api/animais', { ids: ids.slice(i, i + 500).join(','), per: 1000 });
      r.rows.forEach((a) => animais.set(a.id, a));
    }
  }

  el.innerHTML = `
    ${cabecalho('Novo manejo', '', '', '<a href="#/manejos">Manejos</a> ›')}
    <form id="manejo" novalidate>
      <div class="grade g3 mb">
        <section class="cartao span2">
          <header><h2>1. Animais <span class="muted" id="qtde"></span></h2>
            <div class="acoes"><button type="button" class="btn pequeno" data-acao="colar">Colar lista</button>
            <button type="button" class="btn pequeno fantasma" data-acao="limpar">Limpar lista</button></div></header>
          <div class="filtros">
            <label style="flex:1">Leitura (número ou brinco eletrônico) — Enter para adicionar
              <input id="leitura" autocomplete="off" placeholder="Digite ou leia com o bastão…"></label>
            <label>Adicionar lote<select id="add-lote">${opcoes(meta.lotes, { vazio: 'Escolha um lote…' })}</select></label>
          </div>
          <div id="tabela"></div>
        </section>
        <section class="cartao">
          <h2>3. Registro</h2>
          <div class="grade-form" style="grid-template-columns:1fr;margin-top:12px">
            ${campos([
              { nome: 'data', rotulo: 'Data do manejo', tipo: 'date', obrigatorio: true },
              { nome: 'descricao', rotulo: 'Descrição', ajuda: 'Ex.: D0 IATF II, vacinação de maio, apartação…' }
            ], { data: hojeIso() })}
          </div>
          <div class="erro-form" id="erro" hidden style="margin-top:12px"></div>
          <button class="btn primario" style="width:100%;margin-top:14px" id="salvar">Salvar manejo</button>
          <p class="muted small" id="resumo-acoes"></p>
        </section>
      </div>

      <section class="cartao">
        <h2>2. Ações</h2>
        <div class="acoes-manejo" style="margin-top:12px">${ACOES.map(([k, t, d]) => `<label class="acao-card"><span class="check" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="acao_${k}"> <strong>${t}</strong></span><small>${d}</small></label>`).join('')}</div>

        <fieldset data-bloco="movimentacao" hidden><legend>Movimentação</legend><div class="grade-form">
          ${campos([
            { nome: 'mov_lote_id', rotulo: 'Lote de destino', tipo: 'select', opcoes: opcoes(meta.lotes.filter((l) => l.ativo), { vazio: 'Manter o lote atual' }) },
            { nome: 'mov_piquete_id', rotulo: 'Pasto de destino', tipo: 'select', opcoes: opcoes(meta.piquetes.filter((p) => p.ativo), { vazio: 'Manter o pasto atual', rotulo: (p) => `${p.fazenda_codigo} · ${p.nome}` }) }
          ])}<p class="muted small largo" style="margin:0">Lote ou pasto novo? <a href="#/cadastros/lotes" target="_blank">Cadastre aqui</a> e recarregue esta tela.</p></div></fieldset>

        <fieldset data-bloco="pesagem" hidden><legend>Pesagem</legend><div class="grade-form">
          ${campos([{ nome: 'pes_motivo', rotulo: 'Motivo', tipo: 'select', opcoes: opcoes(meta.motivos_pesagem) }])}
          <p class="muted small largo" style="margin:0">Informe o peso na coluna “Peso” da lista. Animais sem peso são ignorados nesta ação.</p></div></fieldset>

        <fieldset data-bloco="sanidade" hidden><legend>Sanidade</legend>
          <div id="produtos"></div>
          <button type="button" class="btn pequeno" data-acao="add-produto">+ Produto</button>
          ${datalist('l-produtos', [...new Set(produtos.map((p) => p.produto))])}${datalist('l-marcas', [...new Set(produtos.map((p) => p.marca).filter(Boolean))])}
        </fieldset>

        <fieldset data-bloco="desmame" hidden><legend>Desmame</legend>
          <p class="muted small" style="margin:0">Somente bezerros(as). O peso informado na lista vira o peso de desmame. As mães sem outra cria ao pé passam a “solteiras”.</p></fieldset>

        <fieldset data-bloco="reproducao" hidden><legend>Reprodução</legend><div class="grade-form">
          ${campos([
            { nome: 'rep_acao', rotulo: 'Etapa', tipo: 'select', opcoes: opcoes([{ id: 'PROTOCOLO', nome: 'D0 — início de protocolo' }, { id: 'COBERTURA', nome: 'Inseminação / TE / monta' }, { id: 'DIAGNÓSTICO', nome: 'Diagnóstico de gestação' }]) },
            { nome: 'rep_protocolo_id', rotulo: 'Protocolo', tipo: 'select', opcoes: opcoes(meta.protocolos, { vazio: '—', rotulo: (p) => `${p.codigo}${p.estacao ? ' (' + p.estacao + ')' : ''}` }) },
            { nome: 'rep_tipo_cobertura', rotulo: 'Tipo de cobertura', tipo: 'select', opcoes: opcoes([{ id: 'IA', nome: 'Inseminação (IA/IATF)' }, { id: 'TE', nome: 'Transferência de embrião' }, { id: 'MONTA', nome: 'Monta natural' }]) },
            { nome: 'rep_touro', rotulo: 'Touro / sêmen / embrião (padrão)' },
            { nome: 'rep_raca_cobertura', rotulo: 'Raça da cobertura', lista: 'l-racas' },
            { nome: 'rep_diag_padrao', rotulo: 'Diagnóstico padrão', tipo: 'select', opcoes: opcoes(['PRENHA', 'VAZIA', 'ABORTOU', 'REFUGO'], { vazio: 'Preencher um a um' }) }
          ])}
          <p class="largo" style="margin:0"><button type="button" class="btn pequeno" data-acao="novo-protocolo">+ Novo protocolo</button>
          <span class="muted small">Refugos (animais não protocolados/transferidos) e diagnósticos individuais vão nas colunas da lista.</span></p>
        </div>${datalist('l-racas', meta.racas)}${datalist('l-refugos', meta.motivos_refugo)}</fieldset>

        <fieldset data-bloco="descarte" hidden><legend>Descarte</legend><div class="grade-form">
          ${campos([
            { nome: 'des_motivo', rotulo: 'Motivo', lista: 'l-motivos-descarte' },
            { nome: 'des_tipo', rotulo: 'Destino', tipo: 'select', opcoes: opcoes(['VENDA', 'ABATE', 'PÓS DESMAMA']) },
            { nome: 'des_previsao', rotulo: 'Previsão de saída', tipo: 'date' }
          ])}${datalist('l-motivos-descarte', meta.motivos_descarte)}</div></fieldset>

        <fieldset data-bloco="classificacao" hidden><legend>Classificação</legend><div class="grade-form">
          ${['recria', 'receptora', 'descarte', 'leiteira'].map((k) => `<label>${k[0].toUpperCase() + k.slice(1)}<select name="cla_${k}"><option value="">Manter</option><option value="1">Sim</option><option value="0">Não</option></select></label>`).join('')}
          ${campos([
            { nome: 'cla_prova', rotulo: 'Prova (vazio = manter)' },
            { nome: 'cla_tipo', rotulo: 'Mudar tipo para', tipo: 'select', opcoes: opcoes(Object.keys(meta.tipos), { vazio: 'Manter' }) },
            { nome: 'cla_proprietario_id', rotulo: 'Proprietário', tipo: 'select', opcoes: opcoes(meta.proprietarios, { vazio: 'Manter' }) }
          ])}</div></fieldset>

        <fieldset data-bloco="observacao" hidden><legend>Observação</legend>
          ${campos([{ nome: 'obs_texto', rotulo: 'Texto registrado para cada animal', tipo: 'textarea', largo: true }])}</fieldset>
      </section>
    </form>`;

  const form = el.querySelector('#manejo');
  const tabela = el.querySelector('#tabela');
  const acaoMarcada = (k) => form.elements[`acao_${k}`].checked;

  // ---- produtos de sanidade ----
  const produtosEl = el.querySelector('#produtos');
  const addProduto = () => {
    const div = document.createElement('div');
    div.className = 'grade-form produto';
    div.style.marginBottom = '10px';
    div.innerHTML = `
      <label>Categoria<select data-p="categoria">${opcoes(meta.categorias_sanidade)}</select></label>
      <label><span class="obrig">Produto</span><input data-p="produto" list="l-produtos" placeholder="Raiva, Brucelose, Ivermectina…"></label>
      <label>Marca<input data-p="marca" list="l-marcas"></label>
      <label>Partida / lote<input data-p="lote_produto"></label>
      <label>Dose<input data-p="dose"></label>`;
    produtosEl.append(div);
  };
  addProduto();

  // ---- tabela de animais ----
  function colunasExtras() {
    const cols = [];
    if (acaoMarcada('pesagem') || acaoMarcada('desmame')) cols.push('peso');
    if (acaoMarcada('reproducao')) {
      const etapa = form.elements.rep_acao.value;
      if (etapa === 'DIAGNÓSTICO') cols.push('diag', 'sexagem');
      else cols.push('refugo');
      if (etapa === 'COBERTURA') cols.push('touro');
    }
    return cols;
  }
  const ROT = { peso: 'Peso (kg)', diag: 'Diagnóstico', sexagem: 'Sexagem', refugo: 'Refugo (motivo)', touro: 'Touro/embrião' };
  function campoExtra(c, a) {
    const v = valores[c][a.id] ?? '';
    if (c === 'peso') {
      const suspeito = v && a.peso_atual && Math.abs(Number(v) - a.peso_atual) / a.peso_atual > 0.3;
      return `<input class="peso${suspeito ? ' suspeito' : ''}" type="number" step="any" min="0" data-c="peso" data-id="${a.id}" value="${esc(v)}" aria-label="Peso do animal ${esc(a.numero)}"${suspeito ? ` title="Diferença de mais de 30% em relação ao último peso (${a.peso_atual} kg). Confira."` : ''}>`;
    }
    if (c === 'diag') return `<select data-c="diag" data-id="${a.id}">${opcoes(['PRENHA', 'VAZIA', 'ABORTOU', 'REFUGO'], { vazio: '—', selecionado: v })}</select>`;
    if (c === 'sexagem') return `<select data-c="sexagem" data-id="${a.id}">${opcoes([{ id: 'FEMEA', nome: 'Fêmea' }, { id: 'MACHO', nome: 'Macho' }], { vazio: '—', selecionado: v })}</select>`;
    return `<input data-c="${c}" data-id="${a.id}" value="${esc(v)}" ${c === 'refugo' ? 'list="l-refugos"' : ''} style="width:150px">`;
  }
  function desenhar() {
    const extras = colunasExtras();
    const lista = [...animais.values()];
    el.querySelector('#qtde').textContent = lista.length ? `(${lista.length})` : '';
    const pesos = lista.map((a) => Number(valores.peso[a.id])).filter((n) => n > 0);
    const media = pesos.length ? pesos.reduce((s, n) => s + n, 0) / pesos.length : null;
    tabela.innerHTML = lista.length ? `<div class="tabela-wrap" style="max-height:55vh"><table>
      <thead><tr><th>Número</th><th>Brinco eletrônico</th><th>Tipo</th><th>Situação</th><th>Lote</th><th class="num">Último peso</th>
        ${extras.map((c) => `<th>${ROT[c]}</th>`).join('')}<th></th></tr></thead>
      <tbody>${lista.map((a) => `<tr><td><a href="#/animal/${a.id}" target="_blank">${esc(a.numero ?? '—')}</a></td><td class="small">${esc(a.bottom ?? '')}</td>
        <td>${esc(a.tipo)}</td><td>${tagSituacao(a.situacao)}</td><td class="small">${esc(a.lote ?? '—')}</td>
        <td class="num">${a.peso_atual ? fmt.num(a.peso_atual) : '—'}</td>
        ${extras.map((c) => `<td>${campoExtra(c, a)}</td>`).join('')}
        <td><button type="button" class="btn fantasma pequeno" data-remover="${a.id}" aria-label="Remover">✕</button></td></tr>`).join('')}</tbody>
      ${extras.includes('peso') ? `<tfoot><tr><td colspan="6">Pesados: ${pesos.length} de ${lista.length}</td><td colspan="${extras.length + 1}">média ${media ? fmt.num(media, 1) + ' kg · ' + fmt.arroba(media / meta.parametros.kg_por_arroba) : '—'}</td></tr></tfoot>` : ''}
      </table></div>` : '<div class="vazio">Nenhum animal na lista. Leia os brincos, cole uma lista de números ou adicione um lote inteiro. Você também pode selecionar animais na tela Rebanho.</div>';
    atualizarResumo();
  }
  function atualizarResumo() {
    const marcadas = ACOES.filter(([k]) => acaoMarcada(k)).map(([, t]) => t);
    el.querySelector('#resumo-acoes').textContent = `${animais.size} animal(is) · ${marcadas.length ? marcadas.join(', ') : 'nenhuma ação marcada'}`;
  }

  tabela.addEventListener('input', (e) => {
    const c = e.target.dataset.c;
    if (!c) return;
    valores[c][e.target.dataset.id] = e.target.value;
    if (c === 'peso') atualizarRodape();
  });
  tabela.addEventListener('change', (e) => {
    const c = e.target.dataset.c;
    if (c) valores[c][e.target.dataset.id] = e.target.value;
  });
  const atualizarRodape = debounce(() => {
    const foco = document.activeElement?.dataset;
    const id = foco?.id;
    desenhar();
    if (id) tabela.querySelector(`[data-c="peso"][data-id="${id}"]`)?.focus();
  }, 900);
  // Enter no peso pula para o próximo animal (agiliza a balança)
  tabela.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset.c) return;
    e.preventDefault();
    const todos = [...tabela.querySelectorAll(`[data-c="${e.target.dataset.c}"]`)];
    todos[todos.indexOf(e.target) + 1]?.focus();
  });
  tabela.addEventListener('click', (e) => {
    const rem = e.target.closest('[data-remover]');
    if (rem) {
      animais.delete(Number(rem.dataset.remover));
      desenhar();
    }
  });

  async function adicionarPorTermos(termos) {
    const unicos = [...new Set(termos.map((t) => t.trim()).filter(Boolean))];
    if (!unicos.length) return;
    let achados = [];
    if (unicos.length === 1) {
      const r = await api.get('/api/animais', { q: unicos[0], per: 20 });
      const exato = r.rows.filter((a) => a.numero === unicos[0] || a.bottom === unicos[0] || a.brinco_visual === unicos[0] || a.codigo === unicos[0]);
      achados = exato.length ? exato : r.total === 1 ? r.rows : [];
      if (!achados.length && r.total > 1) {
        toast(`“${unicos[0]}” corresponde a ${r.total} animais; digite o número completo.`, 'erro');
        return;
      }
    } else {
      for (let i = 0; i < unicos.length; i += 300) {
        const r = await api.get('/api/animais', { q: unicos.slice(i, i + 300).join(' '), per: 1000 });
        achados.push(...r.rows);
      }
    }
    const encontrados = new Set(achados.flatMap((a) => [a.numero, a.bottom, a.codigo]));
    const faltando = unicos.filter((t) => !encontrados.has(t));
    let novos = 0;
    for (const a of achados) if (!animais.has(a.id)) { animais.set(a.id, a); novos += 1; }
    desenhar();
    if (faltando.length) toast(`Não encontrado(s) entre os ativos: ${faltando.slice(0, 10).join(', ')}${faltando.length > 10 ? '…' : ''}`, 'erro');
    else if (unicos.length > 1) toast(`${novos} animal(is) adicionado(s).`);
  }

  const leitura = el.querySelector('#leitura');
  leitura.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = leitura.value;
    leitura.value = '';
    await tentar(() => adicionarPorTermos([v]));
    leitura.focus();
  });
  el.querySelector('#add-lote').addEventListener('change', async (e) => {
    if (!e.target.value) return;
    const r = await tentar(() => api.get('/api/animais', { lote_id: e.target.value, per: 1000 }));
    r?.rows.forEach((a) => animais.set(a.id, a));
    toast(`${r?.rows.length ?? 0} animal(is) do lote adicionados.`);
    e.target.value = '';
    desenhar();
  });

  el.addEventListener('click', (e) => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'add-produto') addProduto();
    if (acao === 'limpar') { animais.clear(); desenhar(); }
    if (acao === 'colar') {
      abrirModal({
        titulo: 'Colar lista de animais', confirmar: 'Adicionar',
        html: '<label>Números ou brincos eletrônicos, separados por linha, espaço, vírgula ou ponto e vírgula<textarea name="lista" rows="10" style="min-height:200px"></textarea></label>',
        aoConfirmar: async (f) => adicionarPorTermos(String(f.elements.lista.value).split(/[\s,;]+/))
      });
    }
    if (acao === 'novo-protocolo') novoProtocolo(meta, async (p) => {
      invalidarMeta();
      const m = await getMeta();
      form.elements.rep_protocolo_id.innerHTML = opcoes(m.protocolos, { vazio: '—', selecionado: p.id, rotulo: (x) => `${x.codigo}${x.estacao ? ' (' + x.estacao + ')' : ''}` });
    });
  });

  form.addEventListener('change', (e) => {
    const n = e.target.name ?? '';
    if (n.startsWith('acao_')) {
      el.querySelector(`[data-bloco="${n.slice(5)}"]`).hidden = !e.target.checked;
      desenhar();
    }
    if (n === 'rep_acao') desenhar();
    if (n === 'rep_diag_padrao' && e.target.value) {
      for (const id of animais.keys()) valores.diag[id] = e.target.value;
      desenhar();
    }
  });
  const ajustarReproducao = () => {
    const etapa = form.elements.rep_acao.value;
    form.elements.rep_tipo_cobertura.closest('label').hidden = etapa !== 'COBERTURA';
    form.elements.rep_touro.closest('label').hidden = etapa !== 'COBERTURA';
    form.elements.rep_raca_cobertura.closest('label').hidden = etapa !== 'COBERTURA';
    form.elements.rep_diag_padrao.closest('label').hidden = etapa !== 'DIAGNÓSTICO';
  };
  form.elements.rep_acao.addEventListener('change', ajustarReproducao);
  ajustarReproducao();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = el.querySelector('#erro');
    const mostrarErro = (msg) => { erro.textContent = msg; erro.hidden = !msg; };
    mostrarErro('');
    const d = lerForm(form);
    const ids = [...animais.keys()];
    const so = (mapa) => Object.fromEntries(Object.entries(mapa).filter(([id, v]) => animais.has(Number(id)) && v !== '' && v != null));
    const corpo = { data: d.data, descricao: d.descricao, animais: ids };
    if (acaoMarcada('movimentacao')) {
      if (!d.mov_lote_id && !d.mov_piquete_id) return mostrarErro('Movimentação: escolha o lote ou o pasto de destino.');
      corpo.movimentacao = { lote_id: d.mov_lote_id, piquete_id: d.mov_piquete_id };
    }
    if (acaoMarcada('desmame')) corpo.desmame = { pesos: so(valores.peso) };
    else if (acaoMarcada('pesagem')) corpo.pesagem = { motivo: d.pes_motivo, pesos: so(valores.peso) };
    if (acaoMarcada('sanidade')) {
      corpo.sanidade = [...produtosEl.querySelectorAll('.produto')].map((div) => Object.fromEntries([...div.querySelectorAll('[data-p]')].map((i) => [i.dataset.p, i.value.trim() || null]))).filter((p) => p.produto);
      if (!corpo.sanidade.length) return mostrarErro('Sanidade: informe ao menos um produto.');
    }
    if (acaoMarcada('reproducao')) {
      corpo.reproducao = {
        acao: d.rep_acao, protocolo_id: d.rep_protocolo_id, tipo_cobertura: d.rep_tipo_cobertura, touro: d.rep_touro,
        raca_cobertura: d.rep_raca_cobertura, refugos: so(valores.refugo), touros: so(valores.touro), diagnosticos: so(valores.diag), sexagens: so(valores.sexagem)
      };
      if (d.rep_acao === 'DIAGNÓSTICO') {
        const faltam = ids.filter((id) => !valores.diag[id]);
        if (faltam.length) return mostrarErro(`Diagnóstico: faltam ${faltam.length} animal(is) sem resultado. Use “Diagnóstico padrão” ou remova-os da lista.`);
      }
    }
    if (acaoMarcada('descarte')) {
      if (!d.des_motivo) return mostrarErro('Descarte: informe o motivo.');
      corpo.descarte = { motivo: d.des_motivo, tipo: d.des_tipo, previsao: d.des_previsao };
    }
    if (acaoMarcada('classificacao')) {
      const c = {};
      for (const k of ['recria', 'receptora', 'descarte', 'leiteira']) if (d[`cla_${k}`] !== null) c[k] = d[`cla_${k}`] === '1';
      if (d.cla_prova) c.prova = d.cla_prova;
      if (d.cla_tipo) c.tipo = d.cla_tipo;
      if (d.cla_proprietario_id) c.proprietario_id = d.cla_proprietario_id;
      if (!Object.keys(c).length) return mostrarErro('Classificação: altere ao menos um campo.');
      corpo.classificacao = c;
    }
    if (acaoMarcada('observacao')) {
      if (!d.obs_texto) return mostrarErro('Observação: escreva o texto.');
      corpo.observacao = d.obs_texto;
    }
    if (!ids.length) return mostrarErro('Adicione ao menos um animal à lista.');
    const botao = el.querySelector('#salvar');
    botao.disabled = true;
    try {
      const r = await api.post('/api/manejos', corpo);
      estado.selecao.clear();
      toast('Manejo registrado.');
      location.hash = `#/manejos/${r.operacao.id}`;
    } catch (err) {
      mostrarErro(err.message);
    } finally {
      botao.disabled = false;
    }
  });
  desenhar();
  leitura.focus();
}

export function novoProtocolo(meta, depois) {
  abrirModal({
    titulo: 'Novo protocolo', confirmar: 'Criar',
    html: `<div class="grade-form">${campos([
      { nome: 'codigo', rotulo: 'Código', obrigatorio: true, ajuda: 'Ex.: IATF III 26, TE II, MN 26-27' },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: opcoes(['IATF', 'TE', 'MN', 'TOQUE', 'OUTRO']) },
      { nome: 'estacao_id', rotulo: 'Estação de monta', tipo: 'select', opcoes: opcoes(meta.estacoes, { valor: 'id', rotulo: 'codigo', vazio: '—', selecionado: meta.estacoes[0]?.id }) },
      { nome: 'data_d0', rotulo: 'D0', tipo: 'date' },
      { nome: 'data_d8', rotulo: 'D8 (retirada)', tipo: 'date' },
      { nome: 'data_iatf', rotulo: 'IATF / TE', tipo: 'date' }
    ], { data_d0: hojeIso() })}</div>`,
    aoAbrir: (m) => {
      const d0 = m.form.elements.data_d0;
      const preencher = () => {
        if (!d0.value) return;
        const mais = (n) => new Date(Date.parse(d0.value + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
        if (!m.form.elements.data_d8.value) m.form.elements.data_d8.value = mais(8);
        if (!m.form.elements.data_iatf.value) m.form.elements.data_iatf.value = mais(10);
      };
      d0.addEventListener('change', preencher);
      preencher();
    },
    aoConfirmar: async (form) => depois(await api.post('/api/cadastros/protocolos', lerForm(form)))
  });
}

// ---- resumo de um manejo ------------------------------------------------------------
export async function detalhe(el, { args }) {
  const r = await api.get(`/api/manejos/${args[0]}`);
  const op = r.operacao;
  const proprietarios = [...new Set(r.por_categoria.flatMap((c) => Object.keys(c.por_proprietario)))];
  el.innerHTML = `
    ${cabecalho(op.descricao || 'Manejo', `${fmt.data(op.data)} · ${fmt.num(op.qtde)} animais · ${esc(op.tipo)}`, '<button class="btn" onclick="print()">Imprimir</button>', '<a href="#/manejos">Manejos</a> ›')}
    <div class="grade g2 mb">
      <section class="cartao"><h2>Categoria × proprietário</h2><div class="tabela-wrap"><table>
        <thead><tr><th>Categoria</th>${proprietarios.map((p) => `<th class="num">${esc(p)}</th>`).join('')}<th class="num">Total</th><th class="num">Peso médio</th><th class="num">@ média</th></tr></thead>
        <tbody>${r.por_categoria.map((c) => `<tr><td>${esc(c.categoria)}</td>${proprietarios.map((p) => `<td class="num">${fmt.num(c.por_proprietario[p] ?? 0)}</td>`).join('')}
          <td class="num"><strong>${fmt.num(c.qtde)}</strong></td><td class="num">${c.peso_medio ? fmt.num(c.peso_medio, 1) + ' kg' : '—'}</td><td class="num">${fmt.num(c.arroba_media, 2)}</td></tr>`).join('')}</tbody>
      </table></div></section>
      <section class="cartao">
        ${r.sanidade.length ? `<h2>Sanidade</h2><div class="tabela-wrap mb"><table><thead><tr><th>Categoria</th><th>Produto</th><th>Marca</th><th class="num">Aplicações</th></tr></thead>
          <tbody>${r.sanidade.map((s) => `<tr><td>${esc(s.categoria)}</td><td>${esc(s.produto)}</td><td>${esc(s.marca ?? '—')}</td><td class="num">${fmt.num(s.qtde)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${r.reproducao.length ? `<h2>Reprodução</h2><div class="tabela-wrap mb"><table><thead><tr><th>Protocolo</th><th>Resultado</th><th class="num">Animais</th></tr></thead>
          <tbody>${r.reproducao.map((s) => `<tr><td>${esc(s.protocolo ?? '—')}</td><td>${esc(s.status)}</td><td class="num">${fmt.num(s.qtde)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${r.refugos.length ? `<h2>Refugos por motivo</h2><div class="tabela-wrap mb"><table><tbody>${r.refugos.map((s) => `<tr><td>${esc(s.motivo ?? 'Não informado')}</td><td class="num">${fmt.num(s.qtde)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${r.destinos.length ? `<h2>Destinos</h2><div class="tabela-wrap"><table><tbody>${r.destinos.map((s) => `<tr><td>${esc(s.lote ?? '—')}</td><td>${esc(s.piquete ?? '—')}</td><td class="num">${fmt.num(s.qtde)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${!r.sanidade.length && !r.reproducao.length && !r.destinos.length ? '<p class="muted">Sem detalhes adicionais.</p>' : ''}
      </section>
    </div>
    <section class="cartao sem-padding"><header><h2>Animais (${r.animais.length})</h2></header>
      <div class="tabela-wrap" style="margin-top:12px"><table><thead><tr><th>Número</th><th>Brinco eletrônico</th><th>Tipo</th><th>Categoria</th><th>Proprietário</th><th>Lote atual</th><th class="num">Peso no manejo</th></tr></thead>
      <tbody>${r.animais.map((a) => `<tr class="clicavel" data-href="#/animal/${a.id}"><td>${esc(a.numero ?? '—')}</td><td>${esc(a.bottom ?? '')}</td><td>${esc(a.tipo)}</td>
        <td>${esc(a.categoria)}</td><td>${esc(a.proprietario ?? '—')}</td><td>${esc(a.lote ?? '—')}</td><td class="num">${a.peso ? fmt.num(a.peso) + ' kg' : '—'}</td></tr>`).join('')}</tbody></table></div>
    </section>`;
  el.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
}
