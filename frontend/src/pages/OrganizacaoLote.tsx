import { useState, useEffect, useMemo } from 'react';
import { 
  Boxes, Search, MapPin, Barcode, Loader2, CheckCircle2, AlertCircle, 
  ArrowRight, Plus, Trash2, RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL } from '../api';
import { ModalEntrada } from '../components/ModalEntrada';

const API = API_BASE_URL;

interface Local { id: number; nome: string; }
interface Material { id: number; sku_codigo: string; descricao: string; tipo_id: number; }
interface MaterialTipo { id: number; nome_tipo: string; }

interface ItemVerificado {
  serial: string;
  existe: boolean;
  sku_codigo?: string;
  material_descricao?: string;
  status_nome?: string;
  status_id?: number;
  local_nome?: string;
}

export const OrganizacaoLote = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [loading, setLoading] = useState(false);
  const [moving, setMoving] = useState(false);
  
  const [locais, setLocais] = useState<Local[]>([]);
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [tipos, setTipos] = useState<MaterialTipo[]>([]);
  const [selectedLocalId, setSelectedLocalId] = useState('');
  const [seriaisInput, setSeriaisInput] = useState('');
  
  const [resultados, setResultados] = useState<ItemVerificado[]>([]);
  const [showModalEntrada, setShowModalEntrada] = useState(false);
  const [serialParaCadastrar, setSerialParaCadastrar] = useState<string | undefined>(undefined);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    fetchBaseData();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchBaseData = async () => {
    try {
      const [lRes, mRes, tRes] = await Promise.all([
        fetch(`${API}/cadastros/locais`),
        fetch(`${API}/cadastros/materiais`),
        fetch(`${API}/cadastros/tipos-materiais`)
      ]);
      setLocais(await lRes.json());
      setMateriais(await mRes.json());
      setTipos(await tRes.json());
    } catch (err) {
      console.error("Erro ao carregar dados base:", err);
    }
  };

  const seriaisUnicos = useMemo(() => 
    seriaisInput.split('\n').map((s: string) => s.trim().toUpperCase()).filter((s: string) => s !== ''),
    [seriaisInput]
  );

  const handleVerificar = async () => {
    if (seriaisUnicos.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch(`${API}/registros/estoque/verificar-lote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seriais: seriaisUnicos })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Erro ao verificar lote');
      
      setResultados(data);
      showToast('Lote verificado com sucesso!', 'success');

      // Regra de Negócio: Abrir modal automaticamente para o primeiro não encontrado
      const primeiroNovo = data.find((r: ItemVerificado) => !r.existe);
      if (primeiroNovo) {
        setSerialParaCadastrar(primeiroNovo.serial);
        setShowModalEntrada(true);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(true); 
      setTimeout(() => setLoading(false), 300);
    }
  };

  const handleMoverTudo = async () => {
    if (!selectedLocalId) {
      alert("Selecione um local de destino.");
      return;
    }
    const prontosParaMover = resultados.filter((r: ItemVerificado) => r.existe && r.status_id === 1).map((r: ItemVerificado) => r.serial);
    if (prontosParaMover.length === 0) {
      showToast('Nenhum item válido para movimentação.', 'warning');
      return;
    }

    setMoving(true);
    try {
      const res = await fetch(`${API}/registros/estoque/alterar-local-lote`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(user?.id) 
        },
        body: JSON.stringify({ 
          seriais: prontosParaMover, 
          novoLocalId: Number(selectedLocalId),
          colab_id: user?.id,
          autor_id: user?.id
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Erro ao mover itens');
      
      showToast(data.message || 'Itens reorganizados!', 'success');
      setResultados([]);
      setSeriaisInput('');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setMoving(false);
    }
  };

  const itemsPorStatus = useMemo(() => {
    return {
      ok: resultados.filter((r: ItemVerificado) => r.existe && r.status_id === 1),
      novos: resultados.filter((r: ItemVerificado) => !r.existe),
      bloqueados: resultados.filter((r: ItemVerificado) => r.existe && r.status_id !== 1)
    };
  }, [resultados]);

  return (
    <div style={{ padding: isMobile ? '16px' : '32px', maxWidth: '1200px', margin: '0 auto' }} className="animate-fade-in">
      <style>{`
        .suggestion-item:hover { background-color: var(--brand-vivo-light); }
        .suggestion-item:hover * { color: var(--brand-vivo) !important; }
      `}</style>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexDirection: isMobile ? 'column' : 'row', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '10px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '12px' }}>
            <Boxes size={28} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>Organização de Estoque em Lote</h1>
            <p style={{ fontSize: '0.88rem', color: 'gray', margin: 0 }}>Validar e mover múltiplos seriais de uma só vez</p>
          </div>
        </div>
        
        {resultados.length > 0 && (
          <button onClick={() => { setResultados([]); setSeriaisInput(''); }} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <RefreshCw size={16} /> Novo Lote
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '380px 1fr', gap: '24px' }}>
        <div className="surface-card" style={{ padding: '24px', height: 'fit-content', position: 'sticky', top: '24px' }}>
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: 'gray', textTransform: 'uppercase', marginBottom: '8px' }}>
              <MapPin size={12} style={{ marginRight: '4px' }} /> Local de Destino
            </label>
            <select 
              value={selectedLocalId}
              onChange={e => setSelectedLocalId(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none' }}
            >
              <option value="">Selecione o local...</option>
              {locais.map((l: Local) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </select>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', fontWeight: 800, color: 'gray', textTransform: 'uppercase', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center' }}><Barcode size={12} style={{ marginRight: '4px' }} /> Scanear Seriais</div>
              {seriaisUnicos.length > 0 && <span style={{ color: 'var(--brand-vivo)' }}>{seriaisUnicos.length} un.</span>}
            </label>
            <textarea 
              value={seriaisInput}
              onChange={e => setSeriaisInput(e.target.value)}
              placeholder="Bipe os seriais aqui..."
              rows={isMobile ? 6 : 10}
              style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none', fontFamily: 'monospace', fontSize: '0.9rem' }}
            />
          </div>

          <button 
            disabled={loading || seriaisUnicos.length === 0}
            onClick={handleVerificar}
            className="btn-primary"
            style={{ width: '100%', padding: '14px', borderRadius: '10px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            {loading ? <Loader2 className="spin" size={20} /> : <><Search size={20} /> Verificar Lote</>}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {resultados.length === 0 ? (
            <div className="surface-card" style={{ padding: '60px 40px', textAlign: 'center', border: '2px dashed var(--border-surface)', backgroundColor: 'transparent' }}>
              <Barcode size={48} color="var(--border-surface)" style={{ marginBottom: '16px' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'gray', margin: 0 }}>Aguardando bipe...</h3>
              <p style={{ color: 'gray', marginTop: '8px' }}>Selecione o local e bipa os seriais para começar a conferência.</p>
            </div>
          ) : (
            <>
              <div className="grid-cards" style={{ gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)' }}>
                <div className="surface-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', borderLeft: '4px solid var(--success)' }}>
                  <div style={{ color: 'var(--success)' }}><CheckCircle2 size={24} /></div>
                  <div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{itemsPorStatus.ok.length}</div>
                    <div style={{ fontSize: '0.75rem', color: 'gray', textTransform: 'uppercase' }}>Disponíveis</div>
                  </div>
                </div>
                <div className="surface-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', borderLeft: '4px solid #f59e0b' }}>
                  <div style={{ color: '#f59e0b' }}><AlertCircle size={24} /></div>
                  <div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{itemsPorStatus.novos.length}</div>
                    <div style={{ fontSize: '0.75rem', color: 'gray', textTransform: 'uppercase' }}>Não Encontrados</div>
                  </div>
                </div>
                <div className="surface-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', borderLeft: '4px solid var(--danger)' }}>
                  <div style={{ color: 'var(--danger)' }}><Trash2 size={24} /></div>
                  <div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{itemsPorStatus.bloqueados.length}</div>
                    <div style={{ fontSize: '0.75rem', color: 'gray', textTransform: 'uppercase' }}>Bloqueados</div>
                  </div>
                </div>
              </div>

              {itemsPorStatus.ok.length > 0 && (
                <div className="surface-card animate-fade-in" style={{ padding: '20px', backgroundColor: 'var(--brand-vivo-light)', border: '1px solid var(--brand-vivo)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexDirection: isMobile ? 'column' : 'row', gap: '16px' }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--brand-vivo)' }}>Pronto para Reorganização</h3>
                    <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--brand-vivo)', opacity: 0.8 }}>Mover {itemsPorStatus.ok.length} itens para <strong>{locais.find((l: Local) => l.id.toString() === selectedLocalId)?.nome || '?'}</strong></p>
                  </div>
                  <button onClick={handleMoverTudo} disabled={moving} className="btn-primary" style={{ padding: '12px 24px', borderRadius: '10px', boxShadow: '0 4px 12px rgba(102,0,153,0.3)' }}>
                    {moving ? <Loader2 className="spin" size={20} /> : <><ArrowRight size={20} /> Confirmar Reorganização</>}
                  </button>
                </div>
              )}

              {itemsPorStatus.novos.length > 0 && (
                <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div style={{ padding: '16px 20px', backgroundColor: 'rgba(245,158,11,0.1)', borderBottom: '1px solid var(--border-surface)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#f59e0b' }}>
                      <Plus size={18} /> Itens não cadastrados no Sistema
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#f59e0b' }}>{itemsPorStatus.novos.length} pendentes</span>
                  </div>
                  <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                    {itemsPorStatus.novos.map((n: ItemVerificado) => (
                      <div key={n.serial} style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-surface)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <code style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--brand-vivo)' }}>{n.serial}</code>
                        <button onClick={() => { setSerialParaCadastrar(n.serial); setShowModalEntrada(true); }} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.75rem', height: '32px' }}>Cadastrar</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {itemsPorStatus.ok.length > 0 && (
                <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-surface)', fontWeight: 700 }}>Itens Identificados</div>
                  <div className="table-container">
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ backgroundColor: 'var(--bg-dominant)', textAlign: 'left', fontSize: '0.75rem', color: 'gray' }}>
                          <th style={{ padding: '12px 20px' }}>SERIAL</th>
                          <th style={{ padding: '12px 20px' }}>DESCRICAO</th>
                          <th style={{ padding: '12px 20px' }}>LOCAL ATUAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {itemsPorStatus.ok.map((o: ItemVerificado) => (
                          <tr key={o.serial} style={{ borderBottom: '1px solid var(--border-surface)', fontSize: '0.85rem' }}>
                            <td style={{ padding: '12px 20px' }}><code style={{ fontWeight: 700 }}>{o.serial}</code></td>
                            <td style={{ padding: '12px 20px' }}>
                              <div style={{ fontWeight: 600 }}>{o.material_descricao}</div>
                              <div style={{ fontSize: '0.7rem', color: 'gray' }}>{o.sku_codigo}</div>
                            </td>
                            <td style={{ padding: '12px 20px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={12} color="gray" /> {o.local_nome || 'Sem local'}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ModalEntrada 
        show={showModalEntrada}
        onClose={() => setShowModalEntrada(false)}
        materiais={materiais}
        tipos={tipos}
        initialSerial={serialParaCadastrar}
        onSuccess={() => handleVerificar()}
      />
    </div>
  );
};
