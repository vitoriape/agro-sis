import { api, esc, fmt, getMeta, opcoes, campos, lerForm, abrirModal, confirmar, tentar, navegar, estado, tagSituacao, SITUACAO_NOME, hojeIso, datalist, cabecalho } from '../lib.js';
import { linhas } from '../charts.js';

export async function render(el, { args }) {
  const [meta, r] = await Promise.all([getMeta(), api.get(`/api/animais/${args[0]}`)]);
  const a = r.animal;
  const ativo = a.status === 'ATIVO';
  const tipoInfo = meta.tipos[a.tipo] ?? {};
  const matriz = a.sexo === 'F' && !tipoInfo.cria;
  const ident = a.numero ? `nº ${a.numero}` : a.bottom;
  const pesos = r.pesagens;
  let gmd = null;
  if (pesos.length >= 2) {
    const p0 = pesos[pesos.length - 2];
    const p1 = pesos[pesos.length - 1];
    const dias = (Date.parse(p1.data) - Date.parse(p0.data)) / 86400000;
    if (dias > 0) gmd = (p1.peso_kg - p0.peso_kg) / dias;
  }
  const tipos = [...new Set(r.linha_do_tempo.map((e) => e.tipo))];

  el.innerHTML = `
    ${cabecalho(`${ident} — ${a.tipo} ${a.raca ?? ''}`,
      `${tagSituacao(a.situacao)} <span class="tag destaque">${esc(a.inventario)}</span> ${ativo ? '<span class="tag bom">Ativo</span>' : `<span class="tag ruim">Baixado: ${esc(a.tipo_saida ?? '')} em ${fmt.data(a.saida)}</span>`}
       ${a.descarte ? '<span class="tag atencao">Descarte</span>' : ''} ${a.recria ? '<span class="tag">Recria</span>' : ''} ${a.receptora ? '<span class="tag">Receptora</span>' : ''} ${a.prova ? `<span class="tag">Prova: ${esc(a.prova)}</span>` : ''}`,
      `${ativo ? `<button class="btn primario" data-acao="manejo">Registrar manejo</button>
        ${matriz ? '<button class="btn" data-acao="nascimento">Registrar parto</button>' : ''}
        <button class="btn" data-acao="ocorrencia">Ocorrência</button>
        <button class="btn" data-acao="editar">Editar</button>
        <button class="btn perigo" data-acao="baixa">Dar baixa</button>`
        : `<button class="btn" data-acao="reativar">Reverter baixa</button><button class="btn" data-acao="editar">Editar</button>`}
       <button class="btn fantasma" data-acao="excluir" title="Excluir cadastro lançado por engano">Excluir</button>`,
      '<a href="#/rebanho">Rebanho</a> ›')}
    <div class="grade g3 mb ficha">
      <section class="cartao"><h2>Identificação</h2><dl>
        ${dd('Número', a.numero)}${dd('Brinco eletrônico', a.bottom)}${dd('Brinco visual', a.brinco_visual)}${dd('Código', a.codigo)}
        ${dd('Nome', a.nome)}${dd('Registro', a.registro)}${dd('Espécie', meta.especies[a.especie])}${dd('Sexo', a.sexo === 'F' ? 'Fêmea' : 'Macho')}
        ${dd('Raça', a.raca)}${dd('Grau de sangue', a.grau_sangue)}${dd('Nascimento', fmt.data(a.nascimento))}${dd('Idade', a.idade)}
      </dl></section>
      <section class="cartao"><h2>Localização e situação</h2><dl>
        ${dd('Fazenda', a.fazenda)}${dd('Pasto', a.piquete)}${dd('Lote', a.lote)}${dd('Proprietário', a.proprietario)}
        ${dd('Situação', `${a.situacao} — ${SITUACAO_NOME[a.situacao] ?? ''}`)}${dd('Categoria', a.categoria)}
        ${dd('Unidade animal', fmt.num(a.ua, 2) + ' UA')}${dd('Estrato SIAPEC', a.estrato_siapec)}
        ${dd('Entrada', `${fmt.data(a.entrada)}${a.tipo_entrada ? ' · ' + a.tipo_entrada : ''}`)}${dd('Origem', a.fornecedor || a.fazenda_origem)}
        ${a.valor_aquisicao ? dd('Valor de aquisição', fmt.brl(a.valor_aquisicao)) : ''}${a.contrato ? dd('Contrato', a.contrato) : ''}
        ${!ativo ? dd('Saída', `${fmt.data(a.saida)} · ${a.tipo_saida ?? ''}${a.causa_saida ? ' — ' + a.causa_saida : ''}`) + dd('Destino', a.destino_saida) + (a.valor_saida ? dd('Valor de saída', fmt.brl(a.valor_saida)) : '') + (a.venda_id ? dd('Venda', `<a href="#/vendas/${a.venda_id}">nº ${a.venda_id}</a>`, true) : '') : ''}
      </dl>${a.observacao ? `<p class="muted small" style="margin-top:12px">${esc(a.observacao)}</p>` : ''}</section>
      <section class="cartao"><h2>Peso</h2>
        <div class="stat" style="padding:0 0 8px"><div class="valor">${a.peso_atual ? fmt.num(a.peso_atual) + ' kg' : '—'}</div>
          <div class="detalhe">${a.peso_atual ? `${fmt.arroba(a.peso_arroba)} · em ${fmt.data(a.data_peso)}` : 'Sem pesagens'}${gmd !== null ? ` · GMD ${fmt.num(gmd, 3)} kg/dia` : ''}</div></div>
        <div id="g-peso"></div></section>
    </div>
    <div class="grade g3">
      <section class="cartao"><h2>Genealogia</h2><dl>
        ${dd('Pai / cobertura', a.pai)}${dd('Mãe', r.mae ? `<a href="#/animal/${r.mae.id}">nº ${esc(r.mae.numero ?? r.mae.id)}</a> (${esc(r.mae.tipo)})` : esc(a.mae ?? '—'), true)}
      </dl>
      ${r.crias.length ? `<h3 style="margin:14px 0 6px">Crias (${r.crias.length})</h3><div class="tabela-wrap"><table><tbody>
        ${r.crias.map((c) => `<tr class="clicavel" data-href="#/animal/${c.id}"><td>nº ${esc(c.numero ?? c.id)}</td><td>${esc(c.tipo)}</td><td>${fmt.data(c.nascimento)}</td><td>${c.status === 'ATIVO' ? '' : '<span class="tag ruim">baixado</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : ''}</section>
      <section class="cartao span2"><header><h2>Linha do tempo</h2>
        <select id="f-tempo" aria-label="Filtrar eventos">${opcoes(tipos, { vazio: 'Todos os eventos' })}</select></header>
        <ul class="tempo" id="tempo"></ul></section>
    </div>`;

  const tempo = el.querySelector('#tempo');
  const desenharTempo = (tipo) => {
    const evs = r.linha_do_tempo.filter((e) => !tipo || e.tipo === tipo);
    tempo.innerHTML = evs.map((e) => `<li><time>${fmt.data(e.data)}</time><span class="tipo">${esc(e.tipo)}</span>
      <span class="desc">${esc(e.descricao)}${e.obs ? ` <span class="muted">— ${esc(e.obs)}</span>` : ''}
      ${e.operacao_id ? ` <a class="small" href="#/manejos/${e.operacao_id}">manejo</a>` : ''}${e.animal_id ? ` <a class="small" href="#/animal/${e.animal_id}">ver cria</a>` : ''}
      ${e.ocorrencia_id && !e.resolvida ? ` <button class="btn pequeno" data-resolver="${e.ocorrencia_id}">Resolver</button>` : ''}</span></li>`).join('') || '<li class="muted">Sem eventos.</li>';
  };
  desenharTempo('');
  el.querySelector('#f-tempo').addEventListener('change', (e) => desenharTempo(e.target.value));
  if (pesos.length > 1) {
    linhas(el.querySelector('#g-peso'), [{ nome: 'Peso', pontos: pesos.map((p) => ({ x: p.data, y: p.peso_kg })) }], { formatoY: (v) => `${fmt.num(v)} kg`, formatoX: fmt.data, titulo: 'Evolução de peso', compacto: true });
    el.querySelector('#g-peso .legenda')?.remove();
  }

  el.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
    const res = e.target.closest('[data-resolver]');
    if (res) resolverOcorrencia(Number(res.dataset.resolver), () => navegar(location.hash));
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (!acao) return;
    const recarregar = () => navegar(location.hash);
    if (acao === 'editar') formAnimal(meta, a, recarregar);
    if (acao === 'manejo') {
      estado.selecao.clear();
      estado.selecao.add(a.id);
      location.hash = '#/manejos/novo';
    }
    if (acao === 'nascimento') formNascimento(a, (cria) => { location.hash = `#/animal/${cria.id}`; });
    if (acao === 'ocorrencia') formOcorrencia(a.id, recarregar);
    if (acao === 'baixa') formBaixa(meta, a, recarregar);
    if (acao === 'reativar' && await confirmar('Reverter a baixa e devolver o animal ao rebanho ativo?', { perigo: false, botao: 'Reverter' })) {
      if (await tentar(() => api.post(`/api/animais/${a.id}/reativar`), 'Animal reativado.')) recarregar();
    }
    if (acao === 'excluir' && await confirmar(`Excluir definitivamente o animal ${ident} e todo o seu histórico? Use apenas para cadastros feitos por engano — para morte, venda etc. use "Dar baixa".`, { botao: 'Excluir' })) {
      if (await tentar(() => api.del(`/api/animais/${a.id}`), 'Animal excluído.')) location.hash = '#/rebanho';
    }
  });
}

