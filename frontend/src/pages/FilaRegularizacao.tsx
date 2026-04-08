import React, { useState, useEffect, useCallback } from 'react';
import { 
  AlertCircle, Search, RefreshCw, CheckCircle2, 
  ShoppingBag, Trash2
} from 'lucide-react';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { formatDateTimeBR } from '../utils';
import { useToast } from '../context/ToastContext';
import { ModalEntrada } from '../components/ModalEntrada';

interface ItemFila {
  serial: string;
  origem_fluxo: 'FECHAMENTO_VENDAS' | 'ORGANIZACAO_LOTE' | 'INVENTARIO' | 'SOLICITACAO';
  detalhe_erro: string;
  data_identificacao: string;
  colaborador_nome?: string; // NOVO: Campo vindo do JOIN no backend
}

export const FilaRegularizacao: React.FC = () => {
  const { showToast } = useToast();
  const [items, setItems] = useState<ItemFila[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtro, setFiltro] = useState('');
  
  const [resolvendo, setResolvendo] = useState<string | null>(null);

  const carregarFila = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila`);
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      showToast('Erro ao carregar fila de regularização.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    carregarFila();
  }, [carregarFila]);

  const excluirDaFila = async (serial: string) => {
    if (!window.confirm(`Deseja remover o serial ${serial} da fila sem cadastrar?`)) return;
    try {
      await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila/${serial}`, { method: 'DELETE' });
      setItems(prev => prev.filter(i => i.serial !== serial));
      showToast('Item removido da fila.', 'info');
    } catch {
      showToast('Erro ao excluir item.', 'error');
    }
  };

  // Separação em DUAS CAMADAS
  const urgentes = items.filter(i => i.origem_fluxo === 'SOLICITACAO');
  const gerais = items.filter(i => i.origem_fluxo !== 'SOLICITACAO');

  const filtradosGerais = gerais.filter(i => i.serial.includes(filtro.toUpperCase()));

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <header style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-dominant)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <AlertCircle size={32} color="var(--brand-vivo)" /> Central de Regularização
          </h1>
          <p style={{ color: 'gray' }}>Gestão de divergências e itens identificados fisicamente.</p>
        </div>
        <button 
          onClick={carregarFila}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '8px', border: '1px solid var(--border-surface)', background: 'var(--bg-surface)', cursor: 'pointer', color: 'var(--text-dominant)', fontWeight: 600 }}
        >
          <RefreshCw size={18} className={loading ? 'spin' : ''} /> {loading ? 'Atualizando...' : 'Atualizar'}
        </button>
      </header>

      {/* SEÇÃO URGENTE (SOLICITAÇÕES) */}
      {urgentes.length > 0 && (
        <section style={{ marginBottom: '40px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
             <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--danger)', animation: 'pulse-slow 2s infinite' }} />
             <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--danger)', textTransform: 'uppercase', letterSpacing: '1px' }}>URGENTE - Aguardando Entrega</h2>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
             {urgentes.map(item => (
                <div key={item.serial} className="surface-card" style={{ 
                  border: '1px solid var(--border-surface)', 
                  borderLeft: '4px solid var(--danger)',
                  boxShadow: 'var(--shadow-sm)',
                  position: 'relative', overflow: 'hidden',
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  minHeight: '200px',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'gray', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', marginBottom: '6px' }}>
                        <ShoppingBag size={14} /> Solicitado Para
                      </div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-dominant)', letterSpacing: '-0.5px' }}>
                        {item.colaborador_nome || 'Consultor Desconhecido'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', minWidth: '100px' }}>
                       <div style={{ fontSize: '0.65rem', color: 'gray', fontWeight: 600, textTransform: 'uppercase' }}>Aguardando há</div>
                       <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-dominant)' }}>
                         {Math.max(0, Math.floor((Date.now() - new Date(item.data_identificacao).getTime()) / 60000))} min
                       </div>
                    </div>
                  </div>

                  <div style={{ margin: '8px 0', padding: '16px', backgroundColor: 'var(--bg-dominant)', borderRadius: '12px', border: '1px solid var(--border-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <code style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--brand-vivo)', letterSpacing: '2px' }}>{item.serial}</code>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                    <button 
                      onClick={() => setResolvendo(item.serial)}
                      style={{ flex: 4, padding: '14px', borderRadius: '10px', backgroundColor: 'var(--brand-vivo)', color: 'white', border: 'none', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', transition: 'filter 0.2s' }}
                      onMouseOver={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                      onMouseOut={(e) => e.currentTarget.style.filter = 'brightness(1)'}
                    >
                      <CheckCircle2 size={20} /> Regularizar e Entregar
                    </button>
                    <button 
                      onClick={() => excluirDaFila(item.serial)}
                      title="Descartar erro"
                      className="btn-secondary"
                      style={{ flex: 1, padding: '14px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
             ))}
          </div>
        </section>
      )}

      {/* SEÇÃO GERAL (AUDITORIA) */}
      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Auditoria Geral / Sobras</h2>
          <div style={{ position: 'relative', width: '300px' }}>
            <input 
              type="text" 
              placeholder="Filtro de busca..."
              value={filtro}
              onChange={e => setFiltro(normalizeSerial(e.target.value))}
              style={{ width: '100%', padding: '8px 12px 8px 35px', borderRadius: '8px', border: '1px solid var(--border-surface)', fontSize: '0.9rem' }}
            />
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
          </div>
        </div>

        <div className="surface-card" style={{ padding: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
             <thead style={{ backgroundColor: 'var(--bg-dominant)', fontSize: '0.75rem', color: 'gray' }}>
               <tr>
                 <th style={{ padding: '12px 20px', textAlign: 'left' }}>SERIAL</th>
                 <th style={{ padding: '12px 20px', textAlign: 'left' }}>ORIGEM / DATA</th>
                 <th style={{ padding: '12px 20px', textAlign: 'right' }}>AÇÕES</th>
               </tr>
             </thead>
             <tbody>
               {filtradosGerais.map(item => (
                 <tr key={item.serial} style={{ borderBottom: '1px solid var(--border-surface)' }}>
                    <td style={{ padding: '12px 20px', fontWeight: 700 }}>{item.serial}</td>
                    <td style={{ padding: '12px 20px' }}>
                       <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{item.origem_fluxo}</div>
                       <div style={{ fontSize: '0.7rem', color: 'gray' }}>{formatDateTimeBR(item.data_identificacao)}</div>
                    </td>
                    <td style={{ padding: '12px 20px', textAlign: 'right' }}>
                       <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                          <button onClick={() => setResolvendo(item.serial)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.75rem' }}>Regularizar</button>
                          <button 
                            onClick={() => excluirDaFila(item.serial)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}
                            title="Remover"
                          >
                             <Trash2 size={16} />
                          </button>
                       </div>
                    </td>
                 </tr>
               ))}
             </tbody>
          </table>
        </div>
      </section>

      <ModalEntrada 
        show={!!resolvendo}
        serialForcado={resolvendo || ''}
        onClose={() => setResolvendo(null)}
        onSuccess={() => {
          setItems(prev => prev.filter(i => i.serial !== resolvendo));
          setResolvendo(null);
          showToast('Sucesso! Fluxo resolvido.', 'success');
        }}
      />
      
      <style>{`
        @keyframes pulse-slow { 0% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.5); opacity: 0.5; } 100% { transform: scale(1); opacity: 1; } }
      `}</style>
    </div>
  );
};
