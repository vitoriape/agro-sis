// Regras do rebanho: tudo que antes era fórmula de planilha (idade, situação,
// inventário, resumo, UA e estratificação SIAPEC) é calculado aqui, a partir
// dos dados cadastrais e da data de referência. Nada disso é gravado no banco.

export const ESPECIES = {
  BO: 'Bovino',
  MB: 'Mini bovino',
  EQ: 'Equino',
  OV: 'Ovino'
};

/** Tipos por espécie: sexo, fase (cria = ainda não adulto) e se é matriz. */
export const TIPOS = {
  Vaca: { especie: 'BO', sexo: 'F', matriz: true },
  Novilha: { especie: 'BO', sexo: 'F', matriz: true },
  Bezerra: { especie: 'BO', sexo: 'F', cria: true },
  Touro: { especie: 'BO', sexo: 'M' },
  Garrote: { especie: 'BO', sexo: 'M' },
  Boi: { especie: 'BO', sexo: 'M' },
  Bezerro: { especie: 'BO', sexo: 'M', cria: true },
  'Mini Vaca': { especie: 'MB', sexo: 'F', matriz: true },
  'Mini Touro': { especie: 'MB', sexo: 'M' },
  'Mini Bezerra': { especie: 'MB', sexo: 'F', cria: true },
  'Mini Bezerro': { especie: 'MB', sexo: 'M', cria: true },
  'Égua': { especie: 'EQ', sexo: 'F', matriz: true },
  Cavalo: { especie: 'EQ', sexo: 'M' },
  Potra: { especie: 'EQ', sexo: 'F', cria: true },
  Potro: { especie: 'EQ', sexo: 'M', cria: true },
  Carneira: { especie: 'OV', sexo: 'F', matriz: true },
  Carneiro: { especie: 'OV', sexo: 'M' },
  Cordeira: { especie: 'OV', sexo: 'F', cria: true },
  Cordeiro: { especie: 'OV', sexo: 'M', cria: true }
};

export const SITUACOES = {
  VS: 'Vazia solteira',
  VP: 'Vazia parida',
  PS: 'Prenha solteira',
  PP: 'Prenha parida',
  IAs: 'Inseminada solteira',
  IAp: 'Inseminada parida',
  TEs: 'Transferida solteira',
  TEp: 'Transferida parida',
  TG: 'Reprodutor / macho adulto',
  BM: 'Cria mamando',
  BD: 'Cria desmamada'
};

const SITUACAO_INVENTARIO = {
  VS: 'VAZIAS SOLTEIRAS',
  VP: 'VAZIAS PARIDAS',
  PS: 'PRENHAS SOLTEIRAS',
  PP: 'PRENHAS PARIDAS',
  IAs: 'SOLTEIRAS INSEMINADAS',
  IAp: 'PARIDAS INSEMINADAS',
  TEs: 'SOLTEIRAS TRANSFERIDAS',
  TEp: 'PARIDAS TRANSFERIDAS'
};

/** Ordem de exibição das categorias-resumo (painel, inventário). */
export const CATEGORIAS = [
  'VACAS', 'RECEPTORAS', 'NOVILHAS', 'NOVILHAS RECRIA', 'DESCARTE', 'TOUROS', 'GARROTES',
  'BOIS', 'BEZERRAS', 'BEZERROS', 'MINI BOVINOS', 'EQUINOS', 'OVINOS'
];

export const ESTRATOS_BOVINOS = [
  'BOVINO,FEMEA,0 A 2 MESES',
  'BOVINO,FEMEA,3 A 8 MESES',
  'BOVINO,FEMEA,9 A 12 MESES',
  'BOVINO,FEMEA,13 A 24 MESES',
  'BOVINO,FEMEA,25 A 36 MESES',
  'BOVINO,FEMEA,ACIMA DE 36 MESES',
  'BOVINO,MACHO,0 A 12 MESES',
  'BOVINO,MACHO,13 A 24 MESES',
  'BOVINO,MACHO,25 A 36 MESES',
  'BOVINO,MACHO,ACIMA DE 36 MESES'
];

export function hoje() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Meses completos entre duas datas ISO (AAAA-MM-DD). */
export function mesesEntre(inicio, fim) {
  if (!inicio || !fim) return null;
  const [y1, m1, d1] = inicio.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = fim.slice(0, 10).split('-').map(Number);
  if (!y1 || !y2) return null;
  let meses = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) meses -= 1;
  return Math.max(0, meses);
}