function dd(rotulo, valor, html = false) {
  return `<div><dt>${esc(rotulo)}</dt><dd>${valor === null || valor === undefined || valor === '' ? '—' : html ? valor : esc(valor)}</dd></div>`;
}

export function formAnimal(meta, atual, depois) {
  const v = atual ?? { tipo: 'Vaca', entrada: hojeIso(), tipo_entrada: 'Compra', situacao_prenhez: 'VAZIA', situacao_paridez: 'SOLTEIRA' };
  const tipos = Object.entries(meta.tipos).map(([nome, i]) => ({ id: nome, nome: `${nome} (${meta.especies[i.especie]})` }));
  const html = `
    <fieldset><legend>Identificação</legend><div class="grade-form">
      ${campos([
        { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', obrigatorio: true, opcoes: opcoes(tipos, { selecionado: v.tipo }) },
        { nome: 'numero', rotulo: 'Número de manejo' },
        { nome: 'bottom', rotulo: 'Brinco eletrônico' },
        { nome: 'brinco_visual', rotulo: 'Brinco visual' },
        { nome: 'nome', rotulo: 'Nome' },
        { nome: 'registro', rotulo: 'Registro' },
        { nome: 'raca', rotulo: 'Raça', lista: 'l-racas' },
        { nome: 'grau_sangue', rotulo: 'Grau de sangue', lista: 'l-graus' },
        { nome: 'nascimento', rotulo: 'Nascimento', tipo: 'date' },
        { nome: 'pai', rotulo: 'Pai' },
        { nome: 'mae', rotulo: 'Mãe (número)' }
      ], v)}
    </div></fieldset>
    <fieldset><legend>Localização e propriedade</legend><div class="grade-form">
      ${campos([
        { nome: 'proprietario_id', rotulo: 'Proprietário', tipo: 'select', opcoes: opcoes(meta.proprietarios, { vazio: '—', selecionado: v.proprietario_id }) },
        { nome: 'fazenda_id', rotulo: 'Fazenda', tipo: 'select', opcoes: opcoes(meta.fazendas, { vazio: '—', selecionado: v.fazenda_id }) },
        { nome: 'piquete_id', rotulo: 'Pasto', tipo: 'select', opcoes: opcoes(meta.piquetes, { vazio: '—', selecionado: v.piquete_id, rotulo: (p) => `${p.fazenda_codigo} · ${p.nome}` }) },
        { nome: 'lote_id', rotulo: 'Lote', tipo: 'select', opcoes: opcoes(meta.lotes.filter((l) => l.ativo || l.id === v.lote_id), { vazio: '—', selecionado: v.lote_id }) }
      ], v)}
    </div></fieldset>
    ${atual ? '' : `<fieldset><legend>Entrada</legend><div class="grade-form">
      ${campos([
        { nome: 'entrada', rotulo: 'Data de entrada', tipo: 'date', obrigatorio: true },
        { nome: 'tipo_entrada', rotulo: 'Tipo de entrada', tipo: 'select', opcoes: opcoes(['Compra', 'Nascimento', 'Parceria', 'Transferência', 'Aparecimento', 'Doação'], { selecionado: v.tipo_entrada }) },
        { nome: 'fornecedor', rotulo: 'Fornecedor / origem' },
        { nome: 'valor_aquisicao', rotulo: 'Valor (R$)', tipo: 'number' },
        { nome: 'peso_kg', rotulo: 'Peso de entrada (kg)', tipo: 'number' }
      ], v)}</div></fieldset>`}
    <fieldset><legend>Situação</legend><div class="grade-form">
      ${campos([
        { nome: 'situacao_prenhez', rotulo: 'Prenhez (matrizes)', tipo: 'select', opcoes: opcoes(['VAZIA', 'PRENHA', 'INSEMINADA', 'TRANSFERIDA'], { selecionado: v.situacao_prenhez, vazio: '—' }) },
        { nome: 'situacao_paridez', rotulo: 'Paridez (matrizes)', tipo: 'select', opcoes: opcoes(['SOLTEIRA', 'PARIDA'], { selecionado: v.situacao_paridez, vazio: '—' }) },
        { nome: 'prova', rotulo: 'Prova (ex.: ranch sorting)' },
        { nome: 'desmamado', rotulo: 'Desmamado', tipo: 'checkbox' },
        { nome: 'recria', rotulo: 'Recria', tipo: 'checkbox' },
        { nome: 'receptora', rotulo: 'Receptora', tipo: 'checkbox' },
        { nome: 'descarte', rotulo: 'Descarte', tipo: 'checkbox' },
        { nome: 'leiteira', rotulo: 'Leiteira', tipo: 'checkbox' },
        { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', largo: true }
      ], { ...v, desmamado: atual ? v.desmamado : 1 })}
    </div></fieldset>
    ${datalist('l-racas', meta.racas.length ? meta.racas : ['Nelore', 'Angus', 'Senepol', 'Mestiça'])}${datalist('l-graus', ['PO', 'CO', '1/2', '3/4', '5/8'])}`;
  abrirModal({
    titulo: atual ? `Editar animal ${atual.numero ?? ''}` : 'Novo animal', html, largo: true,
    aoConfirmar: async (form) => {
      const dados = lerForm(form);
      if (!dados.numero && !dados.bottom) throw new Error('Informe o número ou o brinco eletrônico.');
      const r = atual ? await api.put(`/api/animais/${atual.id}`, dados) : await api.post('/api/animais', dados);
      depois(r);
    }
  });
}

