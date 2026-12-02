import { api, esc, fmt, cabecalho, opcoes, qs, navegar, confirmar, tentar, debounce } from '../lib.js';
import { formOcorrencia, resolverOcorrencia } from './animal.js';

export async function render(el, { params }) {
  const resolvida = params.resolvida ?? '0';
  const lista = await api.get('/api/ocorrencias', { resolvida, categoria: params.categoria, q: params.q });
  const ir = (m) => navegar('#/ocorrencias' + qs({ resolvida, categoria: params.categoria, q: params.q, ...m }));
  el.innerHTML = `
    ${cabecalho('Ocorrências', '', '<button class="btn primario" data-acao="nova">Nova ocorrência</button>')}
    <form class="filtros" id="f">
      <label>Situação<select name="resolvida">${opcoes([{ id: '0', nome: 'Em aberto' }, { id: '1', nome: 'Resolvidas' }, { id: 'todas', nome: 'Todas' }], { selecionado: resolvida })}</select></label>
      <label>Tipo<select name="categoria">${opcoes([{ id: 'VERIFICAR', nome: 'A verificar' }, { id: 'OBSERVACAO', nome: 'Observações' }], { vazio: 'Todos', selecionado: params.categoria })}</select></label>
      <label>Buscar<input type="search" name="q" value="${esc(params.q ?? '')}" placeholder="Texto ou número do animal"></label>
    </form>
    <section class="cartao sem-padding"><div class="tabela-wrap"><table>
      <thead><tr><th>Data</th><th>Animal</th><th>Lote</th><th>Tipo</th><th>Descrição</th><th>Resolução</th><th></th></tr></thead>
      <tbody>${lista.map((o) => `<tr>
        <td>${fmt.data(o.data)}</td>
        <td>${o.animal_id ? `<a href="#/animal/${o.animal_id}">nº ${esc(o.numero ?? '—')}</a>${o.animal_status === 'BAIXADO' ? ' <span class="tag ruim">baixado</span>' : ''}` : '—'}</td>
        <td class="small">${esc(o.lote ?? '')}</td>
        <td>${o.categoria === 'VERIFICAR' ? '<span class="tag atencao">Verificar</span>' : '<span class="tag">Observação</span>'}</td>
        <td class="quebra">${esc(o.descricao)}</td>
        <td class="quebra small">${o.resolvida ? `<span class="tag bom">Resolvida ${fmt.data(o.data_resolucao)}</span> ${esc(o.resolucao ?? '')}` : '—'}</td>
        <td><div class="acoes">${!o.resolvida && o.categoria === 'VERIFICAR' ? `<button class="btn pequeno" data-resolver="${o.id}">Resolver</button>` : ''}
          ${o.resolvida ? `<button class="btn pequeno fantasma" data-reabrir="${o.id}">Reabrir</button>` : ''}
          <button class="btn pequeno fantasma" data-excluir="${o.id}" aria-label="Excluir">✕</button></div></td></tr>`).join('') || '<tr><td colspan="7" class="vazio">Nenhuma ocorrência.</td></tr>'}</tbody>
    </table></div></section>`;

  const form = el.querySelector('#f');
  form.addEventListener('change', (e) => { if (e.target.name !== 'q') ir(Object.fromEntries(new FormData(form))); });
  form.elements.q.addEventListener('input', debounce((e) => ir({ q: e.target.value }), 450));
  form.addEventListener('submit', (e) => e.preventDefault());
  el.addEventListener('click', async (e) => {
    const recarregar = () => navegar(location.hash);
    if (e.target.closest('[data-acao="nova"]')) formOcorrencia(null, recarregar);
    const res = e.target.closest('[data-resolver]');
    if (res) resolverOcorrencia(Number(res.dataset.resolver), recarregar);
    const rea = e.target.closest('[data-reabrir]');
    if (rea && await tentar(() => api.put(`/api/ocorrencias/${rea.dataset.reabrir}`, { resolvida: false }), 'Ocorrência reaberta.')) recarregar();
    const exc = e.target.closest('[data-excluir]');
    if (exc && await confirmar('Excluir esta ocorrência?', { botao: 'Excluir' })) {
      if (await tentar(() => api.del(`/api/ocorrencias/${exc.dataset.excluir}`), 'Excluída.')) recarregar();
    }
  });
}
