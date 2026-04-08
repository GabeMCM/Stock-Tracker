import db from '../../database/db';
import { parse } from 'csv-parse';
import { Readable } from 'stream';

export class ImportacaoCSVService {
    
    /**
     * Processa o buffer do CSV e executa as checagens e inserts
     * sob transação para satisfazer a RN-21 (All-or-Nothing).
     */
    async importarMateriaisCsv(bufferCSV: Buffer): Promise<{ inseridos: number, ignorados: number, tiposNovos: number }> {
        return new Promise((resolve, reject) => {
            const results: any[] = [];
            
            // RN-19: Parser robusto para escapar aspas e quebras no CSV
            const parser = parse({
                delimiter: [',', ';'], // Autodetecta vírgula comum ou ponto e vírgula
                columns: true,
                skip_empty_lines: true,
                trim: true,
                bom: true // Strip invisible Excel BOM characters
            });

            // Conversão de Buffer bruto para Stream legível
            const stream = Readable.from(bufferCSV);

            stream.pipe(parser)
                .on('data', (data) => results.push(data))
                .on('error', (err) => reject(new Error(`Erro RN-19 (Formato de Arquivo Inválido): ${err.message}`)))
                .on('end', () => {
                    if (results.length === 0) return reject(new Error("Arquivo CSV está vazio ou ilegível. Verifique o delimitador (;)."));

                    let inseridos = 0;
                    let ignorados = 0;
                    let tiposNovos = 0;

                    try {
                        db.transaction(() => {
                            for (const row of results) {
                                // Normaliza chaves para evitar conflitos de acento/caps no título da planilha
                                const obj: any = {};
                                for (let key in row) {
                                    const mapKey = key.toUpperCase().trim().replace('Ç', 'C').replace('Ã', 'A');
                                    obj[mapKey] = row[key];
                                }
                                
                                const sku = obj['MATERIAL'] || obj['SKU'];
                                const descricao = obj['DESCRICAO'];
                                const nomeTipo = obj['TIPO DE PRODUTO'] || obj['TIPO'];

                                if (!sku && !descricao && !nomeTipo) continue;
                                if (!sku || !descricao || !nomeTipo) {
                                    ignorados++;
                                    continue;
                                }

                                // 1. Regra de Associação Dinâmica do Tipo
                                let tipo = db.prepare('SELECT id FROM tb_tipos_materiais WHERE nome = ?').get(nomeTipo) as any;
                                let tipoId;

                                if (!tipo) {
                                    const res = db.prepare('INSERT INTO tb_tipos_materiais (nome) VALUES (?)').run(nomeTipo);
                                    tipoId = res.lastInsertRowid;
                                    tiposNovos++;
                                } else {
                                    tipoId = tipo.id;
                                }

                                // 2. Regra RN-01 (SKU Estritamente Único e temporário para sistema legado)
                                const materialExistente = db.prepare('SELECT sku_codigo FROM tb_materiais WHERE sku_codigo = ?').get(sku);

                                if (materialExistente) {
                                    ignorados++;
                                } else {
                                    db.prepare('INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES (?, ?, ?)')
                                      .run(sku, descricao, tipoId);
                                    inseridos++;
                                }
                            }
                        })(); 
                        
                        resolve({ inseridos, ignorados, tiposNovos });
                    } catch (transactionError: any) {
                        reject(new Error(`Falha na Importação (RN-21 Rollback ativado). Motivo: ${transactionError.message}`));
                    }
                });
        });
    }

