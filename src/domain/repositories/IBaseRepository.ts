import { IdType } from '../entities';

export interface IBaseRepository<T> {
    /** Recupera todos os registros da entidade */
    findAll(): Promise<T[]>;
    
    /** Cria um ou insere um novo registro mantendo a abstração do banco */
    create(data: Partial<T>): Promise<IdType>;
}
