CREATE TABLE IF NOT EXISTS tb_tipos_materiais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    ativo INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tb_locais_armazenamento (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT UNIQUE NOT NULL,
    ativo INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tb_materiais (
    sku_codigo TEXT PRIMARY KEY,
    descricao TEXT NOT NULL,
    tipo_id INTEGER NOT NULL,
    ativo INTEGER DEFAULT 1,
    FOREIGN KEY(tipo_id) REFERENCES tb_tipos_materiais(id)
);

CREATE TABLE IF NOT EXISTS tb_cargos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    permissoes TEXT,
    ativo INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tb_colaboradores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    cargo_id INTEGER NOT NULL,
    hash_senha TEXT UNIQUE NOT NULL,
    ativo INTEGER DEFAULT 1,
    FOREIGN KEY(cargo_id) REFERENCES tb_cargos(id)
);

CREATE TABLE IF NOT EXISTS tb_status_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome_status TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS tb_estoque_ativo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serial TEXT UNIQUE NOT NULL,
    sku_codigo TEXT NOT NULL,
    local_id INTEGER,
    status_id INTEGER NOT NULL,
    FOREIGN KEY(sku_codigo) REFERENCES tb_materiais(sku_codigo),
    FOREIGN KEY(local_id) REFERENCES tb_locais_armazenamento(id),
    FOREIGN KEY(status_id) REFERENCES tb_status_itens(id)
);

-- Índices de Performance p/ buscas frequentes
CREATE INDEX IF NOT EXISTS idx_estoque_serial ON tb_estoque_ativo(serial);
CREATE INDEX IF NOT EXISTS idx_estoque_sku ON tb_estoque_ativo(sku_codigo);
CREATE INDEX IF NOT EXISTS idx_estoque_status ON tb_estoque_ativo(status_id);

CREATE TABLE IF NOT EXISTS tb_solicitacoes_retirada (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_hora_retirada DATETIME DEFAULT CURRENT_TIMESTAMP,
    serial_item TEXT NOT NULL,
    colaborador_retirou_id INTEGER NOT NULL,
    autor_operacao_id INTEGER,
    FOREIGN KEY(colaborador_retirou_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
);

CREATE TABLE IF NOT EXISTS tb_historico_vendas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_hora_venda DATETIME DEFAULT CURRENT_TIMESTAMP,
    numero_venda TEXT NOT NULL,
    serial_item TEXT NOT NULL,
    sku_codigo TEXT NOT NULL,
    colaborador_venda_id INTEGER NOT NULL,
    autor_operacao_id INTEGER,
    FOREIGN KEY(colaborador_venda_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
);

CREATE TABLE IF NOT EXISTS tb_historico_devolucoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_hora_devolucao DATETIME DEFAULT CURRENT_TIMESTAMP,
    numero_venda_vinculada TEXT,
    serial_item TEXT NOT NULL,
    colaborador_devolucao_id INTEGER NOT NULL,
    autor_operacao_id INTEGER,
    FOREIGN KEY(colaborador_devolucao_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
);

CREATE TABLE IF NOT EXISTS tb_historico_transferencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_hora_transferencia DATETIME DEFAULT CURRENT_TIMESTAMP,
    serial_item TEXT NOT NULL,
    sku_codigo TEXT NOT NULL,
    hub_destino TEXT NOT NULL,
    colaborador_transferencia_id INTEGER NOT NULL,
    autor_operacao_id INTEGER,
    FOREIGN KEY(colaborador_transferencia_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
);

CREATE TABLE IF NOT EXISTS tb_historico_entradas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_hora_entrada DATETIME DEFAULT CURRENT_TIMESTAMP,
    serial_item TEXT NOT NULL,
    colaborador_entrada_id INTEGER NOT NULL,
    autor_operacao_id INTEGER,
    FOREIGN KEY(colaborador_entrada_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
);

CREATE TABLE IF NOT EXISTS tb_auditoria_movimentacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    serial_item TEXT NOT NULL,
    tipo_movimento TEXT NOT NULL,
    colaborador_id INTEGER NOT NULL,
    autor_operacao_id INTEGER NOT NULL,
    FOREIGN KEY(colaborador_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
);

-- Índice Auditoria p/ Histórico por Serial
CREATE INDEX IF NOT EXISTS idx_auditoria_serial ON tb_auditoria_movimentacoes(serial_item);

-- TRIGGERS PARA AUDITORIA AUTOMÁTICA
CREATE TRIGGER IF NOT EXISTS trg_audit_entrada
AFTER INSERT ON tb_historico_entradas
BEGIN
    INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
    VALUES (NEW.serial_item, 'Entrada no Estoque', NEW.colaborador_entrada_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_entrada_id));
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_venda
AFTER INSERT ON tb_historico_vendas
BEGIN
    INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
    VALUES (NEW.serial_item, 'Venda', NEW.colaborador_venda_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_venda_id));
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_transferencia
AFTER INSERT ON tb_historico_transferencias
BEGIN
    INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
    VALUES (NEW.serial_item, 'Transferência', NEW.colaborador_transferencia_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_transferencia_id));
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_devolucao
AFTER INSERT ON tb_historico_devolucoes
BEGIN
    INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
    VALUES (NEW.serial_item, 'Devolução', NEW.colaborador_devolucao_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_devolucao_id));
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_retirada
AFTER INSERT ON tb_solicitacoes_retirada
BEGIN
    INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
    VALUES (NEW.serial_item, 'Retirada (Em Trânsito)', NEW.colaborador_retirou_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_retirou_id));
END;

CREATE TABLE IF NOT EXISTS tb_reservas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_solicitacao DATETIME DEFAULT CURRENT_TIMESTAMP,
    data_confirmacao DATETIME,
    data_expiracao DATETIME,
    serial_item TEXT NOT NULL,
    solicitante_id INTEGER NOT NULL,
    autorizador_id INTEGER,
    status TEXT DEFAULT 'pendente',
    FOREIGN KEY(solicitante_id) REFERENCES tb_colaboradores(id),
    FOREIGN KEY(autorizador_id) REFERENCES tb_colaboradores(id)
);

CREATE INDEX IF NOT EXISTS idx_reserva_serial ON tb_reservas(serial_item);


INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (1, 'Disponível');
INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (2, 'Em Trânsito');
INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (3, 'Reserva Pendente');
INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (4, 'Reservado');

-- FILA DE REGULARIZAÇÃO (DIVERGÊNCIAS DETECTADAS EM AUDITORIA)
CREATE TABLE IF NOT EXISTS tb_fila_regularizacao (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_identificacao DATETIME DEFAULT CURRENT_TIMESTAMP,
    serial TEXT UNIQUE NOT NULL,
    origem_fluxo TEXT NOT NULL, -- FECHAMENTO, ORGANIZACAO, INVENTARIO
    detalhe_vendedor TEXT,
    tipo_item TEXT -- APARELHO, ACESSORIO, SIMCARD
);

-- Índice p/ busca rápida por serial na fila
CREATE INDEX IF NOT EXISTS idx_fila_reg_serial ON tb_fila_regularizacao(serial);
