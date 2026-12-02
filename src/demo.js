// Dados de demonstração 100% fictícios, gerados de forma determinística e
// relativos à data de hoje (para que alertas e agenda tenham conteúdo).
import { hoje } from './domain/rebanho.js';
import { criarAnimal } from './api/animais.js';
import { registrarManejo, registrarNascimento } from './api/manejos.js';
import { salvarVenda, concluirVenda } from './api/vendas.js';
import { somarDias } from './api/reproducao.js';
import { carregarAnimais } from './api/animais.js';
import { rebanhoNaData } from './api/siapec.js';

function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function carregarDemo(db, { referencia = hoje() } = {}) {
  const rnd = prng(20240501);
  const entre = (a, b) => a + rnd() * (b - a);
  const inteiro = (a, b) => Math.floor(entre(a, b + 1));
  const escolher = (lista) => lista[Math.floor(rnd() * lista.length)];
  const dias = (n) => somarDias(referencia, n);
  const ano = Number(referencia.slice(0, 4));
  const mes = Number(referencia.slice(5, 7));
  const y = mes >= 10 ? ano : ano - 1; // ano de início da estação atual

  return db.tx(() => {
    db.run("UPDATE parametros SET valor = 'Fazenda Boa Esperança' WHERE chave = 'nome_empresa'");
    // ---- cadastros ----------------------------------------------------------
    const faz = {
      BE: db.insert('fazendas', { codigo: 'BE', nome: 'Fazenda Boa Esperança', municipio: 'Vale do Sol', uf: 'MG', area_ha: 860 }),
      SL: db.insert('fazendas', { codigo: 'SL', nome: 'Fazenda Santa Luzia', municipio: 'Vale do Sol', uf: 'MG', area_ha: 310 }),
      RC: db.insert('fazendas', { codigo: 'RC', nome: 'Fazenda Rio Claro', municipio: 'Pedra Branca', uf: 'MG', area_ha: 190 })
    };
    const pq = {};
    const novoPiquete = (f, nome, area) => (pq[nome] = db.insert('piquetes', { fazenda_id: faz[f], nome, area_ha: area }));
    for (let i = 1; i <= 6; i++) novoPiquete('BE', `CABECEIRA 0${i}`, inteiro(45, 80));
    for (let i = 1; i <= 4; i++) novoPiquete('BE', `BAIXADA 0${i}`, inteiro(30, 55));
    novoPiquete('BE', 'SEDE 01', 12);
    novoPiquete('BE', 'MATERNIDADE', 18);
    for (let i = 1; i <= 4; i++) novoPiquete('SL', `MORRO 0${i}`, inteiro(35, 60));
    novoPiquete('SL', 'REPRESA 01', 40);
    for (let i = 1; i <= 3; i++) novoPiquete('RC', `VÁRZEA 0${i}`, inteiro(40, 60));

    const lote = {};
    for (const nome of ['MATRIZES ESTAÇÃO', 'VACAS PARIDAS', 'NOVILHAS RECRIA', 'NOVILHAS ESTAÇÃO', 'RECEPTORAS', 'TOUROS',
      'GARROTES', 'DESCARTE', 'PARCERIA SILVA', 'BEZERROS DESMAMADOS']) {
      lote[nome] = db.insert('lotes', { nome });
    }
    const dono = db.insert('proprietarios', { nome: 'Boa Esperança', parceiro: 0 });
    const silvaPessoa = db.insert('pessoas', { nome: 'João Batista Silva', papel: 'PARCEIRO', tipo_pessoa: 'PF', cidade: 'Vale do Sol', uf: 'MG' });
    const parceiro = db.insert('proprietarios', { nome: 'João Silva', parceiro: 1, pessoa_id: silvaPessoa });
    const frigo = db.insert('pessoas', { nome: 'Frigorífico Vale Verde Ltda', papel: 'CLIENTE', tipo_pessoa: 'PJ', cidade: 'Pedra Branca', uf: 'MG' });
    const serra = db.insert('pessoas', { nome: 'Agropecuária Serra Azul', papel: 'CLIENTE', tipo_pessoa: 'PJ', fazenda: 'Fazenda Serra Azul', cidade: 'Monte Alto', uf: 'MG' });
    db.insert('pessoas', { nome: 'Casa do Criador Insumos', papel: 'FORNECEDOR', tipo_pessoa: 'PJ', cidade: 'Vale do Sol', uf: 'MG' });
    db.insert('pessoas', { nome: 'Dra. Ana Lima', papel: 'VETERINARIO', tipo_pessoa: 'PF', cidade: 'Vale do Sol', uf: 'MG' });

    const estAnt = db.insert('estacoes', { codigo: `${String(y - 1).slice(2)}-${String(y).slice(2)}`, inicio: `${y - 1}-10-01`, fim: `${y}-03-31` });
    const estAtual = db.insert('estacoes', { codigo: `${String(y).slice(2)}-${String(y + 1).slice(2)}`, inicio: `${y}-10-01`, fim: `${y + 1}-03-31` });

    // ---- rebanho base (todos entram antes da estação anterior) ---------------
    let seq = 1000;
    const brinco = () => `982000${String(400000000 + seq).padStart(9, '0')}`;
    const entradaBase = `${y - 1}-06-01`;
    const novo = (dados) => {
      seq += 1;
      return criarAnimal(db, {
        numero: String(seq), bottom: brinco(), proprietario_id: dono, entrada: entradaBase,
        tipo_entrada: 'Nascimento', ...dados
      }).id;
    };
    const nasc = (anosMin, anosMax) => somarDias(`${y - 1}-06-01`, -Math.round(entre(anosMin, anosMax) * 365));
    const grupos = { vacas: [], novilhas: [], recria: [], receptoras: [], touros: [], garrotes: [], parceria: [] };

    for (let i = 0; i < 110; i++) {
      grupos.vacas.push(novo({ tipo: 'Vaca', raca: rnd() < 0.85 ? 'Nelore' : 'Nelore Mocho', grau_sangue: rnd() < 0.15 ? 'PO' : 'CO', nascimento: nasc(3, 10), lote_id: lote['MATRIZES ESTAÇÃO'], piquete_id: pq[`CABECEIRA 0${inteiro(1, 3)}`] }));
    }
    for (let i = 0; i < 30; i++) {
      grupos.novilhas.push(novo({ tipo: 'Novilha', raca: 'Nelore', grau_sangue: 'CO', nascimento: nasc(1.9, 2.4), lote_id: lote['NOVILHAS ESTAÇÃO'], piquete_id: pq['CABECEIRA 04'] }));
    }
    for (let i = 0; i < 28; i++) {
      grupos.recria.push(novo({ tipo: 'Novilha', raca: escolher(['Nelore', 'Nelore', 'Angus x Nelore']), grau_sangue: 'CO', nascimento: nasc(1.0, 1.4), recria: 1, lote_id: lote['NOVILHAS RECRIA'], piquete_id: pq[`MORRO 0${inteiro(1, 2)}`] }));
    }
    for (let i = 0; i < 26; i++) {
      grupos.receptoras.push(novo({ tipo: 'Vaca', raca: 'Mestiça', grau_sangue: '1/2', nascimento: nasc(3, 8), receptora: 1, lote_id: lote.RECEPTORAS, piquete_id: pq['BAIXADA 01'], tipo_entrada: 'Compra', fornecedor: 'Leilão regional', valor_aquisicao: inteiro(3800, 4600) }));
    }
    for (let i = 0; i < 5; i++) {
      grupos.touros.push(novo({ tipo: 'Touro', raca: escolher(['Nelore', 'Angus']), grau_sangue: 'PO', nascimento: nasc(3, 7), lote_id: lote.TOUROS, piquete_id: pq['SEDE 01'], nome: escolher(['Imperador', 'Faraó', 'Trovão', 'Barão', 'Sultão']) + ' ' + (i + 1) }));
    }
    for (let i = 0; i < 24; i++) {
      grupos.garrotes.push(novo({ tipo: 'Garrote', raca: escolher(['Nelore', 'Angus x Nelore']), grau_sangue: 'CO', nascimento: nasc(1.1, 1.7), lote_id: lote.GARROTES, piquete_id: pq[`VÁRZEA 0${inteiro(1, 3)}`] }));
    }
    for (let i = 0; i < 18; i++) {
      grupos.parceria.push(novo({ tipo: 'Vaca', raca: 'Mestiça', grau_sangue: '1/2', nascimento: nasc(4, 9), proprietario_id: parceiro, tipo_entrada: 'Parceria', fornecedor: 'João Silva', lote_id: lote['PARCERIA SILVA'], piquete_id: pq['REPRESA 01'] }));
    }
    const pesoBase = new Map();
    const todos = Object.values(grupos).flat();
    const tipoDe = new Map(db.all('SELECT id, tipo, recria FROM animais').map((a) => [a.id, a]));
    for (const aid of todos) {
      const a = tipoDe.get(aid);
      pesoBase.set(aid, a.tipo === 'Touro' ? entre(700, 900) : a.tipo === 'Garrote' ? entre(240, 300) : a.recria ? entre(230, 280) : a.tipo === 'Novilha' ? entre(330, 380) : entre(400, 520));
    }
    const pesar = (dataP, ids, motivo, ganho) => registrarManejo(db, {
      data: dataP, descricao: `Pesagem — ${motivo}`, animais: ids,
      pesagem: { motivo, pesos: Object.fromEntries(ids.map((aid) => {
        const p = pesoBase.get(aid) + ganho(aid);
        pesoBase.set(aid, p);
        return [aid, Math.round(p)];
      })) }
    });

    // ---- linha do tempo -----------------------------------------------------
    pesar(`${y - 1}-06-10`, todos, 'Acompanhamento', () => 0);
    registrarManejo(db, {
      data: `${y - 1}-06-10`, descricao: 'Vacinação semestral', animais: todos,
      sanidade: [
        { categoria: 'Vacina', produto: 'Clostridiose', marca: 'Polivalente 10' },
        { categoria: 'Vermífugo', produto: 'Ivermectina 1%', marca: 'Genérico', dose: '1 ml / 50 kg' }
      ]
    });
    registrarManejo(db, {
      data: `${y - 1}-09-20`, descricao: 'Raiva + mosca', animais: todos,
      sanidade: [{ categoria: 'Vacina', produto: 'Raiva' }, { categoria: 'Antiparasitário', produto: 'Pour on', marca: 'Genérico' }]
    });

    // Estação anterior: IATF I, IATF II (ressinc.), TE e repasse com touro
    const protocolo = (codigo, tipo, est, d0) => db.insert('protocolos', { codigo, tipo, estacao_id: est, data_d0: d0, data_d8: somarDias(d0, 8), data_iatf: tipo === 'MN' ? null : somarDias(d0, 10) });
    const pIatf1 = protocolo(`IATF I ${String(y - 1).slice(2)}`, 'IATF', estAnt, `${y - 1}-10-15`);
    const pTe1 = protocolo(`TE I ${String(y - 1).slice(2)}`, 'TE', estAnt, `${y - 1}-10-20`);
    const pIatf2 = protocolo(`IATF II ${String(y - 1).slice(2)}`, 'IATF', estAnt, `${y - 1}-11-25`);
    const pMn = protocolo(`MN ${String(y - 1).slice(2)}-${String(y).slice(2)}`, 'MN', estAnt, `${y - 1}-12-20`);

    const matrizes = [...grupos.vacas, ...grupos.novilhas];
    const refugos1 = Object.fromEntries(matrizes.filter(() => rnd() < 0.05).map((aid) => [aid, escolher(['CISTO', 'SCORE BAIXO', 'FOLÍCULO'])]));
    registrarManejo(db, { data: `${y - 1}-10-15`, descricao: 'D0 IATF I', animais: matrizes, reproducao: { acao: 'PROTOCOLO', protocolo_id: pIatf1, refugos: refugos1 } });
    const servidas1 = matrizes.filter((aid) => !refugos1[aid]);
    registrarManejo(db, { data: `${y - 1}-10-25`, descricao: 'IATF I', animais: servidas1, reproducao: { acao: 'COBERTURA', tipo_cobertura: 'IA', protocolo_id: pIatf1, touros: Object.fromEntries(servidas1.map((aid) => [aid, escolher(['REM Herói FIV', 'Jaguar da Serra', 'Angus Black Power'])])) } });
    registrarManejo(db, { data: `${y - 1}-10-20`, descricao: 'D0 receptoras', animais: grupos.receptoras, reproducao: { acao: 'PROTOCOLO', protocolo_id: pTe1 } });
    const refugosTe = Object.fromEntries(grupos.receptoras.filter(() => rnd() < 0.15).map((aid) => [aid, escolher(['CORPO LÚTEO AUSENTE', 'CÉRVIX DEFEITUOSA'])]));
    registrarManejo(db, { data: `${y - 1}-10-29`, descricao: 'Transferência de embriões', animais: grupos.receptoras, reproducao: { acao: 'COBERTURA', tipo_cobertura: 'TE', protocolo_id: pTe1, touro: 'Embrião FIV — Doadora Estrela x Jaguar', raca_cobertura: 'Nelore', refugos: refugosTe } });

    const diagnosticar = (dataD, ids, taxa, protocoloId, descricao) => {
      const diagnosticos = {};
      const sexagens = {};
      for (const aid of ids) {
        diagnosticos[aid] = rnd() < taxa ? 'PRENHA' : 'VAZIA';
        if (diagnosticos[aid] === 'PRENHA' && rnd() < 0.5) sexagens[aid] = rnd() < 0.5 ? 'MACHO' : 'FEMEA';
      }
      registrarManejo(db, { data: dataD, descricao, animais: ids, reproducao: { acao: 'DIAGNÓSTICO', protocolo_id: protocoloId, diagnosticos, sexagens } });
      return ids.filter((aid) => diagnosticos[aid] === 'PRENHA');
    };
    const prenhas1 = diagnosticar(`${y - 1}-11-25`, servidas1, 0.55, pIatf1, 'Diagnóstico IATF I (30 dias)');
    const vazias1 = servidas1.filter((aid) => !prenhas1.includes(aid));
    const transferidas = grupos.receptoras.filter((aid) => !refugosTe[aid]);
    const prenhasTe = diagnosticar(`${y - 1}-11-28`, transferidas, 0.45, pTe1, 'Diagnóstico TE');

    registrarManejo(db, { data: `${y - 1}-11-25`, descricao: 'D0 ressincronização', animais: vazias1, reproducao: { acao: 'PROTOCOLO', protocolo_id: pIatf2 } });
    registrarManejo(db, { data: `${y - 1}-12-05`, descricao: 'IATF II', animais: vazias1, reproducao: { acao: 'COBERTURA', tipo_cobertura: 'IA', protocolo_id: pIatf2, touro: 'Jaguar da Serra', raca_cobertura: 'Nelore' } });
    const prenhas2 = diagnosticar(`${y}-01-08`, vazias1, 0.5, pIatf2, 'Diagnóstico IATF II');
    const vazias2 = vazias1.filter((aid) => !prenhas2.includes(aid));
    registrarManejo(db, { data: `${y - 1}-12-20`, descricao: 'Repasse com touros', animais: vazias2, reproducao: { acao: 'COBERTURA', tipo_cobertura: 'MONTA', protocolo_id: pMn, touro: 'Touros do lote', raca_cobertura: 'Nelore' } });
    const prenhasMn = diagnosticar(`${y}-03-05`, vazias2, 0.6, pMn, 'Toque final da estação');

    // Perdas gestacionais
    const abortos = [...prenhas1, ...prenhas2].filter(() => rnd() < 0.04);
    if (abortos.length) registrarManejo(db, { data: `${y}-04-10`, descricao: 'Reconfirmação de prenhez', animais: abortos, reproducao: { acao: 'DIAGNÓSTICO', diagnostico: 'ABORTOU' } });

    pesar(`${y}-02-15`, todos, 'Acompanhamento', (aid) => (tipoDe.get(aid).tipo === 'Touro' ? entre(-10, 20) : entre(25, 70)));

    // Descarte das vacas vazias no fim da estação
    const vaziasFinais = vazias2.filter((aid) => !prenhasMn.includes(aid));
    registrarManejo(db, {
      data: `${y}-03-10`, descricao: 'Apartação de descarte', animais: vaziasFinais,
      descarte: { tipo: 'VENDA', motivo: 'ÍNDICE REPRODUTIVO', previsao: `${y}-05-30` }, movimentacao: { lote_id: lote.DESCARTE, piquete_id: pq['BAIXADA 03'] }
    });

    // Nascimentos (gestação ~285 dias)
    const coberturas = new Map(db.all("SELECT animal_id, data_cobertura FROM reproducao WHERE status = 'PRENHA'").map((r) => [r.animal_id, r.data_cobertura]));
    const nascimentos = [...coberturas.entries()]
      .map(([mae, cob]) => ({ mae, data: somarDias(cob, inteiro(278, 292)) }))
      .filter((n) => n.data <= referencia)
      .sort((a, b) => a.data.localeCompare(b.data));
    const crias = [];
    for (const n of nascimentos) {
      const sex = db.get("SELECT sexagem FROM reproducao WHERE animal_id = ? AND status = 'PRENHA' ORDER BY id DESC LIMIT 1", n.mae)?.sexagem;
      const sexo = sex ? (sex === 'FEMEA' ? 'F' : 'M') : rnd() < 0.5 ? 'F' : 'M';
      const cria = registrarNascimento(db, { mae_id: n.mae, data: n.data, sexo, peso_kg: Math.round(entre(27, 38)) });
      crias.push(cria.id);
      pesoBase.set(cria.id, cria.peso_atual ?? 32);
      tipoDe.set(cria.id, { tipo: cria.tipo });
    }
    const maes = nascimentos.map((n) => n.mae);
    if (maes.length) registrarManejo(db, { data: nascimentos[nascimentos.length - 1].data, descricao: 'Vacas paridas para maternidade', animais: [...maes.filter((m) => db.value('SELECT status FROM animais WHERE id = ?', m) === 'ATIVO'), ...crias], movimentacao: { lote_id: lote['VACAS PARIDAS'], piquete_id: pq.MATERNIDADE } });

    // Venda concluída das vacas de descarte
    const descartadas = carregarAnimais(db, { lote_id: lote.DESCARTE });
    if (descartadas.length) {
      const v = salvarVenda(db, {
        data: `${y}-05-28`, modalidade: 'VENDA', comprador_id: frigo, fazenda_origem_id: faz.BE, fazenda_destino: 'Abate',
        descricao: 'Vacas de descarte', nota_fiscal: '000.412', gta: 'MG-118230', preco_arroba: 268,
        itens: descartadas.map((a) => ({ animal_id: a.id, remessa: 1, peso_kg: Math.round(entre(410, 480)) }))
      });
      concluirVenda(db, v.venda.id);
      db.run('UPDATE lancamentos SET pago = 1, data_pagamento = ? WHERE venda_id = ?', `${y}-06-15`, v.venda.id);
    }

    // Recria cresce; garrotes ganham peso
    const ativosAgora = () => carregarAnimais(db, {}).map((a) => a.id);
    pesar(`${y}-07-20`, ativosAgora().filter((aid) => !crias.includes(aid)), 'Acompanhamento', (aid) => (tipoDe.get(aid)?.tipo === 'Garrote' ? entre(60, 90) : entre(10, 45)));

    // Vacinação de bezerras contra brucelose (3 a 8 meses)
    const bezerras = carregarAnimais(db, { tipo: 'Bezerra' }).filter((a) => a.idade_meses >= 3).map((a) => a.id);
    if (bezerras.length) registrarManejo(db, { data: dias(-20), descricao: 'Brucelose B19', animais: bezerras, sanidade: [{ categoria: 'Vacina', produto: 'Brucelose', marca: 'B19', lote_produto: 'L2309' }] });

    // Estação atual
    const pIatfAtual = protocolo(`IATF I ${String(y).slice(2)}`, 'IATF', estAtual, dias(-48));
    protocolo(`IATF II ${String(y).slice(2)}`, 'IATF', estAtual, dias(4));
    const matrizesAtuais = carregarAnimais(db, { situacao: 'VS|VP' })
      .filter((a) => ['VACAS', 'NOVILHAS'].includes(a.categoria) && a.proprietario_id === dono).map((a) => a.id);
    if (matrizesAtuais.length) {
      registrarManejo(db, { data: dias(-48), descricao: 'D0 IATF I', animais: matrizesAtuais, reproducao: { acao: 'PROTOCOLO', protocolo_id: pIatfAtual } });
      registrarManejo(db, { data: dias(-38), descricao: 'IATF I', animais: matrizesAtuais, reproducao: { acao: 'COBERTURA', tipo_cobertura: 'IA', protocolo_id: pIatfAtual, touro: 'REM Herói FIV', raca_cobertura: 'Nelore' } });
      const diagnosticadas = matrizesAtuais.slice(0, Math.floor(matrizesAtuais.length * 0.7));
      diagnosticar(dias(-6), diagnosticadas, 0.58, pIatfAtual, 'Diagnóstico IATF I (30 dias)');
    }
    const nascidoEm = new Map(db.all('SELECT id, nascimento FROM animais WHERE nascimento IS NOT NULL').map((a) => [a.id, a.nascimento]));
    const diaPesagem = dias(-6);
    pesar(diaPesagem, ativosAgora().filter((aid) => !crias.includes(aid) || nascidoEm.get(aid) < somarDias(diaPesagem, -20)), 'Acompanhamento', (aid) => {
      if (!crias.includes(aid)) return entre(5, 35);
      const idadeDias = (Date.parse(diaPesagem) - Date.parse(nascidoEm.get(aid))) / 86400000;
      return 32 + idadeDias * entre(0.7, 0.95) - pesoBase.get(aid);
    });

    // Ocorrências
    const amostra = ativosAgora();
    const ocorr = [
      ['VERIFICAR', 'Perdeu o brinco eletrônico — reaplicar no próximo manejo', 0],
      ['VERIFICAR', 'Número visual ilegível; conferir com o bottom', 0],
      ['VERIFICAR', 'Mancando da pata traseira esquerda', 0],
      ['VERIFICAR', 'Conferir proprietário: possível animal da parceria', 0],
      ['OBSERVACAO', 'Vaca brava no tronco', 0],
      ['VERIFICAR', 'Bezerro sem identificação ao pé da vaca', 1]
    ];
    for (const [categoria, descricao, resolvida] of ocorr) {
      db.insert('ocorrencias', {
        animal_id: escolher(amostra), data: dias(-inteiro(2, 40)), categoria, descricao,
        resolvida, resolucao: resolvida ? 'Identificado e brincado' : null, data_resolucao: resolvida ? dias(-1) : null
      });
    }
    // Decisões de descarte em aberto, com saída prevista
    const candidatas = carregarAnimais(db, { categoria: 'VACAS' }).filter((a) => a.idade_meses > 96).slice(0, 6).map((a) => a.id);
    if (candidatas.length) registrarManejo(db, { data: dias(-15), descricao: 'Avaliação de descarte', animais: candidatas, descarte: { tipo: 'VENDA', motivo: 'IDADE', previsao: dias(20) } });

    // Venda aberta de garrotes em duas remessas
    const garrotes = carregarAnimais(db, { tipo: 'Garrote' }).slice(0, 16);
    if (garrotes.length) {
      salvarVenda(db, {
        data: dias(10), modalidade: 'VENDA', comprador_id: serra, fazenda_origem_id: faz.RC, fazenda_destino: 'Fazenda Serra Azul',
        descricao: 'Garrotes para recria', preco_arroba: 305,
        itens: garrotes.map((a, i) => ({ animal_id: a.id, remessa: i < 8 ? 1 : 2, peso_kg: a.peso_atual }))
      });
    }

    // SIAPEC: saldo declarado há 60 dias, com pequenas diferenças
    const declaracao = dias(-60);
    for (const f of Object.values(faz)) {
      const cont = {};
      for (const a of rebanhoNaData(db, declaracao, { fazenda_id: f })) cont[a.estrato_siapec] = (cont[a.estrato_siapec] ?? 0) + 1;
      for (const [estrato, n] of Object.entries(cont)) {
        db.insert('siapec_saldos', { fazenda_id: f, estrato, saldo: Math.max(0, n + (rnd() < 0.25 ? inteiro(-3, 3) : 0)), data_referencia: declaracao });
      }
    }

    // Receitas avulsas (vendas anteriores ao uso do sistema e arrendamento)
    db.insert('lancamentos', { data: dias(-300), tipo: 'RECEITA', categoria: 'Venda de animais', centro_custo: 'Pecuária', descricao: 'Bezerros desmamados da safra anterior (82 cab.)', valor: 198400, pessoa_id: serra, pago: 1, data_pagamento: dias(-290) });
    db.insert('lancamentos', { data: dias(-120), tipo: 'RECEITA', categoria: 'Venda de animais', centro_custo: 'Pecuária', descricao: 'Novilhas excedentes (30 cab.)', valor: 112500, pessoa_id: serra, pago: 1, data_pagamento: dias(-110) });
    for (let m = -11; m <= 0; m += 3) db.insert('lancamentos', { data: somarDias(referencia, m * 30), tipo: 'RECEITA', categoria: 'Arrendamento', centro_custo: 'Administração', descricao: 'Arrendamento de pasto — trimestre', valor: 14000, pago: m < 0 ? 1 : 0, data_pagamento: m < 0 ? somarDias(referencia, m * 30) : null });

    // Despesas mensais
    const insumos = db.value("SELECT id FROM pessoas WHERE nome = 'Casa do Criador Insumos'");
    for (let m = -11; m <= 0; m++) {
      const base = somarDias(referencia, m * 30);
      db.insert('lancamentos', { data: base, tipo: 'DESPESA', categoria: 'Mão de obra', centro_custo: 'Pecuária', descricao: 'Folha de pagamento', valor: 11800, pago: 1, data_pagamento: base });
      db.insert('lancamentos', { data: base, tipo: 'DESPESA', categoria: 'Nutrição', centro_custo: 'Pecuária', descricao: 'Sal mineral e proteinado', valor: Math.round(entre(6000, 11000)), pessoa_id: insumos, pago: m < 0 ? 1 : 0, data_pagamento: m < 0 ? base : null, vencimento: somarDias(base, 30) });
      if (m % 3 === 0) db.insert('lancamentos', { data: base, tipo: 'DESPESA', categoria: 'Sanidade', centro_custo: 'Pecuária', descricao: 'Vacinas e medicamentos', valor: Math.round(entre(3000, 7000)), pessoa_id: insumos, pago: 1, data_pagamento: base });
    }

    return { animais: db.value('SELECT COUNT(*) FROM animais') };
  });
}
