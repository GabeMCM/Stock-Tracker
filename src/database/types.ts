// Representações limpas da estrutura relacional (Regras de Negócio de Estoque)

export interface TipoMaterial {
    id: number;
    nome: string;
}

export interface LocalArmazenamento {
    id: number;
    nome: string;
}

export interface Material {
    sku_codigo: string;
    descricao: string;
    tipo_id: number;
}

export interface Colaborador {
    id: number;
    nome: string;
    cargo_id: number;
    hash_senha: string;
}

export interface EstoqueAtivo {
    id: number;
    serial: string;
    sku_codigo: string;
    local_id: number;
    status_id: number;
}

export interface AuditoriaMovimentacao {
    id: number;
    data_hora: string;
    serial_item: string;
    tipo_movimento: string;
    colaborador_id: number;
}
