// Importa as planilhas de controle da fazenda para o banco.
// Planilhas reconhecidas (pelo nome do arquivo, sem diferenciar acentos):
//   - Sistema Agrop.xlsx            (base principal: rebanho, manejos, pesagens, sanidade, reprodução…)
//   - Controle Saldo SIAPEC.xlsx    (saldo declarado por fazenda e estrato)
//   - Formulário Venda.xlsx         (formulário de venda com remessas)
// As planilhas de resumo (Resumo Estação, Resumo Manejo, Suporte Manejo) são
// relatórios derivados dessa mesma base e são substituídas pelas telas do sistema.
import fs from 'node:fs';
import path from 'node:path';
import { abrirPlanilha, serialParaData } from './xlsx.js';
import { TIPOS } from '../domain/rebanho.js';

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().trim();

const VAZIOS = new Set(['', '-', '#N/A', '#REF!', '#VALUE!', '#NÃO POSSUI', '#NAO POSSUI', '#DESCONHECIDO', '#DESCONHECIDA',
  '#NÃO IDENTIFICADO', '#NÃO IDENTIFICADA', 'N/A', 'DESCONHECIDO', 'DESCONHECIDA']);
function v(x) {
  if (x === null || x === undefined) return null;
  if (typeof x === 'number') return x;
  const s = String(x).trim();
  return VAZIOS.has(s.toUpperCase()) ? null : s;
}
function txt(x) {
  const r = v(x);
  return r === null ? null : String(r);
}
function num(x) {
  const r = v(x);
  if (r === null) return null;
  const n = typeof r === 'number' ? r : Number(String(r).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function dt(x) {
  const r = v(x);
  if (r === null || r === 0) return null;
  if (typeof r === 'number') return r > 20000 && r < 80000 ? serialParaData(r) : null;
  const s = String(r);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}
const sim = (x) => (['SIM', 'S', 'YES', 'TRUE'].includes(semAcento(x)) ? 1 : 0);

function tituloCaso(s) {
  const minusculas = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  return String(s).toLowerCase().split(/\s+/).map((p, i) => (i && minusculas.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ');
}

const TIPO_ALIAS = { Potras: 'Potra', Potros: 'Potro', Carneiras: 'Carneira', Ovelha: 'Carneira', Novilho: 'Garrote' };
function tipoAnimal(r) {
  let tipo = TIPO_ALIAS[r.tipo] ?? r.tipo;
  if (TIPOS[tipo]) return tipo;
  const sexo = r.sexo === 'M' ? 'M' : 'F';
  const especie = { MB: 'MB', EQ: 'EQ', OV: 'OV' }[r.sigla_animal] ?? 'BO';
  tipo = Object.entries(TIPOS).find(([, i]) => i.especie === especie && i.sexo === sexo && !i.cria)?.[0];
  return tipo;
}

function acharArquivo(pasta, nome) {
  const alvo = semAcento(nome);
  const f = fs.readdirSync(pasta).find((a) => /\.xls[xm]$/i.test(a) && !a.startsWith('~$') && semAcento(a).startsWith(alvo));
  return f ? path.join(pasta, f) : null;
}

export function importarPlanilhas(db, pasta, { dataSiapec } = {}) {
  const rel = { arquivos: {}, contagens: {}, ignorados: {}, avisos: [] };
  const conta = (k, n = 1) => { rel.contagens[k] = (rel.contagens[k] ?? 0) + n; };
  const ignora = (k, motivo) => { rel.ignorados[k] ??= {}; rel.ignorados[k][motivo] = (rel.ignorados[k][motivo] ?? 0) + 1; };

  const arqSistema = acharArquivo(pasta, 'Sistema Agrop');
  if (!arqSistema) throw new Error(`Não encontrei "Sistema Agrop.xlsx" em ${pasta}.`);
  rel.arquivos.sistema = path.basename(arqSistema);
  const wb = abrirPlanilha(arqSistema);
  const aba = (nome) => {
    const r = wb.registros(nome);
    if (!r) rel.avisos.push(`Aba ${nome} não encontrada em ${rel.arquivos.sistema}.`);
    return r ?? [];
  };

  return db.tx(() => {
    // ---- fazendas ------------------------------------------------------------
    const fazendaPorNome = new Map();
    const fazendaPorCodigo = new Map();
    const MANE = aba('MANE');
    const BOVI = aba('BOVI');
    const nomesCodigos = new Map();
    for (const r of MANE) {
      for (const [c, n] of [[r.cod_fazenda_origem, r.fazenda_origem], [r.cod_fazenda_destino, r.fazenda_destino]]) {
        if (txt(c) && txt(n)) nomesCodigos.set(semAcento(n), { codigo: txt(c), nome: txt(n) });
      }
    }
    const enderecos = new Map();
    for (const r of BOVI) if (txt(r.fazenda) && txt(r.endereco)) enderecos.set(semAcento(r.fazenda), txt(r.endereco));
    const garantirFazenda = (nome, codigo) => {
      if (!txt(nome) && !txt(codigo)) return null;
      const chave = nome ? semAcento(nome) : null;
      if (chave && fazendaPorNome.has(chave)) return fazendaPorNome.get(chave);
      if (!nome && fazendaPorCodigo.has(codigo)) return fazendaPorCodigo.get(codigo);
      let cod = codigo ?? nomesCodigos.get(chave)?.codigo ?? semAcento(nome).replace(/^FAZENDA\s+/, '').split(/\s+/).map((p) => p[0]).join('').slice(0, 4);
      while (fazendaPorCodigo.has(cod)) cod += '1';
      const id = db.insert('fazendas', { codigo: cod, nome: tituloCaso(nome ?? cod), endereco: enderecos.get(chave) ?? null });
      if (chave) fazendaPorNome.set(chave, id);
      fazendaPorCodigo.set(cod, id);
      conta('fazendas');
      return id;
    };
    for (const { nome, codigo } of nomesCodigos.values()) garantirFazenda(nome, codigo);
    const fazendaDeCodigo = (cod, nome) => fazendaPorCodigo.get(txt(cod)) ?? garantirFazenda(txt(nome), txt(cod));

    // ---- pastos, lotes, proprietários ------------------------------------------
    const piquetes = new Map();
    const garantirPiquete = (fazendaId, nome) => {
      nome = txt(nome);
      if (!fazendaId || !nome) return null;
      const k = `${fazendaId}|${semAcento(nome)}`;
      if (!piquetes.has(k)) {
        piquetes.set(k, db.insert('piquetes', { fazenda_id: fazendaId, nome: nome.toUpperCase() }));
        conta('pastos');
      }
      return piquetes.get(k);
    };
    const lotes = new Map();
    const garantirLote = (nome) => {
      nome = txt(nome);
      if (!nome) return null;
      const k = semAcento(nome);
      if (!lotes.has(k)) {
        lotes.set(k, db.insert('lotes', { nome }));
        conta('lotes');
      }
      return lotes.get(k);
    };
    const NABO = aba('NABO');
    const FEBO = aba('FEBO');
    const FENB = aba('FENB');
    const freq = new Map();
    for (const r of [...BOVI, ...NABO]) if (txt(r.proprietario)) freq.set(txt(r.proprietario), (freq.get(txt(r.proprietario)) ?? 0) + 1);
    for (const r of [...FEBO, ...FENB]) if (txt(r.ultimo_proprietario)) freq.set(txt(r.ultimo_proprietario), (freq.get(txt(r.ultimo_proprietario)) ?? 0));
    const principal = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const proprietarios = new Map();
    for (const nome of freq.keys()) {
      proprietarios.set(semAcento(nome), db.insert('proprietarios', { nome, parceiro: nome === principal ? 0 : 1 }));
      conta('proprietarios');
    }
    const proprietario = (nome) => proprietarios.get(semAcento(txt(nome) ?? '')) ?? null;

    // ---- animais ---------------------------------------------------------------
    const porCodigo = new Map(); // CODIGO -> id (prefere ativo)
    const porNumero = new Map();
    const porEspecieNumero = new Map(); // equinos/ovinos/mini bovinos: códigos como EQE1M, nº E1
    const inserirAnimal = (r, status) => {
      const tipo = tipoAnimal(r);
      if (!tipo) return ignora('animais', `tipo desconhecido: ${r.tipo}`);
      const info = TIPOS[tipo];
      const codigo = txt(r.id_animal);
      const temBottom = sim(r.bottom_sn) && codigo && /^[Ff]?\d{12,}$/.test(codigo);
      const fazendaId = status === 'ATIVO' ? garantirFazenda(txt(r.fazenda), null) : null;
      const prenhez = semAcento(r.situacao_prenhez);
      const paridez = semAcento(r.situacao_paridez);
      const femeaAdulta = info.sexo === 'F' && !info.cria;
      const a = {
        codigo, numero: txt(r.numero) === null ? null : String(r.numero), brinco_visual: txt(r.brinco_visual) === null ? null : String(r.brinco_visual),
        bottom: temBottom ? codigo.replace(/^[Ff]/, '') : null,
        especie: info.especie, tipo, sexo: info.sexo, raca: txt(r.raca), grau_sangue: txt(r.grau_raca), nome: txt(r.nome), registro: txt(r.registro) === null ? null : String(r.registro),
        pai: txt(r.pai) === null ? null : String(r.pai), mae: txt(r.mae) === null ? null : String(r.mae),
        nascimento: dt(r.nascimento), entrada: dt(r.entrada), tipo_entrada: txt(r.tipo_entrada), fornecedor: txt(r.fornecedor),
        fazenda_origem: txt(r.fazenda_origem), valor_aquisicao: num(r.valor_aquisicao) || null,
        proprietario_id: proprietario(r.proprietario ?? r.ultimo_proprietario), contrato: txt(r.contrato),
        fazenda_id: fazendaId, piquete_id: status === 'ATIVO' ? garantirPiquete(fazendaId, r.localizacao) : null,
        lote_id: status === 'ATIVO' ? garantirLote(r.lote) : null,
        prova: txt(r.prova), recria: sim(r.recria), receptora: sim(r.receptora), descarte: sim(r.descarte), leiteira: sim(r.leiteira),
        situacao_prenhez: femeaAdulta ? (['VAZIA', 'PRENHA', 'INSEMINADA', 'TRANSFERIDA'].includes(prenhez) ? prenhez : 'VAZIA') : null,
        situacao_paridez: femeaAdulta ? (paridez === 'PARIDA' ? 'PARIDA' : 'SOLTEIRA') : null,
        desmamado: info.cria ? (txt(r.situacao) === 'BM' ? 0 : 1) : 1,
        status
      };
      if (status === 'BAIXADO') {
        Object.assign(a, {
          saida: dt(r.saida), tipo_saida: txt(r.tipo_saida) ?? 'Baixa', causa_saida: txt(r.causa_morte) ?? txt(r.motivo_baixa),
          destino_saida: txt(r.comprador) ?? txt(r.fazenda_destino), valor_saida: num(r.valor_venda) || null
        });
        if (!a.saida) a.saida = a.entrada ?? a.nascimento;
      }
      const id = db.insert('animais', a);
      conta(status === 'ATIVO' ? 'animais ativos' : 'animais baixados');
      if (codigo) {
        const k = semAcento(codigo);
        if (!porCodigo.has(k) || status === 'ATIVO') porCodigo.set(k, id);
        if (a.bottom && (!porCodigo.has(a.bottom) || status === 'ATIVO')) porCodigo.set(a.bottom, id);
      }
      if (a.numero && (status === 'ATIVO' || !porNumero.has(a.numero))) porNumero.set(a.numero, id);
      const digitos = String(a.numero ?? '').replace(/\D/g, '');
      const chaveEsp = `${info.especie}|${digitos}`;
      if (digitos && info.especie !== 'BO' && (status === 'ATIVO' || !porEspecieNumero.has(chaveEsp))) porEspecieNumero.set(chaveEsp, id);
      if (status === 'BAIXADO' && num(r.peso) > 0 && a.saida) {
        db.insert('pesagens', { animal_id: id, data: a.saida, peso_kg: num(r.peso), motivo: 'Saída' });
        conta('pesagens');
      }
      return id;
    };
    for (const r of BOVI) inserirAnimal(r, 'ATIVO');
    // A aba NABO (equinos, ovinos, mini bovinos) não tem fazenda: usa a fazenda com mais animais
    const fazendaPrincipal = db.value("SELECT fazenda_id FROM animais WHERE fazenda_id IS NOT NULL GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1");
    for (const r of NABO) {
      const id = inserirAnimal(r, 'ATIVO');
      if (id && fazendaPrincipal) db.run('UPDATE animais SET fazenda_id = ? WHERE id = ? AND fazenda_id IS NULL', fazendaPrincipal, id);
    }
    if (NABO.length && fazendaPrincipal) rel.avisos.push(`${NABO.length} animais da aba NABO (sem coluna de fazenda) foram atribuídos à fazenda com mais animais.`);
    for (const r of FEBO) inserirAnimal(r, 'BAIXADO');
    for (const r of FENB) inserirAnimal(r, 'BAIXADO');
    // Vínculo mãe → cria quando a mãe é identificável pelo código ou número
    for (const a of db.all('SELECT id, mae FROM animais WHERE mae IS NOT NULL')) {
      const maeId = porCodigo.get(semAcento(a.mae)) ?? porNumero.get(a.mae);
      if (maeId && maeId !== a.id) db.run('UPDATE animais SET mae_id = ? WHERE id = ?', maeId, a.id);
    }
    // O código do animal muda ao longo da vida (ex.: BO1234F antes do brinco eletrônico,
    // F982… depois). Quando o código não é encontrado, tenta pelo número de manejo.
    const acharAnimal = (codigo, numero) => {
      const c = txt(codigo);
      const direto = c ? porCodigo.get(semAcento(c)) ?? porCodigo.get(c.replace(/^[Ff]/, '')) : null;
      if (direto) return { id: direto, porNumero: false };
      const n = txt(numero) ?? /^BO-?(\d+)[FM]$/i.exec(c ?? '')?.[1] ?? null;
      let id = n ? porNumero.get(String(n)) : null;
      const esp = /^(EQ|MB|OV|O)/i.exec(c ?? '')?.[1]?.toUpperCase();
      if (!id && esp) {
        const dig = String(n ?? c).replace(/\D/g, '');
        id = porEspecieNumero.get(`${esp === 'O' ? 'OV' : esp}|${dig}`) ?? null;
      }
      return id ? { id, porNumero: true } : null;
    };
    // Eventos de animais que não constam em nenhuma aba de rebanho viram ocorrências a verificar
    const orfaos = new Map();
    const ev = (dia, texto) => ({ dia, texto });
    const animal = (codigo, nomeAba, numero, evento) => {
      const achado = acharAnimal(codigo, numero);
      if (achado?.porNumero) conta(`  ↳ ${nomeAba.split(' ')[0]} associados pelo número`);
      if (achado) return achado.id;
      if (evento) {
        const chave = txt(codigo) ?? `nº ${numero}`;
        if (!orfaos.has(chave)) orfaos.set(chave, []);
        orfaos.get(chave).push(evento);
        conta(`  ↳ ${nomeAba.split(' ')[0]} sem animal (viram ocorrência)`);
      } else ignora(nomeAba, 'animal não encontrado');
      return null;
    };

    // ---- movimentações ---------------------------------------------------------
    for (const r of MANE) {
      const dia = dt(r.data_manejo);
      const aid = animal(r.id_animal, 'MANE (movimentações)', r.numero, ev(dia, `movimentação ${txt(r.lote_antigo) ?? '—'} → ${txt(r.lote_atual) ?? '—'}`));
      if (!aid) continue;
      if (!dia) { ignora('MANE (movimentações)', 'sem data'); continue; }
      db.insert('movimentacoes', {
        animal_id: aid, data: dia,
        lote_origem_id: garantirLote(r.lote_antigo), lote_destino_id: garantirLote(r.lote_atual),
        piquete_origem_id: garantirPiquete(fazendaDeCodigo(r.cod_fazenda_origem, r.fazenda_origem), r.localizacao_origem),
        piquete_destino_id: garantirPiquete(fazendaDeCodigo(r.cod_fazenda_destino, r.fazenda_destino), r.localizacao_destino),
        observacao: txt(r['observação'])
      });
      conta('movimentações');
    }

    // ---- pesagens --------------------------------------------------------------
    for (const r of aba('PESO')) {
      const kg = num(r.peso_kg);
      const dia = dt(r.data_pesagem);
      const aid = animal(r.id_animal, 'PESO (pesagens)', r.numero, ev(dia, `pesagem ${kg ?? '—'} kg`));
      if (!aid) continue;
      if (!(kg > 0) || !dia) { ignora('PESO (pesagens)', 'sem peso ou data'); continue; }
      db.insert('pesagens', { animal_id: aid, data: dia, peso_kg: kg, motivo: txt(r.motivo_pesagem), observacao: txt(r['observação']) });
      conta('pesagens');
    }

    // ---- sanidade --------------------------------------------------------------
    const CAT_SAN = { VERMIFUGACAO: 'Vermífugo', VERMIFUGO: 'Vermífugo' };
    for (const r of aba('COVE')) {
      const dia = dt(r.data);
      const produto = txt(r.nome_medicamento);
      const aid = animal(r.id_animal, 'COVE (sanidade)', r.numero, ev(dia, `${txt(r.tipo_medicamento) ?? 'tratamento'} ${produto ?? ''}`.trim()));
      if (!aid) continue;
      if (!dia || !produto) { ignora('COVE (sanidade)', 'sem data ou produto'); continue; }
      const cat = txt(r.tipo_medicamento) ?? 'Medicamento';
      db.insert('sanidade', {
        animal_id: aid, data: dia, categoria: CAT_SAN[semAcento(cat)] ?? cat, produto: produto.trim(),
        marca: txt(r.marca_medicamento), lote_produto: txt(r.lote_medicamento) === null ? null : String(r.lote_medicamento), observacao: txt(r['observação'])
      });
      conta('aplicações sanitárias');
    }

    // ---- reprodução ------------------------------------------------------------
    const estacoes = new Map();
    const garantirEstacao = (cod) => {
      cod = txt(cod);
      if (!cod || !/^\d{2}-\d{2}$/.test(cod)) return null;
      if (!estacoes.has(cod)) {
        const a1 = 2000 + Number(cod.slice(0, 2));
        estacoes.set(cod, db.insert('estacoes', { codigo: cod, inicio: `${a1}-07-01`, fim: `${a1 + 1}-06-30` }));
        conta('estações');
      }
      return estacoes.get(cod);
    };
    const TIPO_PROT = { INSEMINACAO: 'IATF', 'TRANSFERENCIA DE EMBRIAO': 'TE', 'MONTA NATURAL': 'MN', 'TOQUE FINAL': 'TOQUE', 'TOQUE INICIAL': 'TOQUE' };
    const STATUS = { P: 'PRENHA', V: 'VAZIA', RE: 'REFUGO', PA: 'PARIDA', AV: 'VAZIA', VABT: 'ABORTOU', VABS: 'VAZIA', IA: 'INSEMINADA', TE: 'TRANSFERIDA', VB: 'VAZIA', VF: 'VAZIA', PN: 'PERDA', PM: 'PERDA', AD: 'VAZIA' };
    const protocolos = new Map();
    const REPR = aba('REPR');
    for (const r of REPR) {
      const cod = txt(r.cod_protocolo);
      const est = txt(r.estacao);
      if (!cod) continue;
      const codigo = est && !cod.includes(est) ? `${cod} ${est}` : cod;
      const d0 = dt(r.data_d0) ?? dt(r.inicio_protocolo);
      const p = protocolos.get(codigo);
      if (!p) protocolos.set(codigo, { codigo, tipo: TIPO_PROT[semAcento(r.protocolo)] ?? 'OUTRO', estacao_id: garantirEstacao(est), data_d0: d0, data_d8: dt(r.data_d8), data_iatf: dt(r.termino_protocolo) });
      else if (d0 && (!p.data_d0 || d0 < p.data_d0)) p.data_d0 = d0;
    }
    for (const p of protocolos.values()) { p.id = db.insert('protocolos', { codigo: p.codigo, tipo: p.tipo, estacao_id: p.estacao_id, data_d0: p.data_d0, data_d8: p.data_d8, data_iatf: p.data_iatf }); conta('protocolos'); }
    for (const r of REPR) {
      const cod = txt(r.cod_protocolo);
      if (!cod) { ignora('REPR (reprodução)', 'linha técnica "LANÇAMENTO DE PARÂMETRO" (sem dados)'); continue; }
      const aid = animal(r.id_animal, 'REPR (reprodução)', r.numero, ev(dt(r.data_cobertura) ?? dt(r.data_d0) ?? dt(r.inicio_protocolo), `reprodução ${cod}`));
      if (!aid) continue;
      const est = txt(r.estacao);
      const p = protocolos.get(est && !cod.includes(est) ? `${cod} ${est}` : cod);
      const diag = semAcento(r.diagnostico);
      const sex = semAcento(r.sexagem_legenda);
      const produto = txt(r.id_produto) ? porCodigo.get(semAcento(r.id_produto)) ?? null : null;
      db.insert('reproducao', {
        animal_id: aid, protocolo_id: p.id, estacao_id: p.estacao_id,
        data_d0: dt(r.data_d0) ?? dt(r.inicio_protocolo), data_cobertura: dt(r.data_cobertura),
        touro: txt(r.nome_cobertura) === null ? null : String(r.nome_cobertura), raca_cobertura: txt(r.raca_cobertura),
        status: STATUS[diag] ?? (dt(r.data_cobertura) ? (p.tipo === 'TE' ? 'TRANSFERIDA' : p.tipo === 'MN' ? 'COBERTA' : 'INSEMINADA') : 'PROTOCOLADA'),
        data_diagnostico: dt(r.data_diagnostico), sexagem: sex === 'FEMEA' ? 'FEMEA' : sex === 'MACHO' ? 'MACHO' : null,
        produto_id: produto, data_parto: dt(r.nascimento_produto), observacao: txt(r.observacoes)
      });
      conta('ciclos reprodutivos');
    }

    // ---- desmames, descartes, ocorrências ----------------------------------------
    const SEXO = { F: 'fêmea', M: 'macho' };
    const historicoMae = (maeCodigo, dia, tipo, descricao, chaveOrfao) => {
      const mae = acharAnimal(maeCodigo, null)?.id ?? (txt(maeCodigo) ? porNumero.get(String(maeCodigo)) : null);
      if (mae && dia) {
        db.insert('historico', { animal_id: mae, data: dia, tipo, descricao });
        return true;
      }
      if (dia) {
        if (!orfaos.has(chaveOrfao)) orfaos.set(chaveOrfao, []);
        orfaos.get(chaveOrfao).push(ev(dia, descricao));
      }
      return false;
    };
    for (const r of aba('DESM')) {
      const dia = dt(r.data_desmame);
      const semCadastro = /^BO(SN|FRTM)/i.test(String(r.id_animal ?? ''));
      const aid = semCadastro ? null : acharAnimal(r.id_animal, r.numero)?.id;
      if (!aid) {
        // Cria sem cadastro individual: o desmame fica no histórico da mãe
        const peso = num(r.peso_desmame);
        const ident = txt(r.numero) && !/^(SN|SEM)/i.test(String(r.numero)) ? ` ${r.numero}` : '';
        const descricao = `Desmame da cria${ident} (sem cadastro individual): ${SEXO[r.sexo] ?? 'sexo não informado'}${peso ? `, ${peso} kg` : ''}`;
        if (historicoMae(r.mae, dia, 'Desmame da cria', descricao, `cria de ${r.mae ?? '?'}`)) conta('desmames de crias sem cadastro (histórico da mãe)');
        continue;
      }
      if (!dia) { ignora('DESM (desmames)', 'sem data'); continue; }
      db.insert('desmames', { animal_id: aid, data: dia, peso_kg: num(r.peso_desmame) || null, observacao: txt(r['observação']) });
      conta('desmames');
    }
    for (const r of aba('MODE')) {
      const dia = dt(r.data_decisao);
      const aid = animal(r.id_animal, 'MODE (descartes)', r.numero, ev(dia, `decisão de descarte (${txt(r.motivo_descarte) ?? 'sem motivo'})`));
      if (!aid || !dia) continue;
      db.insert('descartes', { animal_id: aid, data_decisao: dia, previsao: dt(r.previsao_descarte), tipo: txt(r.tipo_descarte), motivo: txt(r.motivo_descarte), observacao: txt(r['observação']) });
      conta('decisões de descarte');
    }
    for (const r of aba('VERI')) {
      const descricao = txt(r['observação']) ?? txt(r.resumo_verificacao);
      const dia = dt(r.data_ocorrencia);
      if (!descricao || !dia) { ignora('VERI (verificações)', 'sem descrição ou data'); continue; }
      const resolvida = sim(r.resolvido);
      db.insert('ocorrencias', {
        animal_id: txt(r.id_animal) ? porCodigo.get(semAcento(r.id_animal)) ?? null : null, data: dia, categoria: 'VERIFICAR', descricao,
        resolvida, resolucao: resolvida ? txt(r.resolucao) : null, data_resolucao: resolvida ? dt(r.data_resolucao) ?? dia : null
      });
      conta('ocorrências');
    }
    for (const r of aba('OBSE')) {
      const descricao = txt(r['observação']);
      const dia = dt(r.data_observacao);
      if (!descricao || !dia) continue;
      db.insert('ocorrencias', { animal_id: porCodigo.get(semAcento(r.id_animal ?? '')) ?? null, data: dia, categoria: 'OBSERVACAO', descricao });
      conta('observações');
    }

    // ---- partos de crias sem cadastro individual -------------------------------------
    for (const r of aba('NASC')) {
      if (acharAnimal(r.id_animal, r.numero)) continue; // a cria já está no rebanho
      const dia = dt(r.data_nascimento);
      const partes = [`Parto: cria ${txt(r.numero) ?? 'sem número'} (${SEXO[r.sexo] ?? 'sexo não informado'}${txt(r.raca) ? ', ' + txt(r.raca) : ''}${txt(r.grau_raca) ? ' ' + txt(r.grau_raca) : ''}), sem cadastro individual`];
      if (txt(r.protocolo)) partes.push(`protocolo ${txt(r.protocolo)}`);
      if (sim(r.desmamado)) partes.push(`desmamada${dt(r.data_desmame) ? ' em ' + dt(r.data_desmame).split('-').reverse().join('/') : ''}`);
      if (historicoMae(r.id_mae ?? r.mae, dia, 'Parto', partes.join(' · '), `cria de ${r.id_mae ?? r.mae ?? '?'}`)) conta('partos de crias sem cadastro (histórico da mãe)');
    }
    // ---- rebrincagens -----------------------------------------------------------------
    for (const r of aba('BRIN')) {
      const aid = animal(r.id_animal, 'BRIN (rebrincagem)', r.numero);
      const dia = dt(r.data_procedimento);
      if (!aid || !dia) continue;
      db.insert('historico', {
        animal_id: aid, data: dia, tipo: 'Identificação',
        descricao: [`${tituloCaso(txt(r.tipo_brincagem) ?? 'brincagem')}: ${(txt(r.tipo_brinco) ?? 'brinco').toLowerCase()}`, txt(r.numero_novo) ? `novo número ${r.numero_novo}` : null,
          txt(r.brinco_visual) ? `brinco visual ${r.brinco_visual}` : null, txt(r.observacoes)].filter(Boolean).join(' · ')
      });
      conta('rebrincagens');
    }

    // ---- pessoas, vendas e financeiro ----------------------------------------------
    const pessoas = new Map();
    const pessoa = (nome, documento, papel = 'CLIENTE', extra = {}) => {
      nome = txt(nome);
      if (!nome) return null;
      const doc = txt(documento) === null ? null : String(documento).trim();
      const k = doc ? doc.replace(/\D/g, '') : semAcento(nome);
      if (!pessoas.has(k)) {
        const digitos = doc ? doc.replace(/\D/g, '').length : 0;
        pessoas.set(k, db.insert('pessoas', { nome, papel, documento: doc, tipo_pessoa: digitos === 14 ? 'PJ' : digitos === 11 ? 'PF' : null, ...extra }));
        conta('pessoas');
      }
      return pessoas.get(k);
    };
    for (const r of aba('MOVI')) {
      const tipo = semAcento(r.tipo_movimentacao);
      const dia = dt(r.data_movimentacao) ?? dt(r.data_emissao);
      const valor = num(r.valor_nota) ?? num(r.valor_caixa) ?? 0;
      if (!dia) { ignora('MOVI (notas)', 'sem data'); continue; }
      if (tipo === 'VENDA') {
        const comprador = pessoa(r.destinatario, r.documento_destinatario);
        const vendaId = db.insert('vendas', {
          data: dia, modalidade: 'VENDA', comprador_id: comprador, descricao: txt(r.tipo_animais), nota_fiscal: txt(r.numero_nota) === null ? null : String(r.numero_nota),
          preco_arroba: num(r['preco_@']), valor_total_informado: valor, qtde_informada: num(r.qtde_animais), peso_informado: num(r.peso_total), status: 'CONCLUIDA'
        });
        if (valor > 0) db.insert('lancamentos', { data: dia, tipo: 'RECEITA', categoria: 'Venda de animais', centro_custo: 'Pecuária', descricao: `NF ${r.numero_nota ?? ''} — ${txt(r.tipo_animais) ?? ''}`.trim(), valor, pessoa_id: comprador, venda_id: vendaId, pago: 1, data_pagamento: dia });
        conta('vendas (notas)');
      } else if (tipo === 'COMPRA' && valor > 0) {
        const fornecedor = pessoa(r.emitente, r.documento_emitente, 'FORNECEDOR');
        db.insert('lancamentos', { data: dia, tipo: 'DESPESA', categoria: 'Compra de animais', centro_custo: 'Pecuária', descricao: `NF ${r.numero_nota ?? ''} — ${txt(r.tipo_animais) ?? ''}`.trim(), valor, pessoa_id: fornecedor, pago: 1, data_pagamento: dia });
        conta('lançamentos financeiros');
      } else {
        // Transferências e entradas sem efeito financeiro ficam registradas como observação
        db.insert('ocorrencias', {
          data: dia, categoria: 'OBSERVACAO',
          descricao: `${tituloCaso(tipo || 'movimentação')} de animais: NF ${r.numero_nota ?? '—'} (${txt(r.tipo_nota) ?? 'nota'}), ${num(r.qtde_animais) ?? '?'} cabeça(s) — ${txt(r.tipo_animais) ?? ''}${valor ? `, valor declarado R$ ${valor.toLocaleString('pt-BR')}` : ''}`
        });
        conta('notas de transferência/entrada (observação)');
      }
    }
    for (const r of aba('CVGE')) {
      const liquido = num(r.total_liquido);
      const dia = dt(r.data);
      if (!liquido || !dia) continue;
      db.insert('lancamentos', {
        data: dia, tipo: liquido >= 0 ? 'RECEITA' : 'DESPESA', categoria: liquido >= 0 ? 'Venda em leilão' : 'Compra em leilão', centro_custo: 'Pecuária',
        descricao: `Leilão — ${[txt(r.percentual), txt(r.tipo), txt(r.lote) ? `lote ${r.lote}` : null, num(r.parcelas) ? `${num(r.parcelas)} parcelas` : null].filter(Boolean).join(' · ')}`,
        valor: Math.abs(liquido), pago: num(r.total_pago) ? 1 : 0
      });
      conta('lançamentos financeiros');
    }
    for (const r of aba('COFI')) {
      const valor = Math.abs(num(r['Valor Absoluto (R$)']) ?? num(r['Valor Título (R$)']) ?? 0);
      const dia = dt(r['Data Emissão']) ?? dt(r['Data Vencimento']);
      if (!valor || !dia) continue;
      const despesa = semAcento(r['Classificação Sintética']).includes('DESPESA');
      const pago = dt(r['Data Pagamento']);
      db.insert('lancamentos', {
        data: dia, tipo: despesa ? 'DESPESA' : 'RECEITA', categoria: txt(r['Conta Contábil Corrigida']) ?? txt(r['Conta Contábil']) ?? 'Outros',
        centro_custo: txt(r['Centro de Custos']), descricao: txt(r['Descrição']), valor,
        pessoa_id: pessoa(r['Fornecedor/Cliente'], r['Fornecedor/Cliente Código'], despesa ? 'FORNECEDOR' : 'CLIENTE'),
        vencimento: dt(r['Data Vencimento']), pago: pago ? 1 : 0, data_pagamento: pago
      });
      conta('lançamentos financeiros');
    }
    // Atendimentos veterinários → despesas
    for (const r of aba('ATVE')) {
      const dia = dt(r.data_servico);
      const valor = num(r.valor_km);
      if (!dia || !valor) continue;
      const pago = dt(r.data_pagamento);
      db.insert('lancamentos', {
        data: dia, tipo: 'DESPESA', categoria: 'Veterinário', centro_custo: 'Pecuária',
        descricao: [txt(r.afazeres), txt(r.tipo_visita) ? `visita ${String(txt(r.tipo_visita)).toLowerCase()}` : null].filter(Boolean).join(' — '),
        valor, pessoa_id: pessoa(r.veterinario, null, 'VETERINARIO'), vencimento: dia, pago: pago ? 1 : 0, data_pagamento: pago
      });
      conta('atendimentos veterinários');
    }
    // Contratos de parceria
    for (const [abaNome, tipo] of [['PAAG', 'PECUARIA'], ['PARU', 'RURAL']]) {
      for (const r of aba(abaNome)) {
        const descricao = txt(r.descricao);
        if (!descricao) continue;
        const obs = [num(r.kg_safra) ? `${num(r.kg_safra)} kg na safra` : null, num(r.receita_total) ? `receita total R$ ${num(r.receita_total)}` : null,
          num(r.despesa) ? `despesa R$ ${num(r.despesa)}` : null].filter(Boolean).join('; ');
        db.insert('parcerias', {
          tipo, proprietario_id: proprietario(r.parceiro), pessoa_id: (txt(r.parceiro) && txt(r.nome_parceiro) && (rel.apelidos ??= []).push([txt(r.parceiro), txt(r.nome_parceiro)]), pessoa(r.nome_parceiro, null, 'PARCEIRO')),
          descricao, item: txt(r.item_parceria), inicio: dt(r.data_inicio), fim: dt(r.data_encerramento), motivo_encerramento: txt(r.motivo_encerramento),
          qtde: num(r.qtde), peso_kg: num(r.peso_kg), observacao: obs || null
        });
        conta('parcerias');
      }
    }

    // ---- SIAPEC ----------------------------------------------------------------------
    const arqSiapec = acharArquivo(pasta, 'Controle Saldo SIAPEC');
    if (arqSiapec) {
      rel.arquivos.siapec = path.basename(arqSiapec);
      // Sem data informada, usa o último evento registrado na base (a data do arquivo costuma ser a do download)
      const dataRef = dataSiapec ?? db.value(`SELECT MAX(d) FROM (SELECT MAX(data) d FROM movimentacoes UNION ALL SELECT MAX(data) FROM pesagens
        UNION ALL SELECT MAX(data) FROM sanidade)`) ?? new Date().toISOString().slice(0, 10);
      rel.data_siapec = dataRef;
      const regs = abrirPlanilha(arqSiapec).registros('SIAPEC') ?? [];
      for (const r of regs) {
        if (semAcento(r.Origem) !== 'SIAPEC') continue;
        const fid = garantirFazenda(txt(r.Fazenda), null);
        const estrato = txt(r['Estratificação']);
        const saldo = num(r.Saldo);
        if (!fid || !estrato || saldo === null) continue;
        db.run(`INSERT INTO siapec_saldos (fazenda_id, estrato, saldo, data_referencia) VALUES (?, ?, ?, ?)
                ON CONFLICT (fazenda_id, estrato, data_referencia) DO UPDATE SET saldo = siapec_saldos.saldo + excluded.saldo`,
        fid, estrato.replace(/\s*,\s*/g, ','), Math.trunc(saldo), dataRef);
        conta('saldos SIAPEC');
      }
    }

    // ---- formulário de venda ------------------------------------------------------------
    const arqVenda = acharArquivo(pasta, 'Formulario Venda');
    if (arqVenda) {
      rel.arquivos.venda = path.basename(arqVenda);
      const fw = abrirPlanilha(arqVenda);
      const campos = {};
      for (const l of fw.linhas('Total') ?? []) {
        for (let i = 0; i < l.length - 1; i++) if (typeof l[i] === 'string' && l[i].trim().endsWith(':')) campos[semAcento(l[i]).replace(/:$/, '')] = l[i + 1];
      }
      const itens = (fw.registros('Pesagem') ?? []).filter((r) => num(r.Peso) > 0 && /REMESSA/i.test(String(r.Categoria ?? '')));
      if (itens.length) {
        const comprador = pessoa(campos.COMPRADOR, campos['CPF/CNPJ'], 'CLIENTE', {
          inscricao_estadual: campos['INSCRICAO ESTADUAL'] == null ? null : String(campos['INSCRICAO ESTADUAL']),
          fazenda: txt(campos['FAZENDA DESTINO']), cidade: txt(campos.CIDADE)?.split('/')[0] ?? null, uf: txt(campos.CIDADE)?.split('/')[1] ?? null
        });
        const dia = dt(campos.DATA) ?? dt(campos['DATA DA VENDA']);
        const preco = num(campos['PRECO DA @']) ?? num(itens[0]['R$ /@']);
        const vendaId = db.insert('vendas', {
          data: dia ?? new Date().toISOString().slice(0, 10), modalidade: semAcento(campos.MODALIDADE) === 'DOACAO' ? 'DOACAO' : 'VENDA',
          comprador_id: comprador, fazenda_origem_id: garantirFazenda(txt(campos['FAZENDA ORIGEM']), null), fazenda_destino: txt(campos['FAZENDA DESTINO']),
          descricao: [txt(campos['TIPO DE BOVINO']), txt(campos.LOTE)].filter(Boolean).join(' — '), preco_arroba: preco, status: 'CONCLUIDA',
          observacao: null
        });
        for (const r of itens) {
          const rem = Number(/(\d+)\s*a?\s*REMESSA/i.exec(String(r.Categoria))?.[1] ?? 1);
          db.insert('venda_itens', { venda_id: vendaId, animal_id: txt(r.ID) ? porCodigo.get(semAcento(r.ID)) ?? null : null, remessa: rem, peso_kg: num(r.Peso), valor: num(r['R$']) });
        }
        const total = itens.reduce((s, r) => s + (num(r['R$']) ?? 0), 0);
        if (total > 0) db.insert('lancamentos', { data: dia, tipo: 'RECEITA', categoria: 'Venda de animais', centro_custo: 'Pecuária', descricao: `Venda nº ${vendaId} — ${txt(campos['TIPO DE BOVINO']) ?? ''}`, valor: Math.round(total * 100) / 100, pessoa_id: comprador, venda_id: vendaId, pago: 0, vencimento: dia });
        conta('vendas (formulário)');
        conta('itens de venda', itens.length);
      }
    }

    // ---- desmames listados no resumo da estação sem registro individual -----------
    const arqEstacao = acharArquivo(pasta, 'Resumo Estacao');
    if (arqEstacao) {
      const linhas = abrirPlanilha(arqEstacao).linhas('Desmamas') ?? [];
      const cab = linhas.findIndex((l) => l.filter((x) => dt(x)).length > 3);
      if (cab >= 0) {
        const meses = linhas[cab].map((x) => dt(x));
        const conhecidos = new Set(aba('DESM').map((r) => String(r.numero)));
        const faltando = new Map();
        for (const l of linhas.slice(cab + 1)) {
          l.forEach((x, i) => {
            const nro = txt(x);
            if (!nro || !/^[A-Z]{0,5}\s?\d+$/i.test(String(nro).trim()) || /^0+$/.test(String(nro).trim())) return; // só números de animal (ignora assinaturas, notas e zeros)
            if (!nro || !meses[i] || /SEM N/i.test(nro) || conhecidos.has(String(nro)) || porNumero.has(String(nro))) return;
            if (!faltando.has(meses[i])) faltando.set(meses[i], []);
            faltando.get(meses[i]).push(String(nro));
          });
        }
        for (const [mes, nros] of faltando) {
          db.insert('ocorrencias', { data: mes, categoria: 'VERIFICAR', descricao: `Desmame em ${mes.slice(5, 7)}/${mes.slice(0, 4)} de crias sem cadastro: nº ${nros.join(', ')} — localizar e cadastrar.` });
          conta('ocorrências de desmames sem cadastro', 1);
        }
      }
    }

    // ---- eventos de animais sem cadastro → ocorrências a verificar -----------------
    for (const [chave, eventos] of orfaos) {
      const ordenados = eventos.filter((e) => e.dia).sort((a, b) => a.dia.localeCompare(b.dia));
      if (!ordenados.length) continue;
      const lista = ordenados.map((e) => `${e.dia.split('-').reverse().join('/')}: ${e.texto}`).join('; ');
      db.insert('ocorrencias', {
        data: ordenados[0].dia, categoria: 'VERIFICAR',
        descricao: `Animal ${chave} não consta no rebanho — localizar e cadastrar. Eventos: ${lista}`.slice(0, 1000)
      });
      conta('ocorrências de animais sem cadastro');
    }

    // ---- agrupa eventos em manejos (um por dia/ação) -------------------------------
    // Assim o histórico de manejos e o resumo de cada ida ao curral funcionam também para o passado.
    const agrupar = (tabela, tipo, chave, descricao) => {
      const grupos = db.all(`SELECT data, ${chave} AS k, COUNT(DISTINCT animal_id) qtde, ${descricao} AS descricao
                             FROM ${tabela} WHERE operacao_id IS NULL GROUP BY data, ${chave}`);
      for (const g of grupos) {
        const op = db.insert('operacoes', { tipo, data: g.data, qtde: g.qtde, descricao: g.descricao });
        db.run(`UPDATE ${tabela} SET operacao_id = ? WHERE operacao_id IS NULL AND data = ? AND ${chave} IS ?`, op, g.data, g.k);
      }
      conta('manejos (agrupados por dia)', grupos.length);
    };
    agrupar('movimentacoes', 'MOVIMENTAÇÃO', "''", "'Movimentação de lote e pasto'");
    agrupar('pesagens', 'PESAGEM', 'motivo', "'Pesagem' || COALESCE(' — ' || motivo, '')");
    agrupar('sanidade', 'SANIDADE', "''", "'Sanidade — ' || GROUP_CONCAT(DISTINCT produto)");
    agrupar('desmames', 'DESMAME', "''", "'Desmame'");

    for (const outra of ['Resumo Manejo', 'Suporte Manejo']) {
      const f = acharArquivo(pasta, outra);
      if (f) rel.avisos.push(`${path.basename(f)}: conferido: repete dados da base principal (sem informação nova).`);
    }
    const empresa = principal ? `Fazenda ${principal}` : null;
    if (empresa) db.run("UPDATE parametros SET valor = ? WHERE chave = 'nome_empresa'", empresa);
    return rel;
  });
}
