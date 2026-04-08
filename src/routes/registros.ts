import express, { Request, Response } from 'express';
import db from '../database/db';
import { checkPermission } from '../middleware/authMiddleware';
import { uppercaseMiddleware } from '../middleware/uppercaseMiddleware';
import { SQLiteBaseAdapter } from '../adapters/SQLiteBaseAdapter';
import { SQLiteEstoqueAdapter } from '../adapters/SQLiteEstoqueAdapter';
import { 
    IAuditoriaMovimentacao, IHistoricoVenda, IHistoricoEntrada, IEstoqueAtivo,
    ISolicitacaoRetirada, IHistoricoDevolucao, IHistoricoTransferencia 
} from '../domain/entities';

import multer from 'multer';
import { ImportacaoCSVService } from '../domain/services/ImportacaoCSVService';
import { FechamentoVendasService } from '../domain/services/FechamentoVendasService';

const upload = multer({ storage: multer.memoryStorage() });
const importacaoCSV = new ImportacaoCSVService();
const fechamentoVendas = new FechamentoVendasService();

const router = express.Router();

/**
 * FECHAMENTO DE VENDAS EM LOTE (Aparelhos, Acessórios, SIMCards)
 * Restrito: Somente quem pode registrar vendas (ADM/GERENTE)
 * Nota: Declarado ANTES dos middlewares globais para evitar interferência no Multer.
 */
router.post('/venda-lote-relatorios', checkPermission('VENDAS_LOTE'), upload.single('arquivo'), async (req: Request, res: Response) => {
    try {
        if (!req.file) throw new Error("Arquivo não enviado.");
        const { tipoRelatorio, autorId } = req.body;

        if (!['APARELHO', 'ACESSORIO', 'SIMCARD'].includes(tipoRelatorio)) {
            throw new Error("Tipo de relatório inválido.");
        }

        const resultado = await fechamentoVendas.processarRelatorioVenda(req.file.buffer, tipoRelatorio, autorId);
        res.status(200).json(resultado);
    } catch (err: any) {
        res.status(400).json({ erro: err.message });
    }
});

/**
 * GESTÃO DA FILA DE REGULARIZAÇÃO (DIVERGÊNCIAS)
 */
router.get('/regularizacao/fila', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT f.*, c.nome as colaborador_nome
            FROM tb_fila_regularizacao f
            LEFT JOIN tb_colaboradores c ON c.id = f.contexto_id AND f.contexto_tipo = 'COLABORADOR'
            ORDER BY 
              CASE WHEN f.origem_fluxo = 'SOLICITACAO' THEN 0 ELSE 1 END,
              f.data_identificacao DESC
        `).all();
        res.json(rows);
    } catch (err: any) {
        res.status(500).json({ erro: err.message });
    }
});

router.delete('/regularizacao/fila/:serial', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const { serial } = req.params;
        db.prepare(`DELETE FROM tb_fila_regularizacao WHERE serial = ?`).run(serial);
        res.status(200).json({ mensagem: "Item removido da fila." });
    } catch (err: any) {
        res.status(500).json({ erro: err.message });
    }
});

router.post('/regularizacao/fila', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const { serial, origem, detalhe, tipo, contexto_id, contexto_tipo } = req.body;
        db.prepare(`
            INSERT OR IGNORE INTO tb_fila_regularizacao (serial, origem_fluxo, detalhe_vendedor, tipo_item, contexto_id, contexto_tipo)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(serial, origem, detalhe, tipo || null, contexto_id || null, contexto_tipo || null);
        res.status(201).json({ mensagem: "Item adicionado à fila." });
    } catch (err: any) {
        res.status(500).json({ erro: err.message });
    }
});

// Aplicar normalização UPPERCASE em todas as entradas de dados (exceto senhas, tratadas no middleware)
router.use(uppercaseMiddleware);

// Lógicas limpas de Estoque Ativo transacional (Hexagonal Pattern / Clean)
const transactionAdapter = new SQLiteEstoqueAdapter();

// Lógicas automáticas das visualizações e leituras
const AuditoriaRepo = new SQLiteBaseAdapter<IAuditoriaMovimentacao>('tb_auditoria_movimentacoes');
const HistoricoVendasRepo = new SQLiteBaseAdapter<IHistoricoVenda>('tb_historico_vendas');
const HistoricoEntradasRepo = new SQLiteBaseAdapter<IHistoricoEntrada>('tb_historico_entradas');
const EstoqueAtivoRepo = new SQLiteBaseAdapter<IEstoqueAtivo>('tb_estoque_ativo');

/**
 * @swagger
 * tags:
 *   - name: 📦 2. Operações de Estoque
 *     description: Consulta em tempo real de itens na loja física.
 *   - name: 📦 2. Operações de Estoque
 *     description: Lançamentos operacionais (Entrada, Retirada, Venda, Transferência e Devolução).
 *   - name: 📜 3. Relatórios e Histórico
 *     description: Trilhas irrestritas e vitais do TDD de histórico unificado.
 */