export function formBaixa(meta, a, depois) {
  abrirModal({
    titulo: `Dar baixa — nº ${a.numero ?? a.id}`, confirmar: 'Dar baixa', perigo: true,
    html: `<p class="muted">Para vendas com nota e pesagem, prefira <a href="#/vendas/nova">registrar uma venda</a>: a baixa e a receita são geradas juntas.</p>
      <div class="grade-form">${campos([
        { nome: 'data', rotulo: 'Data', tipo: 'date', obrigatorio: true },
        { nome: 'tipo_saida', rotulo: 'Tipo', tipo: 'select', obrigatorio: true, opcoes: opcoes(meta.tipos_saida, { selecionado: 'Morte' }) },
        { nome: 'causa_saida', rotulo: 'Causa / motivo', lista: 'l-causas' },
        { nome: 'destino_saida', rotulo: 'Destino' },
        { nome: 'valor_saida', rotulo: 'Valor (R$)', tipo: 'number' }
      ], { data: hojeIso() })}</div>
      ${datalist('l-causas', ['DESCONHECIDA', 'PARTO MAL SUCEDIDO', 'PICADA DE COBRA', 'INTOXICAÇÃO', 'QUEDA', 'ATOLAMENTO', 'DOENÇA', 'AFOGAMENTO', 'RAIO'])}`,
    aoConfirmar: async (form) => {
      await api.post(`/api/animais/${a.id}/baixa`, lerForm(form));
      depois();
    }
  });
}