    /**
     * Processa CSV de Seriais Físicos Iniciais (Carga Base).
     * Mapeia Material, cadastra se for inédito, registra entrada e gerencia depósitos como RPAR.
     */
    async importarEstoqueFisicoCsv(bufferCSV: Buffer, colabId: number | string, fallbackTipoId: number | string): Promise<{ processados: number, ignorados: number, transferidosRpar: number, materiaisCriados: number }> {
        return new Promise((resolve, reject) => {
            const results: any[] = [];
            
            const parser = parse({
                delimiter: [',', ';'], 
                columns: true,
                skip_empty_lines: true,
                trim: true,
                bom: true // Ignora assinaturas utf-8 corrompidas do windows
            });

            const stream = Readable.from(bufferCSV);

            stream.pipe(parser)
                .on('data', (data) => results.push(data))
                .on('error', (err) => reject(new Error(`Erro de Leitura CSV: ${err.message}`)))
                .on('end', () => {
                    if (results.length === 0) return reject(new Error("Arquivo CSV está vazio ou ilegível."));

                    let processados = 0;
                    let ignorados = 0;
                    let transferidosRpar = 0;
                    let materiaisCriados = 0;

                    try {
                        db.transaction(() => {
                            for (const row of results) {
                                const obj: any = {};
                                for (let key in row) {
                                    // Normalizar as chaves sujas do arquivo excel
                                    const mapKey = key.toUpperCase().trim()
                                        .replace('Ç', 'C')
                                        .replace('Ã', 'A')
                                        .replace('Ó', 'O')
                                        .replace('É', 'E')
                                        .replace('º', '');
                                    obj[mapKey] = row[key];
                                }
                                
                                const sku = obj['MATERIAL'] || obj['SKU'];
                                const descricao = obj['DENOMINACAO'] || obj['DESCRICAO'];
                                const serial = obj['N DE SERIE'] || obj['SERIAL'];
                                const deposito = obj['DEPOSITO'] ? String(obj['DEPOSITO']).toUpperCase().trim() : '';

                                if (!sku && !serial) continue;
                                if (!sku || !serial) {
                                    ignorados++;
                                    continue;
                                }

                                // 1. Garantia RN-02 e RN-18: O Serial não pode existir no estoque ativo nem ter histórico de Venda/Transferência
                                const ativoExistente = db.prepare('SELECT 1 FROM tb_estoque_ativo WHERE serial = ?').get(serial);
                                const vendaExistente = db.prepare('SELECT 1 FROM tb_historico_vendas WHERE serial_item = ?').get(serial);
                                const transExistente = db.prepare('SELECT 1 FROM tb_historico_transferencias WHERE serial_item = ?').get(serial);
                                
                                if (ativoExistente || vendaExistente || transExistente) {
                                    ignorados++;
                                    continue; // RN-18: Importação não sobrescreve vendas já registradas
                                }

                                // 2. Garantia do Material (Se não tem, cria com o tipo genérico fallbackTipoId)
                                const materialExiste = db.prepare('SELECT sku_codigo FROM tb_materiais WHERE sku_codigo = ?').get(sku);
                                if (!materialExiste) {
                                    if(!descricao) throw new Error(`O Material ${sku} não existe no banco, e na planilha ele não veio com a coluna DENOMINAÇÃO preenchida para eu criar.`);
                                    db.prepare('INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES (?, ?, ?)')
                                      .run(sku, descricao, fallbackTipoId);
                                    materiaisCriados++;
                                }

                                const localId = null; // RN-06: Local é opcional e você pediu pra ignorar LVUT, EXPO e afins por agora.
                                
                                // 3. Registrar a ENTRADA
                                db.prepare('INSERT INTO tb_estoque_ativo (serial, sku_codigo, local_id, status_id) VALUES (?, ?, ?, 1)').run(serial, sku, localId);
                                db.prepare('INSERT INTO tb_historico_entradas (serial_item, colaborador_entrada_id) VALUES (?, ?)').run(serial, colabId);
                                processados++;

                                // 4. Regra RPAR (Imediatamente transferidos)
                                if (deposito === 'RPAR') {
                                    // Tira do estoque
                                    db.prepare('DELETE FROM tb_estoque_ativo WHERE serial = ?').run(serial);
                                    
                                    // Log de Transferencia cravando a RN-08 invisivelmente
                                    db.prepare('INSERT INTO tb_historico_transferencias (serial_item, sku_codigo, hub_destino, colaborador_transferencia_id) VALUES (?, ?, ?, ?)')
                                      .run(serial, sku, 'RPAR', colabId);
                                    
                                    transferidosRpar++;
                                }
                            }
                        })(); 
                        
                        resolve({ processados, ignorados, transferidosRpar, materiaisCriados });
                    } catch (transactionError: any) {
                        reject(new Error(`Falha na Carga de Estoque (RN-21 Rollback ativado). Motivo: ${transactionError.message}`));
                    }
                });
        });
    }

