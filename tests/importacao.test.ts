import { describe, it, expect, beforeEach } from 'vitest';
import db, { resetDB } from '../src/database/db';
import { ImportacaoCSVService } from '../src/domain/services/ImportacaoCSVService';

describe('Importação Massiva de Materiais (CSV) e Transações All-or-Nothing', () => {

    let importService: ImportacaoCSVService;

    beforeEach(() => {
        resetDB(); // Limpar SQLite para ficar vazio
        importService = new ImportacaoCSVService();
    });

    it('Deve extrair um buffer de CSV com delimitador ; injetando tipos novos e ignorando vazios', async () => {
        const mockCsvBody = `MATERIAL;DESCRIÇÃO;TIPO DE PRODUTO
SKU-500;Playstation 5;Console
SKU-501;Samsung Galaxy S24;Smartphone
SKU-502;Controle PS5;Console`; // Repetição do tipo "Console"
        
        const buffer = Buffer.from(mockCsvBody);
        
        const result = await importService.importarMateriaisCsv(buffer);
        
        expect(result.inseridos).toBe(3);
        expect(result.tiposNovos).toBe(2); // 'Console' e 'Smartphone' criados.
        expect(result.ignorados).toBe(0);

        // Verifica no BD se criaram corretamente
        const mats = db.prepare('SELECT * FROM tb_materiais').all() as any[];
        expect(mats.length).toBe(3);
        expect(mats[0].sku_codigo).toBe('SKU-500');

        const tipos = db.prepare('SELECT * FROM tb_tipos_materiais').all() as any[];
        expect(tipos.length).toBe(2); 
    });

    it('Deve ignorar (pular) materiais com SKUs duplicados (RN-01)', async () => {
        // Preset: Ja existe o sku-500
        db.prepare('INSERT INTO tb_tipos_materiais (nome) VALUES (?)').run('Hardware Legacy');
        db.prepare('INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES (?, ?, ?)')
          .run('SKU-500', 'Descricao Antiga que Nao Deve Mudar', 1);

        const mockCsvBody = `MATERIAL;DESCRIÇÃO;TIPO DE PRODUTO
SKU-500;Playstation 5;Console
SKU-501;Samsung Galaxy S24;Smartphone`; 
        
        const buffer = Buffer.from(mockCsvBody);
        const result = await importService.importarMateriaisCsv(buffer);
        
        // SKU-500 já existe, logo ignorado = 1, só vai inserir o SKU-501
        expect(result.inseridos).toBe(1); 
        expect(result.ignorados).toBe(1);

        // Validação da RN-01, o antigo permance inalterado
        const oldMat = db.prepare('SELECT descricao FROM tb_materiais WHERE sku_codigo = ?').get('SKU-500') as any;
        expect(oldMat.descricao).toBe('Descricao Antiga que Nao Deve Mudar'); 
    });

    it('Deve executar Carga Física de Seriais (Função 2) com regras de criação local e RPAR', async () => {
        // Preset: Criar o Cargo e Colaborador para a Entrada, e o Tipo fallback = 1
        db.prepare(`INSERT INTO tb_cargos (id, nome) VALUES (1, 'Vendedor')`).run();
        db.prepare(`INSERT INTO tb_colaboradores (id, nome, cargo_id, hash_senha) VALUES (1, 'Ana', 1, '123')`).run();
        db.prepare(`INSERT INTO tb_tipos_materiais (id, nome) VALUES (1, 'Importado Legado Default')`).run();

        const csvCarga = `MATERIAL;DENOMINAÇÃO;Nº DE SÉRIE;DEPÓSITO
SKU-600;MacBook Pro;SER-001;LOJA
SKU-600;MacBook Pro;SER-002;RPAR
SKU-700;Iphone 13;SER-003;EXPO`;

        // Colab Id = 1, fallback Tipo = 1
        const result = await importService.importarEstoqueFisicoCsv(Buffer.from(csvCarga), 1, 1);
        
        // 3 itens passados
        expect(result.processados).toBe(3);
        // Ambos SKUs 600 e 700 não existiam, logo os dois materiais foram criados (2)
        expect(result.materiaisCriados).toBe(2);
        // SER-002 tinha depósito RPAR, logo deve ter transferido 1, enquanto SER-001 e SER-003 ficaram no Ativo local (2)
        expect(result.transferidosRpar).toBe(1);

        // Valida existências reais nas tabelas transacionais
        const ativados = db.prepare('SELECT * FROM tb_estoque_ativo').all() as any[];
        expect(ativados.length).toBe(2); // O SER-002 sumiu daqui! (Foi pro RPAR)

        const logTransferencia = db.prepare('SELECT * FROM tb_historico_transferencias').all() as any[];
        expect(logTransferencia.length).toBe(1);
        expect(logTransferencia[0].serial_item).toBe('SER-002');
        expect(logTransferencia[0].hub_destino).toBe('RPAR');
    });

    it('Deve executar Atualização Física de Locais (Função 3)', async () => {
        // Preset: Criar material e itens ativos vazios (local_id nulo)
        db.prepare(`INSERT INTO tb_tipos_materiais (id, nome) VALUES (1, 'Hardware')`).run();
        db.prepare('INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES (?, ?, ?)').run('MAT-XYZ', 'Mouse Gamer', 1);
        db.prepare('INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES (?, ?, ?)').run('MAT-ABC', 'Teclado', 1);

        db.prepare('INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)').run('SER-MOUSE-1', 'MAT-XYZ', null);
        db.prepare('INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)').run('SER-KEY-1', 'MAT-ABC', null);

        // Simulando a Função 3 (Seriais validos, Serial mentiroso, Serial com divergencia)
        const csvLocais = `MATERIAL;CODIGO;LOCAL
MAT-XYZ;SER-MOUSE-1;Prateleira A
MAT-ABC;SER-KEY-1;Prateleira B
MAT-NULL;SER-FANTASMA;Prateleira Fantasma
MAT-ERRADO;SER-KEY-1;Prateleira B`;

        const result = await importService.importarAtualizacaoLocaisCsv(Buffer.from(csvLocais));

        expect(result.atualizados).toBe(2);
        expect(result.locaisCriados).toBe(2); // Prateleira A e B
        expect(result.ignorados).toBe(1); // SER-FANTASMA não tem no ativo então ignora
        expect(result.preRequisitosFalhos).toBe(1); // MAT-ERRADO não bateu com a matriz tb_estoque_ativo que esperava MAT-ABC para o serial SER-KEY-1

        // Validar Locais Criados
        const localA = db.prepare('SELECT * FROM tb_locais_armazenamento WHERE nome = ?').get('Prateleira A') as any;
        expect(localA.id).toBeDefined();

        // Validar Atualização Real
        const serialUpdated = db.prepare('SELECT local_id FROM tb_estoque_ativo WHERE serial = ?').get('SER-MOUSE-1') as any;
        expect(serialUpdated.local_id).toBe(localA.id);
    });
});
