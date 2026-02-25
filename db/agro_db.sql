CREATE DATABASE db_estacao;
CREATE DATABASE db_estoque;

/* Add tables from PECUARIA module */
USE DATABASE db_estacao;

/* Consumo */
CREATE TABLE tb_consumo_geral(
    id_animal CHAR(20),
    data_inicio DATE,
    data_termino DATE,

    consome_racao CHAR(3),
    tipo_racao VARCHAR(30),
    consumo_racao DECIMAL(10,2),

    consome_sal CHAR(3),
    tipo_sal VARCHAR(30),
    consumo_sal DECIMAL(10,2),

    consome_volumoso CHAR(3),
    tipo_volumoso VARCHAR(30),
    consumo_volumoso DECIMAL(10,2),

    consome_suplemento CHAR(3),
    tipo_suplemento VARCHAR(30),
    consumo_suplemento DECIMAL(10,2)

) ENGINE=INNODB;

CREATE TABLE tb_consumo_med(
    id_animal CHAR(20),

    data_aplicacao DATE,
    tipo_medicamento VARCHAR(30),
    nome_medicamento VARCHAR(30),
    marca_medicamento VARCHAR(30),
    lote_medicamento VARCHAR(10),
    
    observacao VARCHAR(100)

) ENGINE=INNODB;

/* Estação (Animais) */
CREATE TABLE tb_animais(
    id_animal CHAR(20),
    numero CHAR(15), 
    animal CHAR(20),
    sigla_animal CHAR(2),
    subcategoria CHAR(20),
    tipo CHAR(20), 
    sexo CHAR(1),
    raca VARCHAR(20),
    grau_raca CHAR(3),
    nome CHAR(35),
    registro CHAR(10),
    pai VARCHAR(30),
    mae VARCHAR(20),
    anos INT(2),
    meses INT(2),
    idade CHAR(7),
    nascimento DATE,

    entrada DATE,
    tipo_entrada CHAR(20),
    fornecedor VARCHAR(40),
    fazenda_origem VARCHAR(40),
    valor_aquisicao DECIMAL(7,2),

    saida DATE,
    tipo_saida CHAR(20),
    comprador VARCHAR(40),
    fazenda_destino VARCHAR(40),
    valor_venda DECIMAL(7,2),

    proprietario VARCHAR(50),
    lote VARCHAR(100),
    prova VARCHAR(35),
    recria CHAR(3),
    receptora CHAR(3),
    descarte CHAR(3),
    situacao CHAR(3),
    inventario VARCHAR(100),
    resumo VARCHAR(100),
    siapec CHAR(35),

    PRIMARY KEY (id_animal)

) ENGINE=INNODB;


-- INCLUIR TRIGGER DE EVOLUÇÃO DO REBANHO


DELIMITER $
CREATE TRIGGER InsertAge
BEFORE INSERT ON tb_animais
FOR EACH ROW
BEGIN
    SET NEW.anos = TIMESTAMPDIFF(YEAR, NEW.nascimento, CURRENT_DATE());
    SET NEW.meses = TIMESTAMPDIFF(MONTH, NEW.nascimento + INTERVAL TIMESTAMPDIFF(YEAR, NEW.nascimento, CURRENT_DATE()) YEAR, CURRENT_DATE);
    SET NEW.idade = CONCAT(NEW.anos, "a,", NEW.meses, "m");
END;

CREATE TRIGGER UpdateAge
BEFORE UPDATE ON tb_animais
FOR EACH ROW
BEGIN
    SET NEW.anos = TIMESTAMPDIFF(YEAR, NEW.nascimento, CURRENT_DATE());
    SET NEW.meses = TIMESTAMPDIFF(MONTH, NEW.nascimento + INTERVAL TIMESTAMPDIFF(YEAR, NEW.nascimento, CURRENT_DATE()) YEAR, CURRENT_DATE);
    SET NEW.idade = CONCAT(NEW.anos, "a,", NEW.meses, "m");