export function idade(nascimento, referencia = hoje()) {
  const total = mesesEntre(nascimento, referencia);
  if (total === null) return null;
  const anos = Math.floor(total / 12);
  const meses = total % 12;
  return { anos, meses, totalMeses: total, texto: `${anos}a,${meses}m` };
}

/** Código de situação reprodutiva/fase (VS, PP, IAs, TG, BM...). */
export function situacao(animal) {
  const info = TIPOS[animal.tipo] ?? {};
  if (info.cria) return animal.desmamado ? 'BD' : 'BM';
  if (animal.sexo === 'M') return 'TG';
  const prefixo = { VAZIA: 'V', PRENHA: 'P', INSEMINADA: 'IA', TRANSFERIDA: 'TE' }[animal.situacao_prenhez || 'VAZIA'];
  const parida = animal.situacao_paridez === 'PARIDA';
  const maiusculo = prefixo.length === 1;
  return prefixo + (parida ? (maiusculo ? 'P' : 'p') : (maiusculo ? 'S' : 's'));
}

/**
 * Categoria-resumo e linha de inventário. A ordem das regras reproduz a
 * prioridade usada no controle original: prova > receptora > cria > macho >
 * descarte > recria > situação reprodutiva.
 */
export function classificar(animal) {
  const sit = situacao(animal);
  const tipo = animal.tipo;
  const info = TIPOS[tipo] ?? {};

  if (animal.especie === 'MB') return { categoria: 'MINI BOVINOS', inventario: plural(tipo) };
  if (animal.especie === 'EQ') return { categoria: 'EQUINOS', inventario: plural(tipo) };
  if (animal.especie === 'OV') return { categoria: 'OVINOS', inventario: plural(tipo) };

  if (animal.prova) {
    const femea = animal.sexo === 'F';
    return {
      categoria: femea ? 'BEZERRAS' : 'BEZERROS',
      inventario: `${femea ? 'BEZERRAS' : 'BEZERROS'} ${String(animal.prova).toUpperCase()} (PROVA)`
    };
  }
  if (animal.receptora) return { categoria: 'RECEPTORAS', inventario: 'RECEPTORAS TE' };
  if (info.cria) {
    const femea = animal.sexo === 'F';
    const base = femea ? 'BEZERRA' : 'BEZERRO';
    return {
      categoria: femea ? 'BEZERRAS' : 'BEZERROS',
      inventario: animal.desmamado ? `${base} 7-12M (DESMAMAD${femea ? 'A' : 'O'})` : `${base} 0-6M (MAMANDO)`
    };
  }
  if (tipo === 'Touro') return { categoria: 'TOUROS', inventario: 'TOUROS' };
  if (tipo === 'Garrote') return { categoria: 'GARROTES', inventario: 'GARROTES' };
  if (tipo === 'Boi') return { categoria: 'BOIS', inventario: 'BOIS' };
  if (animal.descarte) return { categoria: 'DESCARTE', inventario: 'ANIMAIS DE DESCARTE' };
  if (tipo === 'Novilha' && animal.recria) {
    return { categoria: 'NOVILHAS RECRIA', inventario: 'NOVILHAS RECRIA FORA DA ESTAÇÃO' };
  }
  if (tipo === 'Novilha') return { categoria: 'NOVILHAS', inventario: `NOVILHAS ${SITUACAO_INVENTARIO[sit]}` };
  if (tipo === 'Vaca') return { categoria: 'VACAS', inventario: `VACAS ${SITUACAO_INVENTARIO[sit]}` };
  return { categoria: 'SEM CATEGORIA', inventario: 'SEM CATEGORIA' };
}

function plural(tipo) {
  const p = {
    'Mini Vaca': 'MINI VACAS', 'Mini Touro': 'MINI TOUROS', 'Mini Bezerra': 'MINI BEZERRAS',
    'Mini Bezerro': 'MINI BEZERROS', 'Égua': 'ÉGUAS', Cavalo: 'CAVALOS', Potra: 'POTRAS',
    Potro: 'POTROS', Carneira: 'CARNEIRAS', Carneiro: 'CARNEIROS', Cordeira: 'CORDEIRAS',
    Cordeiro: 'CORDEIROS'
  };
  return p[tipo] ?? String(tipo).toUpperCase();
}

