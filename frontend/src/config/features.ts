/**
 * Catálogo Único de Funcionalidades do Sistema (ACL)
 * Cada ID aqui corresponde a uma permissão que pode ser atribuída a um cargo.
 */

export interface Feature {
  id: string;
  label: string;
  descricao: string;
  categoria: 'Principal' | 'Movimentação' | 'Reservas' | 'Operações' | 'Acervo' | 'Administração';
}

export const SYSTEM_FEATURES: Feature[] = [
  // Principal
  { id: 'dashboard', label: 'Painel Geral (Dashboard)', descricao: 'Visualização de indicadores e KPIs.', categoria: 'Principal' },
  
  // Movimentação
  { id: 'solicitacoes_registrar', label: 'Registrar Solicitação', descricao: 'Criar novas retiradas de itens.', categoria: 'Movimentação' },
  { id: 'solicitacoes_abertas', label: 'Ver Solicitações Abertas', descricao: 'Consultar fila de itens em trânsito.', categoria: 'Movimentação' },
  { id: 'transferencias_registrar', label: 'Transferir Estoque', descricao: 'Realizar transferências entre unidades.', categoria: 'Movimentação' },
  
  // Reservas
  { id: 'reservas_gestao', label: 'Gestão de Reservas (Gerente)', descricao: 'Aprovar ou recusar solicitações de reserva.', categoria: 'Reservas' },
  { id: 'reservas_minhas', label: 'Minhas Reservas (Consultor)', descricao: 'Ver apenas as reservas do próprio usuário.', categoria: 'Reservas' },
  
  // Operações
  { id: 'vendas_lote', label: 'Fechamento de Vendas', descricao: 'Lançar vendas em massa por lista de seriais.', categoria: 'Operações' },
  { id: 'conferencia_divergencia', label: 'Conferência de Estoque', descricao: 'Comparar sistema interno com relatório externo.', categoria: 'Operações' },
  { id: 'conferencia_manual', label: 'Inventário Manual (Bipagem)', descricao: 'Bipar itens físicos para auditoria e regularização de sobras.', categoria: 'Operações' },
  { id: 'organizacao_lote', label: 'Organização em Lote', descricao: 'Alterar localização de múltiplos itens simultaneamente.', categoria: 'Operações' },
  { id: 'regularizacao_fila', label: 'Fila de Regularização', descricao: 'Gerenciar e cadastrar itens identificados como sobras em auditorias.', categoria: 'Operações' },
  
  // Acervo
  { id: 'estoque_busca', label: 'Busca de Estoque', descricao: 'Consultar estoque físico em tempo real.', categoria: 'Acervo' },
  { id: 'historico_vendas', label: 'Histórico de Vendas', descricao: 'Visualizar trilha de itens vendidos.', categoria: 'Acervo' },
  { id: 'historico_transferencias', label: 'Histórico de Transferências', descricao: 'Visualizar trilha de itens transferidos.', categoria: 'Acervo' },
  { id: 'historico_devolucoes', label: 'Histórico de Devoluções', descricao: 'Visualizar trilha de itens devolvidos.', categoria: 'Acervo' },
  { id: 'reversao_operacoes', label: 'Reverter Vendas/Transferências', descricao: 'Poder anular vendas e transferências (Somente Gerente).', categoria: 'Acervo' },
  
  // Administração
  { id: 'cadastros_sistema', label: 'Gestão de Cadastros', descricao: 'Editar materiais, locais, cargos e colaboradores.', categoria: 'Administração' },
  { id: 'gestao_acessos', label: 'Gestão de Acessos (ACL)', descricao: 'Editar permissões de cada cargo do sistema.', categoria: 'Administração' },
];

/**
 * Helper para verificar se um usuário tem acesso a um ID.
 */
export const canUserAccess = (userPerms: string[] | undefined, featureId: string): boolean => {
  if (!userPerms) return false;
  return userPerms.includes('TOTAL') || userPerms.includes(featureId);
};