END;
$
DELIMITER ;
/* Este trigger irá atualizar os valores das colunas "anos", "meses" e "idade" já existentes na tabela "tb_animais", 
calculando a idade em anos e meses com base na data de nascimento fornecida e concatenando os valores de anos e 
meses em uma string formatada. Observe que foram criados dois triggers, um para o evento de inserção ("BEFORE INSERT") e outro para o evento de 
atualização ("BEFORE UPDATE"), ambos executando a mesma lógica. O uso do "BEFORE" garante que os valores calculados 
serão inseridos/atualizados antes da execução da inserção/atualização em si. */


DELIMITER $
CREATE TRIGGER InsertInventario
BEFORE INSERT ON tb_animais
FOR EACH ROW
BEGIN
    IF NEW.subcategoria = "Mini Vaca" THEN 
        SET NEW.inventario = "MINI VACAS";
        SET NEW.resumo = "MINI VACAS";
    ELSEIF NEW.subcategoria = "Mini Touro" THEN 
        SET NEW.inventario = "MINI TOUROS";
        SET NEW.resumo = "MINI TOUROS";
    ELSEIF NEW.subcategoria = "Carneira" THEN 
        SET NEW.inventario = "CARNEIRAS";
        SET NEW.resumo = "CARNEIRAS";
    ELSEIF NEW.subcategoria = "Carneiro" THEN 
        SET NEW.inventario = "CARNEIROS";
        SET NEW.resumo = "CARNEIROS";
    ELSEIF NEW.subcategoria = "Cavalo" THEN 
        SET NEW.inventario = "CAVALOS";
        SET NEW.resumo = "CAVALOS";
    ELSEIF NEW.subcategoria = "Égua" THEN 
        SET NEW.inventario = "ÉGUAS";
        SET NEW.resumo = "ÉGUAS";
    ELSEIF NEW.subcategoria = "Potro" THEN 
        SET NEW.inventario = "POTROS";
        SET NEW.resumo = "POTROS";
    ELSEIF NEW.subcategoria = "Potras" THEN 
        SET NEW.inventario = "POTRAS";
        SET NEW.resumo = "POTRAS";

    ELSEIF NEW.prova = "Ranch Sorting" THEN 
        SET NEW.inventario = "BEZERRAS RANCH SORTING (PROVA)";
        SET NEW.resumo = "BEZERRAS";
    ELSEIF NEW.tipo = "Bezerra Mamada" THEN 
        SET NEW.inventario = "BEZERRA 0-6M (MAMANDO)";
        SET NEW.resumo = "BEZERRAS";
    ELSEIF NEW.tipo = "Bezerra Desmamada" THEN 
        SET NEW.inventario = "BEZERRA 7-12M";
        SET NEW.resumo = "BEZERRAS";
    ELSEIF NEW.tipo = "Bezerro Mamado" THEN 
        SET NEW.inventario = "BEZERRO 0-6M (MAMADO)";
        SET NEW.resumo = "BEZERROS";
    ELSEIF NEW.tipo = "Bezerro Desmamado" THEN 
        SET NEW.inventario = "BEZERRO 7-12M (MAMANDO)";
        SET NEW.resumo = "BEZERROS";

    ELSEIF NEW.tipo = "Garrote" THEN 
        SET NEW.inventario = "GARROTES";
        SET NEW.resumo = "GARROTES";
    ELSEIF NEW.tipo = "Touro" THEN 
        SET NEW.inventario = "TOUROS";
        SET NEW.resumo = "TOUROS";
    
    ELSEIF NEW.receptora = "Sim" THEN 
        SET NEW.inventario = "RECEPTORAS TE SAFRA 22-23";
        SET NEW.resumo = "RECEPTORAS";
    ELSEIF NEW.descarte = "Sim" THEN 
        SET NEW.inventario = "NOVILHAS / VACAS DESCARTE";
        SET NEW.resumo = "DESCARTE";
    ELSEIF NEW.recria = "Sim" AND NEW.tipo = "Novilha" THEN 
        SET NEW.inventario = "NOVILHAS RECRIA - FORA DA ESTAÇÃO 22-23";
        SET NEW.resumo = "NOVILHAS RECRIA";
    
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "IAp" THEN 
        SET NEW.inventario = "NOVILHAS PARIDAS INSEMINADAS";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "IAs" THEN 
        SET NEW.inventario = "NOVILHAS SOLTEIRAS INSEMINADAS";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "PP" THEN 
        SET NEW.inventario = "NOVILHAS PRENHAS PARIDAS SAFRA 22-23";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "PS" THEN 
        SET NEW.inventario = "NOVILHAS PRENHAS SOLTEIRAS SAFRA 22-23";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "VS" THEN 
        SET NEW.inventario = "NOVILHAS VAZIAS SOLTEIRAS";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "VP" THEN 
        SET NEW.inventario = "NOVILHAS VAZIAS PARIDAS";
        SET NEW.resumo = "NOVILHAS";

    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "IAp" THEN 
        SET NEW.inventario = "VACAS PARIDAS INSEMINADAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "IAs" THEN 
        SET NEW.inventario = "VACAS SOLTEIRAS INSEMINADAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "PP" THEN 
        SET NEW.inventario = "VACAS PRENHAS PARIDAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "PS" THEN 
        SET NEW.inventario = "VACAS PRENHAS SOLTEIRAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "VS" THEN 
        SET NEW.inventario = "VACAS VAZIAS PARIDAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "VP" THEN 
        SET NEW.inventario = "VACAS VAZIAS SOLTEIRAS";
        SET NEW.resumo = "VACAS";

    ELSE 
    SET NEW.inventario = "#ERRO201";
    SET NEW.resumo = "#ERRO201";
    END IF;
