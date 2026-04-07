import { useState, useEffect, useMemo } from 'react';
import {
  Package, Search, RefreshCw, Loader2, MapPin, Tag, ClipboardList,
  ArrowUpDown, ArrowUp, ArrowDown, Plus, X,
  ChevronLeft, ChevronRight, Clock, Lock as IconLock, Pencil, Check, User
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL } from '../api';
const API = API_BASE_URL;
import { ModalEntrada } from '../components/ModalEntrada';
import { ConfirmModal } from '../components/ConfirmModal';
import { canUserAccess } from '../config/features';
const PER_PAGE = 50;

interface EstoqueItem {
  id: number; serial: string; sku_codigo: string;
  material_descricao?: string; local_nome?: string;
  status_nome: string; status_id: number;
  tipo_id: number; tipo_nome?: string;
  reservado_por_nome?: string;
}
interface Material { id: number; sku_codigo: string; descricao: string; tipo_id: number; }
interface MaterialTipo { id: number; nome: string; }
interface Local { id: number; nome: string; }
interface Colaborador { id: number; nome: string; }
type SortField = 'serial' | 'sku_codigo' | 'material_descricao' | 'tipo_nome' | 'local_nome' | 'status_nome';
type SortOrder = 'asc' | 'desc';

// ─── MODAL DE ENTRADA ────────────────────────────────────────────────────────