export const UA_PADRAO = {
  ua_touro: 1.8, ua_vaca: 1.15, ua_novilha: 1, ua_novilha_recria: 0.75, ua_garrote: 0.75,
  ua_bezerro: 0.25, ua_prova: 0.5, ua_mini_bovino: 0.5, ua_equino: 1, ua_ovino: 0.2
};

/** Unidade animal (UA) usada para lotação de pasto. */
export function unidadeAnimal(animal, p = UA_PADRAO) {
  const info = TIPOS[animal.tipo] ?? {};
  if (animal.especie === 'MB') return p.ua_mini_bovino;
  if (animal.especie === 'EQ') return info.cria ? p.ua_equino / 2 : p.ua_equino;
  if (animal.especie === 'OV') return p.ua_ovino;
  if (animal.prova) return p.ua_prova;
  if (info.cria) return p.ua_bezerro;
  switch (animal.tipo) {
    case 'Touro': return p.ua_touro;
    case 'Garrote': return p.ua_garrote;
    case 'Boi': return p.ua_vaca;
    case 'Novilha': return animal.recria ? p.ua_novilha_recria : p.ua_novilha;
    default: return p.ua_vaca;
  }
}

/** Estrato de declaração de saldo no SIAPEC (sexo × faixa etária). */
export function estratoSiapec(animal, referencia = hoje()) {
  const m = mesesEntre(animal.nascimento, referencia);
  const especie = animal.especie === 'EQ' ? 'EQUINO' : animal.especie === 'OV' ? 'OVINO' : 'BOVINO';
  const sexo = animal.sexo === 'M' ? 'MACHO' : 'FEMEA';
  if (especie !== 'BOVINO') return `${especie},${sexo}`;
  if (m === null) return `BOVINO,${sexo},SEM DATA DE NASCIMENTO`;
  if (sexo === 'MACHO') {
    if (m < 12) return 'BOVINO,MACHO,0 A 12 MESES';
    if (m < 24) return 'BOVINO,MACHO,13 A 24 MESES';
    if (m < 36) return 'BOVINO,MACHO,25 A 36 MESES';
    return 'BOVINO,MACHO,ACIMA DE 36 MESES';
  }
  if (m <= 2) return 'BOVINO,FEMEA,0 A 2 MESES';
  if (m <= 8) return 'BOVINO,FEMEA,3 A 8 MESES';
  if (m < 12) return 'BOVINO,FEMEA,9 A 12 MESES';
  if (m < 24) return 'BOVINO,FEMEA,13 A 24 MESES';
  if (m < 36) return 'BOVINO,FEMEA,25 A 36 MESES';
  return 'BOVINO,FEMEA,ACIMA DE 36 MESES';
}

export function arrobas(pesoKg, kgPorArroba = 30) {
  if (pesoKg === null || pesoKg === undefined || pesoKg === '') return null;
  return Math.round((Number(pesoKg) / kgPorArroba) * 100) / 100;
}

/** Acrescenta ao registro do animal todos os campos calculados. */
export function derivar(animal, { parametros = UA_PADRAO, referencia = hoje() } = {}) {
  const ref = animal.status === 'BAIXADO' && animal.saida && animal.saida < referencia ? animal.saida : referencia;
  const id = idade(animal.nascimento, ref);
  const { categoria, inventario } = classificar(animal);
  const kg = Number(parametros.kg_por_arroba) || 30;
  return {
    ...animal,
    idade: id?.texto ?? null,
    idade_meses: id?.totalMeses ?? null,
    situacao: situacao(animal),
    categoria,
    inventario,
    ua: unidadeAnimal(animal, parametros),
    estrato_siapec: estratoSiapec(animal, ref),
    peso_arroba: arrobas(animal.peso_atual, kg)
  };
}

/** Promoção automática de fase pela idade (bezerro → garrote/novilha). */
export function tipoSugeridoPelaIdade(animal, referencia = hoje()) {
  const m = mesesEntre(animal.nascimento, referencia);
  if (m === null || animal.especie !== 'BO') return animal.tipo;
  if (animal.tipo === 'Bezerra' && m >= 12) return 'Novilha';
  if (animal.tipo === 'Bezerro' && m >= 12) return 'Garrote';
  return animal.tipo;
}