    /**
     * Processa CSV de Locais de Armazenamento.
     * Mapeia Colunas MATERIAL, CODIGO (Serial) e LOCAL. Atualiza os Seriais no Estoque ativo 
     * e descarta aqueles inexistentes ou que o SKU não bata (por rigor da validação).
     */
    async importarAtualizacaoLocaisCsv(bufferCSV: Buffer): Promise<{ atualizados: number, ignorados: number, locaisCriados: number, preRequisitosFalhos: number }> {
        return new Promise((resolve, reject) => {
            const results: any[] = [];
            
            const parser = parse({
                delimiter: [',', ';'], 
                columns: true,
                skip_empty_lines: true,
                trim: true,
                bom: true // Ignora assinaturas utf-8 corrompidas do windows
            });

            const stream = Readable.from(bufferCSV);

            stream.pipe(parser)
                .on('data', (data) => results.push(data))
                .on('error', (err) => reject(new Error(`Erro de Leitura CSV: ${err.message}`)))
                .on('end', () => {
                    if (results.length === 0) return reject(new Error("Arquivo CSV está vazio ou ilegível."));

                    let atualizados = 0;
                    let ignorados = 0;
                    let locaisCriados = 0;
                    let preRequisitosFalhos = 0;

                    try {
                        db.transaction(() => {
                            for (const row of results) {
                                const obj: any = {};
                                for (let key in row) {
                                    const mapKey = String(key).toUpperCase().trim()
                                        .replace('Ç', 'C')
                                        .replace('Ã', 'A')
                                        .replace('Ó', 'O')
                                        .replace('É', 'E');
                                    obj[mapKey] = String(row[key]).trim();
                                }
                                
                                const sku = obj['MATERIAL'];
                                const serial = obj['CODIGO'];
                                const nomeLocal = obj['LOCAL'];

                                if (!sku && !serial && !nomeLocal) continue;
                                if (!sku || !serial || !nomeLocal) {
                                    preRequisitosFalhos++;
                                    continue;
                                }

                                // 1. O Item Existe no Estoque Ativo e corresponde ao Material da Planilha?
                                const itemAtivo = db.prepare('SELECT serial, sku_codigo FROM tb_estoque_ativo WHERE serial = ?').get(serial) as any;
                                
                                if (!itemAtivo) {
                                    ignorados++; // Já não está no estoque (vendido, transferido, rpar, nunca existiu)
                                    continue;
                                }

                                if (itemAtivo.sku_codigo !== sku) {
                                    preRequisitosFalhos++; // Rigor ligado: O Material da Planilha divergiu do Material fisicamente gravado no DB
                                    continue;
                                }

                                // 2. O Local Informado Existe? (RN-05 - Deve ser pré-cadastrado)
                                let local = db.prepare('SELECT id FROM tb_locais_armazenamento WHERE nome = ?').get(nomeLocal) as any;
                                
                                if (!local) {
                                    preRequisitosFalhos++; // Local não existe (RN-05: não permitido cadastrar local livre)
                                    continue;
                                }
                                
                                let localId = local.id;
                                
                                // 3. Execução Silenciosa da Correção de Local
                                db.prepare('UPDATE tb_estoque_ativo SET local_id = ? WHERE serial = ?').run(localId, serial);
                                atualizados++;
                            }
                        })(); 
                        
                        resolve({ atualizados, ignorados, locaisCriados, preRequisitosFalhos });
                    } catch (transactionError: any) {
                        reject(new Error(`Falha na Atualização de Locais (RN-21 Rollback ativado). Motivo: ${transactionError.message}`));
                    }
                });
        });
    }
}