export function formNascimento(mae, depois) {
  abrirModal({
    titulo: `Registrar parto — mãe nº ${mae.numero ?? mae.id}`, confirmar: 'Registrar',
    html: `<div class="grade-form">${campos([
      { nome: 'data', rotulo: 'Data do parto', tipo: 'date', obrigatorio: true },
      { nome: 'sexo', rotulo: 'Sexo da cria', tipo: 'select', obrigatorio: true, opcoes: opcoes([{ id: 'F', nome: 'Fêmea' }, { id: 'M', nome: 'Macho' }], { vazio: 'Escolha…' }) },
      { nome: 'numero', rotulo: 'Número da cria' },
      { nome: 'bottom', rotulo: 'Brinco eletrônico' },
      { nome: 'peso_kg', rotulo: 'Peso ao nascer (kg)', tipo: 'number' },
      { nome: 'raca', rotulo: 'Raça' },
      { nome: 'pai', rotulo: 'Pai / sêmen / embrião', ajuda: 'Vazio: usa a cobertura registrada na mãe.' },
      { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', largo: true }
    ], { data: hojeIso(), raca: mae.raca })}</div>`,
    aoConfirmar: async (form) => {
      const cria = await api.post('/api/nascimentos', { ...lerForm(form), mae_id: mae.id });
      depois(cria);
    }
  });
}

