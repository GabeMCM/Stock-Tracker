import DatabaseConstructor, { Database } from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const isTest = process.env.NODE_ENV === 'test';
// O TDD rodará 100% num DB SQLite alocado em RAM da máquina, extremamante rápido e livre de conflitos IO de arquivo
const dbPath = isTest ? ':memory:' : path.join(__dirname, '..', '..', 'estoque.db');
const schemaPath = path.join(__dirname, 'schema.sql');

// Instancia a conexão principal (Em memória se test, em disco .db se prod)
const db = new DatabaseConstructor(dbPath);

// Ativa foreign keys (mandatório no SQLite)
db.pragma('foreign_keys = ON');

// Verificamos se o banco já foi inicializado para evitar lentidão no boot (Otimização)
const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tb_materiais'").get();
if (!tableExists) {
    console.log("==> INICIALIZANDO BANCO: Carregando schema.sql pela primeira vez...");
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);
}

try {
    // [MIGRACAO] Garante estruturação de Auditoria em todas as tabelas de movimento
    const tabelasHistorico = [
        'tb_historico_vendas',
        'tb_historico_entradas',
        'tb_historico_transferencias',
        'tb_historico_devolucoes',
        'tb_solicitacoes_retirada',
        'tb_auditoria_movimentacoes'
    ];

    for (const tabela of tabelasHistorico) {
        try {
            const tableInfo = db.prepare(`PRAGMA table_info(${tabela})`).all() as any[];
            const colunas = (tableInfo as {name: string}[]).map(c => c.name);
            
            // 1. Garante autor_operacao_id
            if (!colunas.includes('autor_operacao_id')) {
                console.log(`==> MIGRACAO [${tabela}]: Adicionando coluna autor_operacao_id...`);
                db.exec(`ALTER TABLE ${tabela} ADD COLUMN autor_operacao_id INTEGER REFERENCES tb_colaboradores(id)`);
            }
            // 2. Garante serial_item (padrão novo) - EXCETO na auditoria que já deve ter
            if (!colunas.includes('serial_item') && tabela !== 'tb_auditoria_movimentacoes') {
                console.log(`==> MIGRACAO [${tabela}]: Adicionando coluna serial_item...`);
                db.exec(`ALTER TABLE ${tabela} ADD COLUMN serial_item TEXT`);
                // Tenta migrar dados se houver coluna 'serial'
                if (colunas.includes('serial')) {
                    db.exec(`UPDATE ${tabela} SET serial_item = serial`);
                }
            }
        } catch (e) {
            console.warn(`[!] Erro ao migrar tabela ${tabela}:`, e);
        }
    }

    // [MIGRACAO] RECONSTRUÇÃO CRÍTICA DE TB_RESERVAS
    try {
        const resInfo = db.prepare("PRAGMA table_info(tb_reservas)").all() as any[];
        const colunasReservas = resInfo.map(c => c.name);
        
        // Se a tabela tem a coluna antiga 'serial', ela precisa ser descartada para evitar conflitos de NOT NULL
        if (colunasReservas.includes('serial')) {
            console.log("==> MIGRACAO CRITICA: Reconstruindo tb_reservas para eliminar coluna 'serial' legada...");
            db.exec("DROP TABLE tb_reservas");
        }
    } catch(e) {}

    // Garante criação da nova tb_reservas (Padrão 2026)
    db.exec(`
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
        )
    `);

    // [MIGRACAO] GARANTE TB_NOTIFICACOES
    db.exec(`
        CREATE TABLE IF NOT EXISTS tb_notificacoes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_id INTEGER NOT NULL,
            mensagem TEXT NOT NULL,
            lida INTEGER DEFAULT 0,
            data_criacao DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(usuario_id) REFERENCES tb_colaboradores(id)
        )
    `);

    // [MIGRACAO] RECRIAÇÃO DE TRIGGERS (Sincronização Final)
    const auditTriggers = [
        { name: 'trg_audit_entrada', table: 'tb_historico_entradas', col_colab: 'colaborador_entrada_id' },
        { name: 'trg_audit_venda', table: 'tb_historico_vendas', col_colab: 'colaborador_venda_id' },
        { name: 'trg_audit_transferencia', table: 'tb_historico_transferencias', col_colab: 'colaborador_transferencia_id' },
        { name: 'trg_audit_devolucao', table: 'tb_historico_devolucoes', col_colab: 'colaborador_devolucao_id' },
        { name: 'trg_audit_retirada', table: 'tb_solicitacoes_retirada', col_colab: 'colaborador_retirou_id' }
    ];

    for (const t of auditTriggers) {
        db.exec(`DROP TRIGGER IF EXISTS ${t.name}`);
        db.exec(`
            CREATE TRIGGER ${t.name}
            AFTER INSERT ON ${t.table}
            BEGIN
                INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
                VALUES (
                    NEW.serial_item, 
                    '${t.name === 'trg_audit_retirada' ? 'Retirada (Em Trânsito)' : 
                       t.name === 'trg_audit_venda' ? 'Venda' : 
                       t.name === 'trg_audit_transferencia' ? 'Transferência' : 
                       t.name === 'trg_audit_devolucao' ? 'Devolução' : 'Entrada no Estoque'}', 
                    NEW.${t.col_colab}, 
                    COALESCE(NEW.autor_operacao_id, NEW.${t.col_colab})
                );
            END;
        `);
    }

    // [MIGRACAO] GARANTE COLUNA ATIVO PARA SOFT DELETE EM TODAS AS TABELAS BASE
    const tabelasBase = [
        'tb_tipos_materiais',
        'tb_locais_armazenamento',
        'tb_materiais',
        'tb_cargos',
        'tb_colaboradores'
    ];

    for (const tabela of tabelasBase) {
        try {
            const info = db.prepare(`PRAGMA table_info(${tabela})`).all() as any[];
            const colunas = info.map(c => c.name);
            if (!colunas.includes('ativo')) {
                console.log(`==> MIGRACAO [${tabela}]: Adicionando coluna 'ativo' para Soft Delete...`);
                db.exec(`ALTER TABLE ${tabela} ADD COLUMN ativo INTEGER DEFAULT 1`);
            }
        } catch (e) {
            console.warn(`[!] Erro ao adicionar coluna 'ativo' na tabela ${tabela}:`, e);
        }
    }

    // [MIGRACAO] REESTRUTURAÇÃO DE PERMISSÕES E CARGOS (ACESSOS POR TELA - Abril/2026)
    try {
        // Só rodar se houver cargos sem permissões (inicialização)
        const check = db.prepare("SELECT COUNT(*) as count FROM tb_cargos WHERE permissoes IS NULL OR permissoes = ''").get() as {count: number};
        
        if (check.count > 0) {
            console.log("==> MIGRACAO: Populando definições base de cargos...");
            // 1. Gerente vira TOTAL
            db.prepare("UPDATE tb_cargos SET permissoes = 'TOTAL' WHERE id = 2 AND (permissoes IS NULL OR permissoes = '')").run();
            // 2. ADM vira administrativo
            db.prepare("UPDATE tb_cargos SET permissoes = 'dashboard,estoque_busca,cadastros_sistema,reservas_gestao' WHERE id = 4 AND (permissoes IS NULL OR permissoes = '')").run();
            // 3. Consultor vira operacional básico
            db.prepare("UPDATE tb_cargos SET permissoes = 'dashboard,estoque_busca,reservas_minhas' WHERE id = 3 AND (permissoes IS NULL OR permissoes = '')").run();
        }
    } catch(e) {
        console.warn("[!] Erro na migração de permissões ACL:", e);
    }

} catch (err) {
    console.error("AVISO MIGRACAO:", err);
}

// Função auxiliar exclusiva para a suíte de testes limpar os dados entre cada test() para n haver contaminação
export function resetDB() {
    if (!isTest) return;
    
    // Desativar travas para apagar tudo e recriar
    db.exec("PRAGMA foreign_keys = OFF");
    
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {name: string}[];
    for (const table of tables) {
        db.exec(`DELETE FROM ${table.name}`);
    }
    
    // Reseta autoincrementos de IDs
    db.exec("DELETE FROM sqlite_sequence");
    
    db.exec("PRAGMA foreign_keys = ON");

    // Repovoa inserts que são imutáveis/bases default nas Migrations
    db.exec(`INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (1, 'Disponível')`);
    db.exec(`INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (2, 'Em Trânsito')`);
}

export default db;
