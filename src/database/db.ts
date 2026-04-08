import DatabaseConstructor, { Database } from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const isTest = process.env.NODE_ENV === 'test';
const dbPath = isTest ? ':memory:' : path.join(__dirname, '..', '..', 'estoque.db');
const schemaPath = path.join(__dirname, 'schema.sql');

// 1. Instancia a conexão
const db = new DatabaseConstructor(dbPath);

// 2. Ativa foreign keys e performance
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL'); // Performance em concorrência network

// 3. Inicialização e Evolução Semântica (Efeito de Migração Automática)
console.log("==> CHECANDO ESTRUTURA DO BANCO...");
try {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    // Executa o schema completo. Graças ao IF NOT EXISTS, tabelas antigas são preservadas.
    // Tabelas NOVAS no schema.sql serão criadas instantaneamente.
    db.exec(schema);
    console.log("==> ESTRUTURA OK: Tabelas e triggers conferidos.");
} catch (err) {
    console.error("ERRO CRITICO AO CARREGAR SCHEMA:", err);
}

// 4. Migração de Colunas Específicas (Retrocompatibilidade)
try {
    const tabelasComAtivo = ['tb_materiais', 'tb_locais_armazenamento', 'tb_tipos_materiais', 'tb_cargos', 'tb_colaboradores'];
    
    for (const tabela of tabelasComAtivo) {
        // Verifica se a tabela existe antes de tentar o PRAGMA
        const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(tabela);
        if (!tableExists) continue;

        const info = db.prepare(`PRAGMA table_info(${tabela})`).all() as any[];
        const hasAtivo = info.some(c => c.name === 'ativo');
        
        if (!hasAtivo) {
            console.log(`==> MIGRACAO: Adicionando coluna 'ativo' na tabela ${tabela}...`);
            db.exec(`ALTER TABLE ${tabela} ADD COLUMN ativo INTEGER DEFAULT 1`);
            db.exec(`UPDATE ${tabela} SET ativo = 1 WHERE ativo IS NULL`);
        }
    }
} catch (err) {
    console.error("ERRO AO PROCESSAR MIGRACAO 'ATIVO':", err);
}

// 5. Configuração Inicial de Permissões (Setup Base se estiver nulo)
try {
    const checkCargos = db.prepare("SELECT COUNT(*) as count FROM tb_cargos WHERE permissoes IS NOT NULL").get() as {count: number};
    if (checkCargos.count === 0) {
        console.log("==> SETUP: Aplicando permissões iniciais...");
        db.prepare("UPDATE tb_cargos SET permissoes = 'TOTAL' WHERE id = 2").run();
        db.prepare("UPDATE tb_cargos SET permissoes = 'dashboard,estoque_busca,cadastros_sistema,reservas_gestao,conferencia_manual' WHERE id = 4").run();
        db.prepare("UPDATE tb_cargos SET permissoes = 'dashboard,estoque_busca,reservas_minhas,conferencia_manual' WHERE id = 3").run();
        db.prepare("UPDATE tb_cargos SET permissoes = 'estoque_busca,conferencia_manual' WHERE id = 1").run();
    }
} catch (err) {
    console.warn("AVISO NO SETUP DE PERMISSOES:", err);
}

export function resetDB() {
    if (!isTest) return;
    db.exec("PRAGMA foreign_keys = OFF");
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {name: string}[];
    for (const table of tables) {
        if (table.name !== 'sqlite_sequence') db.exec(`DELETE FROM ${table.name}`);
    }
    db.exec("DELETE FROM sqlite_sequence");
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(`INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (1, 'Disponível'), (2, 'Em Trânsito'), (3, 'Reserva Pendente'), (4, 'Reservado')`);
}

export default db;
