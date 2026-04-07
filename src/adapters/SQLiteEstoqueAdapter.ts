import db from '../database/db';
import { IEstoqueRepository } from '../domain/repositories/IEstoqueRepository';
import { IdType, IEstoqueAtivo } from '../domain/entities';

export class SQLiteEstoqueAdapter implements IEstoqueRepository {
    
    /** Registra entrada do Serial gerando trilhas de Log pela trigger */
    async registrarEntrada(serial: string, sku: string, localId: IdType, colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)`).run(serial, sku, localId);
                    db.prepare(`INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id) VALUES (?, ?)`).run(serial, colabId);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    /** Passa item ativo do estoque para Em Trânsito logando Solicitação */
    async registrarRetirada(serial: string, colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 2 WHERE serial = ? AND status_id = 1`).run(serial);
                    if (update.changes === 0) throw new Error(`Item não disponível para retirada.`);
                    db.prepare(`INSERT INTO tb_solicitacoes_retirada (serial_item, colaborador_retirou_id, autor_operacao_id) VALUES (?, ?, ?)`).run(serial, colabId, autorId || null);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    /** Exclui fisicamente do estoque. Trigger escutará tb_historico_vendas p/ trilha RN-27 */
    async registrarVenda(serial: string, numVenda: string, colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    const item = db.prepare(`SELECT sku_codigo FROM tb_estoque_ativo WHERE serial = ?`).get(serial) as IEstoqueAtivo;
                    if (!item) throw new Error(`Item não encontrado no estoque nativo.`);

                    db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
                    db.prepare(`INSERT INTO tb_historico_vendas (numero_venda, serial_item, sku_codigo, colaborador_venda_id, autor_operacao_id) VALUES (?, ?, ?, ?, ?)`).run(numVenda, serial, item.sku_codigo, colabId, autorId || null);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }
    
    /** Retorna um item que estava em trânsito de volta para Disponível no local original e gera log histórico */
    async registrarDevolucao(serial: string, numVenda: string, colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 1 WHERE serial = ? AND status_id = 2`).run(serial);
                    if (update.changes === 0) throw new Error(`A devolução foi rejeitada. O item não está "Em Trânsito" (Regra RN-10).`);
                    db.prepare(`INSERT INTO tb_historico_devolucoes (numero_venda_vinculada, serial_item, colaborador_devolucao_id, autor_operacao_id) VALUES (?, ?, ?, ?)`).run(numVenda, serial, colabId, autorId || null);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    /** Remove item disponível definitivamente do estoque ativo para enviá-lo a outra filial (Gera log histórico) */
    async registrarTransferencia(serial: string, destino: string, colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    const item = db.prepare(`SELECT sku_codigo FROM tb_estoque_ativo WHERE serial = ? AND status_id = 1`).get(serial) as IEstoqueAtivo;
                    if (!item) throw new Error(`Somente itens "Disponíveis" podem ser transferidos (Regra RN-08).`);

                    db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);
                    db.prepare(`INSERT INTO tb_historico_transferencias (serial_item, sku_codigo, hub_destino, colaborador_transferencia_id, autor_operacao_id) VALUES (?, ?, ?, ?, ?)`).run(serial, item.sku_codigo, destino, colabId, autorId || null);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    /** Registra entrada de múltiplos Seriais em um único SKU gerando trilhas de Log pela trigger */
    async registrarEntradaLote(sku: string, seriais: string[], colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    for (const serial of seriais) {
                        const exists = db.prepare(`SELECT 1 FROM tb_estoque_ativo WHERE serial = ?`).get(serial);
                        if (exists) throw new Error(`Serial "${serial}" já está cadastrado no sistema (RN-02).`);

                        db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, NULL, 1)`).run(serial, sku);
                        db.prepare(`INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id, autor_operacao_id) VALUES (?, ?, ?)`).run(serial, colabId, autorId || null);
                    }
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    // --- NOVOS MÉTODOS DE RESERVA ---

    async registrarSolicitacaoReserva(serial: string, solicitanteId: IdType): Promise<void> {
        db.transaction(() => {
            const update = db.prepare(`UPDATE tb_estoque_ativo SET status_id = 3 WHERE serial = ? AND status_id = 1`).run(serial);
            if (update.changes === 0) throw new Error(`Item não disponível para reserva.`);
            
            db.prepare(`INSERT INTO tb_reservas (serial_item, solicitante_id, status) VALUES (?, ?, 'pendente')`).run(serial, solicitanteId);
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
            
            db.prepare(`INSERT INTO tb_notificacoes (usuario_id, mensagem) VALUES (?, ?)`)
                .run(reserva.solicitante_id, `Sua reserva do item ${reserva.serial_item} foi CONFIRMADA.`);
        })();
    }

    async cancelarReserva(reservaId: IdType, autorId: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    const reserva = db.prepare(`SELECT serial_item, solicitante_id, status FROM tb_reservas WHERE id = ?`).get(reservaId) as any;
                    if (!reserva || reserva.status === 'cancelada' || reserva.status === 'expirada') throw new Error(`Reserva não pode ser cancelada.`);

                    db.prepare(`UPDATE tb_reservas SET status = 'cancelada' WHERE id = ?`).run(reservaId);
                    db.prepare(`UPDATE tb_estoque_ativo SET status_id = 1 WHERE serial = ?`).run(reserva.serial_item);
                    
                    if (autorId !== reserva.solicitante_id) {
                        db.prepare(`INSERT INTO tb_notificacoes (usuario_id, mensagem) VALUES (?, ?)`)
                            .run(reserva.solicitante_id, `Sua reserva do item ${reserva.serial_item} foi CANCELADA pelo gerente.`);
                    }
                })();
                resolve();
            } catch (error) { reject(error); }
        });
    }

    async verificarExpiracaoReservas(): Promise<number> {
        return new Promise((resolve, reject) => {
            try {
                let cont = 0;
                db.transaction(() => {
                    const agora = new Date().toISOString();
                    const duasHorasDepois = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

                    // 1. Notificar 2h antes (apenas se ainda não notificado - simplificado aqui)
                    // Para simplificar, vamos apenas expirar os que passaram do tempo
                    const expiradas = db.prepare(`SELECT id, serial_item, solicitante_id FROM tb_reservas WHERE status = 'confirmada' AND data_expiracao < ?`).all(agora) as any[];
                    
                    for (const r of expiradas) {
                        db.prepare(`UPDATE tb_reservas SET status = 'expirada' WHERE id = ?`).run(r.id);
                        db.prepare(`UPDATE tb_estoque_ativo SET status_id = 1 WHERE serial = ?`).run(r.serial_item);
                        db.prepare(`INSERT INTO tb_notificacoes (usuario_id, mensagem) VALUES (?, ?)`)
                            .run(r.solicitante_id, `Sua reserva do item ${r.serial_item} EXPIROU e o item voltou ao estoque.`);
                        cont++;
                    }
                })();
                resolve(cont);
            } catch (error) { reject(error); }
        });
    }

    async registrarAlteracaoLocal(serial: string, novoLocalId: IdType | null, colabId: IdType, autorId?: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    const item = db.prepare(`SELECT status_id FROM tb_estoque_ativo WHERE serial = ?`).get(serial) as { status_id: number } | undefined;
                    
                    if (!item) throw new Error(`Item com serial "${serial}" não encontrado.`);
                    if (item.status_id !== 1) {
                        throw new Error(`Apenas itens "Disponíveis" podem ter o local alterado (RN-07/08).`);
                    }

                    db.prepare(`UPDATE tb_estoque_ativo SET local_id = ? WHERE serial = ?`).run(novoLocalId, serial);
                    
                    // Registro manual na auditoria (já que não há trigger p/ update de local)
                    db.prepare(`
                        INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id, autor_operacao_id)
                        VALUES (?, ?, ?, ?)
                    `).run(serial, 'Reorganização (Alteração de Local)', colabId, autorId || colabId);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    async reverterMovimentacao(serial: string, tipo: 'venda' | 'transferencia', idHistorico: IdType, colabId: IdType): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                db.transaction(() => {
                    let sku: string;
                    if (tipo === 'venda') {
                        const venda = db.prepare(`SELECT sku_codigo FROM tb_historico_vendas WHERE id = ? AND serial_item = ?`).get(idHistorico, serial) as any;
                        if (!venda) throw new Error("Venda não encontrada para reversão.");
                        sku = venda.sku_codigo;
                        db.prepare(`DELETE FROM tb_historico_vendas WHERE id = ?`).run(idHistorico);
                    } else {
                        const trans = db.prepare(`SELECT sku_codigo FROM tb_historico_transferencias WHERE id = ? AND serial_item = ?`).get(idHistorico, serial) as any;
                        if (!trans) throw new Error("Transferência não encontrada para reversão.");
                        sku = trans.sku_codigo;
                        db.prepare(`DELETE FROM tb_historico_transferencias WHERE id = ?`).run(idHistorico);
                    }

                    // Limpa qualquer resquício órfão no estoque ativo antes de inserir
                    db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serial);

                    // Reinsere no estoque ativo como Disponível (status 1)
                    db.prepare(`INSERT INTO tb_estoque_ativo (serial, sku_codigo, status_id) VALUES (?, ?, 1)`).run(serial, sku);

                    // Audita a reversão
                    db.prepare(`
                        INSERT INTO tb_auditoria_movimentacoes (serial_item, tipo_movimento, colaborador_id)
                        VALUES (?, ?, ?)
                    `).run(serial, `Reversão de ${tipo === 'venda' ? 'Venda' : 'Transferência'} (Retorno ao Estoque)`, colabId);
                })();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }
}
