import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  CheckCircle2, XCircle, Clock, Package, User, 
  Calendar, AlertCircle, Trash2, Check
} from 'lucide-react';
import { API_BASE_URL } from '../api';
import { canUserAccess } from '../config/features';

interface Reserva {
  id: number;
  serial_item: string;
  sku_codigo: string;
  descricao: string;
  solicitante_id: number;
  solicitante_nome?: string;
  data_solicitacao: string;
  data_confirmacao?: string;
  data_expiracao?: string;
  status: 'pendente' | 'confirmada' | 'expirada' | 'cancelada';
}

export const Reservas: React.FC = () => {
  const { user } = useAuth();
  const [aba, setAba] = useState<'fila' | 'historico'>('fila');
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isGerente = canUserAccess(user?.permissoes, 'reservas_gestao');

  const fetchReservas = async () => {
    if (!user?.id) return; // Proteção contra chamadas prematuras
    
    try {
      setLoading(true);
      let endpoint = '';
      if (isGerente) {
        endpoint = aba === 'fila' ? `${API_BASE_URL}/reservas/pendentes` : `${API_BASE_URL}/reservas/todas`;
      } else {
        endpoint = `${API_BASE_URL}/reservas/minhas/${user.id}`;
      }
      
      const res = await fetch(endpoint, {
        headers: { 'x-user-id': String(user.id) }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Erro ao carregar reservas');
      setReservas(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchReservas();
  }, [user, isGerente, aba]);

  const handleAprovar = async (reservaId: number) => {
    if (!window.confirm('Confirmar esta reserva por 24 horas?')) return;
    try {
      const res = await fetch(`${API_BASE_URL}/reservas/confirmar`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify({ reserva_id: reservaId, autorizador_id: user?.id })
      });
      if (!res.ok) throw new Error('Erro ao confirmar');
      fetchReservas();
    } catch (err: any) { alert(err.message); }
  };

  const handleCancelar = async (reservaId: number) => {
    if (!window.confirm('Deseja cancelar esta reserva?')) return;
    try {
      await fetch(`${API_BASE_URL}/reservas/cancelar`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify({ reserva_id: reservaId, autorId: user?.id })
      });
      fetchReservas();
    } catch (err: any) { alert(err.message); }
  };

  const handleExcluir = async (reservaId: number) => {
    if (!window.confirm('Tem certeza? Isso apagará o registro permanentemente do histórico.')) return;
    try {
      const res = await fetch(`${API_BASE_URL}/reservas/${reservaId}`, {
        method: 'DELETE',
        headers: { 'x-user-id': String(user?.id) }
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.erro || 'Falha ao excluir');
      }
      fetchReservas();
    } catch (err: any) { alert(err.message); }
  };

  if (loading) return <div className="loading-state">Carregando reservas...</div>;

  return (
    <div className="page-container animate-fade-in">
      <header className="page-header">
        <div>
          <h1 className="page-title">{isGerente ? 'Gestão de Reservas' : 'Minhas Reservas'}</h1>
          <p className="page-subtitle">
            {isGerente 
              ? (aba === 'fila' ? 'Acompanhamento de solicitações e reservas ativas' : 'Histórico completo de movimentações de reserva')
              : 'Gerencie solicitações de reserva de 24 horas'}
          </p>
        </div>
      </header>

      {isGerente && (
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', borderBottom: '1px solid var(--border-surface)', paddingBottom: '16px' }}>
          <button 
            onClick={() => setAba('fila')}
            style={{ 
              padding: '8px 16px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer',
              backgroundColor: aba === 'fila' ? 'var(--brand-vivo)' : 'transparent',
              color: aba === 'fila' ? '#fff' : 'gray',
              transition: 'all 0.2s'
            }}>
            Fila de Trabalho
          </button>
          <button 
            onClick={() => setAba('historico')}
            style={{ 
              padding: '8px 16px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer',
              backgroundColor: aba === 'historico' ? 'var(--brand-vivo)' : 'transparent',
              color: aba === 'historico' ? '#fff' : 'gray',
              transition: 'all 0.2s'
            }}>
            Histórico Geral
          </button>
        </div>
      )}

      {error && (
        <div className="error-alert">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid-cards">
        {reservas.length === 0 ? (
          <div className="empty-state">Nenhuma reserva encontrada.</div>
        ) : (
          reservas.map(reserva => (
            <div key={reserva.id} className={`card-reserva status-${reserva.status}`}>
              <div className="card-reserva-header">
                <div className="item-info">
                  <Package size={16} color="var(--brand-vivo)" />
                  <span className="sku">{reserva.sku_codigo}</span>
                </div>
                <StatusBadge status={reserva.status} />
              </div>
              
              <div className="card-reserva-body">
                <h3 className="reserva-desc">{reserva.descricao}</h3>
                <div className="reserva-detail">
                  <Clock size={14} />
                  <span>Serial: <strong>{reserva.serial_item}</strong></span>
                </div>
                {isGerente && (
                  <div className="reserva-detail">
                    <User size={14} />
                    <span>Solicitante: {reserva.solicitante_nome}</span>
                  </div>
                )}
                <div className="reserva-detail">
                  <Calendar size={14} />
                  <span>Solicitado em: {new Date(reserva.data_solicitacao).toLocaleString()}</span>
                </div>
                {reserva.data_expiracao && (
                  <div className="reserva-detail expiration">
                    <Clock size={14} />
                    <span>Expira em: {new Date(reserva.data_expiracao).toLocaleString()}</span>
                  </div>
                )}
              </div>

              <div className="card-reserva-actions">
                {isGerente && reserva.status === 'pendente' && (
                  <button onClick={() => handleAprovar(reserva.id)} className="btn-approve">
                    <Check size={16} /> Aprovar
                  </button>
                )}
                {(reserva.status === 'pendente' || reserva.status === 'confirmada') ? (
                  <button onClick={() => handleCancelar(reserva.id)} className="btn-cancel">
                    <XCircle size={16} /> {isGerente ? 'Recusar' : 'Cancelar'}
                  </button>
                ) : (
                  isGerente && (
                    <button onClick={() => handleExcluir(reserva.id)} className="btn-expurge" style={{ padding: '8px 12px', fontSize: '0.75rem', borderRadius: '6px', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: '1px solid var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Trash2 size={16} /> Apagar Registro
                    </button>
                  )
                )}
              </div>
            </div>
          ))
        )}
        </div>
      </div>
  );
};

const StatusBadge = ({ status }: { status: string }) => {
  const config: any = {
    pendente: { icon: <Clock size={12} />, label: 'Aguardando', color: '#f59e0b' },
    confirmada: { icon: <CheckCircle2 size={12} />, label: 'Reservado', color: '#10b981' },
    expirada: { icon: <XCircle size={12} />, label: 'Expirada', color: '#ef4444' },
    cancelada: { icon: <XCircle size={12} />, label: 'Cancelada', color: '#6b7280' },
  };
  const { icon, label, color } = config[status] || config.pendente;
  return (
    <span className="status-badge" style={{ backgroundColor: `${color}20`, color }}>
      {icon} {label}
    </span>
  );
};
