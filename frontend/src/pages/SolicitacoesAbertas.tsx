import { useState, useEffect, useCallback } from 'react';
import { ClipboardList, RefreshCw, CheckCircle, RotateCcw, Loader2, AlertTriangle, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuditBadge } from '../components/AuditBadge';
import { API_BASE_URL } from '../api';

const API = API_BASE_URL;

interface SolicitacaoAberta {
  id: number;
  data_hora_retirada: string;
  serial_item: string;
  sku_codigo: string;
  material_descricao: string;
  colaborador_nome: string;
  colaborador_id: number;
  autor_nome?: string;
}

type AcaoModal = { serial: string; tipo: 'venda' | 'devolucao' } | null;

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function isAtrasada(dataRetirada: string) {
  return new Date(dataRetirada).toDateString() !== new Date().toDateString();
}

export const SolicitacoesAbertas = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<SolicitacaoAberta[]>([]);
  const [loading, setLoading] = useState(true);
  const [acao, setAcao] = useState<AcaoModal>(null);
  const [numVenda, setNumVenda] = useState('');
  const [processando, setProcessando] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'erro'; msg: string } | null>(null);
  const [filtroColab, setFiltroColab] = useState('');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchAbertas = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch(`${API}/registros/solicitacoes/abertas`, {
        headers: { 'x-user-id': String(user?.id) }
      });
      const json = await res.json();
      setItems(Array.isArray(json) ? json : []);
    } catch {
      setItems([]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchAbertas(); }, []);

  const showFeedback = (type: 'ok' | 'erro', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 5000);
  };

  const abrirAcao = (serial: string, tipo: 'venda' | 'devolucao') => {
    setAcao({ serial, tipo });
    setNumVenda('');
  };

  const confirmarAcao = async () => {
    if (!acao || !user) return;
    if (acao.tipo === 'venda' && !numVenda.trim()) {
      showFeedback('erro', 'Número da venda é obrigatório (RN-16).');
      return;
    }
    setProcessando(true);
    try {
      if (acao.tipo === 'venda') {
        const res = await fetch(`${API}/registros/estoque/venda`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-user-id': String(user?.id)
          },
          body: JSON.stringify({ serial: acao.serial, numVenda: numVenda.trim(), colab_id: user.id, autor_id: user.id }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.erro || 'Erro ao registrar venda.');
        showFeedback('ok', `✅ Serial ${acao.serial} marcado como vendido.`);
      } else {
        const res = await fetch(`${API}/registros/estoque/devolucao`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-user-id': String(user?.id)
          },
          body: JSON.stringify({ serial: acao.serial, colab_id: user.id, autor_id: user.id }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.erro || 'Erro ao registrar devolução.');
        showFeedback('ok', `↩️ Serial ${acao.serial} devolvido ao estoque.`);
      }
      setAcao(null);
      fetchAbertas();
    } catch (err: any) {
      showFeedback('erro', err.message);
    }
    setProcessando(false);
  };

  const colaboradores = [...new Set(items.map(i => i.colaborador_nome))].sort();
  const filtrados = filtroColab ? items.filter(i => i.colaborador_nome === filtroColab) : items;
  const atrasadas = filtrados.filter(i => isAtrasada(i.data_hora_retirada)).length;

  return (
    <div>
      <div style={{ 
        display: 'flex', 
        gap: '12px', 
        marginBottom: isMobile ? '20px' : '28px', 
        flexDirection: isMobile ? 'column' : 'row', 
        alignItems: isMobile ? 'flex-start' : 'center' 
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
            <ClipboardList size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Solicitações Abertas</h1>
            {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Itens em trânsito aguardando fechamento (venda ou devolução).</p>}
          </div>
        </div>
      </div>

      {/* TOAST */}
      {feedback && (
        <div style={{
          padding: '12px 18px', borderRadius: '8px', marginBottom: '20px', fontSize: '0.9rem', fontWeight: 500,
          backgroundColor: feedback.type === 'ok' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
          border: `1px solid ${feedback.type === 'ok' ? 'var(--success)' : 'var(--danger)'}`,
          color: feedback.type === 'ok' ? 'var(--success)' : 'var(--danger)',
        }}>
          {feedback.msg}
        </div>
      )}

      {/* CONTROLES */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap' }}>
        {/* Alerta de atrasadas */}
        {atrasadas > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 14px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--danger)', color: 'var(--danger)', fontSize: '0.85rem', fontWeight: 600, width: isMobile ? '100%' : 'auto' }}>
            <AlertTriangle size={16} /> {atrasadas} {isMobile ? 'atrasadas' : 'solicitação(ões) de dias anteriores'}
          </div>
        )}

        {/* Filtro por colaborador */}
        <select
          value={filtroColab}
          onChange={e => setFiltroColab(e.target.value)}
          style={{ flex: isMobile ? 1 : 'none', padding: '9px 12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-dominant)', fontFamily: 'Inter, sans-serif', fontSize: '0.88rem', cursor: 'pointer' }}
        >
          <option value="">{isMobile ? 'Colaborador' : 'Todos os colaboradores'}</option>
          {colaboradores.map(c => <option key={c} value={c}>{c}</option>)}
        </select>

        <div style={{ marginLeft: isMobile ? '0' : 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ color: 'gray', fontSize: '0.88rem' }}>{filtrados.length} item(s)</span>
          <button onClick={fetchAbertas} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray', padding: '4px' }}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* TABELA */}
      <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'gray' }}><Loader2 size={24} className="spin" /></div>
        ) : filtrados.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'gray' }}>
            <CheckCircle size={40} style={{ marginBottom: '12px', opacity: 0.3 }} />
            <p>Nenhuma solicitação aberta no momento. 🎉</p>
          </div>
        ) : (
          <div className="table-container">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)' }}>
                  {['Data/Hora', 'Serial', 'Produto', 'Responsável', 'Ações'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', fontWeight: 600, color: 'gray', textTransform: 'uppercase', letterSpacing: '0.4px', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
            <tbody>
              {filtrados.map((item, i) => {
                const atrasada = isAtrasada(item.data_hora_retirada);
                return (
                  <tr key={item.id} style={{ borderBottom: i < filtrados.length - 1 ? '1px solid var(--border-surface)' : 'none', backgroundColor: atrasada ? 'rgba(239,68,68,0.04)' : 'transparent' }}>
                    <td style={{ padding: '13px 16px' }}>
                      <span style={{ fontSize: '0.85rem', color: atrasada ? 'var(--danger)' : 'var(--text-dominant)', fontWeight: atrasada ? 600 : 400 }}>
                        {formatDate(item.data_hora_retirada)}
                      </span>
                      {atrasada && <span style={{ marginLeft: '6px', fontSize: '0.7rem', color: 'var(--danger)' }}>atrasada</span>}
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <code style={{ fontFamily: 'monospace', fontSize: '0.88rem', letterSpacing: '0.3px' }}>{item.serial_item}</code>
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{item.material_descricao || '—'}</div>
                      <div style={{ fontSize: '0.75rem', color: 'gray' }}>{item.sku_codigo}</div>
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <span style={{ fontSize: '0.9rem' }}>{item.colaborador_nome}</span>
                      <AuditBadge autorNome={item.autor_nome} dataHora={item.data_hora_retirada} label="Operado por" />
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          onClick={() => abrirAcao(item.serial_item, 'venda')}
                          style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: 'var(--success)', color: '#fff', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
                        >
                          <CheckCircle size={13} /> Venda
                        </button>
                        <button
                          onClick={() => abrirAcao(item.serial_item, 'devolucao')}
                          style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border-surface)', backgroundColor: 'transparent', color: 'var(--text-dominant)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }}
                        >
                          <RotateCcw size={13} /> Devolver
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* MODAL DE AÇÃO */}
      {acao && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent: 'center', zIndex: 1000, padding: isMobile ? '0' : '20px' }}>
          <div className="surface-card" style={{ 
              width: isMobile ? '100%' : '420px', 
              padding: '28px', 
              borderRadius: isMobile ? '20px 20px 0 0' : '14px',
              animation: isMobile ? 'slideUp 0.3s ease' : 'fadeIn 0.2s ease'
          }}>
            <h3 style={{ fontWeight: 700, fontSize: '1.1rem', marginBottom: '6px' }}>
              {acao.tipo === 'venda' ? '✅ Registrar Venda' : '↩️ Registrar Devolução'}
            </h3>
            <p style={{ color: 'gray', fontSize: '0.88rem', marginBottom: '12px' }}>
              Serial: <code style={{ fontFamily: 'monospace' }}>{acao.serial}</code>
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', borderRadius: '8px', backgroundColor: 'var(--bg-dominant)', border: '1px solid var(--border-surface)', marginBottom: '20px' }}>
                <User size={14} color="var(--brand-vivo)" />
                <span style={{ fontSize: '0.8rem', color: 'gray' }}>Resolvendo como:</span>
                <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{user?.nome}</span>
            </div>

            {acao.tipo === 'venda' && (
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                  Número da Venda <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <input
                  autoFocus
                  value={numVenda}
                  onChange={e => setNumVenda(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && confirmarAcao()}
                  placeholder="Ex: 20240402-0001"
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', fontFamily: 'Inter, sans-serif', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>
            )}

            {acao.tipo === 'devolucao' && (
              <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid #F59E0B', color: '#F59E0B', fontSize: '0.85rem', marginBottom: '16px' }}>
                O item voltará ao status "Disponível" no estoque.
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button onClick={() => setAcao(null)} disabled={processando} style={{ padding: '10px 16px', borderRadius: '8px', border: '1px solid var(--border-surface)', background: 'transparent', cursor: 'pointer', color: 'var(--text-dominant)' }}>
                Cancelar
              </button>
              <button onClick={confirmarAcao} disabled={processando} className="btn-primary" style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                {processando ? <Loader2 size={14} className="spin" /> : null}
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