export function formOcorrencia(animalId, depois) {
  abrirModal({
    titulo: 'Nova ocorrência', confirmar: 'Registrar',
    html: `<div class="grade-form">${campos([
      { nome: 'data', rotulo: 'Data', tipo: 'date', obrigatorio: true },
      { nome: 'categoria', rotulo: 'Tipo', tipo: 'select', opcoes: opcoes([{ id: 'VERIFICAR', nome: 'A verificar (pendência)' }, { id: 'OBSERVACAO', nome: 'Observação' }]) },
      { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea', obrigatorio: true, largo: true }
    ], { data: hojeIso() })}</div>`,
    aoConfirmar: async (form) => {
      await api.post('/api/ocorrencias', { ...lerForm(form), animal_id: animalId });
      depois();
    }
  });
}

export function resolverOcorrencia(id, depois) {
  abrirModal({
    titulo: 'Resolver ocorrência', confirmar: 'Marcar como resolvida',
    html: `<div class="grade-form">${campos([
      { nome: 'data_resolucao', rotulo: 'Data', tipo: 'date', obrigatorio: true },
      { nome: 'resolucao', rotulo: 'Como foi resolvida', tipo: 'textarea', largo: true }
    ], { data_resolucao: hojeIso() })}</div>`,
    aoConfirmar: async (form) => {
      await api.put(`/api/ocorrencias/${id}`, { ...lerForm(form), resolvida: true });
      depois();
    }
  });
}
