import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Settings, MapPin, Package, Users, Briefcase, RefreshCw, Eye, EyeOff, Pencil, Check, X, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api';
import { ConfirmModal } from '../components/ConfirmModal';

const API = `${API_BASE_URL}/cadastros`;

import { SYSTEM_FEATURES } from '../config/features';

type TabId = 'tipos' | 'locais' | 'materiais' | 'cargos' | 'colaboradores' | 'permissions';

const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'tipos',         label: 'Tipos',         icon: <Settings size={16} /> },
  { id: 'locais',        label: 'Locais',         icon: <MapPin size={16} /> },
  { id: 'materiais',     label: 'Materiais',      icon: <Package size={16} /> },
  { id: 'cargos',        label: 'Cargos',         icon: <Briefcase size={16} /> },
  { id: 'colaboradores', label: 'Colaboradores',  icon: <Users size={16} /> },
  { id: 'permissions',   label: 'Acessos/ACL',    icon: <Lock size={16} /> },
];

const inputStyle: React.CSSProperties = {
  padding: '8px 10px', borderRadius: '6px', border: '1.5px solid var(--border-surface)',
  backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)',
  fontSize: '0.88rem', fontFamily: 'Inter, sans-serif', outline: 'none',
};

// ─── EDIT ROW ─────────────────────────────────────────────
function EditRow({ item, tab, tipos, cargos, onSave, onCancel, saving, isMobile }: {
  item: any; tab: TabId; tipos: any[]; cargos: any[];
  onSave: (id: any, data: Record<string, string>) => void;
  onCancel: () => void; saving: boolean; isMobile: boolean;
}) {
  const [vals, setVals] = useState<Record<string, string>>({
    nome: item.nome ?? '',
    sku_codigo: item.sku_codigo ?? '',
    descricao: item.descricao ?? '',
    tipo_id: String(item.tipo_id ?? ''),
    cargo_id: String(item.cargo_id ?? ''),
    senha: '',
  });
  const [showPass, setShowPass] = useState(false);
  const set = (k: string, v: string) => setVals(p => ({ ...p, [k]: v }));
  const id = item.id ?? item.sku_codigo;

  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flexWrap: 'wrap', gap: '12px', alignItems: isMobile ? 'stretch' : 'flex-end', padding: '14px 16px', backgroundColor: 'var(--brand-vivo-light)', borderRadius: '8px', border: '1px solid var(--brand-vivo)', marginBottom: '6px' }}>
      {/* Campos por tipo de entidade */}
      {(tab === 'tipos' || tab === 'locais' || tab === 'cargos') && (
        <div style={{ flex: '1 1 200px' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Nome</label>
          <input value={vals.nome} onChange={e => set('nome', e.target.value)} style={{ ...inputStyle, width: '100%' }} autoFocus />
        </div>
      )}

      {tab === 'materiais' && (<>
        <div style={{ flex: '1 1 130px' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>SKU</label>
          <input value={vals.sku_codigo} onChange={e => set('sku_codigo', e.target.value)} style={{ ...inputStyle, width: '100%' }} autoFocus />
        </div>
        <div style={{ flex: '1 1 220px' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Descrição</label>
          <input value={vals.descricao} onChange={e => set('descricao', e.target.value)} style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Tipo</label>
          <select value={vals.tipo_id} onChange={e => set('tipo_id', e.target.value)} style={{ ...inputStyle, width: '100%' }}>
            <option value="">Selecione...</option>
            {tipos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </div>
      </>)}

      {tab === 'colaboradores' && (<>
        <div style={{ flex: '1 1 180px' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Nome</label>
          <input value={vals.nome} onChange={e => set('nome', e.target.value)} style={{ ...inputStyle, width: '100%' }} autoFocus />
        </div>
        <div style={{ flex: '1 1 150px' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Cargo</label>
          <select value={vals.cargo_id} onChange={e => set('cargo_id', e.target.value)} style={{ ...inputStyle, width: '100%' }}>
            <option value="">Selecione...</option>
            {cargos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 160px', position: 'relative' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Nova Senha <span style={{ opacity: 0.6 }}>(opcional)</span></label>
          <div style={{ position: 'relative' }}>
            <input type={showPass ? 'text' : 'password'} value={vals.senha} onChange={e => set('senha', e.target.value)} placeholder="Deixar vazio = sem alteração" style={{ ...inputStyle, width: '100%', paddingRight: '32px' }} />
            <button type="button" onClick={() => setShowPass(p => !p)} style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}>
              {showPass ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
        </div>
      </>)}

      {/* Botões de ação */}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', marginTop: isMobile ? '8px' : '0' }}>
        <button onClick={() => onSave(id, vals)} disabled={saving}
          style={{ padding: '8px 14px', borderRadius: '6px', backgroundColor: 'var(--brand-vivo)', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.85rem', fontWeight: 600 }}>
          {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />} Salvar
        </button>
        <button onClick={onCancel} style={{ padding: '8px 12px', borderRadius: '6px', backgroundColor: 'transparent', color: 'var(--text-dominant)', border: '1px solid var(--border-surface)', cursor: 'pointer' }}>
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

// ─── ITEM ROW ─────────────────────────────────────────────
function ItemRow({ item, tab, labelKey, idKey, onEdit, onDelete }: {
  item: any; tab: TabId; labelKey: string; idKey: string;
  onEdit: () => void; onDelete: () => void;
}) {
  const subLabel = tab === 'colaboradores' ? (item.cargo_id ? `Cargo ID: ${item.cargo_id}` : '') :
                   tab === 'materiais' ? `SKU: ${item.sku_codigo}` : '';
  // Para materiais, o id É o sku_codigo — já mostrado no subLabel, não duplicar
  const showIdBadge = tab !== 'materiais';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '8px', backgroundColor: 'var(--bg-dominant)', border: '1px solid var(--border-surface)' }}>
      <div style={{ flex: 1 }}>
        <span style={{ fontWeight: 500 }}>{item[labelKey]}</span>
        {subLabel && <span style={{ marginLeft: '10px', fontSize: '0.78rem', color: 'gray' }}>{subLabel}</span>}
        {showIdBadge && <span style={{ marginLeft: '8px', fontSize: '0.72rem', color: 'var(--brand-vivo)', opacity: 0.7 }}>#{item[idKey]}</span>}
      </div>
      <button onClick={onEdit} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brand-vivo)', padding: '4px', opacity: 0.8 }}>
        <Pencil size={14} />
      </button>
      <button onClick={onDelete} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray', padding: '4px' }}>
        <Trash2 size={14} />
      </button>
    </div>
  );
}

// ─── FORM DE ADIÇÃO ───────────────────────────────────────
function AddForm({ tab, tipos, cargos, onSubmit, submitting, isMobile }: {
  tab: TabId; tipos: any[]; cargos: any[];
  onSubmit: (data: Record<string, string>) => void; submitting: boolean; isMobile: boolean;
}) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [showPass, setShowPass] = useState(false);
  const set = (k: string, v: string) => setVals(p => ({ ...p, [k]: v }));

  const handle = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(vals);
    setVals({});
  };

  return (
    <form onSubmit={handle} style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flexWrap: 'wrap', gap: '12px', alignItems: isMobile ? 'stretch' : 'flex-end', padding: isMobile ? '12px' : '16px', borderRadius: '8px', backgroundColor: 'var(--bg-dominant)', border: '1px dashed var(--border-surface)', marginTop: '16px' }}>
      {(tab === 'tipos' || tab === 'locais' || tab === 'cargos') && (
        <div style={{ flex: '1 1 200px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>Nome</label>
          <input value={vals.nome ?? ''} onChange={e => set('nome', e.target.value)} placeholder="Novo nome..." required style={{ ...inputStyle, width: '100%' }} />
        </div>
      )}
      {tab === 'materiais' && (<>
        <div style={{ flex: '1 1 130px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>SKU</label>
          <input value={vals.sku_codigo ?? ''} onChange={e => set('sku_codigo', e.target.value)} placeholder="SKU-001" required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div style={{ flex: '1 1 220px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>Descrição</label>
          <input value={vals.descricao ?? ''} onChange={e => set('descricao', e.target.value)} placeholder="Descrição do produto" required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>Tipo</label>
          <select value={vals.tipo_id ?? ''} onChange={e => set('tipo_id', e.target.value)} required style={{ ...inputStyle, width: '100%' }}>
            <option value="">Selecione...</option>
            {tipos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </div>
      </>)}
      {tab === 'colaboradores' && (<>
        <div style={{ flex: '1 1 180px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>Nome</label>
          <input value={vals.nome ?? ''} onChange={e => set('nome', e.target.value)} placeholder="Nome completo" required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div style={{ flex: '1 1 150px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>Cargo</label>
          <select value={vals.cargo_id ?? ''} onChange={e => set('cargo_id', e.target.value)} required style={{ ...inputStyle, width: '100%' }}>
            <option value="">Selecione...</option>
            {cargos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 160px', position: 'relative' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'gray', display: 'block', marginBottom: '4px' }}>Senha</label>
          <div style={{ position: 'relative' }}>
            <input type={showPass ? 'text' : 'password'} value={vals.senha ?? ''} onChange={e => set('senha', e.target.value)} placeholder="Senha de acesso" required style={{ ...inputStyle, width: '100%', paddingRight: '32px' }} />
            <button type="button" onClick={() => setShowPass(p => !p)} style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}>
              {showPass ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
        </div>
      </>)}
      <button type="submit" className="btn-primary" disabled={submitting} style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flexShrink: 0, marginTop: isMobile ? '8px' : '0' }}>
        {submitting ? <Loader2 size={13} className="spin" /> : <Plus size={16} />} Adicionar
      </button>
    </form>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────
export const Cadastros = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabId>('tipos');
  const [data, setData] = useState<Record<TabId, any[]>>({ tipos: [], locais: [], materiais: [], cargos: [], colaboradores: [], permissions: [] });
  const [loadingTab, setLoadingTab] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<any>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'erro'; msg: string } | null>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Estados para o Modal de Confirmação
  const [showConfirm, setShowConfirm] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<any>(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const endpointMap: Record<TabId, string> = {
    tipos: 'tipos-materiais', locais: 'locais', materiais: 'materiais', cargos: 'cargos', colaboradores: 'colaboradores', permissions: 'cargos'
  };

  const fetchTab = useCallback(async (tab: TabId) => {
    // Se já temos dados para esta aba e NÃO estamos salvando nada, usamos o cache
    const isSaving = submitting || savingEdit;
    if (data[tab].length > 0 && !isSaving) {
       if (data.tipos.length > 0 && data.cargos.length > 0) return;
    }

    setLoadingTab(true);
    const toFetch = new Set([tab, 'tipos' as TabId, 'cargos' as TabId]);
    const needed = [...toFetch].filter(t => data[t].length === 0 || t === tab || isSaving);

    await Promise.all(needed.map(async t => {
      try {
        const res = await fetch(`${API}/${endpointMap[t]}`, {
          headers: { 'x-user-id': String(user?.id) }
        });
        const json = await res.json();
        setData(prev => ({ ...prev, [t]: Array.isArray(json) ? json : [] }));
      } catch { /* silencioso */ }
    }));
    setLoadingTab(false);
  }, [user?.id, data, submitting, savingEdit]);

  useEffect(() => {
    if (activeTab === 'permissions') {
      fetchTab('cargos');
    } else {
      fetchTab(activeTab);
    }
  }, [activeTab, fetchTab]);

  const showFeedback = (type: 'ok' | 'erro', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleAdd = async (vals: Record<string, string>) => {
    setSubmitting(true);
    const tab = activeTab;
    try {
      const payload =
        tab === 'materiais'    ? { sku_codigo: vals.sku_codigo, descricao: vals.descricao, tipo_id: Number(vals.tipo_id) } :
        tab === 'colaboradores'? { nome: vals.nome, cargo_id: Number(vals.cargo_id), senha: vals.senha } :
                                 { nome: vals.nome };

      const res = await fetch(`${API}/${endpointMap[tab]}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erro || 'Erro desconhecido');
      showFeedback('ok', json.message || 'Cadastrado!');
      fetchTab(tab);
    } catch (err: any) { showFeedback('erro', err.message); }
    setSubmitting(false);
  };

  const handleUpdate = async (id: any, vals: Record<string, string>) => {
    setSavingEdit(true);
    const tab = activeTab;
    try {
      const ep = tab === 'materiais' ? `materiais/${id}` : `${endpointMap[tab]}/${id}`;
      const payload =
        tab === 'materiais'    ? { sku_codigo: vals.sku_codigo, descricao: vals.descricao, tipo_id: Number(vals.tipo_id) } :
        tab === 'colaboradores'? { nome: vals.nome, cargo_id: Number(vals.cargo_id), ...(vals.senha ? { senha: vals.senha } : {}) } :
                                 { nome: vals.nome };

      const res = await fetch(`${API}/${ep}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erro || 'Erro desconhecido');
      showFeedback('ok', json.message || 'Atualizado!');
      setEditingId(null);
      fetchTab(tab);
    } catch (err: any) { showFeedback('erro', err.message); }
    setSavingEdit(false);
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    const tab = activeTab;
    const ep = tab === 'materiais' ? `materiais/${itemToDelete}` : `${endpointMap[tab]}/${itemToDelete}`;
    try {
      const res = await fetch(`${API}/${ep}`, { 
        method: 'DELETE',
        headers: { 'x-user-id': String(user?.id) }
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erro || 'Erro ao remover item');
      showFeedback('ok', json.message);
      fetchTab(tab);
    } catch (err: any) { showFeedback('erro', err.message); }
    setItemToDelete(null);
  };

  const displayConfig: Record<string, { labelKey: string; idKey: string }> = {
    tipos:         { labelKey: 'nome',      idKey: 'id' },
    locais:        { labelKey: 'nome',      idKey: 'id' },
    cargos:        { labelKey: 'nome',      idKey: 'id' },
    materiais:     { labelKey: 'descricao', idKey: 'sku_codigo' },
    colaboradores: { labelKey: 'nome',      idKey: 'id' },
    permissions:   { labelKey: 'nome',      idKey: 'id' },
  };

  const handleUpdateCargoPerms = async (cargoId: number, perms: string) => {
    setSavingEdit(true);
    try {
      const res = await fetch(`${API}/cargos/${cargoId}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify({ permissoes: perms }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erro);
      showFeedback('ok', 'Acessos atualizados!');
      fetchTab('cargos');
    } catch (err: any) { showFeedback('erro', err.message); }
    setSavingEdit(false);
  };

  const items = data[activeTab];
  const { labelKey, idKey } = displayConfig[activeTab];

  return (
    <div style={{ maxWidth: '900px', width: '100%' }}>

      {/* TÍTULO */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: isMobile ? '20px' : '32px' }}>
        <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
          <Settings size={isMobile ? 20 : 24} />
        </div>
        <div>
          <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Cadastros</h1>
          {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Gerencie os dados base do sistema.</p>}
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
          {feedback.type === 'ok' ? '✅' : '❌'} {feedback.msg}
        </div>
      )}

      {/* TABS */}
      <div style={{ 
          display: 'flex', 
          gap: '4px', 
          borderBottom: '1px solid var(--border-surface)', 
          marginBottom: '24px',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          WebkitOverflowScrolling: 'touch'
      }} className="hide-scrollbar">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 18px',
            background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            fontWeight: activeTab === t.id ? 600 : 500, fontSize: '0.9rem',
            color: activeTab === t.id ? 'var(--brand-vivo)' : 'var(--text-dominant)',
            borderBottom: activeTab === t.id ? '2px solid var(--brand-vivo)' : '2px solid transparent',
            marginBottom: '-1px', transition: 'all 0.2s ease', whiteSpace: 'nowrap'
          }}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* CARD */}
      <div className="surface-card" style={{ padding: isMobile ? '20px' : '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600 }}>
            {tabs.find(t => t.id === activeTab)?.label}
            <span style={{ marginLeft: '10px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '20px', fontSize: '0.75rem', padding: '2px 10px' }}>
              {items.length}
            </span>
          </h2>
          <button onClick={() => fetchTab(activeTab)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}>
            <RefreshCw size={16} />
          </button>
        </div>

        {/* CONTEÚDO DINÂMICO DA ABA */}
        {activeTab === 'permissions' ? (
          <PermissionsManager 
            cargos={data.cargos} 
            onSave={(cargoId, perms) => handleUpdateCargoPerms(cargoId, perms)}
            saving={savingEdit}
          />
        ) : (
          <>
            {/* FORM ADIÇÃO */}
            <AddForm
              key={activeTab}
              tab={activeTab}
              tipos={data.tipos}
              cargos={data.cargos}
              onSubmit={handleAdd}
              submitting={submitting}
              isMobile={isMobile}
            />

            {/* LISTA */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '16px' }}>
              {loadingTab && <div style={{ textAlign: 'center', padding: '20px', color: 'gray' }}><Loader2 size={20} className="spin" /></div>}
              {!loadingTab && items.length === 0 && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Nenhum registro encontrado.</p>}
              {!loadingTab && items.map((item) => {
                const rowId = item[idKey] ?? item.sku_codigo;
                return editingId === rowId ? (
                  <EditRow
                    key={rowId}
                    item={item}
                    tab={activeTab}
                    tipos={data.tipos}
                    cargos={data.cargos}
                    onSave={handleUpdate}
                    onCancel={() => setEditingId(null)}
                    saving={savingEdit}
                    isMobile={isMobile}
                  />
                ) : (
                  <ItemRow
                    key={rowId}
                    item={item}
                    tab={activeTab}
                    labelKey={labelKey}
                    idKey={idKey}
                    onEdit={() => setEditingId(rowId)}
                    onDelete={() => {
                      setItemToDelete(rowId);
                      setShowConfirm(true);
                    }}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ConfirmModal para Exclusão Premium */}
      <ConfirmModal
        show={showConfirm}
        onClose={() => {
          setShowConfirm(false);
          setItemToDelete(null);
        }}
        onConfirm={handleDelete}
        title="Confirmar Remoção"
        message="Tem certeza que deseja remover este item? Ele será desativado mas o histórico será preservado conforme as normas de auditoria."
        confirmText="Sim, Remover"
        cancelText="Voltar"
        type="danger"
      />
    </div>
  );
};

// ─── GESTÃO DINÂMICA DE PERMISSÕES (ACL) ───────────────────
function PermissionsManager({ cargos, onSave, saving }: { 
  cargos: any[]; 
  onSave: (cargoId: number, perms: string) => void;
  saving: boolean;
}) {
  const [selectedCargoId, setSelectedCargoId] = useState<number | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

  useEffect(() => {
    if (cargos && cargos.length > 0 && !selectedCargoId) {
      const firstNonTotal = cargos.find((c: any) => c.permissoes !== 'TOTAL') || cargos[0];
      if (firstNonTotal) {
        setSelectedCargoId(firstNonTotal.id);
        const p = firstNonTotal.permissoes ? String(firstNonTotal.permissoes).split(',') : [];
        setSelectedPerms(p);
      }
    }
  }, [cargos, selectedCargoId]);

  const handleSelectCargo = (cargo: any) => {
    setSelectedCargoId(cargo.id);
    const p = cargo.permissoes ? cargo.permissoes.split(',') : [];
    setSelectedPerms(p);
  };

  const togglePerm = (id: string) => {
    setSelectedPerms(prev => 
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  const currentCargo = cargos.find((c: any) => c.id === selectedCargoId);
  const isTotal = currentCargo?.permissoes === 'TOTAL';

  // Agrupamento por categorias com verificação de segurança
  const safeFeatures = Array.isArray(SYSTEM_FEATURES) ? SYSTEM_FEATURES : [];
  const categories = Array.from(new Set(safeFeatures.map(f => f.categoria)));

  if (!cargos || cargos.length === 0) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'gray' }}>
        <Loader2 size={32} className="spin" style={{ marginBottom: '16px' }} />
        <p>Carregando lista de cargos para configuração...</p>
      </div>
    );
  }

  return (
    <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ padding: '16px', backgroundColor: 'var(--bg-dominant)', borderRadius: '12px', border: '1px solid var(--border-surface)' }}>
        <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'gray', display: 'block', marginBottom: '8px' }}>Selecione o Cargo para Configurar:</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {cargos.map((c: any) => (
            <button 
              key={c.id}
              onClick={() => handleSelectCargo(c)}
              style={{
                padding: '8px 16px', borderRadius: '20px', border: '1px solid var(--border-surface)',
                backgroundColor: selectedCargoId === c.id ? 'var(--brand-vivo)' : 'transparent',
                color: selectedCargoId === c.id ? '#fff' : 'var(--text-dominant)',
                fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
              }}
            >
              {c?.nome || 'Cargo sem nome'} {c.permissoes === 'TOTAL' && '⭐️'}
            </button>
          ))}
        </div>
      </div>

      {selectedCargoId && (
        <div className="animate-fade-in">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Permissões de {currentCargo?.nome || 'Cargo Selecionado'}</h3>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'gray' }}>Marque as telas e fluxos que este cargo pode acessar.</p>
            </div>
            {!isTotal && (
              <button 
                onClick={() => onSave(selectedCargoId, selectedPerms.join(','))}
                disabled={saving}
                style={{
                  padding: '10px 20px', borderRadius: '8px', backgroundColor: 'var(--brand-vivo)',
                  color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', marginLeft: '10px'
                }}
              >
                {saving ? <Loader2 size={16} className="spin" /> : <ShieldCheck size={18} />}
                Salvar Acessos
              </button>
            )}
          </div>

          {isTotal ? (
            <div style={{ padding: '40px', textAlign: 'center', backgroundColor: 'var(--bg-dominant)', borderRadius: '12px', border: '1px dashed var(--brand-vivo)' }}>
              <ShieldCheck size={48} color="var(--brand-vivo)" style={{ marginBottom: '16px', opacity: 0.5 }} />
              <h4 style={{ margin: '0 0 8px 0' }}>Super Administrador (TOTAL)</h4>
              <p style={{ margin: 0, color: 'gray', fontSize: '0.9rem' }}>Este cargo possui acesso irrestrito a todas as funcionalidades do sistema e não pode ser limitado.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {categories.map(cat => (
                <div key={cat}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand-vivo)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px', borderLeft: '3px solid var(--brand-vivo)', paddingLeft: '10px' }}>
                    {cat}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '10px' }}>
                    {safeFeatures.filter(f => f.categoria === cat).map(feature => (
                      <div 
                        key={feature.id}
                        onClick={() => togglePerm(feature.id)}
                        style={{
                          padding: '12px', borderRadius: '10px', border: '1.2px solid var(--border-surface)',
                          backgroundColor: selectedPerms.includes(feature.id) ? 'var(--brand-vivo-light)' : 'transparent',
                          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px',
                          transition: 'all 0.2s', borderColor: selectedPerms.includes(feature.id) ? 'var(--brand-vivo)' : 'var(--border-surface)'
                        }}
                      >
                        <div style={{
                          width: '18px', height: '18px', borderRadius: '4px', border: '1.5px solid var(--brand-vivo)',
                          backgroundColor: selectedPerms.includes(feature.id) ? 'var(--brand-vivo)' : 'transparent',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                          {selectedPerms.includes(feature.id) && <Check size={12} color="white" strokeWidth={3} />}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{feature.label}</div>
                          <div style={{ fontSize: '0.7rem', color: 'gray', lineHeight: 1.2 }}>{feature.descricao}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
