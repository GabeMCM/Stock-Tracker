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
        if (!serial || !solicitante_id || !autorizador_id) throw new Error('Dados incompletos para reserva direta.');

        await estoqueAdapter.registrarReservaDireta(serial, solicitante_id, autorizador_id);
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
router.post('/cancelar', checkPermission('reservas_minhas'), async (req: Request, res: Response) => {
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

export default router;