END;

CREATE TRIGGER UpdateInventario
BEFORE UPDATE ON tb_animais
FOR EACH ROW
BEGIN
    IF NEW.subcategoria = "Mini Vaca" THEN 
        SET NEW.inventario = "MINI VACAS";
        SET NEW.resumo = "MINI VACAS";
    ELSEIF NEW.subcategoria = "Mini Touro" THEN 
        SET NEW.inventario = "MINI TOUROS";
        SET NEW.resumo = "MINI TOUROS";
    ELSEIF NEW.subcategoria = "Carneira" THEN 
        SET NEW.inventario = "CARNEIRAS";
        SET NEW.resumo = "CARNEIRAS";
    ELSEIF NEW.subcategoria = "Carneiro" THEN 
        SET NEW.inventario = "CARNEIROS";
        SET NEW.resumo = "CARNEIROS";
    ELSEIF NEW.subcategoria = "Cavalo" THEN 
        SET NEW.inventario = "CAVALOS";
        SET NEW.resumo = "CAVALOS";
    ELSEIF NEW.subcategoria = "Égua" THEN 
        SET NEW.inventario = "ÉGUAS";
        SET NEW.resumo = "ÉGUAS";
    ELSEIF NEW.subcategoria = "Potro" THEN 
        SET NEW.inventario = "POTROS";
        SET NEW.resumo = "POTROS";
    ELSEIF NEW.subcategoria = "Potras" THEN 
        SET NEW.inventario = "POTRAS";
        SET NEW.resumo = "POTRAS";

    ELSEIF NEW.prova = "Ranch Sorting" THEN 
        SET NEW.inventario = "BEZERRAS RANCH SORTING (PROVA)";
        SET NEW.resumo = "BEZERRAS";
    ELSEIF NEW.tipo = "Bezerra Mamada" THEN 
        SET NEW.inventario = "BEZERRA 0-6M (MAMANDO)";
        SET NEW.resumo = "BEZERRAS";
    ELSEIF NEW.tipo = "Bezerra Desmamada" THEN 
        SET NEW.inventario = "BEZERRA 7-12M";
        SET NEW.resumo = "BEZERRAS";
    ELSEIF NEW.tipo = "Bezerro Mamado" THEN 
        SET NEW.inventario = "BEZERRO 0-6M (MAMADO)";
        SET NEW.resumo = "BEZERROS";
    ELSEIF NEW.tipo = "Bezerro Desmamado" THEN 
        SET NEW.inventario = "BEZERRO 7-12M (MAMANDO)";
        SET NEW.resumo = "BEZERROS";

    ELSEIF NEW.tipo = "Garrote" THEN 
        SET NEW.inventario = "GARROTES";
        SET NEW.resumo = "GARROTES";
    ELSEIF NEW.tipo = "Touro" THEN 
        SET NEW.inventario = "TOUROS";
        SET NEW.resumo = "TOUROS";
    
    ELSEIF NEW.receptora = "Sim" THEN 
        SET NEW.inventario = "RECEPTORAS TE SAFRA 22-23";
        SET NEW.resumo = "RECEPTORAS";
    ELSEIF NEW.descarte = "Sim" THEN 
        SET NEW.inventario = "NOVILHAS / VACAS DESCARTE";
        SET NEW.resumo = "DESCARTE";
    ELSEIF NEW.recria = "Sim" AND NEW.tipo = "Novilha" THEN 
        SET NEW.inventario = "NOVILHAS RECRIA - FORA DA ESTAÇÃO 22-23";
        SET NEW.resumo = "NOVILHAS RECRIA";
    
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "IAp" THEN 
        SET NEW.inventario = "NOVILHAS PARIDAS INSEMINADAS";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "IAs" THEN 
        SET NEW.inventario = "NOVILHAS SOLTEIRAS INSEMINADAS";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "PP" THEN 
        SET NEW.inventario = "NOVILHAS PRENHAS PARIDAS SAFRA 22-23";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "PS" THEN 
        SET NEW.inventario = "NOVILHAS PRENHAS SOLTEIRAS SAFRA 22-23";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "VS" THEN 
        SET NEW.inventario = "NOVILHAS VAZIAS SOLTEIRAS";
        SET NEW.resumo = "NOVILHAS";
    ELSEIF NEW.tipo = "Novilha" AND NEW.situacao = "VP" THEN 
        SET NEW.inventario = "NOVILHAS VAZIAS PARIDAS";
        SET NEW.resumo = "NOVILHAS";

    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "IAp" THEN 
        SET NEW.inventario = "VACAS PARIDAS INSEMINADAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "IAs" THEN 
        SET NEW.inventario = "VACAS SOLTEIRAS INSEMINADAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "PP" THEN 
        SET NEW.inventario = "VACAS PRENHAS PARIDAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "PS" THEN 
        SET NEW.inventario = "VACAS PRENHAS SOLTEIRAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "VS" THEN 
        SET NEW.inventario = "VACAS VAZIAS PARIDAS";
        SET NEW.resumo = "VACAS";
    ELSEIF NEW.tipo = "Vaca" AND NEW.situacao = "VP" THEN 
        SET NEW.inventario = "VACAS VAZIAS SOLTEIRAS";
        SET NEW.resumo = "VACAS";

    ELSE 
    SET NEW.inventario = "#ERRO201";
    SET NEW.resumo = "#ERRO201";
    END IF;
