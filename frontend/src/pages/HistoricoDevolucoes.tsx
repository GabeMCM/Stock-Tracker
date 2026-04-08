import { useState, useEffect } from 'react';
import { RotateCcw, Search, RefreshCw, Loader2, Calendar, Link, Undo2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { formatDateTimeBR } from '../utils';
import { ConfirmModal } from '../components/ConfirmModal';

const API = API_BASE_URL;

interface DevolucaoItem {
  id: number;
  data_hora_devolucao: string;
  serial_item: string;
  sku_codigo: string;
  material_descricao?: string;
  colaborador_nome: string;
  solicitacao_id?: number;
}

export const HistoricoDevolucoes = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<DevolucaoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reverting, setReverting] = useState(false);
  const [busca, setBusca] = useState('');
  const [confirmReverter, setConfirmReverter] = useState<{ show: boolean, serial: string, id: number } | null>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${API}/registros/historico-devolucoes`);
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
    }
    setLoading(false);
  };

  const handleReverter = async () => {
    if (!confirmReverter) return;
    setReverting(true);
    try {
      const res = await fetchWithAuth(`${API}/registros/estoque/reverter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          idHistorico: confirmReverter.id,
          tipo: 'devolucao',
          serial: confirmReverter.serial,
          colab_id: user?.id
        })
      });

      if (res.ok) {
        showToast('Estorno realizado com sucesso!', 'success');
        setConfirmReverter(null);
        fetchData();
      } else {
        const errorData = await res.json();
        throw new Error(errorData.erro || 'Erro no estorno');
      }
    } catch (err: any) {
      showToast(err.message || 'Erro ao realizar estorno.', 'error');
    }
    setReverting(false);
  };

  useEffect(() => { fetchData(); }, []);

  const filtrados = items.filter(item => 
    item.serial_item.toLowerCase().includes(busca.toLowerCase()) || 
    (item.material_descricao || '').toLowerCase().includes(busca.toLowerCase())
  );

  const formatDate = (iso: string) => {
    return formatDateTimeBR(iso);
  };

  return (
    <div>
      <ConfirmModal
        show={!!confirmReverter?.show}
        title="Confirmar Estorno / Reversão"
        message={`Deseja realmente realizar o ESTORNO da devolução do item ${confirmReverter?.serial}? O item sairá do estoque e voltará ao status de "Em Trânsito" vinculado ao vendedor original. Por auditoria (RN-25), o histórico permanece gravado.`}
        confirmText={reverting ? "Processando..." : "Confirmar Estorno"}
        onConfirm={handleReverter}
        onClose={() => setConfirmReverter(null)}
      />

      <div style={{ display: 'flex', gap: '12px', marginBottom: isMobile ? '20px' : '28px', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
            <RotateCcw size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Histórico de Devoluções</h1>
            {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Relatório auditável de retornos ao estoque.</p>}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar por Serial ou Produto..."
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
             <p>Nenhuma devolução encontrada.</p>
          </div>
        ) : (
          <div className="table-container">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-dominant)', borderBottom: '1px solid var(--border-surface)' }}>
                  {['Data/Hora', 'Serial', 'Material', 'Vendedor', ''].map(h => (
                    <th key={h} style={{ padding: '14px 20px', textAlign: h === '' ? 'right' : 'left', fontSize: '0.75rem', fontWeight: 600, color: 'gray', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                  ))}
                </tr>
              </thead>
            <tbody>
              {filtrados.map((item, i) => (
                <tr key={item.id} style={{ borderBottom: i < filtrados.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                  <td style={{ padding: '14px 20px', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={14} color="gray" />
                      {formatDate(item.data_hora_devolucao)}
                    </div>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <code style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{item.serial_item}</code>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{item.material_descricao || '—'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'gray' }}>{item.sku_codigo}</div>
                  </td>
                  <td style={{ padding: '14px 20px', fontSize: '0.85rem' }}>
                    {item.colaborador_nome}
                  </td>
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                    {user?.permissoes?.includes('TOTAL') && (
                      <button 
                         onClick={() => setConfirmReverter({ show: true, serial: item.serial_item, id: item.id })}
                         className="btn-reverter"
                         title="Reverter devolução"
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