/**
 * @swagger
 * /api/registros/estoque:
 *   get:
 *     summary: Exibe todo o estoque físico Ativo em Loja
 *     tags: [📦 2. Operações de Estoque]
 *     responses:
 *       200:
 *         description: Consulta efetuada
 */
router.get('/estoque', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT ea.*, m.descricao as material_descricao, l.nome as local_nome, s.nome_status as status_nome, 
                   tm.nome as tipo_nome, m.tipo_id,
                   (SELECT col.nome FROM tb_reservas r 
                    JOIN tb_colaboradores col ON r.solicitante_id = col.id 
                    WHERE r.serial_item = ea.serial AND r.status IN ('pendente', 'confirmada') 
                    ORDER BY r.id DESC LIMIT 1) as reservado_por_nome
            FROM tb_estoque_ativo ea
            JOIN tb_materiais m ON ea.sku_codigo = m.sku_codigo
            JOIN tb_tipos_materiais tm ON m.tipo_id = tm.id
            LEFT JOIN tb_locais_armazenamento l ON ea.local_id = l.id
            JOIN tb_status_itens s ON ea.status_id = s.id
            ORDER BY ea.id DESC
        `).all();
        res.json(rows);
    }
    catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/reverter:
 *   post:
 *     summary: "[GERENTE] Reverte uma venda ou transferência, retornando o item ao estoque."
 *     tags: [📦 2. Operações de Estoque]
 */
router.post('/estoque/reverter', checkPermission('TOTAL'), async (req: Request, res: Response) => {
    try {
        const { serial, tipo, idHistorico, colab_id } = req.body;
        if (!serial || !tipo || !idHistorico || !colab_id) {
            throw new Error("Dados insuficientes para reversão.");
        }
        await transactionAdapter.reverterMovimentacao(serial, tipo, idHistorico, colab_id);
        res.status(200).json({ message: "Movimentação revertida com sucesso. O item retornou ao estoque disponível." });
    } catch(err: any) { 
        res.status(400).json({erro: err.message});
    }
});

/**
 * @swagger
 * /api/registros/auditoria:
 *   get:
 *     summary: Lista todo o Tracking de qualquer movimento (Feito pelas Triggers)
 *     tags: [📜 3. Relatórios e Histórico]
 *     responses:
 *       200:
 *         description: Log completo inquebrável por serial.
 */
router.get('/auditoria', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT am.*, c.nome as colaborador_nome, a.nome as autor_nome
            FROM tb_auditoria_movimentacoes am
            LEFT JOIN tb_colaboradores c ON c.id = am.colaborador_id
            LEFT JOIN tb_colaboradores a ON a.id = am.autor_operacao_id
            ORDER BY am.data_hora DESC
        `).all();
        res.json(rows);
    }
    catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/historico-vendas:
 *   get:
 *     summary: Consulta itens removidos do estoque por motivo de Venda
 *     tags: [📜 3. Relatórios e Histórico]
 *     responses:
 *       200:
 *         description: Histórico lido da Tb 9.
 */