END;
$
DELIMITER ;
/* Este código cria dois triggers: "InsertInventarioAnimais" e "UpdateInventarioAnimais". Ambos os 
triggers são acionados antes de uma inserção ou atualização na tabela "tb_animais". O objetivo desses 
triggers é atualizar as colunas "inventario" e "resumo" com base nos valores das  colunas "subcategoria", 
"prova", "tipo", "receptora", "descarte", "recria" e "situacao". Cada valor  dessas colunas corresponde a 
uma categoria de animal, e o trigger atualiza as colunas "inventario" e  "resumo" com o nome da categoria 
correspondente. Por exemplo, se o valor da coluna "subcategoria" for "Mini Vaca", o trigger atualiza as colunas 
"inventario" e "resumo" com o valor "MINI VACAS". Note que o código usa a instrução "ELSEIF" para testar várias 
condições. Se nenhuma das condições for verdadeira, o trigger define o valor das colunas "inventario" e "resumo" 
como "#ERRO201". */


DELIMITER $
CREATE TRIGGER InsertSIAPEC
BEFORE INSERT ON tb_animais
FOR EACH ROW
BEGIN
    IF NEW.sexo = "M" AND NEW.anos = 0 THEN 
        SET NEW.siapec = "BOVINO, MACHO, 0 A 12 MESES";
    ELSEIF NEW.sexo = "M" AND NEW.anos = 1 THEN 
        SET NEW.siapec = "BOVINO, MACHO, 13 A 24 MESES";
    ELSEIF NEW.sexo = "M" AND NEW.anos = 2 THEN
        SET NEW.siapec = "BOVINO, MACHO, 25 A 36 MESES";
    ELSEIF NEW.sexo = "M" AND NEW.anos >=3 THEN
        SET NEW.siapec = "BOVINO, MACHO, ACIMA DE 36 MESES";

    ELSEIF NEW.sexo = "F" AND NEW.anos = 0 AND NEW.meses <= 2 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 0 A 2 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 0 AND NEW.meses <= 8 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 3 A 8 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 0 AND NEW.meses <= 11 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 9 A 12 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 1 AND NEW.meses <= 11 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 13 A 24 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 2 AND NEW.meses <= 11 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 25 A 36 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos >= 3 THEN
        SET NEW.siapec = "BOVINO, FEMEA, ACIMA DE 36 MESES";
    
    ELSE
    SET NEW.siapec = "#ERRO201"
    END IF;
