import db from '../database/db';
import { IBaseRepository } from '../domain/repositories/IBaseRepository';
import { IdType } from '../domain/entities';

export class SQLiteBaseAdapter<T> implements IBaseRepository<T> {
    private tableName: string;
    private static schemaCache: Record<string, boolean> = {};

    constructor(tableName: string) {
        this.tableName = tableName;
        // Cache imediato da existência da coluna 'ativo' para performance em hardware low-end
        if (SQLiteBaseAdapter.schemaCache[this.tableName] === undefined) {
            try {
                const info = db.prepare(`PRAGMA table_info(${this.tableName})`).all() as any[];
                SQLiteBaseAdapter.schemaCache[this.tableName] = info.some(c => c.name === 'ativo');
            } catch (e) {
                SQLiteBaseAdapter.schemaCache[this.tableName] = false;
            }
        }
    }

    /**
     * Busca todos os itens ativos da tabela (Soft Delete automático).
     */
    async findAll(orderBy?: string): Promise<T[]> {
        const temAtivo = SQLiteBaseAdapter.schemaCache[this.tableName];
        
        let sql = temAtivo 
            ? `SELECT * FROM ${this.tableName} WHERE ativo = 1` 
            : `SELECT * FROM ${this.tableName}`;
        
        if (orderBy) {
            sql += ` ORDER BY ${orderBy}`;
        }
            
        return db.prepare(sql).all() as T[];
    }

    /**
     * Desativação lógica (Soft Delete).
     */
    async deleteSoft(id: any, idColumn: string = 'id'): Promise<void> {
        const sql = `UPDATE ${this.tableName} SET ativo = 0 WHERE ${idColumn} = ?`;
        db.prepare(sql).run(id);
    }

    /**
     * Cria registro mapeando objeto dinamicamente.
     */
    async create(data: Partial<T>): Promise<IdType> {
        const keys = Object.keys(data as object);
        const values = Object.values(data as object);
        
        if (keys.length === 0) throw new Error("Sem dados informados.");

        const placeholders = keys.map(() => '?').join(', ');
        const sql = `INSERT INTO ${this.tableName} (${keys.join(', ')}) VALUES (${placeholders})`;
        
        const result = db.prepare(sql).run(...values);
        return result.lastInsertRowid;
    }
}
