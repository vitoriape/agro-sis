import { api, esc, fmt, getMeta, invalidarMeta, opcoes, campos, lerForm, cabecalho, abrirModal, confirmar, tentar, navegar, qs } from '../lib.js';

const sim = (v) => (v ? 'Sim' : 'Não');
const PAPEIS = ['CLIENTE', 'FORNECEDOR', 'CLIENTE/FORNECEDOR', 'PARCEIRO', 'VETERINARIO'];

function definicoes(meta) {
  return {
    fazendas: {
      titulo: 'Fazendas', novo: 'Nova fazenda',
      colunas: [['codigo', 'Código'], ['nome', 'Nome'], ['municipio', 'Município'], ['uf', 'UF'], ['area_ha', 'Área (ha)', 'num'], ['cabecas', 'Cabeças', 'num'], ['ua', 'UA', 'num'], ['ua_ha', 'UA/ha', 'num'], ['ativa', 'Ativa', sim]],
      campos: (v) => [
        { nome: 'codigo', rotulo: 'Código (sigla)', obrigatorio: true, ajuda: 'Ex.: BE, SL' }, { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
        { nome: 'municipio', rotulo: 'Município' }, { nome: 'uf', rotulo: 'UF' }, { nome: 'area_ha', rotulo: 'Área total (ha)', tipo: 'number' },
        { nome: 'endereco', rotulo: 'Endereço', largo: true }, { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox', valor: v.ativa ?? 1 }
      ],
      filtroRebanho: (r) => ({ fazenda_id: r.id, agrupar: 'piquete' })
    },
    piquetes: {
      titulo: 'Pastos', novo: 'Novo pasto',
      colunas: [['fazenda', 'Fazenda', (v, r) => esc(meta.fazendas.find((f) => f.id === r.fazenda_id)?.codigo ?? '')], ['nome', 'Nome'], ['area_ha', 'Área (ha)', 'num'], ['cabecas', 'Cabeças', 'num'], ['ua', 'UA', 'num'], ['ua_ha', 'UA/ha', 'num'], ['ativo', 'Ativo', sim]],
      campos: (v) => [
        { nome: 'fazenda_id', rotulo: 'Fazenda', tipo: 'select', obrigatorio: true, opcoes: opcoes(meta.fazendas, { vazio: 'Escolha…', selecionado: v.fazenda_id }) },
        { nome: 'nome', rotulo: 'Nome', obrigatorio: true, ajuda: 'Ex.: CABECEIRA 02' }, { nome: 'area_ha', rotulo: 'Área (ha)', tipo: 'number' },
        { nome: 'latitude', rotulo: 'Latitude', tipo: 'number' }, { nome: 'longitude', rotulo: 'Longitude', tipo: 'number' },
        { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }
      ],
      filtroRebanho: (r) => ({ piquete_id: r.id })
    },
    lotes: {
      titulo: 'Lotes', novo: 'Novo lote',
      colunas: [['nome', 'Nome'], ['descricao', 'Descrição'], ['cabecas', 'Cabeças', 'num'], ['ua', 'UA', 'num'], ['ativo', 'Ativo', sim]],
      campos: () => [{ nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'descricao', rotulo: 'Descrição', largo: true }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }],
      filtroRebanho: (r) => ({ lote_id: r.id })
    },
    pessoas: {
      titulo: 'Pessoas', novo: 'Nova pessoa',
      colunas: [['nome', 'Nome'], ['papel', 'Papel'], ['tipo_pessoa', 'Tipo'], ['documento', 'CPF/CNPJ'], ['inscricao_estadual', 'IE'], ['cidade', 'Cidade'], ['uf', 'UF'], ['telefone', 'Telefone']],
      campos: (v) => [
        { nome: 'nome', rotulo: 'Nome / razão social', obrigatorio: true }, { nome: 'papel', rotulo: 'Papel', tipo: 'select', obrigatorio: true, opcoes: opcoes(PAPEIS, { selecionado: v.papel ?? 'CLIENTE' }) },
        { nome: 'tipo_pessoa', rotulo: 'Tipo', tipo: 'select', opcoes: opcoes([{ id: 'PF', nome: 'Pessoa física' }, { id: 'PJ', nome: 'Pessoa jurídica' }], { vazio: '—', selecionado: v.tipo_pessoa }) },
        { nome: 'documento', rotulo: 'CPF / CNPJ' }, { nome: 'inscricao_estadual', rotulo: 'Inscrição estadual' }, { nome: 'fazenda', rotulo: 'Fazenda' },
        { nome: 'cidade', rotulo: 'Cidade' }, { nome: 'uf', rotulo: 'UF' }, { nome: 'telefone', rotulo: 'Telefone' }, { nome: 'email', rotulo: 'E-mail', tipo: 'email' },
        { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', largo: true }
      ]
    },
    proprietarios: {
      titulo: 'Proprietários do gado', novo: 'Novo proprietário',
      colunas: [['nome', 'Nome'], ['parceiro', 'Parceiro', sim], ['cabecas', 'Cabeças', 'num'], ['ua', 'UA', 'num'], ['ativo', 'Ativo', sim]],
      campos: (v) => [
        { nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'pessoa_id', rotulo: 'Pessoa vinculada', tipo: 'select', opcoes: opcoes(meta.pessoas, { vazio: '—', selecionado: v.pessoa_id }) },
        { nome: 'parceiro', rotulo: 'Gado de parceria (terceiro)', tipo: 'checkbox' }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }
      ],
      filtroRebanho: (r) => ({ proprietario_id: r.id })
    },
    parcerias: {
      titulo: 'Parcerias', novo: 'Nova parceria',
      colunas: [['descricao', 'Descrição'], ['tipo', 'Tipo', (v) => (v === 'RURAL' ? 'Rural' : 'Pecuária')],
        ['proprietario_id', 'Parceiro', (v) => esc(meta.proprietarios.find((p) => p.id === v)?.nome ?? '—')],
        ['item', 'Item'], ['inicio', 'Início', (v) => fmt.data(v)], ['fim', 'Encerramento', (v) => fmt.data(v)],
        ['qtde', 'Qtde', 'num'], ['peso_kg', 'Peso (kg)', 'num']],
      campos: (v) => [
        { nome: 'descricao', rotulo: 'Descrição', obrigatorio: true },
        { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: opcoes([{ id: 'PECUARIA', nome: 'Pecuária' }, { id: 'RURAL', nome: 'Rural (agrícola)' }], { selecionado: v.tipo }) },
        { nome: 'proprietario_id', rotulo: 'Parceiro (dono do gado)', tipo: 'select', opcoes: opcoes(meta.proprietarios, { vazio: '—', selecionado: v.proprietario_id }) },
        { nome: 'pessoa_id', rotulo: 'Pessoa', tipo: 'select', opcoes: opcoes(meta.pessoas, { vazio: '—', selecionado: v.pessoa_id }) },
        { nome: 'item', rotulo: 'Item (gado, cultura…)' }, { nome: 'inicio', rotulo: 'Início', tipo: 'date' }, { nome: 'fim', rotulo: 'Encerramento', tipo: 'date' },
        { nome: 'motivo_encerramento', rotulo: 'Motivo do encerramento' }, { nome: 'qtde', rotulo: 'Quantidade', tipo: 'number' },
        { nome: 'peso_kg', rotulo: 'Peso total (kg)', tipo: 'number' }, { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', largo: true }
      ]
    }
  };
}

const PAGINAS = {
  fazendas: ['piquetes', 'fazendas'], piquetes: ['piquetes', 'fazendas'],
  pessoas: ['pessoas', 'proprietarios', 'parcerias'], proprietarios: ['pessoas', 'proprietarios', 'parcerias'], parcerias: ['pessoas', 'proprietarios', 'parcerias'],
  lotes: ['lotes']
};

export async function render(el, { args }) {
  const ent = args[0];
  if (ent === 'estacoes' || ent === 'protocolos') { location.replace('#/reproducao'); return; }
  const grupo = PAGINAS[ent];
  if (!grupo) throw new Error('Cadastro desconhecido.');
  invalidarMeta();
  const meta = await getMeta();
  const defs = definicoes(meta);
  const dados = Object.fromEntries(await Promise.all(grupo.map(async (g) => [g, await api.get(`/api/cadastros/${g}`)])));
  const titulo = { piquetes: 'Pastos', pessoas: 'Pessoas', lotes: 'Lotes' }[grupo[0]];
  el.innerHTML = `${cabecalho(titulo)}
    ${grupo.map((g) => tabela(g, defs[g], dados[g])).join('')}`;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-novo], [data-editar], [data-excluir], tr[data-rebanho]');
    if (!b) return;
    const recarregar = () => { invalidarMeta(); navegar(location.hash); };
    if (b.dataset.novo) return formulario(b.dataset.novo, defs[b.dataset.novo], null, recarregar);
    if (b.dataset.editar) {
      const [g, id] = b.dataset.editar.split(':');
      return formulario(g, defs[g], dados[g].find((r) => r.id === Number(id)), recarregar);
    }
    if (b.dataset.excluir) {
      const [g, id] = b.dataset.excluir.split(':');
      if (await confirmar('Excluir este registro? Registros em uso não podem ser excluídos — desative-os.', { botao: 'Excluir' })) {
        if (await tentar(() => api.del(`/api/cadastros/${g}/${id}`), 'Excluído.')) recarregar();
      }
      return;
    }
    if (b.dataset.rebanho && !e.target.closest('button')) location.hash = '#/rebanho' + b.dataset.rebanho;
  });
}