END;

CREATE TRIGGER UpdateSIAPEC
BEFORE INSERT ON tb_animais
FOR EACH ROW
BEGIN
    IF NEW.sexo = "M" AND NEW.anos = 0 THEN 
        SET NEW.siapec = "BOVINO, MACHO, 0 A 12 MESES";
    ELSEIF NEW.sexo = "M" AND NEW.anos = 1 THEN 
        SET NEW.siapec = "BOVINO, MACHO, 13 A 24 MESES";
    ELSEIF NEW.sexo = "M" AND NEW.anos = 2 THEN
        SET NEW.siapec = "BOVINO, MACHO, 25 A 36 MESES";
    ELSEIF NEW.sexo = "M" AND NEW.anos >=3 THEN
        SET NEW.siapec = "BOVINO, MACHO, ACIMA DE 36 MESES";

    ELSEIF NEW.sexo = "F" AND NEW.anos = 0 AND NEW.meses <= 2 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 0 A 2 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 0 AND NEW.meses <= 8 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 3 A 8 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 0 AND NEW.meses <= 11 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 9 A 12 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 1 AND NEW.meses <= 11 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 13 A 24 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos = 2 AND NEW.meses <= 11 THEN
        SET NEW.siapec = "BOVINO, FEMEA, 25 A 36 MESES";
    ELSEIF NEW.sexo = "F" AND NEW.anos >= 3 THEN
        SET NEW.siapec = "BOVINO, FEMEA, ACIMA DE 36 MESES";
    
    ELSE
    SET NEW.siapec = "#ERRO201"
    END IF;
END;
$
DELIMITER ;

CREATE TABLE tb_animais_vendidos(
    id_animal CHAR(20),
    numero CHAR(15),
    animal CHAR(20),
    sigla_animal CHAR(2),
    subcategoria CHAR(20),
    tipo CHAR(20),
    sexo CHAR(1),
    raca VARCHAR(20),
    grau_raca CHAR(3),
    nome CHAR(35),
    registro CHAR(10),
    pai VARCHAR(30),
    mae VARCHAR(20),
    anos INT(2),
    meses INT(2),
    idade CHAR(7),
    nascimento DATE,

    entrada DATE,
    tipo_entrada CHAR(20),
    fornecedor VARCHAR(40),
    fazenda_origem VARCHAR(40),
    valor_aquisicao DECIMAL(7,2),

    saida DATE,
    tipo_saida CHAR(20),
    comprador VARCHAR(40), 
    fazenda_destino VARCHAR(40),
    valor_venda DECIMAL(7,2),

);


DELIMITER $
CREATE TRIGGER MoveAnimalVendido
AFTER UPDATE ON tb_animais
FOR EACH ROW
BEGIN
  IF NEW.situacao = "VE" THEN
    INSERT INTO tb_animais_vendidos(
        id_animal,
        numero,
        animal,
        sigla_animal,
        subcategoria,
        tipo,
        sexo,
        raca,
        grau_raca,
        nome,
        registro,
        pai,
        mae,
        anos,
        meses,
        idade,
        nascimento,
        entrada,
        tipo_entrada,
        fornecedor,
        fazenda_origem,
        valor_aquisicao,
        saida,
        tipo_saida,
        comprador,
        fazenda_destino,
        valor_venda
    ) VALUES(
        OLD.id_animal,
        OLD.numero,
        OLD.animal,
        OLD.sigla_animal,
        OLD.subcategoria,
        OLD.tipo,
        OLD.sexo,
        OLD.raca,
        OLD.grau_raca,
        OLD.nome,
        OLD.registro,
        OLD.pai,
        OLD.mae,
        OLD.anos,
        OLD.meses,
        OLD.idade,
        OLD.nascimento,
        OLD.entrada,
        OLD.tipo_entrada,
        OLD.fornecedor,
        OLD.fazenda_origem,
        OLD.valor_aquisicao,
        OLD.saida,
        OLD.tipo_saida,
        OLD.comprador,
        OLD.fazenda_destino,
        OLD.valor_venda
    );

    DELETE FROM tb_animais WHERE situacao = OLD.situacao;
  END IF;
