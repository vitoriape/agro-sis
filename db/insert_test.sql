INSERT INTO tb_animais(
    id_animal,
    numero,
    animal,
    sigla_animal,
    subcategoria,
    tipo,
    prova,
    receptora,
    descarte,
    recria
) VALUES(
    "BO3F",
    "3",
    "Bovino",
    "BO",
    "Vaca",
    "Novilha",
    "Não",
    "Sim",
    "Não",
    "Não"
);

INSERT INTO tb_localizacao(
    id_animal,
    numero,
    lote,
    localizacao
) VALUES(
    "BO3F",
    "3",
    "LOTE DE NOVILHAS II",
    "BREJÃO 03"
);

INSERT INTO tb_observacoes(
    id_animal,
    numero,
    tipo_observacao,
    data_observacao,
    observacao
) VALUES(
    "BO3F",
    "3",
    "Reprodutiva",
    "2023-03-27",
    "Teste"
);