import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Package, X, Search, Hash, CheckCircle2, Barcode, Plus, AlertCircle, Loader2, ChevronDown 
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api';
import { useToast } from '../context/ToastContext';

const API = API_BASE_URL;

interface Material { id: number; sku_codigo: string; descricao: string; tipo_id: number; }
interface MaterialTipo { id: number; nome: string; }

interface ModalEntradaProps {
  show: boolean;
  onClose: () => void;
  materiais: Material[];
  tipos: MaterialTipo[];
  onSuccess: () => void;
  initialSerial?: string; // Novo: para preencher o serial automaticamente
}

export const ModalEntrada: React.FC<ModalEntradaProps> = ({
  show, onClose, materiais, tipos, onSuccess, initialSerial
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [sku, setSku] = useState('');
  const [debouncedSku, setDebouncedSku] = useState('');
  const [seriais, setSeriais] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSugg, setShowSugg] = useState(false);
  const [selectedMat, setSelectedMat] = useState<Material | null>(null);

  // Novo material
  const [showNovoMat, setShowNovoMat] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoTipo, setNovoTipo] = useState('');
  const [loadingMat, setLoadingMat] = useState(false);
  const [matSalvo, setMatSalvo] = useState(false);

  const skuRef = useRef<HTMLInputElement>(null);
  const serialRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (show) { 
      setSku(''); 
      setSeriais(initialSerial || ''); 
      setSelectedMat(null); 
      setShowNovoMat(false); 
      setMatSalvo(false); 
    }
  }, [show, initialSerial]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSku(sku), 180);
    return () => clearTimeout(t);
  }, [sku]);

  const suggestions = useMemo(() => {
    if (!showSugg || debouncedSku.length < 2) return [];
    const q = debouncedSku.toUpperCase();
    return materiais.filter(m =>
      m.sku_codigo.toUpperCase().includes(q) || m.descricao.toUpperCase().includes(q)
    ).slice(0, 6);
  }, [debouncedSku, materiais, showSugg]);

  const parsedSeriais = useMemo(() =>
    seriais.split('\n').map(s => s.trim()).filter(s => s !== ''),
    [seriais]);

  const selectMat = (m: Material) => {
    setSku(m.sku_codigo);
    setSelectedMat(m);
    setShowSugg(false);
    setTimeout(() => serialRef.current?.focus(), 100);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku || parsedSeriais.length === 0) return;

    const mat = materiais.find(m => m.sku_codigo.toUpperCase() === sku.toUpperCase());
    if (!mat) { setShowNovoMat(true); return; }

    setLoading(true);
    try {
      const res = await fetch(`${API}/registros/estoque/entrada-lote`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify({ sku: sku.toUpperCase(), seriais: parsedSeriais, colab_id: user?.id, autor_id: user?.id }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.erro || 'Erro ao registrar entrada.');
      }
      onSuccess();
      showToast('Entrada registrada com sucesso!', 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSalvarMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingMat(true);
    try {
      const res = await fetch(`${API}/cadastros/materiais`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id)
        },
        body: JSON.stringify({ sku_codigo: sku.toUpperCase(), descricao: novoNome, tipo_id: Number(novoTipo) }),
      });
      if (!res.ok) throw new Error('Erro ao cadastrar material.');
      showToast('Material cadastrado com sucesso!', 'success');
      setMatSalvo(true);
      setShowNovoMat(false);
      
      const novoM = { id: Date.now(), sku_codigo: sku.toUpperCase(), descricao: novoNome, tipo_id: Number(novoTipo) };
      materiais.push(novoM);
      setSelectedMat(novoM);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoadingMat(false);
    }
  };

  if (!show) return null;

  const overlayStyle: React.CSSProperties = {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.65)', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    zIndex: 2000, backdropFilter: 'blur(6px)',
  };

  return (
    <div style={overlayStyle}>
      <div style={{ width: '100%', maxWidth: '560px', margin: '16px', position: 'relative' }}>
        <div className="surface-card" style={{ padding: 0, overflow: 'visible', borderRadius: '16px' }}>
          <div style={{ padding: '24px 28px 20px', borderBottom: '1px solid var(--border-surface)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '10px' }}>
                <Package size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>Entrada de Mercadoria</h2>
                <p style={{ fontSize: '0.8rem', color: 'gray', margin: 0 }}>Registre a chegada de novos itens ao estoque</p>
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray', padding: '4px', borderRadius: '6px' }}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ padding: '24px 28px 28px' }}>
            <div style={{ marginBottom: '20px', position: 'relative' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'gray' }}>
                <Hash size={13} /> Material (SKU)
              </label>

              {selectedMat ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--brand-vivo-light)', border: '1.5px solid var(--brand-vivo)', cursor: 'pointer' }}
                  onClick={() => { setSelectedMat(null); setSku(''); setTimeout(() => skuRef.current?.focus(), 50); }}>
                  <CheckCircle2 size={18} color="var(--brand-vivo)" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--brand-vivo)' }}>{selectedMat.sku_codigo}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--brand-vivo)', opacity: 0.75 }}>{selectedMat.descricao}</div>
                  </div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--brand-vivo)', opacity: 0.6 }}>clique para trocar</span>
                </div>
              ) : (
                <>
                  <div style={{ position: 'relative' }}>
                    <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'gray', pointerEvents: 'none' }} />
                    <input
                      ref={skuRef}
                      value={sku}
                      onChange={e => { setSku(e.target.value); setShowSugg(true); }}
                      onFocus={() => setShowSugg(true)}
                      onBlur={() => setTimeout(() => setShowSugg(false), 150)}
                      placeholder="Digite SKU ou descrição..."
                      autoFocus
                      style={{ width: '100%', padding: '12px 12px 12px 38px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none', boxSizing: 'border-box', fontSize: '0.9rem' }}
                    />
                  </div>
                  {suggestions.length > 0 && (
                    <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', marginTop: '4px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-surface)', borderRadius: '10px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 20, overflow: 'hidden' }}>
                      {suggestions.map((s, i) => (
                        <div key={s.id} onMouseDown={() => selectMat(s)}
                          style={{ padding: '11px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: i < suggestions.length - 1 ? '1px solid var(--border-surface)' : 'none' }}
                          className="suggestion-item">
                          <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'var(--brand-vivo-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Package size={16} color="var(--brand-vivo)" />
                          </div>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{s.sku_codigo}</div>
                            <div style={{ fontSize: '0.73rem', color: 'gray', marginTop: '1px' }}>{s.descricao}</div>
                          </div>
                        </div>
                      ))}
                      <div onMouseDown={() => { setShowSugg(false); setShowNovoMat(true); }}
                        style={{ padding: '11px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', borderTop: '1px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)' }}
                        className="suggestion-item">
                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(16,185,129,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Plus size={16} color="var(--success)" />
                        </div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--success)' }}>Cadastrar "{sku}" como novo material</div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'gray' }}>
                <Barcode size={13} /> Seriais
                {parsedSeriais.length > 0 && (
                  <span style={{ marginLeft: 'auto', fontSize: '0.78rem', fontWeight: 700, color: 'var(--brand-vivo)', backgroundColor: 'var(--brand-vivo-light)', padding: '2px 8px', borderRadius: '20px' }}>
                    {parsedSeriais.length} {parsedSeriais.length === 1 ? 'item' : 'itens'}
                  </span>
                )}
              </label>
              <textarea
                ref={serialRef}
                value={seriais}
                onChange={e => setSeriais(e.target.value)}
                placeholder="Cole ou bipe os seriais aqui. Um por linha."
                rows={7}
                style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none', fontFamily: 'monospace', fontSize: '0.85rem', resize: 'vertical', lineHeight: 1.6, boxSizing: 'border-box' }}
              />
            </div>

            {matSalvo && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(16,185,129,0.12)', marginBottom: '16px', fontSize: '0.82rem', color: 'var(--success)' }}>
                <CheckCircle2 size={16} /> Material cadastrado com sucesso!
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !sku || parsedSeriais.length === 0}
              className="btn-primary"
              style={{ width: '100%', padding: '14px', fontSize: '0.95rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              {loading ? <Loader2 className="spin" size={20} /> : <><Plus size={18} /> Confirmar Entrada ({parsedSeriais.length} {parsedSeriais.length === 1 ? 'item' : 'itens'})</>}
            </button>
          </form>
        </div>

        {showNovoMat && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: '16px', overflow: 'hidden', zIndex: 10 }}>
            <div className="surface-card" style={{ height: '100%', padding: '28px', display: 'flex', flexDirection: 'column', borderRadius: '16px' }}>
              <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
                <div style={{ padding: '8px', backgroundColor: 'rgba(245,158,11,0.15)', borderRadius: '10px', color: '#f59e0b', flexShrink: 0 }}>
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>SKU não encontrado</h3>
                  <p style={{ color: 'gray', fontSize: '0.82rem', marginTop: '4px' }}>
                    Cadastre <strong>{sku.toUpperCase()}</strong> antes de prosseguir com a entrada.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSalvarMaterial} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'gray' }}>SKU</label>
                  <input value={sku.toUpperCase()} disabled style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'gray', fontFamily: 'monospace', fontWeight: 700, boxSizing: 'border-box', opacity: 0.7 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'gray' }}>Descrição do Produto</label>
                  <input value={novoNome} onChange={e => setNovoNome(e.target.value)} placeholder="Ex: IPHONE 16 PRO MAX 256GB PRETO" required autoFocus style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none', fontSize: '0.9rem', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'gray' }}>Tipo de Produto</label>
                  <div style={{ position: 'relative' }}>
                    <select 
                      value={novoTipo} 
                      onChange={e => setNovoTipo(e.target.value)} 
                      required 
                      style={{ 
                        width: '100%', 
                        padding: '10px 36px 10px 12px', 
                        borderRadius: '8px', 
                        border: '1.5px solid var(--border-surface)', 
                        backgroundColor: 'var(--bg-dominant)', 
                        color: 'var(--text-dominant)', 
                        outline: 'none', 
                        cursor: 'pointer', 
                        appearance: 'none', 
                        boxSizing: 'border-box', 
                        fontSize: '0.9rem' 
                      }}
                    >
                      <option value="" style={{ color: 'gray' }}>Selecione o tipo...</option>
                      {tipos.map(t => (
                        <option key={t.id} value={t.id.toString()} style={{ color: 'var(--text-dominant)', backgroundColor: 'var(--bg-surface)' }}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'gray' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '10px', marginTop: 'auto' }}>
                  <button type="button" onClick={() => setShowNovoMat(false)} className="btn-secondary" style={{ flex: 1, padding: '12px' }}>Cancelar</button>
                  <button type="submit" disabled={loadingMat} className="btn-primary" style={{ flex: 2, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    {loadingMat ? <Loader2 className="spin" size={18} /> : <><CheckCircle2 size={18} /> Cadastrar Material</>}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
      <style>{`
        .suggestion-item:hover { background-color: var(--brand-vivo-light); }
        .suggestion-item:hover * { color: var(--brand-vivo) !important; }
      `}</style>
    </div>
  );
};