END;
$
DELIMITER ;

CREATE TABLE tb_eventos(
    codigo_evento BIGINT(20) PRIMARY KEY AUTO_INCREMENT,
    id_animal CHAR(20),
    numero CHAR(15),
    proprietario VARCHAR(50),
    lote VARCHAR(100),
    prova VARCHAR(35),
    recria CHAR(3),
    receptora CHAR(3),
    descarte CHAR(3),
    situacao CHAR(3),
    inventario VARCHAR(100),
    resumo VARCHAR(100),
    siapec CHAR(35),
    
    tipo_evento VARCHAR(25),
    estacao CHAR(5),
    data_evento TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    observacao VARCHAR(100),
    descricao_alteracao VARCHAR(200)

);

DELIMITER $
CREATE TRIGGER InsertAnimalEvent
AFTER UPDATE ON tb_animais
FOR EACH ROW
BEGIN
    INSERT INTO tb_eventos(
        id_animal,
        numero,
        animal,
        proprietario,
        lote,
        prova,
        recria,
        receptora,
        descarte,
        situacao,
        inventario,
        resumo,
        siapec,
        tipo_evento,
        estacao,
        data_evento,
        observacao,
        descricao_alteracao
    ) VALUES(
        OLD.id_animal,
        OLD.numero,
        OLD.animal,
        OLD.proprietario,
        OLD.lote,
        OLD.prova,
        OLD.recria,
        OLD.receptora,
        OLD.descarte,
        OLD.situacao,
        OLD.inventario,
        OLD.resumo,
        OLD.siapec,
        NEW.tipo_evento,
        NEW.estacao,
        NEW.data_evento,
        NEW.observacao,
        NEW.descricao_alteracao
    );
END;
$
DELIMITER ;

CREATE TABLE tb_localizacao(
    id_animal CHAR(20),
    ua DECIMAL(10,2),
    lote VARCHAR(100),
    fazenda VARCHAR(30),
    endereco VARCHAR(60),
    localizacao VARCHAR(45),
    nome CHAR(40),
    setor CHAR(5),
    latitude CHAR(10),
    longitude CHAR(10)

) ENGINE=INNODB;


DELIMITER $
CREATE TRIGGER InsertLocationData
BEFORE INSERT ON tb_localizacao
FOR EACH ROW
BEGIN
    SET NEW.localizacao = CONCATENATE(NEW.nome, NEW.setor)
END;
$
DELIMITER ;

CREATE TABLE tb_pesagem(
    id_animal CHAR(20),

    estacao CHAR(5),
    data_pesagem DATE,
    motivo_pesagem VARCHAR(100),
    peso_kg DECIMAL(10,2),
    peso_arroba DECIMAL (10,2)

) ENGINE=INNODB;

/* Manejo */
CREATE TABLE tb_manejo(
    codigo_manejo BIGINT(20) PRIMARY KEY AUTO_INCREMENT,
    id_animal CHAR(20),
    numero CHAR(15),
    subcategoria CHAR(20),
    ua DECIMAL(10,2),
    lote VARCHAR(100),
    
    data_manejo DATE,
    estacao CHAR(5),
    observacao VARCHAR(100),

    fazenda_origem VARCHAR(30),
    endereco_origem VARCHAR(60),
    fazenda_destino VARCHAR(30),
    endereco_destino VARCHAR(60),
    localizacao_origem VARCHAR(45),
    localizacao_destino VARCHAR(45),

    nome_origem CHAR(40),
    setor_origem CHAR(5),
    latitude_origem CHAR(10),
    longitude_origem CHAR(10),
    nome_destino CHAR(40),
    setor_destino CHAR(5),
    latitude_destino CHAR(10),
    longitude_destino CHAR(10)

) ENGINE=INNODB;


