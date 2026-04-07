import { useState, useEffect } from 'react';
import { RotateCcw, Search, RefreshCw, Loader2, Calendar, Link } from 'lucide-react';
import { AuditBadge } from '../components/AuditBadge';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api';

const API = API_BASE_URL;

interface DevolucaoItem {
  id: number;
  data_hora_devolucao: string;
  numero_venda_vinculada?: string;
  serial_item: string;
  colaborador_nome: string;
  autor_nome?: string;
}

export const HistoricoDevolucoes = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<DevolucaoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/registros/historico-devolucoes`, {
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

  const filtrados = items.filter(item => 
    item.serial_item.toLowerCase().includes(busca.toLowerCase()) || 
    (item.numero_venda_vinculada || '').toLowerCase().includes(busca.toLowerCase())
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
            <RotateCcw size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Histórico de Devoluções</h1>
            {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Itens que retornaram ao estoque após trânsito (RN-10).</p>}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar por Serial ou Venda Vinculada..."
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
                  {['Data/Hora', 'Venda Vinculada', 'Serial', 'Solicitante Original'].map(h => (
                    <th key={h} style={{ padding: '14px 20px', textAlign: 'left', fontSize: '0.75rem', fontWeight: 600, color: 'gray', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{h}</th>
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 500 }}>
                      <Link size={14} color="gray" />
                      {item.numero_venda_vinculada || <em style={{ color: 'gray' }}>Avulsa</em>}
                    </div>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <code style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{item.serial_item}</code>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <span style={{ fontSize: '0.9rem' }}>{item.colaborador_nome}</span>
                    <AuditBadge autorNome={item.autor_nome} dataHora={item.data_hora_devolucao} label="Operado por" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>
    </div>
  );
};
