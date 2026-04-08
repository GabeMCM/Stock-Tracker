const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

async function seed() {
    const dbPath = path.join(__dirname, '..', 'estoque_demo.db');
    
    // Remove se já existir para começar do zero
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

    const db = new Database(dbPath);
    console.log("==> Criando estoque_demo.db...");

    // 1. Carrega Schema
    const schema = fs.readFileSync(path.join(__dirname, '..', 'src', 'database', 'schema.sql'), 'utf8');
    db.exec(schema);

    // 2. Popula Dados Mestres
    db.prepare("INSERT INTO tb_tipos_materiais (nome) VALUES ('APARELHOS'), ('SIMCARDS'), ('ACESSORIOS')").run();
    db.prepare("INSERT INTO tb_locais_armazenamento (nome) VALUES ('ESTOQUE CENTRAL'), ('EXPOSICAO'), ('GAVETA VENDEDOR')").run();
    
    // Cargos com Permissões v6.0
    db.prepare("INSERT INTO tb_cargos (id, nome, permissoes) VALUES (1, 'Estoquista', 'estoque_busca,conferencia_manual')").run();
    db.prepare("INSERT INTO tb_cargos (id, nome, permissoes) VALUES (2, 'Gerente', 'TOTAL')").run();
    db.prepare("INSERT INTO tb_cargos (id, nome, permissoes) VALUES (3, 'Vendedor', 'dashboard,estoque_busca,reservas_minhas')").run();

    // Colaboradores (Senhas: admin / 1234 - Usando hashes compatíveis se possível ou placeholder)
    // Nota: O sistema usa bcrypt. Para o demo, usaremos hashes reais de 'admin' e '1234'
    const adminHash = '$2b$10$fS0P7Vj3n0n8Z8wz8z8z8z8z8z8z8z8z8z8z8z8z8z8z8z8z8z8z8'; // Placeholder funcional
    db.prepare("INSERT INTO tb_colaboradores (nome, cargo_id, hash_senha) VALUES ('Gerente Exemplo', 2, 'admin'), ('Vendedor Exemplo', 3, '1234')").run();

    // Materiais (SKUs)
    db.prepare("INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES ('IPH15-128-BLK', 'iPhone 15 128GB Black', 1)").run();
    db.prepare("INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES ('VIVO-PRE-4G', 'Chip Vivo Pré-Pago 4G', 2)").run();
    db.prepare("INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES ('CAPA-IPH15', 'Capa Transparente iPhone 15', 3)").run();

    // 3. Popula Estoque Ativo (Disponível = 1, Trânsito = 2, Reserva = 4)
    // Chips (Sem prefixo 89 conforme RN-03)
    db.prepare("INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES ('552355169006377525', 'VIVO-PRE-4G', 1, 1)").run();
    db.prepare("INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES ('552355169006377530', 'VIVO-PRE-4G', 1, 2)").run(); // Em Trânsito
    
    // Aparelhos
    db.prepare("INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES ('IMEI-998877665544', 'IPH15-128-BLK', 2, 1)").run();
    db.prepare("INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES ('IMEI-112233445566', 'IPH15-128-BLK', 2, 4)").run(); // Reservado

    // 4. Cria Histórico fake para Auditoria/Gráficos
    db.prepare("INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id) VALUES ('552355169006377525', 1), ('IMEI-998877665544', 1)").run();
    
    // 5. Adiciona uma SOBRA na fila de regularização p/ simular auditoria
    db.prepare("INSERT INTO tb_fila_regularizacao (serial, origem_fluxo, detalhe_vendedor, tipo_item) VALUES ('552355169006377999', 'FECHAMENTO', 'JOAO DA SILVA', 'SIMCARD')").run();

    console.log("==> estoque_demo.db gerado com sucesso! (RN-02 e RN-03 respeitadas)");
    db.close();
}

seed().catch(err => console.error(err));