// ─── PÁGINA PRINCIPAL ────────────────────────────────────────────────────────
export const EstoqueCompleto = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<EstoqueItem[]>([]);
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [tipos, setTipos] = useState<MaterialTipo[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingLocal, setEditingLocal] = useState<string | null>(null); // Armazena o SERIAL sendo editado
  const [selectedLocalId, setSelectedLocalId] = useState<number | ''>('');
  const [loadingLocal, setLoadingLocal] = useState(false);

  const [busca, setBusca] = useState('');
  const [debouncedBusca, setDebouncedBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<number>(0);
  const [filtroTipo, setFiltroTipo] = useState<number>(0);
  const [sortField, setSortField] = useState<SortField>('serial');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [showConfirmReserva, setShowConfirmReserva] = useState(false);
  const [serialParaReservar, setSerialParaReservar] = useState<string | null>(null);
  const [solicitanteParaReserva, setSolicitanteParaReserva] = useState<number | ''>('');

  const canEntrada = canUserAccess(user?.permissoes, 'entrada_executar');
  const canReserva = canUserAccess(user?.permissoes, 'reservas_minhas') || canUserAccess(user?.permissoes, 'reservas_gestao');
  const canAprovarReserva = canUserAccess(user?.permissoes, 'reservas_gestao');
  const canOrganizar = canUserAccess(user?.permissoes, 'cadastros_sistema');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedBusca(busca); setCurrentPage(1); }, 300);
    return () => clearTimeout(t);
  }, [busca]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [r1, r2, r3, r4, r5] = await Promise.all([
        fetch(`${API}/registros/estoque`, { headers: { 'x-user-id': String(user?.id) } }),
        fetch(`${API}/cadastros/materiais`, { headers: { 'x-user-id': String(user?.id) } }),
        fetch(`${API}/cadastros/tipos-materiais`, { headers: { 'x-user-id': String(user?.id) } }),
        fetch(`${API}/cadastros/locais`, { headers: { 'x-user-id': String(user?.id) } }),
        fetch(`${API}/cadastros/colaboradores`, { headers: { 'x-user-id': String(user?.id) } }),
      ]);
      const [d1, d2, d3, d4, d5] = await Promise.all([r1.json(), r2.json(), r3.json(), r4.json(), r5.json()]);
      setItems(Array.isArray(d1) ? d1 : []);
      setMateriais(Array.isArray(d2) ? d2 : []);
      setTipos(Array.isArray(d3) ? d3 : []);
      setLocais(Array.isArray(d4) ? d4 : []);
      setColaboradores(Array.isArray(d5) ? d5 : []);
    } catch { setItems([]); }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleSort = (f: SortField) => {
    if (sortField === f) setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    else { setSortField(f); setSortOrder('asc'); }
    setCurrentPage(1);
  };

  const handleReservar = async (serial: string) => {
    setSerialParaReservar(serial);
    setSolicitanteParaReserva(user?.id || ''); // Default: para si mesmo
    setShowConfirmReserva(true);
  };

  const confirmarReserva = async () => {
    if (!serialParaReservar) return;
    try {
      // Se for Gestor e escolheu outro colaborador, usar rota de RESERVA DIRETA
      const isManagerAction = canAprovarReserva && solicitanteParaReserva !== user?.id;
      const endpoint = isManagerAction ? `${API}/reservas/direta` : `${API}/reservas/solicitar`;
      
      const payload: any = { 
        serial: serialParaReservar, 
        solicitante_id: Number(solicitanteParaReserva) 
      };
      
      if (isManagerAction) {
        payload.autorizador_id = user?.id;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Erro ao processar reserva');
      
      showToast(isManagerAction ? 'Reserva direta criada com sucesso!' : 'Solicitação enviada! Aguarde a aprovação.', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setShowConfirmReserva(false);
      setSerialParaReservar(null);
    }
  };

  const handleUpdateLocal = async (serial: string) => {
    setLoadingLocal(true);
    try {
      const res = await fetch(`${API}/registros/estoque/alterar-local`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'x-user-id': String(user?.id) 
        },
        body: JSON.stringify({ 
            serial, 
            novoLocalId: selectedLocalId === '' ? null : selectedLocalId,
            colab_id: user?.id,
            autor_id: user?.id 
        }),
      });

      const contentType = res.headers.get("content-type");
      if (contentType && contentType.indexOf("application/json") !== -1) {
        const data = await res.json();
        if (!res.ok) throw new Error(data.erro || 'Erro ao alterar local');
        setEditingLocal(null);
        fetchData();
      } else {
        const text = await res.text();
        console.error('Resposta não-JSON recebida:', text);
        throw new Error(`Erro no servidor (Resposta não-JSON). Verifique os logs do backend.`);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoadingLocal(false);
    }
  };

  const filtered = useMemo(() => {
    const b = debouncedBusca.toLowerCase();
    return items.filter(i => {
      const match = i.serial.toLowerCase().includes(b) ||
        i.sku_codigo.toLowerCase().includes(b) ||
        (i.material_descricao || '').toLowerCase().includes(b);
      
      const matchStatus = filtroStatus === 0 || i.status_id === filtroStatus;
      const matchTipo = filtroTipo === 0 || i.tipo_id === filtroTipo;
      
      return match && matchStatus && matchTipo;
    }).sort((a, z) => {
      const va = (a[sortField] || '').toString().toLowerCase();
      const vb = (z[sortField] || '').toString().toLowerCase();
      return va < vb ? (sortOrder === 'asc' ? -1 : 1) : va > vb ? (sortOrder === 'asc' ? 1 : -1) : 0;
    });
  }, [items, debouncedBusca, filtroStatus, filtroTipo, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = useMemo(() => filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE), [filtered, currentPage]);

  const SortIcon = ({ f }: { f: SortField }) =>
    sortField !== f ? <ArrowUpDown size={13} style={{ marginLeft: '5px', opacity: 0.3 }} /> :
      sortOrder === 'asc' ? <ArrowUp size={13} style={{ marginLeft: '5px' }} /> : <ArrowDown size={13} style={{ marginLeft: '5px' }} />;

  return (
    <div>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isMobile ? '20px' : '28px', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? '16px' : '0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}><Package size={24} /></div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.4rem' : '1.8rem', fontWeight: 600 }}>Estoque Completo</h1>
            {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Consulta geral de todos os itens físicos.</p>}
          </div>
        </div>
        {canEntrada && (
          <button onClick={() => setShowModal(true)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', width: isMobile ? '100%' : 'auto', justifyContent: 'center' }}>
            <Plus size={18} /> Dar Entrada
          </button>
        )}
      </div>

      {/* FILTROS */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: isMobile ? '100%' : '280px', position: 'relative' }}>
          <Search size={17} style={{ position: 'absolute', left: '13px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por Serial, SKU ou Nome..."
            style={{ width: '100%', padding: '11px 12px 11px 40px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-dominant)', fontFamily: 'Inter', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
        </div>
        <div style={{ display: 'flex', gap: '8px', width: isMobile ? '100%' : 'auto' }}>
            <select value={filtroTipo} onChange={e => setFiltroTipo(Number(e.target.value))}
            style={{ flex: isMobile ? 1 : 'none', padding: '11px 14px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-dominant)', cursor: 'pointer', outline: 'none' }}>
            <option value={0}>Tipo: Todos</option>
            {tipos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
            <select value={filtroStatus} onChange={e => setFiltroStatus(Number(e.target.value))}
            style={{ flex: isMobile ? 1 : 'none', padding: '11px 14px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-dominant)', cursor: 'pointer', outline: 'none' }}>
            <option value={0}>Status: Todos</option>
            <option value={1}>Disponível</option>
            <option value={2}>Em Trânsito</option>
            <option value={3}>Aguardando Reserva</option>
            <option value={4}>Reservado</option>
            </select>
            <button onClick={fetchData} className="btn-secondary" style={{ padding: '11px' }}><RefreshCw size={17} className={loading ? 'spin' : ''} /></button>
        </div>
      </div>

      {/* TABELA */}
      <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center' }}><Loader2 size={32} className="spin" style={{ color: 'gray' }} /></div>
        ) : page.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'gray' }}>
            <Search size={48} style={{ marginBottom: '12px', opacity: 0.15 }} /><p>Nenhum item encontrado.</p>
          </div>
        ) : (
          <>
            <div className="table-container">
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-dominant)', borderBottom: '1px solid var(--border-surface)' }}>
                    {([['Serial', 'serial'], ['Material', 'sku_codigo'], ['Tipo', 'tipo_nome'], ['Local', 'local_nome'], ['Status', 'status_nome']] as [string, SortField][]).map(([label, f]) => (
                      <th key={f} onClick={() => handleSort(f)}
                        style={{ padding: '13px 18px', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, color: 'gray', textTransform: 'uppercase', letterSpacing: '0.6px', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center' }}>{label}<SortIcon f={f} /></div>
                      </th>
                    ))}
                    <th style={{ padding: '13px 18px', textAlign: 'right', fontSize: '12px' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {page.map((item, i) => (
                    <tr key={item.id} style={{ borderBottom: i < page.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                      <td style={{ padding: '13px 18px' }}>
                        <code style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.88rem', color: 'var(--brand-vivo)' }}>{item.serial}</code>
                      </td>
                      <td style={{ padding: '13px 18px' }}>
                        <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>{item.material_descricao || '—'}</div>
                        {!isMobile && <div style={{ fontSize: '0.73rem', color: 'gray', marginTop: '2px' }}>{item.sku_codigo}</div>}
                      </td>
                      <td style={{ padding: '13px 18px' }}>
                        <span style={{ fontSize: '0.84rem', color: 'gray' }}>{item.tipo_nome || '—'}</span>
                      </td>
                      <td style={{ padding: '13px 18px' }}>
                        {editingLocal === item.serial ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                             <select 
                               value={selectedLocalId} 
                               onChange={e => setSelectedLocalId(e.target.value === '' ? '' : Number(e.target.value))}
                               disabled={loadingLocal}
                               autoFocus
                               style={{ padding: '4px 8px', borderRadius: '6px', border: '1.5px solid var(--brand-vivo)', fontSize: '0.8rem', backgroundColor: 'var(--bg-surface)', color: 'var(--text-dominant)', outline: 'none' }}
                             >
                                <option value="">Nenhum</option>
                                {locais.map(l => (
                                  <option key={l.id} value={l.id}>{l.nome}</option>
                                ))}
                             </select>
                             <button onClick={() => handleUpdateLocal(item.serial)} disabled={loadingLocal} className="btn-table-action" style={{ color: 'var(--success)' }}>
                               {loadingLocal ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                             </button>
                             <button onClick={() => setEditingLocal(null)} disabled={loadingLocal} className="btn-table-action" style={{ color: 'var(--danger)' }}>
                               <X size={14} />
                             </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }} className="local-cell">
                            <MapPin size={13} color="var(--brand-vivo)" />
                            <span style={{ color: item.local_nome ? 'inherit' : 'gray', fontStyle: item.local_nome ? 'normal' : 'italic' }}>
                              {item.local_nome || 'Não alocado'}
                            </span>
                            {canOrganizar && item.status_id === 1 && (
                              <button 
                                onClick={() => {
                                  setEditingLocal(item.serial);
                                  setSelectedLocalId(locais.find(l => l.nome === item.local_nome)?.id || '');
                                }}
                                className="edit-icon" 
                                style={{ background: 'none', border: 'none', padding: '4px', cursor: 'pointer', color: 'gray', display: 'flex', alignItems: 'center', opacity: 0.4 }}
                              >
                                <Pencil size={12} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '13px 18px' }}>
                        <span className={`badge-status status-${item.status_id}`} style={{ padding: isMobile ? '4px 8px' : '3px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          {item.status_id === 1 && <Tag size={11} />}
                          {item.status_id === 2 && <ClipboardList size={11} />}
                          {item.status_id === 3 && <Clock size={11} />}
                          {item.status_id === 4 && <IconLock size={11} />}
                          {isMobile ? (
                            item.status_id === 1 ? 'D' :
                            item.status_id === 2 ? 'T' :
                            item.status_id === 3 ? 'A' :
                            item.status_id === 4 ? 'R' : '?'
                          ) : item.status_nome}
                        </span>
                        {item.reservado_por_nome && (
                          <div style={{ fontSize: '0.68rem', color: 'gray', marginTop: '4px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <User size={10} color="var(--brand-vivo)" /> {item.reservado_por_nome.split(' ')[0]}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '13px 18px', textAlign: 'right' }}>
                         {canReserva && item.status_id === 1 && (
                           <button 
                            onClick={() => handleReservar(item.serial)}
                            className="btn-tiny" 
                            style={{ padding: '6px 12px', fontSize: '0.75rem', borderRadius: '6px', border: '1px solid var(--brand-vivo)', color: 'var(--brand-vivo)', backgroundColor: 'transparent', cursor: 'pointer' }}>
                             Reservar 24h
                           </button>
                         )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* PAGINAÇÃO */}
            <div style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)' }}>
              <div style={{ fontSize: '0.82rem', color: 'gray' }}>Exibindo {page.length} de {filtered.length} {isMobile ? '' : 'itens'}</div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="btn-secondary" style={{ padding: '5px 10px' }}><ChevronLeft size={17} /></button>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, padding: '0 8px' }}>{isMobile ? currentPage : `Pág. ${currentPage} / ${totalPages}`}</span>
                <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)} className="btn-secondary" style={{ padding: '5px 10px' }}><ChevronRight size={17} /></button>
              </div>
            </div>
          </>
        )}
      </div>

      <style>{`
        .status-1 { background-color: rgba(16,185,129,0.12); color: var(--success); }
        .status-2 { background-color: var(--brand-vivo-light); color: var(--brand-vivo); }
        .status-3 { background-color: rgba(245,158,11,0.12); color: #f59e0b; }
        .status-4 { background-color: rgba(6,182,212,0.12); color: #0891b2; }
        .btn-tiny:hover { background-color: var(--brand-vivo-light) !important; }
        .local-cell .edit-icon:hover { opacity: 1 !important; color: var(--brand-vivo) !important; }
        .btn-table-action { background: none; border: none; padding: 4px; border-radius: 4px; cursor: pointer; display: flex; alignItems: center; }
        .btn-table-action:hover { background-color: var(--bg-dominant); }
      `}</style>

      <ModalEntrada show={showModal} onClose={() => setShowModal(false)} materiais={materiais} tipos={tipos} onSuccess={fetchData} />
      
      <ConfirmModal 
        show={showConfirmReserva}
        onClose={() => setShowConfirmReserva(false)}
        onConfirm={confirmarReserva}
        title="Confirmar Reserva"
        message={`Deseja solicitar a reserva de 24h para o item ${serialParaReservar}?`}
        confirmText="Solicitar Reserva"
        type="primary"
      >
        {canAprovarReserva && (
          <div style={{ marginTop: '16px' }}>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'gray', marginBottom: '8px', textTransform: 'uppercase' }}>
              RESERVAR PARA:
            </label>
            <select 
              value={solicitanteParaReserva} 
              onChange={e => setSolicitanteParaReserva(Number(e.target.value))}
              style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none' }}
            >
              {colaboradores.map(c => (
                <option key={c.id} value={c.id}>{c.id === user?.id ? `Mim (${c.nome})` : c.nome}</option>
              ))}
            </select>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
};
