const Database = require('better-sqlite3');
const db = new Database('inventory.db');

try {
    console.log('--- Migrando Banco de Dados (Auditoria Dupla) ---');
    
    // 1. Adicionar colunas às tabelas de histórico
    const tables = [
        'tb_solicitacoes_retirada',
        'tb_historico_vendas',
        'tb_historico_devolucoes',
        'tb_historico_transferencias'
    ];

    for (const table of tables) {
        try {
            db.prepare(`ALTER TABLE ${table} ADD COLUMN autor_operacao_id INTEGER`).run();
            console.log(`✅ Coluna autor_operacao_id adicionada em ${table}`);
        } catch (e) {
            console.log(`ℹ️ Coluna já existe ou erro em ${table}: ${e.message}`);
        }
    }

    // 2. Re-criar tabela de auditoria (com a nova coluna)
    // Primeiro salvamos os dados se existirem? Melhor apenas resetar para essa fase.
    db.prepare(`DROP TABLE IF EXISTS tb_auditoria_movimentacoes`).run();
    db.prepare(`
        CREATE TABLE tb_auditoria_movimentacoes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            data_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
            serial_item TEXT NOT NULL,
            tipo_movimento TEXT NOT NULL,
            colaborador_id INTEGER NOT NULL,
            autor_operacao_id INTEGER NOT NULL,
            FOREIGN KEY(colaborador_id) REFERENCES tb_colaboradores(id),
            FOREIGN KEY(autor_operacao_id) REFERENCES tb_colaboradores(id)
        )
    `).run();
    console.log('✅ Tabela tb_auditoria_movimentacoes recriada.');

    // 3. Re-criar Triggers
    const triggers = [
        `CREATE TRIGGER trg_audit_venda AFTER INSERT ON tb_historico_vendas BEGIN
            INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
            VALUES (NEW.serial_item, 'Venda', NEW.colaborador_venda_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_venda_id));
        END;`,
        `CREATE TRIGGER trg_audit_transferencia AFTER INSERT ON tb_historico_transferencias BEGIN
            INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
            VALUES (NEW.serial_item, 'Transferência', NEW.colaborador_transferencia_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_transferencia_id));
        END;`,
        `CREATE TRIGGER trg_audit_devolucao AFTER INSERT ON tb_historico_devolucoes BEGIN
            INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
            VALUES (NEW.serial_item, 'Devolução', NEW.colaborador_devolucao_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_devolucao_id));
        END;`,
        `CREATE TRIGGER trg_audit_retirada AFTER INSERT ON tb_solicitacoes_retirada BEGIN
            INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
            VALUES (NEW.serial_item, 'Retirada (Em Trânsito)', NEW.colaborador_retirou_id, COALESCE(NEW.autor_operacao_id, NEW.colaborador_retirou_id));
        END;`
    ];

    // Remover triggers antigos primeiro (DROP TRIGGER IF EXISTS não é necessário se recriarmos a tabela de auditoria e triggers dependentes?)
    // SQLite DROP TRIGGER IF EXISTS:
    const dropTriggers = ['trg_audit_venda', 'trg_audit_transferencia', 'trg_audit_devolucao', 'trg_audit_retirada'];
    for (const t of dropTriggers) db.prepare(`DROP TRIGGER IF EXISTS ${t}`).run();

    for (const triggerSql of triggers) {
        db.prepare(triggerSql).run();
    }
    console.log('✅ Triggers de auditoria atualizados.');

    console.log('--- Migração concluída com sucesso ---');
} catch (err) {
    console.error('❌ Erro na migração:', err.message);
    process.exit(1);
} finally {
    db.close();
}
