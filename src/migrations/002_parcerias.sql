-- Contratos de parceria (gado de terceiros na fazenda, parceria agrícola…)
CREATE TABLE parcerias (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'PECUARIA' CHECK (tipo IN ('PECUARIA', 'RURAL')),
  proprietario_id INTEGER REFERENCES proprietarios(id),
  pessoa_id INTEGER REFERENCES pessoas(id),
  descricao TEXT NOT NULL,
  item TEXT,
  inicio TEXT,
  fim TEXT,
  motivo_encerramento TEXT,
  qtde INTEGER,
  peso_kg REAL,
  observacao TEXT
);
