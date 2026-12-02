import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idade, situacao, classificar, unidadeAnimal, estratoSiapec, arrobas, tipoSugeridoPelaIdade, mesesEntre } from '../src/domain/rebanho.js';

const vaca = (extra = {}) => ({ especie: 'BO', tipo: 'Vaca', sexo: 'F', situacao_prenhez: 'VAZIA', situacao_paridez: 'SOLTEIRA', desmamado: 1, ...extra });

test('idade em anos e meses completos', () => {
  assert.deepEqual(idade('2020-08-30', '2024-08-29'), { anos: 3, meses: 11, totalMeses: 47, texto: '3a,11m' });
  assert.equal(idade('2020-08-30', '2024-08-30').texto, '4a,0m');
  assert.equal(idade(null), null);
  assert.equal(mesesEntre('2024-01-31', '2024-02-29'), 0);
});

test('código de situação segue a convenção das planilhas', () => {
  assert.equal(situacao(vaca()), 'VS');
  assert.equal(situacao(vaca({ situacao_paridez: 'PARIDA' })), 'VP');
  assert.equal(situacao(vaca({ situacao_prenhez: 'PRENHA' })), 'PS');
  assert.equal(situacao(vaca({ situacao_prenhez: 'PRENHA', situacao_paridez: 'PARIDA' })), 'PP');
  assert.equal(situacao(vaca({ situacao_prenhez: 'INSEMINADA' })), 'IAs');
  assert.equal(situacao(vaca({ situacao_prenhez: 'TRANSFERIDA', situacao_paridez: 'PARIDA' })), 'TEp');
  assert.equal(situacao({ especie: 'BO', tipo: 'Touro', sexo: 'M' }), 'TG');
  assert.equal(situacao({ especie: 'BO', tipo: 'Bezerro', sexo: 'M', desmamado: 0 }), 'BM');
  assert.equal(situacao({ especie: 'BO', tipo: 'Bezerra', sexo: 'F', desmamado: 1 }), 'BD');
});

test('categoria respeita a prioridade prova > receptora > cria > macho > descarte > recria', () => {
  assert.deepEqual(classificar(vaca({ prova: 'Ranch Sorting', receptora: 1 })), { categoria: 'BEZERRAS', inventario: 'BEZERRAS RANCH SORTING (PROVA)' });
  assert.equal(classificar(vaca({ receptora: 1, descarte: 1 })).categoria, 'RECEPTORAS');
  assert.equal(classificar(vaca({ descarte: 1 })).categoria, 'DESCARTE');
  assert.deepEqual(classificar(vaca({ tipo: 'Novilha', recria: 1 })), { categoria: 'NOVILHAS RECRIA', inventario: 'NOVILHAS RECRIA FORA DA ESTAÇÃO' });
  assert.equal(classificar(vaca({ situacao_prenhez: 'PRENHA' })).inventario, 'VACAS PRENHAS SOLTEIRAS');
  assert.equal(classificar(vaca({ tipo: 'Novilha', situacao_prenhez: 'INSEMINADA', situacao_paridez: 'PARIDA' })).inventario, 'NOVILHAS PARIDAS INSEMINADAS');
  assert.equal(classificar({ especie: 'BO', tipo: 'Bezerra', sexo: 'F', desmamado: 0 }).inventario, 'BEZERRA 0-6M (MAMANDO)');
  assert.equal(classificar({ especie: 'BO', tipo: 'Touro', sexo: 'M', descarte: 1 }).categoria, 'TOUROS');
  assert.equal(classificar({ especie: 'EQ', tipo: 'Égua', sexo: 'F' }).categoria, 'EQUINOS');
});

test('unidade animal por categoria', () => {
  assert.equal(unidadeAnimal(vaca()), 1.15);
  assert.equal(unidadeAnimal({ especie: 'BO', tipo: 'Touro', sexo: 'M' }), 1.8);
  assert.equal(unidadeAnimal({ especie: 'BO', tipo: 'Garrote', sexo: 'M' }), 0.75);
  assert.equal(unidadeAnimal(vaca({ tipo: 'Novilha', recria: 1 })), 0.75);
  assert.equal(unidadeAnimal(vaca({ tipo: 'Novilha' })), 1);
  assert.equal(unidadeAnimal({ especie: 'BO', tipo: 'Bezerro', sexo: 'M' }), 0.25);
  assert.equal(unidadeAnimal(vaca({ prova: 'Ranch Sorting' })), 0.5);
});

test('estratos SIAPEC nas bordas das faixas', () => {
  const f = (nasc) => estratoSiapec({ especie: 'BO', sexo: 'F', nascimento: nasc }, '2024-12-15');
  const m = (nasc) => estratoSiapec({ especie: 'BO', sexo: 'M', nascimento: nasc }, '2024-12-15');
  assert.equal(f('2024-10-15'), 'BOVINO,FEMEA,0 A 2 MESES');
  assert.equal(f('2024-09-15'), 'BOVINO,FEMEA,3 A 8 MESES');
  assert.equal(f('2024-03-15'), 'BOVINO,FEMEA,9 A 12 MESES');
  assert.equal(f('2023-12-15'), 'BOVINO,FEMEA,13 A 24 MESES');
  assert.equal(f('2021-12-15'), 'BOVINO,FEMEA,ACIMA DE 36 MESES');
  assert.equal(m('2024-01-16'), 'BOVINO,MACHO,0 A 12 MESES');
  assert.equal(m('2023-12-15'), 'BOVINO,MACHO,13 A 24 MESES');
  assert.equal(m('2022-12-15'), 'BOVINO,MACHO,25 A 36 MESES');
  assert.equal(estratoSiapec({ especie: 'BO', sexo: 'M' }), 'BOVINO,MACHO,SEM DATA DE NASCIMENTO');
});

test('arroba e mudança de fase pela idade', () => {
  assert.equal(arrobas(450), 15);
  assert.equal(arrobas(149.0095238, 30), 4.97);
  assert.equal(tipoSugeridoPelaIdade({ especie: 'BO', tipo: 'Bezerra', nascimento: '2023-01-01' }, '2024-01-01'), 'Novilha');
  assert.equal(tipoSugeridoPelaIdade({ especie: 'BO', tipo: 'Bezerro', nascimento: '2023-06-01' }, '2024-01-01'), 'Bezerro');
});
