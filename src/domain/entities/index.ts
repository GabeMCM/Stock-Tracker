export type IdType = number | string | bigint; // Para flexibilidade de ID nativa do better-sqlite3

// 1. Cadastros & Painel (Tabelas Base)
export interface ITipoMaterial {
    id?: IdType;
    nome: string;
}

export interface ILocalArmazenamento {
    id?: IdType;
    nome: string;
}

export interface IMaterial {
    sku_codigo: string;
    descricao: string;
    tipo_id: IdType;
}

export interface ICargo {
    id?: IdType;
    nome: string;
    permissoes?: string; // Lista separada por vírgula ou JSON
}

export interface IColaborador {
    id?: IdType;
    nome: string;
    cargo_id: IdType;
    hash_senha?: string;
}

export interface IStatusItem {
    id?: IdType;
    nome_status: string;
}

// 2. Operações de Estoque (Movimentações dinâmicas)
export interface IEstoqueAtivo {
    id?: IdType;
    serial: string;
    sku_codigo: string;
    local_id: IdType | null; 
    status_id: IdType;
}

export interface ISolicitacaoRetirada {
    id?: IdType;
    data_hora_retirada?: string;
    serial_item: string;
    colaborador_retirou_id: IdType;
}

// 3. Relatórios e Histórico (Leituras)
export interface IHistoricoEntrada {
    id?: IdType;
    data_hora_entrada?: string;
    serial_item: string;
    colaborador_entrada_id: IdType;
}

export interface IHistoricoVenda {
    id?: IdType;
    data_hora_venda?: string;
    numero_venda: string;
    serial_item: string;
    sku_codigo: string;
    colaborador_venda_id: IdType;
}

export interface IHistoricoDevolucao {
    id?: IdType;
    data_hora_devolucao?: string;
    numero_venda_vinculada?: string;
    serial_item: string;
    colaborador_devolucao_id: IdType;
}

export interface IHistoricoTransferencia {
    id?: IdType;
    data_hora_transferencia?: string;
    serial_item: string;
    sku_codigo: string;
    hub_destino: string;
    colaborador_transferencia_id: IdType;
}

export interface IAuditoriaMovimentacao {
    id?: IdType;
    data_hora?: string;
    serial_item: string;
    tipo_movimento: string;
    colaborador_id: IdType;
    autor_operacao_id?: IdType;
}

// 4. Reservas e Notificações (Novas)
export interface IReserva {
    id?: IdType;
    serial_item: string;
    solicitante_id: IdType;
    autorizador_id?: IdType;
    data_solicitacao?: string;
    data_confirmacao?: string;
    data_expiracao?: string;
    status: 'pendente' | 'confirmada' | 'expirada' | 'cancelada';
}

export interface INotificacao {
    id?: IdType;
    usuario_id: IdType;
    mensagem: string;
    lida: boolean;
    data_hora?: string;
}
