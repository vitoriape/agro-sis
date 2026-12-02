-- Estância ERP — esquema base
-- Campos derivados (idade, situação, categoria, inventário, UA, estrato SIAPEC)
-- não são gravados: são calculados em src/domain/rebanho.js a cada leitura.

CREATE TABLE fazendas (
  id INTEGER PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL UNIQUE,
  endereco TEXT,
  municipio TEXT,
  uf TEXT,
  area_ha REAL,
  ativa INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE piquetes (
  id INTEGER PRIMARY KEY,
  fazenda_id INTEGER NOT NULL REFERENCES fazendas(id),
  nome TEXT NOT NULL,
  area_ha REAL,
  latitude REAL,
  longitude REAL,
  ativo INTEGER NOT NULL DEFAULT 1,
  UNIQUE (fazenda_id, nome)
);

CREATE TABLE lotes (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  descricao TEXT,
  ativo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE pessoas (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'CLIENTE'
    CHECK (papel IN ('CLIENTE', 'FORNECEDOR', 'CLIENTE/FORNECEDOR', 'PARCEIRO', 'VETERINARIO')),
  tipo_pessoa TEXT CHECK (tipo_pessoa IN ('PF', 'PJ')),
  documento TEXT,
  inscricao_estadual TEXT,
  fazenda TEXT,
  cidade TEXT,
  uf TEXT,
  telefone TEXT,
  email TEXT,
  observacao TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE proprietarios (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  parceiro INTEGER NOT NULL DEFAULT 0,
  pessoa_id INTEGER REFERENCES pessoas(id),
  ativo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE estacoes (
  id INTEGER PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,          -- ex.: 23-24
  inicio TEXT,
  fim TEXT
);

CREATE TABLE protocolos (
  id INTEGER PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,          -- ex.: IATF III, TE VII, MN 22-23
  tipo TEXT NOT NULL DEFAULT 'IATF'
    CHECK (tipo IN ('IATF', 'TE', 'MN', 'TOQUE', 'OUTRO')),
  estacao_id INTEGER REFERENCES estacoes(id),
  data_d0 TEXT,
  data_d8 TEXT,
  data_iatf TEXT,
  observacao TEXT
);

CREATE TABLE vendas (
  id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  modalidade TEXT NOT NULL DEFAULT 'VENDA' CHECK (modalidade IN ('VENDA', 'CONTRATO', 'DOACAO')),
  comprador_id INTEGER REFERENCES pessoas(id),
  fazenda_origem_id INTEGER REFERENCES fazendas(id),
  fazenda_destino TEXT,
  descricao TEXT,                        -- tipo de bovino / lote vendido
  nota_fiscal TEXT,
  gta TEXT,
  preco_arroba REAL,
  valor_total_informado REAL,            -- vendas importadas sem itens individuais
  qtde_informada INTEGER,
  peso_informado REAL,
  status TEXT NOT NULL DEFAULT 'ABERTA' CHECK (status IN ('ABERTA', 'CONCLUIDA', 'CANCELADA')),
  observacao TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE animais (
  id INTEGER PRIMARY KEY,
  codigo TEXT,                           -- identificador legado (ex.: BO783F)
  numero TEXT,                           -- número de manejo
  brinco_visual TEXT,
  bottom TEXT,                           -- brinco eletrônico
  especie TEXT NOT NULL DEFAULT 'BO' CHECK (especie IN ('BO', 'MB', 'EQ', 'OV')),
  tipo TEXT NOT NULL,                    -- Vaca, Novilha, Touro, Garrote, Bezerra, Bezerro, Égua...
  sexo TEXT NOT NULL CHECK (sexo IN ('M', 'F')),
  raca TEXT,
  grau_sangue TEXT,                      -- PO, CO, 1/2...
  nome TEXT,
  registro TEXT,
  pai TEXT,
  mae TEXT,
  mae_id INTEGER REFERENCES animais(id),
  nascimento TEXT,
  entrada TEXT,
  tipo_entrada TEXT,
  fornecedor TEXT,
  fazenda_origem TEXT,
  valor_aquisicao REAL,
  proprietario_id INTEGER REFERENCES proprietarios(id),
  contrato TEXT,
  fazenda_id INTEGER REFERENCES fazendas(id),
  piquete_id INTEGER REFERENCES piquetes(id),
  lote_id INTEGER REFERENCES lotes(id),
  prova TEXT,
  recria INTEGER NOT NULL DEFAULT 0,
  receptora INTEGER NOT NULL DEFAULT 0,
  descarte INTEGER NOT NULL DEFAULT 0,
  leiteira INTEGER NOT NULL DEFAULT 0,
  situacao_prenhez TEXT CHECK (situacao_prenhez IN ('VAZIA', 'PRENHA', 'INSEMINADA', 'TRANSFERIDA')),
  situacao_paridez TEXT CHECK (situacao_paridez IN ('SOLTEIRA', 'PARIDA')),
  desmamado INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'ATIVO' CHECK (status IN ('ATIVO', 'BAIXADO')),
  saida TEXT,
  tipo_saida TEXT,
  causa_saida TEXT,
  destino_saida TEXT,
  valor_saida REAL,
  venda_id INTEGER REFERENCES vendas(id),
  observacao TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_animais_status ON animais(status);
CREATE INDEX ix_animais_lote ON animais(lote_id);
CREATE INDEX ix_animais_fazenda ON animais(fazenda_id);
CREATE INDEX ix_animais_numero ON animais(numero);
CREATE INDEX ix_animais_bottom ON animais(bottom);
CREATE INDEX ix_animais_codigo ON animais(codigo);
CREATE INDEX ix_animais_mae ON animais(mae_id);

-- Cabeçalho de um manejo em lote (uma ida ao curral)
CREATE TABLE operacoes (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL,
  data TEXT NOT NULL,
  descricao TEXT,
  qtde INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_operacoes_data ON operacoes(data);

CREATE TABLE movimentacoes (
  id INTEGER PRIMARY KEY,
  operacao_id INTEGER REFERENCES operacoes(id) ON DELETE CASCADE,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  lote_origem_id INTEGER REFERENCES lotes(id),
  lote_destino_id INTEGER REFERENCES lotes(id),
  piquete_origem_id INTEGER REFERENCES piquetes(id),
  piquete_destino_id INTEGER REFERENCES piquetes(id),
  observacao TEXT
);
CREATE INDEX ix_mov_animal ON movimentacoes(animal_id, data);

CREATE TABLE pesagens (
  id INTEGER PRIMARY KEY,
  operacao_id INTEGER REFERENCES operacoes(id) ON DELETE CASCADE,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  peso_kg REAL NOT NULL CHECK (peso_kg > 0),
  motivo TEXT,
  observacao TEXT
);
CREATE INDEX ix_pesagens_animal ON pesagens(animal_id, data);

CREATE TABLE sanidade (
  id INTEGER PRIMARY KEY,
  operacao_id INTEGER REFERENCES operacoes(id) ON DELETE CASCADE,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  categoria TEXT NOT NULL,               -- Vacina, Vermífugo, Antiparasitário, Brinco...
  produto TEXT NOT NULL,                 -- Raiva, Brucelose, Ivermectina...
  marca TEXT,
  lote_produto TEXT,
  dose TEXT,
  observacao TEXT
);
CREATE INDEX ix_sanidade_animal ON sanidade(animal_id, data);

-- Um ciclo reprodutivo: um animal em um protocolo (ou monta), do D0 ao parto
CREATE TABLE reproducao (
  id INTEGER PRIMARY KEY,
  operacao_id INTEGER REFERENCES operacoes(id) ON DELETE SET NULL,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  protocolo_id INTEGER REFERENCES protocolos(id),
  estacao_id INTEGER REFERENCES estacoes(id),
  data_d0 TEXT,
  data_cobertura TEXT,
  touro TEXT,                            -- touro, sêmen ou embrião utilizado
  raca_cobertura TEXT,
  status TEXT NOT NULL DEFAULT 'PROTOCOLADA'
    CHECK (status IN ('PROTOCOLADA', 'INSEMINADA', 'TRANSFERIDA', 'COBERTA', 'PRENHA', 'VAZIA',
                      'ABORTOU', 'REFUGO', 'PARIDA', 'PERDA')),
  data_diagnostico TEXT,
  sexagem TEXT CHECK (sexagem IN ('MACHO', 'FEMEA')),
  motivo_refugo TEXT,
  produto_id INTEGER REFERENCES animais(id) ON DELETE SET NULL,
  data_parto TEXT,
  observacao TEXT
);
CREATE INDEX ix_repro_animal ON reproducao(animal_id);
CREATE INDEX ix_repro_protocolo ON reproducao(protocolo_id);
CREATE INDEX ix_repro_estacao ON reproducao(estacao_id);

CREATE TABLE desmames (
  id INTEGER PRIMARY KEY,
  operacao_id INTEGER REFERENCES operacoes(id) ON DELETE CASCADE,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  peso_kg REAL,
  observacao TEXT
);
CREATE INDEX ix_desmames_animal ON desmames(animal_id);

CREATE TABLE descartes (
  id INTEGER PRIMARY KEY,
  operacao_id INTEGER REFERENCES operacoes(id) ON DELETE CASCADE,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  data_decisao TEXT NOT NULL,
  previsao TEXT,
  tipo TEXT,                             -- VENDA, PÓS DESMAMA...
  motivo TEXT,                           -- ABORTO, SCORE, ÍNDICE REPRODUTIVO...
  observacao TEXT
);

CREATE TABLE ocorrencias (
  id INTEGER PRIMARY KEY,
  animal_id INTEGER REFERENCES animais(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'VERIFICAR' CHECK (categoria IN ('VERIFICAR', 'OBSERVACAO')),
  descricao TEXT NOT NULL,
  resolvida INTEGER NOT NULL DEFAULT 0,
  resolucao TEXT,
  data_resolucao TEXT
);
CREATE INDEX ix_ocorrencias_animal ON ocorrencias(animal_id);

CREATE TABLE venda_itens (
  id INTEGER PRIMARY KEY,
  venda_id INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  animal_id INTEGER REFERENCES animais(id),
  remessa INTEGER NOT NULL DEFAULT 1,
  peso_kg REAL,
  valor REAL,                            -- se vazio: peso/kg_por_arroba × preço da arroba
  observacao TEXT
);
CREATE INDEX ix_venda_itens_venda ON venda_itens(venda_id);

CREATE TABLE lancamentos (
  id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('RECEITA', 'DESPESA')),
  categoria TEXT NOT NULL,
  centro_custo TEXT,
  descricao TEXT,
  valor REAL NOT NULL CHECK (valor >= 0),
  pessoa_id INTEGER REFERENCES pessoas(id),
  venda_id INTEGER REFERENCES vendas(id) ON DELETE CASCADE,
  vencimento TEXT,
  pago INTEGER NOT NULL DEFAULT 0,
  data_pagamento TEXT
);
CREATE INDEX ix_lancamentos_data ON lancamentos(data);

CREATE TABLE siapec_saldos (
  id INTEGER PRIMARY KEY,
  fazenda_id INTEGER NOT NULL REFERENCES fazendas(id),
  estrato TEXT NOT NULL,
  saldo INTEGER NOT NULL DEFAULT 0,
  data_referencia TEXT NOT NULL,
  UNIQUE (fazenda_id, estrato, data_referencia)
);

-- Alterações cadastrais e de situação de cada animal
CREATE TABLE historico (
  id INTEGER PRIMARY KEY,
  animal_id INTEGER NOT NULL REFERENCES animais(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  tipo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_historico_animal ON historico(animal_id);

CREATE TABLE parametros (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  descricao TEXT
);

INSERT INTO parametros (chave, valor, descricao) VALUES
  ('kg_por_arroba', '30', 'Quilos de peso vivo por arroba usados em pesagens e vendas'),
  ('ua_touro', '1.8', 'Unidade animal: touro'),
  ('ua_vaca', '1.15', 'Unidade animal: vaca'),
  ('ua_novilha', '1', 'Unidade animal: novilha'),
  ('ua_novilha_recria', '0.75', 'Unidade animal: novilha em recria'),
  ('ua_garrote', '0.75', 'Unidade animal: garrote'),
  ('ua_bezerro', '0.25', 'Unidade animal: bezerro(a)'),
  ('ua_prova', '0.5', 'Unidade animal: animal de prova (ex.: ranch sorting)'),
  ('ua_mini_bovino', '0.5', 'Unidade animal: mini bovino'),
  ('ua_equino', '1', 'Unidade animal: equino'),
  ('ua_ovino', '0.2', 'Unidade animal: ovino'),
  ('nome_empresa', 'Estância', 'Nome exibido no sistema e nos relatórios');
