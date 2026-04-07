import { IdType } from '../entities';

export interface IEstoqueRepository {
    registrarEntrada(serial: string, sku: string, localId: IdType, colabId: IdType, autorId?: IdType): Promise<void>;
    registrarRetirada(serial: string, colabId: IdType, autorId?: IdType): Promise<void>;
    registrarVenda(serial: string, numVenda: string, colabId: IdType, autorId?: IdType): Promise<void>;
    registrarDevolucao(serial: string, numVenda: string, colabId: IdType, autorId?: IdType): Promise<void>;
    registrarTransferencia(serial: string, destino: string, colabId: IdType, autorId?: IdType): Promise<void>;
    registrarEntradaLote(sku: string, seriais: string[], colabId: IdType, autorId?: IdType): Promise<void>;
    
    // Novas operações de Reserva
    registrarSolicitacaoReserva(serial: string, solicitanteId: IdType): Promise<void>;
    confirmarReserva(reservaId: IdType, autorizadorId: IdType): Promise<void>;
    cancelarReserva(reservaId: IdType, autorId: IdType): Promise<void>;
    verificarExpiracaoReservas(): Promise<number>;

    // Operações de Reorganização e Manutenção
    registrarAlteracaoLocal(serial: string, novoLocalId: IdType | null, colabId: IdType, autorId?: IdType): Promise<void>;
    reverterMovimentacao(serial: string, tipo: 'venda' | 'transferencia', idHistorico: IdType, colabId: IdType): Promise<void>;
}
