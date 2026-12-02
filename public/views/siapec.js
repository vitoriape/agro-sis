import { api, esc, fmt, cabecalho, abrirModal, campos, hojeIso, navegar, qs } from '../lib.js';

export async function render(el, { params }) {
  const ref = params.referencia || hojeIso();
  const r = await api.get('/api/siapec', { referencia: ref });
  const dif = (n) => (n == null ? '—' : n === 0 ? '<span class="tag bom">0</span>' : `<span class="tag ${n > 0 ? 'atencao' : 'ruim'}">${n > 0 ? '+' : ''}${fmt.num(n)}</span>`);
  el.innerHTML = `
    ${cabecalho('SIAPEC — saldo de rebanho', '',
      `<label style="flex-direction:row;align-items:center;gap:8px">Referência <input type="date" id="ref" value="${esc(ref)}"></label><button class="btn" onclick="print()">Imprimir</button>`)}
    ${r.fazendas.map((f) => `
      <section class="cartao sem-padding mb">
        <header><h2>${esc(f.fazenda.nome)}</h2>
          <div class="acoes"><span class="muted small">${f.data_declaracao ? `Última declaração: ${fmt.data(f.data_declaracao)}` : 'Nenhuma declaração registrada'}</span>
          ${f.totais.divergencias ? `<span class="tag ruim">${f.totais.divergencias} divergência(s)</span>` : f.data_declaracao ? '<span class="tag bom">Conciliado</span>' : ''}
          <button class="btn pequeno primario" data-declarar="${f.fazenda.id}">Registrar declaração</button></div></header>
        <div class="tabela-wrap" style="margin-top:12px"><table>
          <thead><tr><th>Estrato</th><th class="num">Declarado</th><th class="num">Sistema na declaração</th><th class="num">Divergência</th><th class="num">Sistema em ${fmt.data(ref)}</th><th class="num">Ajuste</th><th class="num">Entram (30d)</th><th class="num">Saem (30d)</th></tr></thead>
          <tbody>${f.linhas.map((l) => `<tr class="clicavel" data-href="#/rebanho${qs({ fazenda_id: f.fazenda.id, estrato_siapec: l.estrato })}">
            <td>${esc(l.estrato)}</td><td class="num">${fmt.num(l.declarado)}</td><td class="num">${fmt.num(l.sistema_na_declaracao)}</td><td class="num">${dif(l.divergencia)}</td>
            <td class="num"><strong>${fmt.num(l.sistema)}</strong></td><td class="num">${l.ajuste == null ? '—' : (l.ajuste > 0 ? '+' : '') + fmt.num(l.ajuste)}</td>
            <td class="num">${l.entram ? '+' + fmt.num(l.entram) : '—'}</td><td class="num">${l.saem ? '−' + fmt.num(l.saem) : '—'}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td>Total</td><td class="num">${fmt.num(f.totais.declarado)}</td><td class="num">${fmt.num(f.totais.sistema_na_declaracao)}</td>
            <td class="num">${f.totais.declarado == null ? '—' : dif(f.totais.sistema_na_declaracao - f.totais.declarado)}</td><td class="num">${fmt.num(f.totais.sistema)}</td>
            <td class="num">${f.totais.declarado == null ? '—' : fmt.num(f.totais.sistema - f.totais.declarado)}</td><td></td><td></td></tr></tfoot>
        </table></div>
      </section>`).join('') || '<div class="cartao vazio">Nenhuma fazenda com bovinos.</div>'}`;

  el.querySelector('#ref').addEventListener('change', (e) => navegar('#/siapec' + qs({ referencia: e.target.value })));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-declarar]');
    if (b) {
      const f = r.fazendas.find((x) => x.fazenda.id === Number(b.dataset.declarar));
      abrirModal({
        titulo: `Declaração SIAPEC — ${f.fazenda.nome}`, confirmar: 'Salvar declaração',
        html: `<p class="muted small">Valores pré-preenchidos com o rebanho do sistema em ${fmt.data(ref)}. Ajuste para o que foi efetivamente declarado no órgão.</p>
          <div class="grade-form">${campos([{ nome: 'data_referencia', rotulo: 'Data da declaração', tipo: 'date', obrigatorio: true }], { data_referencia: ref })}</div>
          <div class="tabela-wrap" style="margin-top:12px"><table><tbody>${f.linhas.map((l, i) => `<tr><td>${esc(l.estrato)}</td>
            <td><input type="number" min="0" step="1" name="s${i}" value="${l.sistema}" style="width:100px" aria-label="Saldo ${esc(l.estrato)}"></td></tr>`).join('')}</tbody></table></div>`,
        aoConfirmar: async (form) => {
          const saldos = Object.fromEntries(f.linhas.map((l, i) => [l.estrato, form.elements[`s${i}`].value]));
          await api.put('/api/siapec/saldos', { fazenda_id: f.fazenda.id, data_referencia: form.elements.data_referencia.value, saldos });
          navegar(location.hash);
        }
      });
      return;
    }
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
}
