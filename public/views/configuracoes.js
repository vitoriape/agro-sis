import { api, esc, cabecalho, invalidarMeta, toast, navegar } from '../lib.js';

export async function render(el) {
  const params = await api.get('/api/parametros');
  el.innerHTML = `
    ${cabecalho('Configurações')}
    <div class="grade">
      <section class="cartao"><h2>Parâmetros</h2>
        <form id="p" style="margin-top:12px"><div class="grade-form">
          ${params.map((p) => `<label><span>${esc(p.descricao ?? p.chave)}</span>
            <input name="${esc(p.chave)}" value="${esc(p.valor)}" ${p.chave === 'nome_empresa' ? '' : 'inputmode="decimal"'}></label>`).join('')}
        </div><button class="btn primario" style="margin-top:14px">Salvar parâmetros</button></form>
      </section>
    </div>`;
  el.querySelector('#p').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.put('/api/parametros', Object.fromEntries(new FormData(e.currentTarget)));
      invalidarMeta();
      toast('Parâmetros salvos.');
      navegar(location.hash);
    } catch (err) {
      toast(err.message, 'erro');
    }
  });
}