function tabela(g, def, rows) {
  return `<section class="cartao sem-padding mb"><header><h2>${esc(def.titulo)} <span class="muted">(${rows.length})</span></h2>
      <button class="btn primario pequeno" data-novo="${g}">${esc(def.novo)}</button></header>
    <div class="tabela-wrap" style="margin-top:12px;max-height:60vh"><table>
      <thead><tr>${def.colunas.map(([, t, f]) => `<th${f === 'num' ? ' class="num"' : ''}>${t}</th>`).join('')}<th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr${def.filtroRebanho ? ` class="clicavel" data-rebanho="${esc(qs(def.filtroRebanho(r)))}" title="Ver animais"` : ''}>
        ${def.colunas.map(([k, , f]) => `<td${f === 'num' ? ' class="num"' : ''}>${typeof f === 'function' ? f(r[k], r) : f === 'num' ? fmt.num(r[k], k.startsWith('ua') ? 2 : k === 'area_ha' ? 1 : 0) : esc(r[k] ?? '—')}</td>`).join('')}
        <td><div class="acoes"><button class="btn pequeno fantasma" data-editar="${g}:${r.id}">Editar</button><button class="btn pequeno fantasma" data-excluir="${g}:${r.id}" aria-label="Excluir">✕</button></div></td></tr>`).join('') || `<tr><td colspan="${def.colunas.length + 1}" class="vazio">Nenhum registro.</td></tr>`}</tbody>
    </table></div></section>`;
}

function formulario(g, def, atual, depois) {
  const v = atual ?? { ativo: 1, ativa: 1 };
  abrirModal({
    titulo: atual ? `Editar — ${atual.nome ?? atual.codigo}` : def.novo,
    html: `<div class="grade-form">${campos(def.campos(v), v)}</div>`,
    aoConfirmar: async (form) => {
      const d = lerForm(form);
      if (atual) await api.put(`/api/cadastros/${g}/${atual.id}`, d);
      else await api.post(`/api/cadastros/${g}`, d);
      depois();
    }
  });
}
