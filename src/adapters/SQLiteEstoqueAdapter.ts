import db from '../database/db';
import { IEstoqueRepository } from '../domain/repositories/IEstoqueRepository';
import { IdType, IEstoqueAtivo } from '../domain/entities';

import { normalizeSerial } from '../utils/normalization';

export class SQLiteEstoqueAdapter implements IEstoqueRepository {
    
    /** 
     * Registra entrada do Serial gerando trilhas de Log pela trigger.
     * RN-02: Unicidade do Serial é validada antes da inserção.
     * EVOLUÇÃO: Se houver contexto na fila (Solicitação), faz a auto-retirada.
     */
    async registrarEntrada(serialRaw: string, sku: string, localId: IdType, colabId: IdType, autorId?: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        
        db.transaction(() => {
            const exists = db.prepare(`SELECT 1 FROM tb_estoque_ativo WHERE serial = ?`).get(serial);
            if (exists) throw new Error(`O serial "${serial}" já consta no estoque (RN-02).`);

            // 1. Efetiva a entrada como Disponível (Status 1)
            db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)`).run(serial, sku, localId);
            db.prepare(`INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id, autor_operacao_id) VALUES (?, ?, ?)`).run(serial, colabId, autorId || null);
            
            // 2. Verifica se o item tem "Memória de Fluxo" (venceu a divergência de uma solicitação)
            const itemFila = db.prepare(`SELECT contexto_id, contexto_tipo FROM tb_fila_regularizacao WHERE serial = ?`).get(serial) as any;
            
            if (itemFila?.contexto_id && itemFila.contexto_tipo === 'COLABORADOR') {
                console.log(`[AUTO-RESOLUÇÃO] Serial ${serial} detectado p/ Colaborador ${itemFila.contexto_id}. Automatizando retirada...`);
                
                // Muda para Em Trânsito (Status 2)
                db.prepare(`UPDATE tb_estoque_ativo SET status_id = 2 WHERE serial = ?`).run(serial);
                
                // Registra a solicitação de retirada
                db.prepare(`
                    INSERT INTO tb_solicitacoes_retirada (serial_item, colaborador_retirou_id, autor_operacao_id)
                    VALUES (?, ?, ?)
                `).run(serial, itemFila.contexto_id, autorId || null);
            }

            // 3. LIMPEZA AUTOMÁTICA DA FILA DE REGULARIZAÇÃO
            db.prepare(`DELETE FROM tb_fila_regularizacao WHERE serial = ?`).run(serial);
        })();
    }

    /** Passa item ativo do estoque para Em Trânsito logando Solicitação */
    async registrarRetirada(serialRaw: string, colabId: IdType, autorId?: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        db.transaction(() => {
            const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 2 WHERE serial = ? AND status_id = 1`).run(serial);
            if (update.changes === 0) throw new Error(`Item "${serial}" não disponível para retirada.`);
            db.prepare(`INSERT INTO tb_solicitacoes_retirada (serial_item, colaborador_retirou_id, autor_operacao_id) VALUES (?, ?, ?)`).run(serial, colabId, autorId || null);
        })();
    }

    /** RN-12: Registro de retirada em lote para trânsito em transação única */
    async registrarRetiradaLote(seriaisRaw: string[], colabId: IdType, autorId?: IdType): Promise<{ message: string; processados: string[]; total: number }> {
        const seriais = seriaisRaw.map(s => normalizeSerial(s));
        
        const transacao = db.transaction((seriais: string[], colabId: IdType, autorId?: IdType) => {
            const processados: string[] = [];
            for (const serial of seriais) {
                const item = db.prepare(`SELECT 1 FROM tb_estoque_ativo WHERE serial = ? AND status_id = 1`).get(serial);
                if (!item) continue;

                // Mover para tabela de trânsito (Solicitações de Retirada)
                db.prepare(`
                    INSERT INTO tb_solicitacoes_retirada (serial_item, colaborador_retirou_id, autor_operacao_id)
                    VALUES (?, ?, ?)
                `).run(serial, colabId, autorId || null);

                // Marcar como "Em Trânsito" (Status 2) no estoque ativo
                db.prepare(`UPDATE tb_estoque_ativo SET status_id = 2 WHERE serial = ?`).run(serial);
                
                // LIMPEZA DA FILA DE REGULARIZAÇÃO (Caso o item estivesse lá por erro)
                db.prepare(`DELETE FROM tb_fila_regularizacao WHERE serial = ?`).run(serial);
                
                processados.push(serial);
            }
            return { message: `${processados.length} itens registrados.`, processados, total: seriais.length };
        });

        return transacao(seriais, colabId, autorId);
    }

    /** Exclui fisicamente do estoque. Trigger escutará tb_historico_vendas p/ trilha RN-27 */
    async registrarVenda(serialRaw: string, numVenda: string, colabId: IdType, autorId?: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        db.transaction(() => {
            const item = db.prepare(`SELECT sku_codigo FROM tb_estoque_ativo WHERE serial = ?`).get(serial) as IEstoqueAtivo;
            if (!item) throw new Error(`Item não encontrado no estoque ativo.`);

            db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
            db.prepare(`INSERT INTO tb_historico_vendas (numero_venda, serial_item, sku_codigo, colaborador_venda_id, autor_operacao_id) VALUES (?, ?, ?, ?, ?)`).run(numVenda, serial, item.sku_codigo, colabId, autorId || null);
        })();
    }
    
    /** Retorna um item que estava em trânsito de volta para Disponível e gera log histórico (RN-10) */
    async registrarDevolucao(serialRaw: string, numVenda: string, colabId: IdType, autorId?: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        db.transaction(() => {
            const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 1 WHERE serial = ? AND status_id = 2`).run(serial);
            if (update.changes === 0) throw new Error(`A devolução foi rejeitada. O item não está "Em Trânsito" (Regra RN-10).`);
            db.prepare(`INSERT INTO tb_historico_devolucoes (numero_venda_vinculada, serial_item, colaborador_devolucao_id, autor_operacao_id) VALUES (?, ?, ?, ?)`).run(numVenda, serial, colabId, autorId || null);
        })();
    }

    /** Remove item disponível do estoque para enviá-lo a outra filial (RN-08) */
    async registrarTransferencia(serialRaw: string, destino: string, colabId: IdType, autorId?: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        db.transaction(() => {
            const item = db.prepare(`SELECT sku_codigo FROM tb_estoque_ativo WHERE serial = ? AND status_id = 1`).get(serial) as IEstoqueAtivo;
            if (!item) throw new Error(`Somente itens "Disponíveis" podem ser transferidos (Regra RN-08).`);

            db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
            db.prepare(`INSERT INTO tb_historico_transferencias (serial_item, sku_codigo, hub_destino, colaborador_transferencia_id, autor_operacao_id) VALUES (?, ?, ?, ?, ?)`).run(serial, item.sku_codigo, destino, colabId, autorId || null);
        })();
    }

    /** Registro de transferência em lote em transação única (RN-08) */
    async registrarTransferenciaLote(seriaisRaw: string[], destino: string, colabId: IdType, autorId?: IdType): Promise<void> {
        const seriais = seriaisRaw.map(s => normalizeSerial(s));
        db.transaction(() => {
            for (const serial of seriais) {
                const item = db.prepare(`SELECT sku_codigo FROM tb_estoque_ativo WHERE serial = ? AND status_id = 1`).get(serial) as IEstoqueAtivo;
                if (!item) throw new Error(`Serial "${serial}" não disponível para transferência.`);

                db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
                db.prepare(`INSERT INTO tb_historico_transferencias (serial_item, sku_codigo, hub_destino, colaborador_transferencia_id, autor_operacao_id) VALUES (?, ?, ?, ?, ?)`).run(serial, item.sku_codigo, destino, colabId, autorId || null);
            }
        })();
    }

    /** Registra entrada de múltiplos Seriais em um único SKU (RN-02) */
    async registrarEntradaLote(sku: string, seriaisRaw: string[], colabId: IdType, autorId?: IdType): Promise<void> {
        const seriais = seriaisRaw.map(s => normalizeSerial(s));
        db.transaction(() => {
            for (const serial of seriais) {
                const exists = db.prepare(`SELECT 1 FROM tb_estoque_ativo WHERE serial = ?`).get(serial);
                if (exists) throw new Error(`Serial "${serial}" já está cadastrado no sistema (RN-02).`);

                db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, NULL, 1)`).run(serial, sku);
                db.prepare(`INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id, autor_operacao_id) VALUES (?, ?, ?)`).run(serial, colabId, autorId || null);
                
                // LIMPEZA AUTOMÁTICA DA FILA DE REGULARIZAÇÃO
                db.prepare(`DELETE FROM tb_fila_regularizacao WHERE serial = ?`).run(serial);
            }
        })();
    }

    // --- GESTÃO DE RESERVAS ---

    async registrarSolicitacaoReserva(serialRaw: string, solicitanteId: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        db.transaction(() => {
            const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 3 WHERE serial = ? AND status_id = 1`).run(serial);
            if (update.changes === 0) throw new Error(`Item "${serial}" não disponível para reserva.`);
            
            db.prepare(`INSERT INTO tb_reservas (serial_item, solicitante_id, status) VALUES (?, ?, 'pendente')`).run(serial, solicitanteId);
        })();
    }

    /** Permite que o gerente reserve um item diretamente para um consultor */
    async registrarReservaDireta(serialRaw: string, solicitanteId: IdType, autorizadorId: IdType): Promise<void> {
        const serial = normalizeSerial(serialRaw);
        db.transaction(() => {
            // 1. Cria a reserva já como 'pendente' p/ facilitar o fluxo
            const lastId = db.prepare(`INSERT INTO tb_reservas (serial_item, solicitante_id, status) VALUES (?, ?, 'pendente')`)
                .run(serial, solicitanteId).lastInsertRowid;
            
            // 2. Muda item para Reservado (status 4) - Somente se estiver disponível (status 1)
            const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 4 WHERE serial = ? AND status_id = 1`).run(serial);
            if (update.changes === 0) throw new Error(`Item "${serial}" não disponível para reserva direta.`);

            // 3. Oficializa a reserva com datas
            const dataConfirmacao = new Date().toISOString();
            const dataExpiracao = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
            db.prepare(`UPDATE tb_reservas SET autorizador_id = ?, data_confirmacao = ?, data_expiracao = ?, status = 'confirmada' WHERE id = ?`)
                .run(autorizadorId, dataConfirmacao, dataExpiracao, lastId);
        })();
    }

    async confirmarReserva(reservaId: IdType, autorizadorId: IdType): Promise<void> {
        db.transaction(() => {
            const reserva = db.prepare(`SELECT serial_item, solicitante_id FROM tb_reservas WHERE id = ? AND status = 'pendente'`).get(reservaId) as any;
            if (!reserva) throw new Error(`Reserva não encontrada ou já processada.`);

            const dataConfirmacao = new Date().toISOString();
            const dataExpiracao = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

            db.prepare(`UPDATE tb_reservas SET autorizador_id = ?, data_confirmacao = ?, data_expiracao = ?, status = 'confirmada' WHERE id = ?`)
                .run(autorizadorId, dataConfirmacao, dataExpiracao, reservaId);
            
            db.prepare(`UPDATE tb_estoque_ativo SET status_id = 4 WHERE serial = ?`).run(reserva.serial_item);
        })();
    }

    async cancelarReserva(reservaId: IdType, autorId: IdType): Promise<void> {
        db.transaction(() => {
            const reserva = db.prepare(`SELECT serial_item, solicitante_id, status FROM tb_reservas WHERE id = ?`).get(reservaId) as any;
            if (!reserva || reserva.status === 'cancelada' || reserva.status === 'expirada') throw new Error(`Reserva não pode ser cancelada.`);

            db.prepare(`UPDATE tb_reservas SET status = 'cancelada' WHERE id = ?`).run(reservaId);
            db.prepare(`UPDATE tb_estoque_ativo SET status_id = 1 WHERE serial = ?`).run(reserva.serial_item);
        })();
    }

    async verificarExpiracaoReservas(): Promise<number> {
        let cont = 0;
        db.transaction(() => {
            const agora = new Date().toISOString();
            const expiradas = db.prepare(`SELECT id, serial_item, solicitante_id FROM tb_reservas WHERE status = 'confirmada' AND data_expiracao < ?`).all(agora) as any[];
            
            for (const r of expiradas) {
                db.prepare(`UPDATE tb_reservas SET status = 'expirada' WHERE id = ?`).run(r.id);
                db.prepare(`UPDATE tb_estoque_ativo SET status_id = 1 WHERE serial = ?`).run(r.serial_item);
                cont++;
            }
        })();
        return cont;
    }

    async registrarAlteracaoLocal(serial: string, novoLocalId: IdType | null, colabId: IdType, autorId?: IdType): Promise<void> {
        db.transaction(() => {
            const item = db.prepare(`SELECT status_id FROM tb_estoque_ativo WHERE serial = ?`).get(serial) as { status_id: number } | undefined;
            
            if (!item) throw new Error(`Item com serial "${serial}" não encontrado.`);
            if (item.status_id !== 1) {
                throw new Error(`Apenas itens "Disponíveis" podem ter o local alterado (RN-07/08).`);
            }

            db.prepare(`UPDATE tb_estoque_ativo SET local_id = ? WHERE serial = ?`).run(novoLocalId, serial);
            
            db.prepare(`
                INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
                VALUES (?, ?, ?, ?)
            `).run(serial, 'Reorganização (Alteração de Local)', colabId, autorId || colabId);
        })();
    }

    /** 
     * Reversão de Movimentação (Estorno)
     * Hardening: Exclui o registro original do histórico p/ permitir novo processamento correta.
     */
    async reverterMovimentacao(serial: string, tipo: 'venda' | 'transferencia', idHistorico: IdType, colabId: IdType): Promise<void> {
        db.transaction(() => {
            let sku: string;
            let responsavelOriginalId: number;

            // 1. Busca os dados originais e REMOVE do histórico p/ possibilitar re-venda limpa
            if (tipo === 'venda') {
                const venda = db.prepare(`SELECT sku_codigo, colaborador_venda_id FROM tb_historico_vendas WHERE id = ?`).get(idHistorico) as any;
                if (!venda) throw new Error("Venda não encontrada para estorno.");
                sku = venda.sku_codigo;
                responsavelOriginalId = venda.colaborador_venda_id;
                
                // Hardening: Apaga o registro da venda p/ limpar rastro de erro
                db.prepare(`DELETE FROM tb_historico_vendas WHERE id = ?`).run(idHistorico);
            } else {
                const trans = db.prepare(`SELECT sku_codigo, colaborador_transferencia_id FROM tb_historico_transferencias WHERE id = ?`).get(idHistorico) as any;
                if (!trans) throw new Error("Transferência não encontrada para estorno.");
                sku = trans.sku_codigo;
                responsavelOriginalId = trans.colaborador_transferencia_id;
                
                // Hardening: Apaga o registro da transferência
                db.prepare(`DELETE FROM tb_historico_transferencias WHERE id = ?`).run(idHistorico);
            }

            // 2. Imutabilidade Parcial: Gera log de estorno na Auditoria (Este registro é definitivo)
            db.prepare(`
                INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
                VALUES (?, ?, ?, ?)
            `).run(serial, `Estorno de ${tipo === 'venda' ? 'Venda' : 'Transferência'} (Retorno ao Estoque)`, responsavelOriginalId, colabId);

            // 3. Reinsere o item no estoque ativo como Disponível (Garantindo limpeza prévia)
            db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
            db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, status_id) VALUES (?, ?, 1)`).run(serial, sku);
        })();
    }
}