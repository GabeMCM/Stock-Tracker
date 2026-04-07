import { useState, useEffect } from 'react';
import { ArrowRightLeft, Search, RefreshCw, Loader2, Calendar, MapPin, Undo2 } from 'lucide-react';
import { AuditBadge } from '../components/AuditBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL } from '../api';
import { ConfirmModal } from '../components/ConfirmModal';

const API = API_BASE_URL;

interface TransferenciaItem {
  id: number;
  data_hora_transferencia: string;
  serial_item: string;
  sku_codigo: string;
  material_descricao?: string;
  hub_destino: string;
  colaborador_nome: string;
  autor_nome?: string;
}

export const HistoricoTransferencias = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<TransferenciaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Estado do Modal de Reversão
  const [confirmReverter, setConfirmReverter] = useState<{ show: boolean, serial: string, id: number } | null>(null);
  const [reverting, setReverting] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/registros/historico-transferencias`, {
        headers: { 'x-user-id': String(user?.id) }
      });
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleReverter = async (serial: string, idHistorico: number) => {
    setReverting(true);
    try {
      const res = await fetch(`${API}/registros/estoque/reverter`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify({ 
          serial, 
          tipo: 'transferencia', 
          idHistorico, 
          colab_id: user?.id 
        })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Erro ao reverter');
      
      showToast('Transferência revertida com sucesso! O item retornou ao estoque.', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setReverting(false);
      setConfirmReverter(null);
    }
  };

  const filtrados = items.filter(item => 
    item.serial_item.toLowerCase().includes(busca.toLowerCase()) || 
    item.hub_destino.toLowerCase().includes(busca.toLowerCase()) ||
    (item.material_descricao || '').toLowerCase().includes(busca.toLowerCase())
  );

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: '12px', marginBottom: isMobile ? '20px' : '28px', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
            <ArrowRightLeft size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Histórico de Transferências</h1>
            {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Itens enviados definitivamente para outras unidades (RN-09).</p>}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar por Serial ou Destino..."
            style={{ width: '100%', padding: '12px 12px 12px 42px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-dominant)', fontFamily: 'Inter', fontSize: '0.92rem', outline: 'none', boxSizing: 'border-box' }}
          />
        </div>
        <button onClick={fetchData} className="btn-secondary" style={{ padding: '11px' }}><RefreshCw size={18} /></button>
      </div>

      <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'gray' }}><Loader2 size={32} className="spin" /></div>
        ) : filtrados.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'gray' }}>
             <p>Nenhuma transferência encontrada.</p>
          </div>
        ) : (
          <div className="table-container">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-dominant)', borderBottom: '1px solid var(--border-surface)' }}>
                  {['Data/Hora', 'Serial', 'Material', 'Destino', 'Responsável', ''].map(h => (
                    <th key={h} style={{ padding: '14px 20px', textAlign: h === '' ? 'right' : 'left', fontSize: '0.75rem', fontWeight: 600, color: 'gray', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
            <tbody>
              {filtrados.map((item, i) => (
                <tr key={item.id} style={{ borderBottom: i < filtrados.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                  <td style={{ padding: '14px 20px', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={14} color="gray" />
                      {formatDate(item.data_hora_transferencia)}
                    </div>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <code style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{item.serial_item}</code>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{item.material_descricao || '—'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'gray' }}>{item.sku_codigo}</div>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: 600 }}>
                      <MapPin size={14} color="var(--brand-vivo)" />
                      {item.hub_destino}
                    </div>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <span style={{ fontSize: '0.9rem' }}>{item.colaborador_nome}</span>
                    <AuditBadge autorNome={item.autor_nome} dataHora={item.data_hora_transferencia} label="Operado por" />
                  </td>
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                    {user?.permissoes?.includes('TOTAL') && (
                      <button 
                        onClick={() => setConfirmReverter({ show: true, serial: item.serial_item, id: item.id })}
                        className="btn-reverter"
                        title="Reverter transferência e retornar ao estoque"
                      >
                        <Undo2 size={14} /> Reverter
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      <ConfirmModal
        show={!!confirmReverter?.show}
        title="Confirmar Reversão"
        message={`Deseja realmente REVERTER a transferência do item ${confirmReverter?.serial}? O registro de saída será removido e o item retornará ao estoque ativo como "Disponível".`}
        confirmText={reverting ? "Revertendo..." : "Sim, Reverter"}
        cancelText="Cancelar"
        type="danger"
        onClose={() => !reverting && setConfirmReverter(null)}
        onConfirm={() => confirmReverter && handleReverter(confirmReverter.serial, confirmReverter.id)}
      />

      <style>{`
        .btn-reverter {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          font-size: 0.75rem;
          font-weight: 600;
          border-radius: 6px;
          border: 1px solid var(--danger);
          color: var(--danger);
          background-color: transparent;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn-reverter:hover {
          background-color: var(--danger);
          color: white;
        }
      `}</style>
    </div>
  );
};
