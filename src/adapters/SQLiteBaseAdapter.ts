import db from '../database/db';
import { IBaseRepository } from '../domain/repositories/IBaseRepository';
import { IdType } from '../domain/entities';

export class SQLiteBaseAdapter<T> implements IBaseRepository<T> {
    private tableName: string;

    constructor(tableName: string) {
        this.tableName = tableName;
    }

    /**
     * Busca todos os itens da tabela dinamicamente garantindo o tipo T de retorno.
     * Filtra apenas itens ativos (Soft Delete).
     */
    async findAll(): Promise<T[]> {
        // Verifica primeiro se a coluna 'ativo' existe para evitar erro em tabelas sem ela
        const info = db.prepare(`PRAGMA table_info(${this.tableName})`).all() as any[];
        const temAtivo = info.some(c => c.name === 'ativo');
        
        const sql = temAtivo 
            ? `SELECT * FROM ${this.tableName} WHERE ativo = 1` 
            : `SELECT * FROM ${this.tableName}`;
            
        return db.prepare(sql).all() as T[];
    }

    /**
     * Desativação lógica do registro (Soft Delete).
     */
    async deleteSoft(id: any, idColumn: string = 'id'): Promise<void> {
        console.log(`[Adapter] Executando Soft Delete na tabela ${this.tableName} (id: ${id})`);
        const sql = `UPDATE ${this.tableName} SET ativo = 0 WHERE ${idColumn} = ?`;
        db.prepare(sql).run(id);
    }

    /**
     * Cria registro mapeando objeto e prevenindo ataques SQL Injection.
     */
    async create(data: Partial<T>): Promise<IdType> {
        const keys = Object.keys(data as object);
        const values = Object.values(data as object);
        
        if (keys.length === 0) throw new Error("Sem dados informados.");

        const placeholders = keys.map(() => '?').join(', ');
        const sql = `INSERT INTO ${this.tableName} (${keys.join(', ')}) VALUES (${placeholders})`;
        
        const stmt = db.prepare(sql);
        const result = stmt.run(...values);
        
        return result.lastInsertRowid;
    }
}
