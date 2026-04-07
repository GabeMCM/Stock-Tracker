import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import db, { resetDB } from '../src/database/db';
import { EstoqueAtivo, AuditoriaMovimentacao } from '../src/database/types';

describe('Sistema de Gestão de Estoque - Regras de Negócio', () => {

    beforeAll(() => {
        expect(process.env.NODE_ENV).toBe('test');
    });

    beforeEach(() => {
        // Redefinir banco limpo para cada run de testes isolado (Ambiente perfeito e previsível)
        resetDB();
        
        // Cadastrar setup básico antes de cada cenário
        db.prepare(`INSERT OR IGNORE INTO tb_tipos_materiais (id, nome) VALUES (1, 'Eletrônicos')`).run();
        db.prepare(`INSERT OR IGNORE INTO tb_locais_armazenamento (id, nome) VALUES (1, 'Prateleira A1')`).run();
        db.prepare(`INSERT OR IGNORE INTO tb_cargos (id, nome) VALUES (1, 'Estoquista')`).run();
        db.prepare(`INSERT OR IGNORE INTO tb_colaboradores (id, nome, cargo_id, hash_senha) VALUES (1, 'João Gestor', 1, '1234')`).run();
        db.prepare(`INSERT OR IGNORE INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES ('SKU-1001', 'Smartphone XYZ', 1)`).run();
    });

    it('Deve dar entrada em um item no estoque e validar logs da trigger na auditoria geral', () => {
        const serial = 'SER-VITEST-001';
        
        // Transação
        db.transaction(() => {
            db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)`).run(serial, 'SKU-1001', 1);
            db.prepare(`INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id) VALUES (?, ?)`).run(serial, 1);
        })();

        // Validar item na tabela
        const item = db.prepare(`SELECT * FROM tb_estoque_ativo WHERE serial = ?`).get(serial) as EstoqueAtivo;
        expect(item.serial).toBe(serial);
        expect(item.status_id).toBe(1); // Disponível

        // Validar que a trigger funcionou preenchendo as outras colunas e inserindo na auditoria_movimentacoes
        const audit = db.prepare(`SELECT * FROM tb_auditoria_movimentacoes WHERE serial_item = ?`).get(serial) as AuditoriaMovimentacao;
        expect(audit).toBeDefined();
        expect(audit.tipo_movimento).toBe('Entrada no Estoque');
        expect(audit.colaborador_id).toBe(1);
    });

    it('Deve impedir entrada de seriais repetidos (Unique Constraint em RN-02)', () => {
        const serial = 'SER-UNIQUE-001';

        db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)`).run(serial, 'SKU-1001', 1);

        // A segunda inserção com o memo serial deve falhar!
        expect(() => {
            db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)`).run(serial, 'SKU-1001', 1);
        }).toThrowError(/UNIQUE constraint failed/);
    });

    it('Deve remover da base de estoque ativo caso um item seja vendido e preservar histórico na trigger (RN-09 & RN-27)', () => {
        const serial = 'SER-SALE-001';

        // Fake item insertion (Sem log de entrada por praticidade do teste apenas)
        db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)`).run(serial, 'SKU-1001', 1);
        
        // Efetuar regra da Venda
        db.transaction(() => {
            const rowInfo = db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
            expect(rowInfo.changes).toBe(1); // Confirmando exclusao fisica requerida pelo cliente
            
            db.prepare(`INSERT INTO tb_historico_vendas (numero_venda, serial_item, sku_codigo, colaborador_venda_id) VALUES (?, ?, ?, ?)`).run('VENDA-NUM01', serial, 'SKU-1001', 1);
        })();

        // O Active Stock deve estar vazio/sem o ele
        const checkItem = db.prepare(`SELECT * FROM tb_estoque_ativo WHERE serial = ?`).get(serial);
        expect(checkItem).toBeUndefined();

        // O Historico Geral ativado pela trigger que ouviu "INSERT INTO tb_vendas" deve ser constatar "Venda" e continuar garantindo historico
        const audit = db.prepare(`SELECT * FROM tb_auditoria_movimentacoes WHERE serial_item = ? AND tipo_movimento = 'Venda'`).get(serial) as AuditoriaMovimentacao;
        expect(audit).toBeDefined();
        expect(audit.tipo_movimento).toBe('Venda');
    });
});