DELIMITER $
CREATE TRIGGER InsertPiqueteData
BEFORE INSERT ON tb_manejo
FOR EACH ROW
BEGIN
    DECLARE nova_localizacao_origem VARCHAR(45);
    DECLARE novo_nome_origem CHAR(40);
    DECLARE novo_setor_origem CHAR(5);
    DECLARE nova_latitude_origem CHAR(10);
    DECLARE nova_longitude_origem CHAR(10);

    DECLARE nova_localizacao_destino VARCHAR(45);
    DECLARE novo_nome_destino CHAR(40);
    DECLARE novo_setor_destino CHAR(5);
    DECLARE nova_latitude_destino CHAR(10);
    DECLARE nova_longitude_destino CHAR(10);


    SELECT mini_fazenda, numero, latitude, longitude
    INTO novo_nome_origem, novo_setor_origem, nova_latitude_origem, nova_longitude_origem
    FROM tb_piquetes
    WHERE localizacao = NEW.localizacao_origem;

    SET NEW.localizacao_origem = CONCATENATE(novo_nome_origem, novo_setor_origem)


    SELECT mini_fazenda, numero, latitude, longitude
    INTO novo_nome_destino, novo_setor_destino, nova_latitude_destino, nova_longitude_destino
    FROM tb_piquetes
    WHERE localizacao = NEW.localizacao_destino;

    SET NEW.localizacao_destino = CONCATENATE(novo_nome_destino, novo_setor_destino)
END;


CREATE TRIGGER InsertUnidadeAnimal
BEFORE INSERT ON tb_manejo
FOR EACH ROW
BEGIN
    DECLARE id_animal CHAR(20);
    DECLARE numero CHAR(15);
    DECLARE subcategoria CHAR(20);

    SELECT id_animal, numero, subcategoria
    INTO id_animal, numero, subcategoria
    FROM tb_animais
    WHERE id_animal = NEW.id_animal;

    SET NEW.subcategoria = subcategoria;

    IF NEW.subcategoria = "Vaca" THEN 
        SET NEW.ua = 1.25;
    ELSEIF NEW.subcategoria = "Touro" THEN
        SET NEW.ua = 1.50;
    ELSEIF NEW.subcategoria = "Bezerra" THEN
        SET NEW.ua = 0.40;
    ELSEIF NEW.subcategoria = "Bezerro" THEN
        SET NEW.ua = 0.40;
    ELSE 
        SET NEW.ua = 0.00;
    END IF;
END;


CREATE TRIGGER UpdateLocationData
AFTER UPDATE ON tb_manejo
FOR EACH ROW
BEGIN
  IF EXISTS (SELECT * FROM tb_localizacao WHERE id_animal = OLD.id_animal) THEN
    UPDATE tb_localizacao
    SET 
        ua = NEW.ua, 
        lote = NEW.lote,
        fazenda = NEW.fazenda,
        endereco = NEW.endereco,
        nome = NEW.nome,
        setor = NEW.setor,
        latitude = NEW.latitude,
        longitude = NEW.longitude
    WHERE id_animal = OLD.id_animal;
  ELSE
    INSERT INTO tb_localizacao(
        ua,
        lote,
        fazenda,
        endereco,
        nome,
        setor,
        latitude,
        longitude
    ) VALUES(
        OLD.ua,
        OLD.lote,
        OLD.fazenda,
        OLD.endereco,
        OLD.nome,
        OLD.setor,
        OLD.latitude,
        OLD.longitude
    );
  END IF;
END;
$
DELIMITER ;

CREATE TABLE tb_piquetes(
    fazenda CHAR(30),
    localizacao VARCHAR(45), --nome
    mini_fazenda CHAR(30),
    numero CHAR(5),
    setor CHAR(2),
    piquete CHAR(2),
    area_alagada DECIMAL(3,2),
    area_baixada DECIMAL(3,2),
    area_morro DECIMAL(3,2),
    area_esteril DECIMAL(3,2),
    area_total DECIMAL(3,2),
    coordenada POINT,
    latitude POINT,
    longitude POINT
);

