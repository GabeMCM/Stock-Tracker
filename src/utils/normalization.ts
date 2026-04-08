import db from '../database/db';

/**
 * Utilitário de Busca Resiliente
 * Implementa a lógica: Busca Exata -> Busca Normalizada (se falhar e for padrão de Chip)
 */
export async function buscarItemResiliente(identificador: string): Promise<any> {
    const raw = String(identificador).trim().toUpperCase();
    
    // 1. Busca Exata
    let item = db.prepare(`
        SELECT ea.*, m.descricao as material_descricao, l.nome as local_nome, s.nome_status, m.sku_codigo
        FROM tb_estoque_ativo ea
        JOIN tb_materiais m ON ea.sku_codigo = m.sku_codigo
        LEFT JOIN tb_locais_armazenamento l ON ea.local_id = l.id
        JOIN tb_status_itens s ON ea.status_id = s.id
        WHERE ea.serial = ?
    `).get(raw);

    if (item) return item;

    // 2. Busca Normalizada (Específica para ICCID - prefixo 89)
    // Se começa com 89 e tem comprimento de chip (>= 18), tenta sem o 89
    if (raw.startsWith('89') && raw.length >= 18) {
        const normalizado = raw.substring(2);
        item = db.prepare(`
            SELECT ea.*, m.descricao as material_descricao, l.nome as local_nome, s.nome_status, m.sku_codigo
            FROM tb_estoque_ativo ea
            JOIN tb_materiais m ON ea.sku_codigo = m.sku_codigo
            LEFT JOIN tb_locais_armazenamento l ON ea.local_id = l.id
            JOIN tb_status_itens s ON ea.status_id = s.id
            WHERE ea.serial = ?
        `).get(normalizado);
        
        if (item) return item;
    }

    return null;
}

/**
 * Normaliza o valor para armazenamento ou comparação sistêmica
 * RN: Chips na base não possuem o prefixo 89.
 */
export function normalizeSerial(serial: string): string {
    const raw = String(serial).trim().toUpperCase();
    if (raw.startsWith('89') && raw.length >= 19) {
        return raw.substring(2);
    }
    return raw;
}
