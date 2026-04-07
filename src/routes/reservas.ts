import { Router, Request, Response } from 'express';
import db from '../database/db';
import { SQLiteEstoqueAdapter } from '../adapters/SQLiteEstoqueAdapter';
import { checkPermission } from '../middleware/authMiddleware';

const router = Router();
const estoqueAdapter = new SQLiteEstoqueAdapter();

/**
 * @swagger
 * tags:
 *   - name: 🛡️ 4. Reservas
 *     description: Gerenciamento de reservas de 24h e notificações.
 */

// ─── ROTAS DE GESTÃO (GERENTE) ───────────────────────────────────────────────

/** Teste de Conectividade */
router.get('/ping', (req, res) => res.json({ status: 'pong', timestamp: new Date().toISOString() }));

/** Listar Pendentes para Gerente (Fila de Trabalho) */
router.get('/pendentes', checkPermission('reservas_gestao'), async (req: Request, res: Response) => {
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
router.get('/todas', checkPermission('reservas_gestao'), async (req: Request, res: Response) => {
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

/** Confirmar Reserva (Gerente) */
router.post('/confirmar', checkPermission('reservas_gestao'), async (req: Request, res: Response) => {
    try {
        const { reserva_id, autorizador_id } = req.body;
        await estoqueAdapter.confirmarReserva(reserva_id, autorizador_id);
        res.json({ message: 'Reserva confirmada por 24 horas.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

/** Reserva Direta (Gerente para Consultor) */
router.post('/direta', checkPermission('reservas_gestao'), async (req: Request, res: Response) => {
    try {
        const { serial, solicitante_id, autorizador_id } = req.body;
        
        db.transaction(() => {
             const lastId = db.prepare(`INSERT INTO tb_reservas (serial_item, solicitante_id, status) VALUES (?, ?, 'pendente')`)
                .run(serial, solicitante_id).lastInsertRowid;
             
             const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 4 WHERE serial = ? AND status_id = 1`).run(serial);
             if (update.changes === 0) throw new Error('Item não disponível.');

             const dataConfirmacao = new Date().toISOString();
             const dataExpiracao = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
             db.prepare(`UPDATE tb_reservas SET autorizador_id = ?, data_confirmacao = ?, data_expiracao = ?, status = 'confirmada' WHERE id = ?`)
                .run(autorizador_id, dataConfirmacao, dataExpiracao, lastId);

             db.prepare(`INSERT INTO tb_notificacoes (usuario_id, mensagem) VALUES (?, ?)`)
                .run(solicitante_id, `O gerente criou uma reserva direta para você (Item: ${serial}).`);
        })();

        res.json({ message: 'Reserva direta criada com sucesso.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

// ─── ROTAS OPERACIONAIS (CONSULTOR/GERAL) ────────────────────────────────────

/** Solicitar Reserva (Consultor) */
router.post('/solicitar', checkPermission('reservas_minhas'), async (req: Request, res: Response) => {
    try {
        const { serial, solicitante_id } = req.body;
        if (!serial || !solicitante_id) throw new Error('Serial e ID do solicitante são obrigatórios.');
        
        await estoqueAdapter.registrarSolicitacaoReserva(serial, solicitante_id);
        res.status(201).json({ message: 'Reserva solicitada com sucesso. Aguardando aprovação do gerente.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

/** Listar Minhas Reservas (Ativas/Pendentes) */
router.get('/minhas/:userId', checkPermission('reservas_minhas'), async (req: Request, res: Response) => {
    try {
        await estoqueAdapter.verificarExpiracaoReservas();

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

/** Cancelar Reserva (Consultor ou Gerente) */
router.post('/cancelar', async (req: Request, res: Response) => {
    try {
        const { reserva_id, autorId } = req.body;
        await estoqueAdapter.cancelarReserva(reserva_id, autorId);
        res.json({ message: 'Reserva cancelada com sucesso.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

/** Excluir Definitivamente (Apenas Canceladas/Expiradas) */
router.delete('/:id', checkPermission('reservas_gestao'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const reserva = db.prepare('SELECT status FROM tb_reservas WHERE id = ?').get(id) as any;
        if (!reserva) throw new Error('Reserva não encontrada.');
        if (reserva.status !== 'cancelada' && reserva.status !== 'expirada') {
            throw new Error('Apenas reservas canceladas ou expiradas podem ser apagadas permanentemente.');
        }
        db.prepare('DELETE FROM tb_reservas WHERE id = ?').run(id);
        res.json({ message: 'Registro apagado do histórico.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }); }
});

// ─── NOTIFICAÇÕES ───────────────────────────────────────────────────────────

/** Listar Notificações do Usuário */
router.get('/notificacoes/:userId', async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;
        const rows = db.prepare(`SELECT * FROM tb_notificacoes WHERE usuario_id = ? ORDER BY data_criacao DESC LIMIT 15`).all(userId);
        res.json(rows);
    } catch (err: any) { res.status(500).json({ erro: err.message }); }
});

/** Marcar Notificação como Lida */
router.post('/notificacoes/:id/lida', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        db.prepare(`UPDATE tb_notificacoes SET lida = 1 WHERE id = ?`).run(id);
        res.json({ message: 'Notificação lida.' });
    } catch (err: any) { res.status(500).json({ erro: err.message }); }
});

export default router;
