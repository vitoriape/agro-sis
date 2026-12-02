import { api, esc, fmt, getMeta, invalidarMeta, opcoes, campos, lerForm, cabecalho, abrirModal, navegar, tentar, confirmar } from '../lib.js';
import { barraSegmentada, CORES } from '../charts.js';
import { novoProtocolo } from './manejos.js';

const TIPO_NOME = { IATF: 'IATF', TE: 'Transferência de embrião', MN: 'Monta natural', TOQUE: 'Toque', OUTRO: 'Outro' };

export async function render(el) {
  const [meta, estacoes] = await Promise.all([getMeta(true), api.get('/api/reproducao/estacoes')]);
  el.innerHTML = `
    ${cabecalho('Reprodução', '', `
      <a class="btn" href="#/reproducao/prenhas">Prenhas e partos previstos</a>
      <button class="btn" data-acao="protocolo">Novo protocolo</button>
      <button class="btn primario" data-acao="estacao">Nova estação</button>`)}
    <div class="grade g3 mb">${estacoes.map((e) => `
      <a class="cartao" href="#/reproducao/estacao/${e.id}" style="text-decoration:none;color:inherit">
        <header><h2>Estação ${esc(e.codigo)}</h2><span class="muted small">${fmt.data(e.inicio)} – ${fmt.data(e.fim)}</span></header>
        <div class="stat" style="padding:0"><div class="rotulo">Taxa de prenhez</div><div class="valor">${fmt.pct(e.taxa_prenhez)}</div>
          <div class="detalhe">${fmt.num(e.prenhas)} prenhas · ${fmt.num(e.diagnosticadas)} diagnosticadas · ${fmt.num(e.total)} ciclos · ${fmt.num(e.protocolos)} protocolos</div></div>
        <div style="margin-top:12px">${barraSegmentada([
          { rotulo: 'Prenhas', valor: e.prenhas, cor: CORES.s1 },
          { rotulo: 'Aguardando', valor: e.pendentes, cor: CORES.s2 },
          { rotulo: 'Vazias', valor: e.vazias, cor: CORES.neutro }
        ])}</div>
      </a>`).join('') || '<div class="cartao vazio">Cadastre a primeira estação de monta.</div>'}</div>
    <section class="cartao sem-padding"><header><h2>Protocolos</h2></header>
      <div class="tabela-wrap" style="margin-top:12px"><table><thead><tr><th>Código</th><th>Tipo</th><th>Estação</th><th>D0</th><th>D8</th><th>IATF/TE</th><th></th></tr></thead>
      <tbody>${meta.protocolos.map((p) => `<tr class="clicavel" data-href="#/reproducao/protocolo/${p.id}"><td><strong>${esc(p.codigo)}</strong></td><td>${esc(TIPO_NOME[p.tipo])}</td>
        <td>${esc(p.estacao ?? '—')}</td><td>${fmt.data(p.data_d0)}</td><td>${fmt.data(p.data_d8)}</td><td>${fmt.data(p.data_iatf)}</td>
        <td><button class="btn pequeno fantasma" data-editar-protocolo="${p.id}">Editar</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhum protocolo.</td></tr>'}</tbody></table></div>
    </section>`;

  el.addEventListener('click', (e) => {
    const ed = e.target.closest('[data-editar-protocolo]');
    if (ed) {
      e.stopPropagation();
      return editarProtocolo(meta, meta.protocolos.find((p) => p.id === Number(ed.dataset.editarProtocolo)));
    }
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'estacao') formEstacao();
    if (acao === 'protocolo') novoProtocolo(meta, () => { invalidarMeta(); navegar(location.hash); });
  });
}

function formEstacao(atual) {
  const ano = new Date().getFullYear();
  abrirModal({
    titulo: atual ? `Estação ${atual.codigo}` : 'Nova estação de monta', confirmar: 'Salvar',
    html: `<div class="grade-form">${campos([
      { nome: 'codigo', rotulo: 'Código', obrigatorio: true, ajuda: 'Ex.: 26-27' },
      { nome: 'inicio', rotulo: 'Início', tipo: 'date' },
      { nome: 'fim', rotulo: 'Fim', tipo: 'date' }
    ], atual ?? { codigo: `${String(ano).slice(2)}-${String(ano + 1).slice(2)}`, inicio: `${ano}-10-01`, fim: `${ano + 1}-03-31` })}</div>`,
    aoConfirmar: async (form) => {
      if (atual) await api.put(`/api/cadastros/estacoes/${atual.id}`, lerForm(form));
      else await api.post('/api/cadastros/estacoes', lerForm(form));
      invalidarMeta();
      navegar(location.hash);
    }
  });
}

function editarProtocolo(meta, p) {
  abrirModal({
    titulo: `Protocolo ${p.codigo}`, confirmar: 'Salvar',
    extras: '<button type="button" class="btn perigo" data-excluir>Excluir</button>',
    html: `<div class="grade-form">${campos([
      { nome: 'codigo', rotulo: 'Código', obrigatorio: true },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: opcoes(['IATF', 'TE', 'MN', 'TOQUE', 'OUTRO'], { selecionado: p.tipo }) },
      { nome: 'estacao_id', rotulo: 'Estação', tipo: 'select', opcoes: opcoes(meta.estacoes, { rotulo: 'codigo', vazio: '—', selecionado: p.estacao_id }) },
      { nome: 'data_d0', rotulo: 'D0', tipo: 'date' }, { nome: 'data_d8', rotulo: 'D8', tipo: 'date' }, { nome: 'data_iatf', rotulo: 'IATF / TE', tipo: 'date' },
      { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', largo: true }
    ], p)}</div>`,
    aoAbrir: (m) => m.el.querySelector('[data-excluir]').addEventListener('click', async () => {
      if (!(await confirmar(`Excluir o protocolo ${p.codigo}?`, { botao: 'Excluir' }))) return;
      if (await tentar(() => api.del(`/api/cadastros/protocolos/${p.id}`), 'Protocolo excluído.')) { m.fechar(); invalidarMeta(); navegar(location.hash); }
    }),
    aoConfirmar: async (form) => {
      await api.put(`/api/cadastros/protocolos/${p.id}`, lerForm(form));
      invalidarMeta();
      navegar(location.hash);
    }
  });
}

function linhaContagem(c) {
  return `<td class="num">${fmt.num(c.total)}</td><td class="num">${fmt.num(c.refugos)}</td><td class="num">${fmt.num(c.servidas)}</td>
    <td class="num">${fmt.num(c.diagnosticadas)}</td><td class="num">${fmt.num(c.prenhas)}</td><td class="num">${fmt.num(c.vazias)}</td>
    <td class="num">${fmt.num(c.abortos)}</td><td class="num">${fmt.num(c.paridas)}</td><td class="num"><strong>${fmt.pct(c.taxa_prenhez)}</strong></td>`;
}
const CAB = '<th class="num">Ciclos</th><th class="num">Refugos</th><th class="num">Servidas</th><th class="num">Diagnosticadas</th><th class="num">Prenhas</th><th class="num">Vazias</th><th class="num">Abortos</th><th class="num">Paridas</th><th class="num">Prenhez</th>';

export async function estacao(el, { args }) {
  const r = await api.get(`/api/reproducao/estacoes/${args[0]}`);
  const g = r.geral;
  el.innerHTML = `
    ${cabecalho(`Estação ${r.estacao.codigo}`, `${fmt.data(r.estacao.inicio)} a ${fmt.data(r.estacao.fim)}`, '<button class="btn" data-acao="editar">Editar estação</button><button class="btn" onclick="print()">Imprimir</button>', '<a href="#/reproducao">Reprodução</a> ›')}
    <div class="grade g4 mb">
      <div class="cartao stat"><div class="rotulo">Taxa de prenhez</div><div class="valor">${fmt.pct(g.taxa_prenhez)}</div><div class="detalhe">${fmt.num(g.prenhas)} de ${fmt.num(g.diagnosticadas)} diagnosticadas</div></div>
      <div class="cartao stat"><div class="rotulo">Taxa de serviço</div><div class="valor">${fmt.pct(g.taxa_servico)}</div><div class="detalhe">${fmt.num(g.servidas)} servidas de ${fmt.num(g.total - g.refugos)} aptas</div></div>
      <div class="cartao stat"><div class="rotulo">Refugos</div><div class="valor">${fmt.num(g.refugos)}</div><div class="detalhe">não protocoladas / não transferidas</div></div>
      <div class="cartao stat"><div class="rotulo">Partos registrados</div><div class="valor">${fmt.num(g.paridas)}</div><div class="detalhe">${fmt.num(g.pendentes)} aguardando resultado · ${fmt.num(g.abortos)} prenhez(es) perdida(s)</div></div>
    </div>
    <section class="cartao sem-padding mb"><header><h2>Resultado por protocolo</h2></header>
      <div class="tabela-wrap" style="margin-top:12px"><table><thead><tr><th>Protocolo</th><th>Tipo</th><th>D0</th>${CAB}</tr></thead>
      <tbody>${r.protocolos.map((p) => `<tr${p.protocolo_id ? ` class="clicavel" data-href="#/reproducao/protocolo/${p.protocolo_id}"` : ''}><td><strong>${esc(p.protocolo)}</strong></td><td>${esc(p.tipo)}</td><td>${fmt.data(p.data_d0)}</td>${linhaContagem(p)}</tr>`).join('')}</tbody>
      <tfoot>${Object.entries(r.por_tipo).map(([t, c]) => `<tr><td colspan="3">Total ${esc(TIPO_NOME[t] ?? t)}</td>${linhaContagem(c)}</tr>`).join('')}
        <tr><td colspan="3">Total da estação</td>${linhaContagem(g)}</tr></tfoot></table></div></section>
    <div class="grade g2">
      <section class="cartao"><h2>Nascimentos, previsões e desmames por mês</h2>
        <div class="tabela-wrap" style="margin-top:12px"><table><thead><tr><th>Mês</th><th class="num">Nasc. F</th><th class="num">Nasc. M</th><th class="num">Previstos</th><th class="num">Desmames</th></tr></thead>
        <tbody>${r.por_mes.map((m) => `<tr><td>${fmt.mes(m.mes)}</td><td class="num">${fmt.num(m.nascidos_f)}</td><td class="num">${fmt.num(m.nascidos_m)}</td><td class="num">${fmt.num(m.previstos)}</td><td class="num">${fmt.num(m.desmamados)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Sem registros.</td></tr>'}</tbody>
        ${r.por_mes.length ? `<tfoot><tr><td>Total</td>${['nascidos_f', 'nascidos_m', 'previstos', 'desmamados'].map((k) => `<td class="num">${fmt.num(r.por_mes.reduce((s, m) => s + m[k], 0))}</td>`).join('')}</tr></tfoot>` : ''}</table></div>
        <p class="muted small">Previsão de parto: data da cobertura + 285 dias.</p></section>
      <section class="cartao"><h2>Touros, sêmen e embriões</h2>
        <div class="tabela-wrap" style="margin-top:12px"><table><thead><tr><th>Cobertura</th><th>Raça</th><th class="num">Serviços</th><th class="num">Prenhez</th></tr></thead>
        <tbody>${r.touros.map((t) => `<tr><td class="quebra">${esc(t.touro)}</td><td>${esc(t.raca ?? '—')}</td><td class="num">${fmt.num(t.servicos)}</td><td class="num">${fmt.pct(t.taxa_prenhez)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sem coberturas.</td></tr>'}</tbody></table></div>
        ${r.refugos.length ? `<h3 style="margin:16px 0 8px">Motivos de refugo</h3><div class="tabela-wrap"><table><tbody>${r.refugos.map((x) => `<tr><td>${esc(x.motivo)}</td><td class="num">${fmt.num(x.qtde)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      </section>
    </div>`;
  el.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
    if (e.target.closest('[data-acao="editar"]')) formEstacao(r.estacao);
  });
}

export async function protocolo(el, { args }) {
  const r = await api.get(`/api/reproducao/protocolos/${args[0]}`);
  const p = r.protocolo;
  const status = ['', ...new Set(r.ciclos.map((c) => c.status))];
  el.innerHTML = `
    ${cabecalho(`Protocolo ${p.codigo}`, `${esc(TIPO_NOME[p.tipo])} · estação ${esc(p.estacao ?? '—')} · D0 ${fmt.data(p.data_d0)} · D8 ${fmt.data(p.data_d8)} · IATF/TE ${fmt.data(p.data_iatf)}`,
      '<a class="btn primario" href="#/manejos/novo">Novo manejo</a>', `<a href="#/reproducao">Reprodução</a> › ${p.estacao_id ? `<a href="#/reproducao/estacao/${p.estacao_id}">Estação ${esc(p.estacao)}</a> ›` : ''}`)}
    <div class="cartao mb">${barraSegmentada([
      { rotulo: 'Prenhas', valor: r.resumo.prenhas, cor: CORES.s1 },
      { rotulo: 'Aguardando', valor: r.resumo.pendentes, cor: CORES.s2 },
      { rotulo: 'Vazias', valor: r.resumo.vazias, cor: CORES.neutro },
      { rotulo: 'Refugos', valor: r.resumo.refugos, cor: CORES.s4 }
    ])}</div>
    <section class="cartao sem-padding"><header><h2>Animais (${r.ciclos.length})</h2>
      <select id="f-status" aria-label="Filtrar por resultado">${opcoes(status.map((s) => ({ id: s, nome: s || 'Todos os resultados' })))}</select></header>
      <div class="tabela-wrap" style="margin-top:12px"><table><thead><tr><th>Número</th><th>Tipo</th><th>Raça</th><th>Proprietário</th><th>D0</th><th>Cobertura</th><th>Touro / embrião</th><th>Resultado</th><th>Diagnóstico</th><th>Sexagem</th><th>Refugo</th></tr></thead>
      <tbody id="ciclos"></tbody></table></div></section>`;
  const corpo = el.querySelector('#ciclos');
  const desenhar = (s) => {
    corpo.innerHTML = r.ciclos.filter((c) => !s || c.status === s).map((c) => `<tr class="clicavel" data-href="#/animal/${c.animal_id}"><td>${esc(c.numero ?? '—')}</td><td>${esc(c.tipo)}</td><td>${esc(c.raca ?? '')}</td><td>${esc(c.proprietario ?? '')}</td>
      <td>${fmt.data(c.data_d0)}</td><td>${fmt.data(c.data_cobertura)}</td><td class="quebra small">${esc(c.touro ?? '')}</td>
      <td><span class="tag ${['PRENHA', 'PARIDA'].includes(c.status) ? 'bom' : ['VAZIA', 'ABORTOU', 'REFUGO'].includes(c.status) ? 'atencao' : 'info'}">${esc(c.status)}</span></td>
      <td>${fmt.data(c.data_diagnostico)}</td><td>${esc(c.sexagem ?? '')}</td><td>${esc(c.motivo_refugo ?? '')}</td></tr>`).join('');
  };
  desenhar('');
  el.querySelector('#f-status').addEventListener('change', (e) => desenhar(e.target.value));
  el.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
}

export async function prenhas(el) {
  const lista = await api.get('/api/reproducao/prenhas');
  const meses = [...new Set(lista.map((p) => p.parto_previsto?.slice(0, 7)).filter(Boolean))];
  el.innerHTML = `
    ${cabecalho('Prenhas e partos previstos', `${fmt.num(lista.length)} matrizes prenhas`, '<button class="btn" onclick="print()">Imprimir</button>', '<a href="#/reproducao">Reprodução</a> ›')}
    <div class="grade g4 mb">${meses.slice(0, 8).map((m) => `<div class="cartao stat"><div class="rotulo">Partos em ${fmt.mes(m)}</div><div class="valor">${fmt.num(lista.filter((p) => p.parto_previsto?.startsWith(m)).length)}</div></div>`).join('')}</div>
    <section class="cartao sem-padding"><div class="tabela-wrap"><table><thead><tr><th>Número</th><th>Tipo</th><th>Lote</th><th>Proprietário</th><th>Protocolo</th><th>Cobertura</th><th>Touro / embrião</th><th>Sexagem</th><th>Parto previsto</th></tr></thead>
      <tbody>${lista.map((p) => `<tr class="clicavel" data-href="#/animal/${p.id}"><td>${esc(p.numero ?? '—')}</td><td>${esc(p.tipo)}</td><td>${esc(p.lote ?? '—')}</td><td>${esc(p.proprietario ?? '')}</td>
        <td>${esc(p.protocolo ?? '—')}</td><td>${fmt.data(p.data_cobertura)}</td><td class="quebra small">${esc(p.touro ?? '')}</td><td>${esc(p.sexagem ?? '')}</td><td><strong>${fmt.data(p.parto_previsto)}</strong></td></tr>`).join('') || '<tr><td colspan="9" class="vazio">Nenhuma matriz prenha.</td></tr>'}</tbody></table></div></section>`;
  el.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
}