router.get('/historico-vendas', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT hv.*, m.descricao as material_descricao, c.nome as colaborador_nome, a.nome as autor_nome
            FROM tb_historico_vendas hv
            LEFT JOIN tb_materiais m ON m.sku_codigo = hv.sku_codigo
            LEFT JOIN tb_colaboradores c ON c.id = hv.colaborador_venda_id
            LEFT JOIN tb_colaboradores a ON a.id = hv.autor_operacao_id
            ORDER BY hv.data_hora_venda DESC
        `).all();
        res.json(rows);
    }
    catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 *   post:
 *     summary: Faz login de 1 serial atrelando-o ao SKU. Insere via Transação na tb_estoque_ativo + trigger automático e Histórico de Entradas
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               serial:
 *                 type: string
 *                 example: 'SER-5555'
 *               sku:
 *                 type: string
 *                 example: 'SKU-010'
 *               local_id:
 *                 type: number
 *                 example: 1
 *               colab_id:
 *                 type: number
 *                 example: 1
 *     responses:
 *       201:
 *         description: Regra concluída
 */
router.post('/estoque/entrada', checkPermission('entrada_executar'), async (req: Request, res: Response) => {
    try {
        const { serial, sku, local_id, colab_id } = req.body;
        await transactionAdapter.registrarEntrada(serial, sku, local_id, colab_id);
        res.status(201).json({ message: "Item incluído ao estoque ativo" });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/entrada-lote:
 *   post:
 *     summary: Faz entrada de N seriais em um SKU. Itens entram como Disponíveis e Sem Local.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               sku:
 *                 type: string
 *                 example: 'SKU-010'
 *               seriais:
 *                 type: array
 *                 items:
 *                   type: string
 *               colab_id:
 *                 type: number
 *                 example: 1
 *               autor_id:
 *                 type: number
 *                 example: 2
 *             required:
 *               - sku
 *               - seriais
 *               - colab_id
 *     responses:
 *       201:
 *         description: Regra concluída
 */
router.post('/estoque/entrada-lote', checkPermission('entrada_executar'), async (req: Request, res: Response) => {
    try {
        const { sku, seriais, colab_id, autor_id } = req.body;
        if (!sku || !seriais || !Array.isArray(seriais) || seriais.length === 0) {
            throw new Error('SKU e Lista de Seriais são obrigatórios.');
        }
        await transactionAdapter.registrarEntradaLote(sku, seriais, colab_id, autor_id);
        res.status(201).json({ message: `${seriais.length} itens incluídos ao estoque com sucesso.` });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/venda:
 *   post:
 *     summary: Registra a venda manual de um serial em trânsito.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               serial:
 *                 type: string
 *                 example: 'SER-5555'
 *               numVenda:
 *                 type: string
 *                 example: 'VENDA-#0001'
 *               colab_id:
 *                 type: number
 *                 example: 1
 *               autor_id:
 *                 type: number
 *                 example: 2
 *             required:
 *               - serial
 *               - numVenda
 *               - colab_id
 *     responses:
 *       201:
 *         description: Excluido do estoque, repassado.
 */
router.post('/estoque/venda', checkPermission('vendas_lote'), async (req: Request, res: Response) => {
    try {
        const { serial, numVenda, colab_id, autor_id } = req.body;
        await transactionAdapter.registrarVenda(serial, numVenda, colab_id, autor_id);
        res.status(201).json({ message: "Venda auditada e serial excluído da interface." });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/alterar-local:
 *   post:
 *     summary: Altera o local físico de um item disponível no estoque ativo.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               serial:
 *                 type: string
 *               novoLocalId:
 *                 type: number
 *               colab_id:
 *                 type: number
 *               autor_id:
 *                 type: number
 *     responses:
 *       201:
 *         description: Localização atualizada.
 */
router.post('/estoque/alterar-local', checkPermission('entrada_executar'), async (req: Request, res: Response) => {
    try {
        const { serial, novoLocalId, colab_id, autor_id } = req.body;
        if (!serial) throw new Error("Serial não informado.");
        
        await transactionAdapter.registrarAlteracaoLocal(serial, novoLocalId, colab_id, autor_id);
        
        // Buscar info do material para feedback visual no frontend
        const info = db.prepare(`
            SELECT m.descricao 
            FROM tb_estoque_ativo ea 
            JOIN tb_materiais m ON ea.sku_codigo = m.sku_codigo 
            WHERE ea.serial = ?
        `).get(serial) as { descricao: string };

        res.status(201).json({ 
            message: "Localização atualizada!",
            material: info?.descricao || "Material identificado"
        });
    } catch(err: any) { 
        res.status(400).json({erro: err.message});
    }
});


const SolicitacoesRepo = new SQLiteBaseAdapter<ISolicitacaoRetirada>('tb_solicitacoes_retirada');

/**
 * @swagger
 * /api/registros/solicitacoes:
 *   get:
 *     summary: Lista todas as Solicitações abertas (Relatório de Retiradas para Trânsito)
 *     tags: [📜 3. Relatórios e Histórico]
 *     responses:
 *       200:
 *         description: Retorna array de solicitações efetuadas
 */
router.get('/solicitacoes', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try { res.json(await SolicitacoesRepo.findAll()); }
    catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/solicitacoes/abertas:
 *   get:
 *     summary: Lista todas as solicitações ainda Em Trânsito (não resolvidas), enriquecida com dados de colaborador e material.
 *     tags: [📜 3. Relatórios e Histórico]
 *     responses:
 *       200:
 *         description: Array de itens em trânsito aguardando resolução.
 */
router.get('/solicitacoes/abertas', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT
                sr.id,
                sr.data_hora_retirada,
                sr.serial_item,
                ea.sku_codigo,
                m.descricao AS material_descricao,
                c.nome      AS colaborador_nome,
                c.id        AS colaborador_id,
                a.nome      AS autor_nome
            FROM tb_solicitacoes_retirada sr
            JOIN tb_estoque_ativo ea ON ea.serial = sr.serial_item AND ea.status_id = 2
            LEFT JOIN tb_materiais m ON m.sku_codigo = ea.sku_codigo
            LEFT JOIN tb_colaboradores c ON c.id = sr.colaborador_retirou_id
            LEFT JOIN tb_colaboradores a ON a.id = sr.autor_operacao_id
            WHERE sr.id = (SELECT MAX(id) FROM tb_solicitacoes_retirada WHERE serial_item = sr.serial_item)
            ORDER BY sr.data_hora_retirada ASC
        `).all();
        res.json(rows);
    } catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 *   post:
 *     summary: Muda status de um Serial Disponível para "Em Trânsito" e Audita na tb_solicitacoes_retirada.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               serial:
 *                 type: string
 *                 example: 'SER-5555'
 *               colab_id:
 *                 type: number
 *                 example: 1
 *             required:
 *               - serial
 *               - colab_id
 *     responses:
 *       201:
 *         description: Item alterado para Em Trânsito e Lançado no histórico.
 */
