import db from '../../database/db';
import { parse } from 'csv-parse';
import { Readable } from 'stream';
import { buscarItemResiliente, normalizeSerial } from '../../utils/normalization';

export interface VendaProcessada {
    serial: string;
    material: string;
    vendedor: string;
    status: 'SUCESSO' | 'AVISO' | 'ERRO' | 'SOBRA';
    mensagem: string;
    tipo?: 'APARELHO' | 'ACESSORIO' | 'SIMCARD';
}

export class FechamentoVendasService {

    /**
     * Processa um relatório de vendas (Aparelhos, Acessórios ou Chips)
     */
    async processarRelatorioVenda(
        bufferCSV: Buffer, 
        tipoRelatorio: 'APARELHO' | 'ACESSORIO' | 'SIMCARD',
        autorId: number | string
    ): Promise<VendaProcessada[]> {
        return new Promise((resolve, reject) => {
            const results: any[] = [];
            const processed: VendaProcessada[] = [];

            const parser = parse({
                delimiter: [',', ';'],
                columns: true,
                skip_empty_lines: true,
                trim: true,
                bom: true
            });

            const stream = Readable.from(bufferCSV);

            stream.pipe(parser)
                .on('data', (data) => results.push(data))
                .on('error', (err) => reject(new Error(`Erro leitura CSV: ${err.message}`)))
                .on('end', async () => {
                    try {
                        for (const row of results) {
                            // 1. Normalizar chaves das colunas
                            const obj: any = {};
                            for (let key in row) {
                                const mapKey = key.toUpperCase().trim()
                                    .replace('Ç', 'C').replace('Ã', 'A').replace('Ó', 'O')
                                    .replace('É', 'E').replace('º', '').replace('Ú', 'U');
                                obj[mapKey] = row[key];
                            }

                            // 2. Identificar Coluna Alvo conforme o Tipo de Relatório (Com Limpeza de Espaços)
                            let identificadorRaw = '';
                            if (tipoRelatorio === 'APARELHO') identificadorRaw = obj['IMEI'];
                            else if (tipoRelatorio === 'ACESSORIO') identificadorRaw = obj['NUMERO DE SERIE'] || obj['SERIAL'] || obj['NUMERO SERIE'];
                            else if (tipoRelatorio === 'SIMCARD') identificadorRaw = obj['ICCID'];

                            const identificadorNormalizado = (identificadorRaw || '').toString().replace(/\s+/g, '').trim();
                            const identificador = normalizeSerial(identificadorNormalizado);

                            const vendedorNome = obj['NOME VENDEDOR'] || obj['VENDEDOR'];
                            const numeroVendaOficial = obj['ID DA VENDA'] || obj['NUMERO DA VENDA'] || 'EXTERNO-LOTE';

                            if (!identificador) continue;

                            // 3. Executar Busca Resiliente (Trata ICCID 89...)
                            const item = await buscarItemResiliente(identificador);
                            
                            if (!item) {
                                // INVESTIGAÇÃO PROFUNDA: Se não está no estoque, já foi vendido ou nunca entrou?
                                const jaVendido = db.prepare(`SELECT id, data_hora_venda FROM tb_historico_vendas WHERE serial_item = ?`).get(identificador) as any;
                                const jaTransferido = db.prepare(`SELECT id, data_hora_transferencia FROM tb_historico_transferencias WHERE serial_item = ?`).get(identificador) as any;

                                if (jaVendido || jaTransferido) {
                                    processed.push({
                                        serial: identificador,
                                        material: 'HISTÓRICO',
                                        vendedor: vendedorNome || 'DETECTADO',
                                        status: 'AVISO',
                                        mensagem: `Item já consultado como ${jaVendido ? 'VENDIDO' : 'TRANSFERIDO'} no histórico em ${jaVendido ? jaVendido.data_hora_venda : jaTransferido.data_hora_transferencia}.`,
                                        tipo: tipoRelatorio
                                    });
                                } else {
                                    // SOBRA: Nunca passou pelo sistema -> SALVAR NA FILA DE REGULARIZAÇÃO
                                    db.prepare(`
                                        INSERT OR IGNORE INTO tb_fila_regularizacao (serial, origem_fluxo, detalhe_vendedor, tipo_item)
                                        VALUES (?, ?, ?, ?)
                                    `).run(identificador, 'FECHAMENTO', vendedorNome || 'N/A', tipoRelatorio);

                                    processed.push({
                                        serial: identificador,
                                        material: 'NÃO CADASTRADO',
                                        vendedor: vendedorNome || 'N/A',
                                        status: 'SOBRA', 
                                        mensagem: 'Serial não encontrado no sistema. Necessário regularizar entrada.',
                                        tipo: tipoRelatorio
                                    });
                                }
                                continue;
                            }

                            // 4. Mapear Vendedor (Busca por nome completo insensível a caixa)
                            let colabIdFinal = autorId;
                            let vendedorDetectado = 'OPERADOR';

                            if (vendedorNome) {
                                const colab = db.prepare('SELECT id, nome FROM tb_colaboradores WHERE UPPER(nome) = ?').get(vendedorNome.toUpperCase().trim()) as any;
                                if (colab) {
                                    colabIdFinal = colab.id;
                                    vendedorDetectado = colab.nome;
                                } else {
                                    vendedorDetectado = `${vendedorNome} (NÃO CADASTRADO)`;
                                }
                            }

                            // 5. Lógica de Baixa em Transação (All-or-Nothing por item)
                            try {
                                db.transaction(() => {
                                    const serialFiel = item.serial; // O serial como está no banco
                                    const localNome = item.local_nome || 'SEM LOCAL';

                                    // Checar se existe solicitação de trânsito aberta
                                    // Status 2 = Em Trânsito
                                    let aviso = '';
                                    if (item.status_id === 1) {
                                        // Venda Direta do Estoque
                                        if (localNome !== 'EXPOSICAO') {
                                            aviso = `ALERTA: Venda direta do local ${localNome}. Deveria estar em EXPOSIÇÃO ou TRÂNSITO.`;
                                        }
                                    }

                                    // Registrar a Venda no Histórico
                                    db.prepare(`DELETE FROM tb_estoque_ativo WHERE serial = ?`).run(serialFiel);
                                    
                                    db.prepare(`
                                        INSERT INTO tb_historico_vendas (numero_venda, serial_item, sku_codigo, colaborador_venda_id, autor_operacao_id)
                                        VALUES (?, ?, ?, ?, ?)
                                    `).run(numeroVendaOficial, serialFiel, item.sku_codigo, colabIdFinal, autorId);

                                    // Limpar solicitações pendentes se houver
                                    db.prepare(`DELETE FROM tb_solicitacoes_retirada WHERE serial_item = ?`).run(serialFiel);

                                    processed.push({
                                        serial: serialFiel,
                                        material: item.material_descricao,
                                        vendedor: vendedorDetectado,
                                        status: aviso ? 'AVISO' : 'SUCESSO',
                                        mensagem: aviso || 'Venda processada com sucesso.',
                                        tipo: tipoRelatorio
                                    });
                                })();
                            } catch (err: any) {
                                processed.push({
                                    serial: item.serial,
                                    material: item.material_descricao,
                                    vendedor: vendedorDetectado,
                                    status: 'ERRO',
                                    mensagem: err.message,
                                    tipo: tipoRelatorio
                                });
                            }
                        }
                        resolve(processed);
                    } catch (err: any) {
                        reject(err);
                    }
                });
        });
    }
}