/*-------------------------------------------------------------------------------------*/
/* Add tables from FINANCEIRO module */
USE DATABASE db_estoque;
CREATE TABLE tb_cliente_fornecedor(
    id_clientefornecedor CHAR(20),
    tipo CHAR(10), 
    tipo_pessoa CHAR(8),
    num_documento CHAR(14),
    nome VARCHAR(100),
    cidade VARCHAR(40),
    uf CHAR(2),
    fornece_gado CHAR(3),
    fazenda VARCHAR(100),
    data_inclusao DATE

) ENGINE=INNODB;

CREATE TABLE tb_precos(
    codigo_produto,
    tipo_produto CHAR(15),
    nome_produto VARCHAR(50),
    unidade_embalagem CHAR(2),
    peso_remessa DECIMAL(10,2),

    data_cotacao DATE,
    forma_pgto VARCHAR(25),
    prazo_pgto VARCHAR(10),
    pedido_minimo INTEGER(5),
    preco DECIMAL(10,2),

    id_clientefornecedor CHAR(20),
    nome VARCHAR(100),
    cidade VARCHAR(40)
    uf CHAR(2),

) ENGINE=INNODB;


DELIMITER $
CREATE TRIGGER InsertFornecedorData
BEFORE INSERT ON tb_precos
FOR EACH ROW
BEGIN
    DECLARE fornecedor_id CHAR(20);
    DECLARE fornecedor_nome VARCHAR(100);
    DECLARE fornecedor_cidade VARCHAR(40);
    DECLARE fornecedor_uf CHAR(2);

    SELECT id_clientefornecedor, nome, cidade, uf
    INTO fornecedor_id, fornecedor_nome, fornecedor_cidade, fornecedor_uf
    FROM tb_cliente_fornecedor
    WHERE id_clientefornecedor = NEW.id_clientefornecedor;

    SET NEW.nome = fornecedor_nome;
    SET NEW.cidade = fornecedor_cidade;
    SET NEW.uf = fornecedor_uf;
END;

CREATE TRIGGER InsertProductData
BEFORE INSERT ON tb_precos
FOR EACH ROW
BEGIN
    DECLARE codigo_produto CHAR(20);
    DECLARE produto_tipo CHAR(15);
    DECLARE produto_nome VARCHAR(50);
    DECLARE embalagem_unidade CHAR(2);

    SELECT codigo_produto, tipo_produto, nome_produto, unidade_embalagem
    INTO produto_codigo, produto_tipo, produto_nome, embalagem_unidade
    FROM tb_produtos
    WHERE codigo_produto = NEW.codigo_produto;

    SET NEW.tipo_produto = produto_tipo;
    SET NEW.nome_produto = produto_nome;
    SET NEW.unidade_embalagem = embalagem_unidade;
END;
$
DELIMITER ;

CREATE TABLE tb_produtos(
    codigo_produto CHAR(20),
    tipo_produto CHAR(15),
    nome_produto VARCHAR(50),
    unidade_embalagem CHAR(2),
    destinacao_produto VARCHAR(100),

    PRIMARY KEY(codigo_produto)

) ENGINE=INNODB;

/* Tables relationships */

ALTER TABLE tb_precos ADD FOREIGN KEY(id_clientefornecedor) REFERENCES tb_cliente_fornecedor(id_clientefornecedor);
ALTER TABLE tb_precos ADD FOREIGN KEY(codigo_produto) REFERENCES tb_produtos(codigo_produto);

ALTER TABLE tb_manejo ADD FOREIGN KEY(id_animal) REFERENCES tb_animais(id_animal);
ALTER TABLE tb_localizacao ADD FOREIGN KEY(id_animal) REFERENCES tb_animais(id_animal);
ALTER TABLE tb_pesagem ADD FOREIGN KEY(id_animal) REFERENCES tb_animais(id_animal);
ALTER TABLE tb_consumo_geral ADD FOREIGN KEY(id_animal) REFERENCES tb_animais(id_animal);
ALTER TABLE tb_consumo_med ADD FOREIGN KEY(id_animal) REFERENCES tb_animais(id_animal);

ALTER TABLE tb_manejo ADD FOREIGN KEY(localizacao_origem) REFERENCES tb_piquetes(localizacao);
ALTER TABLE tb_manejo ADD FOREIGN KEY(localizacao_destino) REFERENCES tb_piquetes(localizacao);