router.post('/estoque/retirada', checkPermission('saida_executar'), async (req: Request, res: Response) => {
    try {
        const { serial, colab_id } = req.body;
        await transactionAdapter.registrarRetirada(serial, colab_id);
        res.status(201).json({ message: "Retirada concluída. Item bloqueado em trânsito." });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/retirada-lote:
 *   post:
 *     summary: Registro de retirada em lote para trânsito.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               seriais:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ['SER-001', 'SER-002']
 *               colab_id:
 *                 type: number
 *                 example: 1
 *               autor_id:
 *                 type: number
 *                 example: 2
 *             required:
 *               - seriais
 *               - colab_id
 *     responses:
 *       201:
 *         description: Todos os itens movidos para Em Trânsito.
 */
router.post('/estoque/retirada-lote', checkPermission('saida_executar'), async (req: Request, res: Response) => {
    try {
        const { seriais, colab_id, autor_id } = req.body;
        if (!Array.isArray(seriais) || seriais.length === 0) throw new Error('O campo "seriais" deve ser um array não vazio.');
        
        await transactionAdapter.registrarRetiradaLote(seriais, colab_id, autor_id);
        res.status(201).json({ message: `Solicitação registrada. ${seriais.length} item(s) agora estão em trânsito.` });
    } catch(err: any) { res.status(400).json({ erro: err.message }) }
});

const HistoricoDevolucoesRepo = new SQLiteBaseAdapter<IHistoricoDevolucao>('tb_historico_devolucoes');
const HistoricoTransferenciasRepo = new SQLiteBaseAdapter<IHistoricoTransferencia>('tb_historico_transferencias');

/**
 * @swagger
 * /api/registros/estoque/transferencia-lote:
 *   post:
 *     summary: Transfere múltiplos itens definitivamente.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               seriais:
 *                 type: array
 *                 items:
 *                   type: string
 *               hub_destino:
 *                 type: string
 *                 example: 'Loja Centro - SP'
 *               colab_id:
 *                 type: number
 *                 example: 1
 *               autor_id:
 *                 type: number
 *                 example: 2
 *             required:
 *               - seriais
 *               - hub_destino
 *               - colab_id
 *     responses:
 *       201:
 *         description: Itens removidos do estoque ativo e registrados no histórico de transferências.
 */
router.post('/estoque/transferencia-lote', checkPermission('saida_executar'), async (req: Request, res: Response) => {
    try {
        const { seriais, hub_destino, colab_id, autor_id } = req.body;
        if (!Array.isArray(seriais) || seriais.length === 0) throw new Error('O campo "seriais" deve ser um array não vazio.');
        if (!hub_destino?.trim()) throw new Error('O campo "hub_destino" é obrigatório.');

        await transactionAdapter.registrarTransferenciaLote(seriais, hub_destino.trim(), colab_id, autor_id);
        res.status(201).json({ message: `Transferência registrada para "${hub_destino}". ${seriais.length} item(s) removidos.` });
    } catch(err: any) { res.status(400).json({ erro: err.message }) }
});


/**
 * @swagger
 * /api/registros/historico-transferencias:
 *   get:
 *     summary: Lista todo o histórico de transferências entre lotes/empresas
 *     tags: [📜 3. Relatórios e Histórico]
 *     responses:
 *       200:
 *         description: Histórico lido da tabela 11.
 */
router.get('/historico-transferencias', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT ht.*, m.descricao as material_descricao, c.nome as colaborador_nome, a.nome as autor_nome
            FROM tb_historico_transferencias ht
            LEFT JOIN tb_materiais m ON m.sku_codigo = ht.sku_codigo
            LEFT JOIN tb_colaboradores c ON c.id = ht.colaborador_transferencia_id
            LEFT JOIN tb_colaboradores a ON a.id = ht.autor_operacao_id
            ORDER BY ht.data_hora_transferencia DESC
        `).all();
        res.json(rows);
    }
    catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/historico-devolucoes:
 *   get:
 *     summary: Lista todo o histórico de devoluções avulsas registradas (Somente Auditoria)
 *     tags: [📜 3. Relatórios e Histórico]
 *     responses:
 *       200:
 *         description: Histórico lido da tabela 10.
 */
router.get('/historico-devolucoes', checkPermission('estoque_busca'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT hd.*, c.nome as colaborador_nome, a.nome as autor_nome
            FROM tb_historico_devolucoes hd
            LEFT JOIN tb_colaboradores c ON c.id = hd.colaborador_devolucao_id
            LEFT JOIN tb_colaboradores a ON a.id = hd.autor_operacao_id
            ORDER BY hd.data_hora_devolucao DESC
        `).all();
        res.json(rows);
    }
    catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/devolucao:
 *   post:
 *     summary: Registra a devolução de um item em trânsito para o estoque disponível.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               serial:
 *                 type: string
 *                 example: 'SER-5555'
 *               numVenda:
 *                 type: string
 *                 example: 'DEV-#0001'
 *               colab_id:
 *                 type: number
 *                 example: 1
 *               autor_id:
 *                 type: number
 *                 example: 2
 *             required:
 *               - serial
 *               - colab_id
 *     responses:
 *       201:
 *         description: Regressão validada para estoque ativo.
 */
router.post('/estoque/devolucao', checkPermission('entrada_executar'), async (req: Request, res: Response) => {
    try {
        const { serial, numVenda, colab_id, autor_id } = req.body;
        await transactionAdapter.registrarDevolucao(serial, numVenda, colab_id, autor_id);
        res.status(201).json({ message: "Devolução efetuada e Item disponível novamente no estoque!" });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/transferencia:
 *   post:
 *     summary: Transfere um item definitivamente. Remove do Estoque Ativo e envia para Histórico Transferências.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               serial:
 *                 type: string
 *                 example: 'SER-5555'
 *               destino:
 *                 type: string
 *                 example: 'Galpão Filial SP'
 *               colab_id:
 *                 type: number
 *                 example: 1
 *             required:
 *               - serial
 *               - destino
 *               - colab_id
 *     responses:
 *       201:
 *         description: Excluido do estoque, repassado para log de transferência.
 */
router.post('/estoque/transferencia', checkPermission('saida_executar'), async (req: Request, res: Response) => {
    try {
        const { serial, destino, colab_id } = req.body;
        await transactionAdapter.registrarTransferencia(serial, destino, colab_id);
        res.status(201).json({ message: "Transferência oficializada. Item saiu da base local." });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/importar-carga:
 *   post:
 *     summary: Carga de Estoque Inicial Físico (CSV de Seriais)
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               colabId:
 *                 type: integer
 *                 description: ID do Operador processando a carga (Auditoria)
 *               fallbackTipoId:
 *                 type: integer
 *                 description: ID do Tipo de Produto base para plugar em itens desconhecidos
 *     responses:
 *       201:
 *         description: Relatório da carga exibindo transferidos RPAR e ignorados (RN-02).
 */
router.post('/estoque/importar-carga', checkPermission('entrada_executar'), upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) throw new Error("Nenhum arquivo CSV anexado na requisição.");
        
        const { colabId, fallbackTipoId } = req.body;
        if (!colabId || !fallbackTipoId) throw new Error("A carga exige identificação do Operador 'colabId' e o Tipo Genérico 'fallbackTipoId'.");

        const relatorio = await importacaoCSV.importarEstoqueFisicoCsv(req.file.buffer, colabId, fallbackTipoId);
        res.status(201).json({ message: "Processamento de Carga Físico processado e auditado.", relatorio });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/estoque/importar-locais:
 *   post:
 *     summary: Atualização de Locais (CSV)
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Relatório da injeção de locais no estoque ativo.
 */
router.post('/estoque/importar-locais', checkPermission('cadastros_sistema'), upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) throw new Error("Nenhum arquivo CSV anexado na requisição.");
        const relatorio = await importacaoCSV.importarAtualizacaoLocaisCsv(req.file.buffer);
        res.status(201).json({ message: "Configuração de locais executada com sucesso.", relatorio });
    } catch(err: any) { res.status(400).json({erro: err.message}) }
});
/**
 * @swagger
 * /api/registros/dashboard/insights:
 *   get:
 *     summary: Insights dinâmicos do Estoque (Dashboard).
 *     tags: [Físico / Movimentações]
 *     responses:
 *       200:
 *         description: Relatório rápido de KPIs de Alerta.
 */
router.get('/dashboard/insights', checkPermission('dashboard'), async (req: Request, res: Response) => {
    try {
        // db já importado estaticamente no topo do arquivo
        
        // Contagem: itens ativos sem local (exceto os fora do estoque ativo)
        const semLocal = db.prepare(
            'SELECT COUNT(*) as count FROM tb_estoque_ativo WHERE local_id IS NULL AND status_id = 1'
        ).get() as {count: number};
        
        // Contagem: itens Em Trânsito (status 2) cuja retirada foi registrada antes de hoje
        const retiradasVencidasQuery = db.prepare(`
            SELECT COUNT(ea.serial) as count 
            FROM tb_estoque_ativo ea 
            JOIN tb_solicitacoes_retirada sr ON ea.serial = sr.serial_item 
            WHERE ea.status_id = 2 
            AND date(sr.data_hora_retirada) < date('now', 'localtime')
        `).get() as {count: number};

        // Contagem: Reservas Pendentes (status 3)
        const reservasPendentes = db.prepare(
            'SELECT COUNT(*) as count FROM tb_estoque_ativo WHERE status_id = 3'
        ).get() as {count: number};

        // Contagem: Reservas Confirmadas (status 4)
        const reservasAtivas = db.prepare(
            'SELECT COUNT(*) as count FROM tb_estoque_ativo WHERE status_id = 4'
        ).get() as {count: number};

        // NOVA CONTAGEM: Fila de Regularização (Sobras/Divergências)
        const filaRegularizacao = db.prepare(
            'SELECT COUNT(*) as count FROM tb_fila_regularizacao'
        ).get() as {count: number};

        res.status(200).json({ 
            alertas: {
                semPrateleira: semLocal?.count || 0,
                solicitacoesAtrasadas: retiradasVencidasQuery?.count || 0,
                reservasPendentes: reservasPendentes?.count || 0,
                reservasAtivas: reservasAtivas?.count || 0,
                filaRegularizacao: filaRegularizacao?.count || 0
            }
        });
    } catch(err: any) { res.status(500).json({erro: err.message}) }
});

/**
 * @swagger
 * /api/registros/conferencia-base:
 *   post:
 *     summary: Compara CSV da administradora com o banco interno e retorna divergências.
 *     tags: [📜 3. Relatórios e Histórico]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               arquivo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Resultado da conferência
 */
router.post('/conferencia-base', checkPermission('CONFERENCIA_EXECUTAR'), upload.single('arquivo'), async (req: Request, res: Response) => {
    try {
        if (!req.file) throw new Error('Nenhum arquivo enviado.');

        // 1. PARSE DO CSV
        const conteudo = req.file.buffer.toString('utf-8');
        const linhas = conteudo.split(/\r?\n/).filter(l => l.trim() !== '');

        if (linhas.length < 2) throw new Error('CSV inválido ou vazio.');

        // Detectar separador (ponto-e-vírgula ou vírgula)
        const separador = linhas[0].includes(';') ? ';' : ',';

        // Localizar coluna "Nº de série"
        const cabecalho = linhas[0].split(separador).map(c => c.trim().replace(/^"|"$/g, ''));
        const idxSerial = cabecalho.findIndex(c =>
            c.toLowerCase().includes('série') ||
            c.toLowerCase().includes('serie') ||
            c.toLowerCase().includes('serial') ||
            c.toLowerCase().includes('nº de série')
        );
        if (idxSerial === -1) throw new Error(`Coluna de serial não encontrada. Colunas detectadas: ${cabecalho.join(', ')}`);

        // Extrair seriais do CSV (normalizados, sem espaços extras ou aspas)
        const serialsBase = new Set<string>();
        const linhasDados: { serial: string; material?: string; denominacao?: string }[] = [];

        const idxMaterial = cabecalho.findIndex(c => c.toLowerCase() === 'material');
        const idxDenom = cabecalho.findIndex(c => c.toLowerCase().includes('denomina'));

        for (let i = 1; i < linhas.length; i++) {
            const cols = linhas[i].split(separador).map(c => c.trim().replace(/^"|"$/g, ''));
            const serial = cols[idxSerial]?.trim();
            if (!serial) continue;
            serialsBase.add(serial);
            linhasDados.push({
                serial,
                material: idxMaterial >= 0 ? cols[idxMaterial] : undefined,
                denominacao: idxDenom >= 0 ? cols[idxDenom] : undefined,
            });
        }

        // 2. BUSCAR DADOS DO SISTEMA INTERNO
        interface EstoqueItem {
          id: number; serial: string; sku_codigo: string;
          material_descricao?: string; local_nome?: string;
          status_nome: string; status_id: number;
          tipo_id?: number;
        }
        const estoque = db.prepare(`
            SELECT ea.serial, ea.sku_codigo, m.descricao as descricao, s.nome_status, ea.status_id, m.tipo_id
            FROM tb_estoque_ativo ea
            LEFT JOIN tb_materiais m ON m.sku_codigo = ea.sku_codigo
            LEFT JOIN tb_status_itens s ON s.id = ea.status_id
        `).all() as EstoqueItem[];

        const vendas = db.prepare(`
            SELECT serial_item as serial, numero_venda, data_hora_venda, sku_codigo
            FROM tb_historico_vendas
        `).all() as { serial: string; numero_venda: string; data_hora_venda: string; sku_codigo: string }[];

        const transferencias = db.prepare(`
            SELECT serial_item as serial, hub_destino, data_hora_transferencia, sku_codigo
            FROM tb_historico_transferencias
        `).all() as { serial: string; hub_destino: string; data_hora_transferencia: string; sku_codigo: string }[];

        const estoqueMap = new Map(estoque.map(e => [e.serial, e]));
        const vendasMap = new Map(vendas.map(v => [v.serial, v]));
        const transferenciasMap = new Map(transferencias.map(t => [t.serial, t]));

        // 3. CLASSIFICAÇÃO
        const resultado = {
            ok:           [] as any[],
            emTransito:   [] as any[],
            vendidos:     [] as any[],
            transferidos: [] as any[],
            faltas:       [] as any[],  // Na base, não no sistema
            sobras:       [] as any[],  // No sistema, não na base
        };

        // Itens que estão no CSV da base
        for (const linha of linhasDados) {
            const { serial, material, denominacao } = linha;
            const info = { serial, material_base: material, denominacao_base: denominacao };

            if (estoqueMap.has(serial)) {
                const item = estoqueMap.get(serial)!;
                if (item.status_id === 1) resultado.ok.push({ ...info, ...item });
                else if (item.status_id === 2) resultado.emTransito.push({ ...info, ...item });
                else resultado.ok.push({ ...info, ...item }); // outros status
            } else if (vendasMap.has(serial)) {
                resultado.vendidos.push({ ...info, ...vendasMap.get(serial), resultado: 'Vendido' });
            } else if (transferenciasMap.has(serial)) {
                resultado.transferidos.push({ ...info, ...transferenciasMap.get(serial), resultado: 'Transferido' });
            } else {
                // Está na base mas não existe em lugar nenhum no sistema
                resultado.faltas.push({ ...info, resultado: 'Falta' });
            }
        }

        // Sobras: estão no estoque ativo mas não constam no CSV
        for (const item of estoque) {
            if (!serialsBase.has(item.serial)) {
                resultado.sobras.push({ ...item, resultado: 'Sobra' });
            }
        }

        // 4. LIMPEZA AUTOMÁTICA
        // Remove do histórico de vendas: serial fora do CSV + venda há mais de 7 dias
        const limpaStmt = db.prepare(`
            DELETE FROM tb_historico_vendas
            WHERE serial_item = ?
            AND datetime(data_hora_venda) < datetime('now', '-7 days')
        `);

        let registrosLimpos = 0;
        const limpados: string[] = [];

        for (const venda of vendas) {
            if (!serialsBase.has(venda.serial)) {
                const info = db.prepare(`
                    SELECT COUNT(*) as c FROM tb_historico_vendas
                    WHERE serial_item = ?
                    AND datetime(data_hora_venda) < datetime('now', '-7 days')
                `).get(venda.serial) as { c: number };
                if (info.c > 0) {
                    limpaStmt.run(venda.serial);
                    registrosLimpos++;
                    limpados.push(venda.serial);
                }
            }
        }

        // 5. RESPOSTA
        res.status(200).json({
            resumo: {
                totalBase: serialsBase.size,
                ok: resultado.ok.length,
                emTransito: resultado.emTransito.length,
                vendidos: resultado.vendidos.length,
                transferidos: resultado.transferidos.length,
                faltas: resultado.faltas.length,
                sobras: resultado.sobras.length,
                registrosLimpos,
            },
            resultados: resultado,
            limpeza: limpados,
        });

    } catch (err: any) {
        res.status(400).json({ erro: err.message });
    }
});

/**
 * @swagger
 * /api/registros/estoque/verificar-lote:
 *   post:
 *     summary: Verifica o estado atual de múltiplos seriais (Existe? Status? Local?)
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               seriais:
 *                 type: array
 *                 items: { type: string }
 *     responses:
 *       200:
 *         description: Lista de estados dos itens.
 */
router.post('/estoque/verificar-lote', async (req: Request, res: Response) => {
    try {
        const { seriais } = req.body;
        if (!Array.isArray(seriais)) throw new Error("O campo 'seriais' deve ser um array.");

        const placeholders = seriais.map(() => '?').join(',');
        const rows = db.prepare(`
            SELECT 
                ea.serial, 
                ea.sku_codigo, 
                ea.status_id, 
                s.nome_status as status_nome, 
                l.nome as local_nome,
                m.descricao as material_descricao
            FROM tb_estoque_ativo ea
            LEFT JOIN tb_status_itens s ON s.id = ea.status_id
            LEFT JOIN tb_locais_armazenamento l ON l.id = ea.local_id
            LEFT JOIN tb_materiais m ON m.sku_codigo = ea.sku_codigo
            WHERE ea.serial IN (${placeholders})
        `).all(...seriais) as any[];

        const encontradosMap = new Map(rows.map(r => [r.serial, r]));
        const resultados = seriais.map(s => {
            const info = encontradosMap.get(s);
            if (!info) return { serial: s, existe: false };
            return { ...info, existe: true };
        });

        res.json(resultados);
    } catch (err: any) {
        res.status(400).json({ erro: err.message });
    }
});

/**
 * @swagger
 * /api/registros/estoque/alterar-local-lote:
 *   post:
 *     summary: Altera o local físico de múltiplos seriais simultaneamente.
 *     tags: [📦 2. Operações de Estoque]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               seriais:
 *                 type: array
 *                 items: { type: string }
 *               novoLocalId:
 *                 type: number
 *               colab_id:
 *                 type: number
 *               autor_id:
 *                 type: number
 *     responses:
 *       201:
 *         description: Lote processado.
 */
router.post('/estoque/alterar-local-lote', checkPermission('ENTRADA_EXECUTAR'), async (req: Request, res: Response) => {
    try {
        const { seriais, novoLocalId, colab_id, autor_id } = req.body;
        if (!Array.isArray(seriais) || seriais.length === 0) throw new Error("Lista de seriais inválida.");
        
        let alterados = 0;
        db.transaction(() => {
            for (const serial of seriais) {
                const info = db.prepare('SELECT status_id FROM tb_estoque_ativo WHERE serial = ?').get(serial) as any;
                if (info && info.status_id === 1) {
                    db.prepare('UPDATE tb_estoque_ativo SET local_id = ? WHERE serial = ?').run(novoLocalId, serial);
                    
                    // Auditoria individual
                    db.prepare(`
                        INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
                        VALUES (?, ?, ?, ?)
                    `).run(serial, 'Reorganização em Lote', colab_id, autor_id || colab_id);
                    alterados++;
                }
            }
        })();

        res.status(201).json({ message: `${alterados} itens movidos para o novo local.`, total: seriais.length });
    } catch (err: any) {
        res.status(400).json({ erro: err.message });
    }
});

/** ─── 🛡️ SEÇÃO DE RESERVAS (UNIFICADO) ─── */

/** Teste de Conectividade */
router.get('/ping-reservas', (req, res) => res.json({ status: 'pong-unificado', timestamp: new Date().toISOString() }));

/** Listar Pendentes para Gerente (Fila de Trabalho) */
router.get('/pendentes', checkPermission('RESERVA_APROVAR'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT r.*, col.nome as solicitante_nome, m.descricao, ea.sku_codigo
            FROM tb_reservas r
            JOIN tb_colaboradores col ON col.id = r.solicitante_id
            JOIN tb_estoque_ativo ea ON ea.serial = r.serial_item
            JOIN tb_materiais m ON m.sku_codigo = ea.sku_codigo
            WHERE r.status IN ('pendente', 'confirmada')
            ORDER BY r.data_solicitacao ASC
        `).all();
        res.json(rows);
    } catch (err: any) { res.status(500).json({ erro: err.message }); }
});

/** Listar Histórico Completo (Gerente) */
router.get('/todas', checkPermission('RESERVA_APROVAR'), async (req: Request, res: Response) => {
    try {
        const rows = db.prepare(`
            SELECT r.*, col.nome as solicitante_nome, m.descricao, ea.sku_codigo
            FROM tb_reservas r
            JOIN tb_colaboradores col ON col.id = r.solicitante_id
            JOIN tb_estoque_ativo ea ON ea.serial = r.serial_item
            JOIN tb_materiais m ON m.sku_codigo = ea.sku_codigo
            ORDER BY r.data_solicitacao DESC
            LIMIT 100
        `).all();
        res.json(rows);
    } catch (err: any) { res.status(500).json({ erro: err.message }); }
});

/** Solicitar Reserva (Consultor) */
router.post('/solicitar', checkPermission('RESERVA_SOLICITAR'), async (req: Request, res: Response) => {
    try {
        const { serial, solicitante_id } = req.body;
        if (!serial || !solicitante_id) throw new Error('Serial e ID do solicitante são obrigatórios.');
        await transactionAdapter.registrarSolicitacaoReserva(serial, solicitante_id);
        res.status(201).json({ message: 'Reserva solicitada com sucesso.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

/** Confirmar Reserva (Gerente) */
router.post('/confirmar', checkPermission('RESERVA_APROVAR'), async (req: Request, res: Response) => {
    try {
        const { reserva_id, autorizador_id } = req.body;
        await transactionAdapter.confirmarReserva(reserva_id, autorizador_id);
        res.json({ message: 'Reserva confirmada.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

/** Cancelar Reserva (Consultor ou Gerente) */
router.post('/cancelar', async (req: Request, res: Response) => {
    try {
        const { reserva_id, autorId } = req.body;
        await transactionAdapter.cancelarReserva(reserva_id, autorId);
        res.json({ message: 'Reserva cancelada.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

/** Listar Minhas Reservas (Para Consultor) */
router.get('/minhas/:userId', checkPermission('RESERVA_SOLICITAR'), async (req: Request, res: Response) => {
    try {
        await transactionAdapter.verificarExpiracaoReservas();
        const rows = db.prepare(`
            SELECT r.*, m.descricao, ea.sku_codigo
            FROM tb_reservas r
            JOIN tb_estoque_ativo ea ON ea.serial = r.serial_item
            JOIN tb_materiais m ON m.sku_codigo = ea.sku_codigo
            WHERE r.solicitante_id = ? AND r.status IN ('pendente', 'confirmada')
            ORDER BY r.data_solicitacao DESC
        `).all(req.params.userId);
        res.json(rows);
    } catch (err: any) { res.status(500).json({ erro: err.message }); }
});

export default router;
