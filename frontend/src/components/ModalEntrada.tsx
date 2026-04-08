import React, { useState, useEffect } from 'react';
import { X, Package, Barcode, MapPin, Loader2, Plus, AlertCircle, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { normalizeSerial } from '../utils';

const API = API_BASE_URL;

interface ModalEntradaProps {
  show: boolean;
  onClose: () => void;
  onSuccess: () => void;
  materialInicial?: string;
  serialForcado?: string;
  localForcado?: string; // Novo: p/ pre-selecionar o local na auditoria
}

export const ModalEntrada: React.FC<ModalEntradaProps> = ({ show, onClose, onSuccess, materialInicial, serialForcado, localForcado }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState({
    serial: serialForcado || '',
    sku_codigo: materialInicial || '',
    local_id: localForcado || ''
  });

  const [locais, setLocais] = useState<any[]>([]);
  const [materiais, setMateriais] = useState<any[]>([]);

  useEffect(() => {
    if (show) {
      fetchData();
      setData(prev => ({ 
        ...prev, 
        sku_codigo: materialInicial || '',
        local_id: localForcado || prev.local_id,
        serial: serialForcado || prev.serial 
      }));
    }
  }, [show, materialInicial, serialForcado]);

  const fetchData = async () => {
    try {
      const [rLocais, rMateriais] = await Promise.all([
        fetchWithAuth(`${API}/cadastros/locais`),
        fetchWithAuth(`${API}/cadastros/materiais`)
      ]);
      const dLocais = await rLocais.json();
      const dMateriais = await rMateriais.json();
      setLocais(Array.isArray(dLocais) ? dLocais : []);
      setMateriais(Array.isArray(dMateriais) ? dMateriais : []);
    } catch {
      showToast('Erro ao carregar dados auxiliares.', 'error');
    }
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    
    let serialFinal = data.serial.trim().toUpperCase();
    // Normalização Inteligente de ICCID
    if (serialFinal.startsWith('89') && serialFinal.length >= 19) {
      serialFinal = serialFinal.substring(2);
    }

    if (!serialFinal || !data.sku_codigo) {
      showToast('Preencha Serial e Material.', 'warning');
      return;
    }

    setLoading(true);
    try {
      // Validar se o SKU digitado/selecionado existe na base
      const materialValido = materiais.find(m => m.sku_codigo === data.sku_codigo.toUpperCase());
      if (!materialValido) {
        showToast('Selecione um material válido da lista.', 'warning');
        setLoading(false);
        return;
      }

      const res = await fetchWithAuth(`${API}/registros/estoque/entrada`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serial: data.serial,
          sku: materialValido.sku_codigo, // Backend espera 'sku'
          local_id: data.local_id || null,
          colab_id: user?.id, // Backend espera 'colab_id'
          autor_id: user?.id
        })
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.erro || 'Erro ao registrar entrada.');

      showToast(`Item ${data.serial} adicionado ao estoque!`, 'success');
      onSuccess();
      onClose();
      setData({ serial: '', sku_codigo: '', local_id: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  if (!show) return null;

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
    }}>
      <div className="modal-content animate-fade-in" style={{
        backgroundColor: 'var(--bg-surface)', borderRadius: '16px',
        width: '90%', maxWidth: '450px', padding: '24px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
             <Package size={20} color="var(--brand-vivo)" />
             <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Entrada de Item</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}><X /></button>
        </div>

        <form onSubmit={handleSalvar} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'gray', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
              <Barcode size={14} /> Código Serial (Único)
            </label>
            <input 
              autoFocus
              value={data.serial}
              onChange={e => {
                const val = normalizeSerial(e.target.value);
                setData({ ...data, serial: val });
              }}
              placeholder="Ex: 89551234..."
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none' }}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'gray', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
              <Search size={14} /> Selecione o Material (ou Bipe SKU)
            </label>
            <div style={{ position: 'relative' }}>
              <input 
                value={data.sku_codigo ? materiais.find(m => m.sku_codigo === data.sku_codigo)?.descricao || data.sku_codigo : data.sku_codigo}
                onChange={e => {
                  const val = e.target.value.toUpperCase();
                  setData({ ...data, sku_codigo: val });
                  // Auto-seleção se o SKU for exato
                  const match = materiais.find(m => m.sku_codigo === val);
                  if (match) setData({ ...data, sku_codigo: match.sku_codigo });
                }}
                onFocus={() => { if(!data.sku_codigo) setData({...data, sku_codigo: ''}) }}
                placeholder="Busque por Nome ou Bipe o SKU..."
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none' }}
              />
              
              {/* LISTA DE RESULTADOS FILTRADA (Exibida se não houver seleção exata) */}
              {(!materiais.some(m => m.sku_codigo === data.sku_codigo)) && data.sku_codigo.length >= 2 && (
                <div style={{ 
                  position: 'absolute', top: '100%', left: 0, right: 0, 
                  maxHeight: '200px', overflowY: 'auto', backgroundColor: 'var(--bg-surface)', 
                  border: '1px solid var(--border-surface)', borderRadius: '8px', zIndex: 1100,
                  boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', marginTop: '4px'
                }}>
                  {materiais
                    .filter(m => 
                      m.descricao.toUpperCase().includes(data.sku_codigo.toUpperCase()) || 
                      m.sku_codigo.toUpperCase().includes(data.sku_codigo.toUpperCase())
                    )
                    .slice(0, 15)
                    .map(m => (
                      <div 
                        key={m.sku_codigo}
                        onClick={() => setData({ ...data, sku_codigo: m.sku_codigo })}
                        style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border-surface)', fontSize: '0.85rem' }}
                        className="material-option"
                      >
                        <div style={{ fontWeight: 700 }}>{m.descricao}</div>
                        <div style={{ fontSize: '0.7rem', color: 'gray' }}>SKU: {m.sku_codigo}</div>
                      </div>
                    ))
                  }
                </div>
              )}
            </div>
            <style>{`
              .material-option:hover { background-color: var(--brand-vivo-light); color: var(--brand-vivo); }
            `}</style>
          </div>

          <div>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'gray', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
              <MapPin size={14} /> Local de Armazenamento <span style={{ fontWeight: 400, opacity: 0.7 }}>(Opcional)</span>
            </label>
            <select 
              value={data.local_id}
              onChange={e => setData({ ...data, local_id: e.target.value })}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none' }}
            >
              <option value="">Sem local específico</option>
              {locais.map(l => (
                <option key={l.id} value={l.id}>{l.nome}</option>
              ))}
            </select>
          </div>

          <div style={{ padding: '12px', backgroundColor: 'var(--brand-vivo-light)', borderRadius: '10px', fontSize: '0.78rem', color: 'var(--brand-vivo)', display: 'flex', gap: '10px', marginTop: '8px' }}>
             <AlertCircle size={16} style={{ flexShrink: 0 }} />
             <span>A RN-03 impede a alteração posterior da associação entre Serial e SKU. Verifique os dados antes de salvar.</span>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            style={{ marginTop: '12px', padding: '14px', borderRadius: '10px', backgroundColor: 'var(--brand-vivo)', color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
          >
            {loading ? <Loader2 size={20} className="spin" /> : <Plus size={20} />} Confirmar Entrada
          </button>
        </form>
      </div>
    </div>
  );
};
