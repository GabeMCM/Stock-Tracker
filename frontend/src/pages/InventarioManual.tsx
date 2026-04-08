import React, { useState, useEffect, useRef } from 'react';
import { 
  Barcode, CheckCircle2, AlertCircle, Search, 
  Trash2, Save, Loader2, RotateCcw
} from 'lucide-react';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { useToast } from '../context/ToastContext';
import { ModalEntrada } from '../components/ModalEntrada';
import { normalizeSerial } from '../utils';

interface ItemEstoque {
  serial: string;
  sku_codigo: string;
  material_descricao: string;
  local_nome: string;
  conferido?: boolean;
}

export const InventarioManual: React.FC = () => {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  
  const [loading, setLoading] = useState(true);
  const [estoqueSistema, setEstoqueSistema] = useState<ItemEstoque[]>([]);
  const [inputSerial, setInputSerial] = useState('');
  
  // Fila de Espera (Itens bipados que não estão no sistema)
  const [sobras, setSobras] = useState<string[]>([]);
  
  // Controle do Assistente de Resolução
  const [resolvendoSobra, setResolvendoSobra] = useState<string | null>(null);

  // Carregar estoque inicial
  const carregarEstoque = async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/registros/estoque`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setEstoqueSistema(data.map(i => ({ ...i, conferido: false })));
      }

      // CARREGAR SOBRAS PERSISTENTES DO BANCO (FILA GLOBAL)
      const resSobras = await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila`);
      const dSobras = await resSobras.json();
      setSobras(dSobras.filter((s: any) => s.origem_fluxo === 'INVENTARIO').map((s: any) => s.serial));
    } catch {
      showToast('Erro ao carregar base de estoque.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarEstoque();
  }, []);

  // Garantir foco constante no input para o leitor de código de barras (Somente Desktop)
  useEffect(() => {
    if (isMobile()) return; // No mobile o autofoco abre o teclado e atrapalha a navegação

    const timer = setInterval(() => {
      if (document.activeElement?.tagName !== 'INPUT' && 
          document.activeElement?.tagName !== 'SELECT' && 
          !resolvendoSobra) {
        inputRef.current?.focus();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [resolvendoSobra]);

  const handleBip = async (e: React.FormEvent) => {
    e.preventDefault();
    let bipado = inputSerial.trim().toUpperCase();

    // Normalização Inteligente de ICCID
    if (bipado.startsWith('89') && bipado.length >= 19) {
      bipado = bipado.substring(2);
    }
    
    if (!bipado) return;

    // 1. Verifica no sistema (Usando toUpperCase() para garantir compatibilidade com dados legados)
    const index = estoqueSistema.findIndex(i => i.serial.toUpperCase() === bipado);
    
    if (index !== -1) {
      if (estoqueSistema[index].conferido) {
        showToast(`Item ${bipado} já foi conferido anteriormente.`, 'warning');
      } else {
        const novoEstoque = [...estoqueSistema];
        novoEstoque[index].conferido = true;
        setEstoqueSistema(novoEstoque);
        showToast(`✅ Item Identificado: ${bipado}`, 'success');
      }
    } else {
      // 2. É uma sobra -> PERSISTIR NA FILA GLOBAL DO BANCO
      if (!sobras.includes(bipado)) {
        try {
          await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila`, {
            method: 'POST',
            body: JSON.stringify({
              serial: bipado,
              origem: 'INVENTARIO',
              detalhe: `Divergência detectada durante Inventário Manual`,
            })
          });
          setSobras([...sobras, bipado]);
          showToast(`⚠️ Sobra Detectada: ${bipado} (Salvo no banco de dados)`, 'warning');
        } catch {
          showToast('Erro ao salvar sobra no banco.', 'error');
        }
      } else {
        showToast(`Item ${bipado} já está na fila de sobras.`, 'info');
      }
    }

    setInputSerial('');
  };

  const desmarcarItem = (serial: string) => {
    const novoEstoque = [...estoqueSistema];
    const idx = novoEstoque.findIndex(i => i.serial === serial);
    if (idx !== -1) {
      novoEstoque[idx].conferido = false;
      setEstoqueSistema(novoEstoque);
      showToast(`Item ${serial} retornado para pendente.`, 'info');
    }
  };

  const removerSobra = async (s: string) => {
    try {
      await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila/${s}`, { method: 'DELETE' });
      setSobras(sobras.filter(item => item !== s));
      showToast('Item removido da fila persistente.', 'info');
    } catch {
      showToast('Erro ao remover da fila.', 'error');
    }
  };

  // Iniciar resolução da fila
  const proximaSobra = () => {
    if (sobras.length > 0) {
      setResolvendoSobra(sobras[0]);
    } else {
      setResolvendoSobra(null);
      showToast('Todas as sobras foram processadas!', 'success');
    }
  };

  const handleSucessoEntrada = () => {
    // Remove a sobra processada e passa para a próxima
    const restam = sobras.slice(1);
    setSobras(restam);
    if (restam.length > 0) {
      setResolvendoSobra(restam[0]);
    } else {
      setResolvendoSobra(null);
      showToast('Regularização concluída!', 'success');
      carregarEstoque(); // Atualiza a lista principal
    }
  };

  const confers = estoqueSistema.filter(i => i.conferido).length;
  const faltantes = estoqueSistema.filter(i => !i.conferido).length;

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <header style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-dominant)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Barcode size={32} color="var(--brand-vivo)" /> Inventário Manual (Bipagem)
          </h1>
          <p style={{ color: 'gray', marginTop: '4px' }}>Bipe os itens físicos para auditoria em tempo real.</p>
        </div>
        
        <div style={{ display: 'flex', gap: '12px' }}>
           <button 
             onClick={carregarEstoque}
             className="btn-secondary"
             style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
           >
             <Loader2 size={16} className={loading ? 'spin' : ''} /> Recarregar Sistema
           </button>
           {sobras.length > 0 && (
             <button 
               onClick={proximaSobra}
               className="btn-primary"
               style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--brand-vivo)' }}
             >
               <Save size={16} /> Regularizar Sobras ({sobras.length})
             </button>
           )}
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile() ? '1fr' : '1fr 320px', gap: '24px' }}>
        
        {/* COLUNA PRINCIPAL: BIPAGEM */}
        <section>
          <div style={{ 
            backgroundColor: 'var(--bg-surface)', padding: '24px', borderRadius: '16px', 
            border: '1px solid var(--border-surface)', marginBottom: '24px',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'
          }}>
            <form onSubmit={handleBip}>
               <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, marginBottom: '12px', color: 'gray' }}>
                 AGUARDANDO LEITURA... (Bipe o Serial agora)
               </label>
               <input 
                 ref={inputRef}
                 value={inputSerial}
                 onChange={e => setInputSerial(normalizeSerial(e.target.value))}
                 placeholder="O leitor escreverá aqui automaticamente..."
                 disabled={!!resolvendoSobra}
                 style={{ 
                   width: '100%', padding: '18px', fontSize: '1.2rem', fontWeight: 700,
                   borderRadius: '12px', border: '2px solid var(--brand-vivo)',
                   backgroundColor: 'var(--bg-dominant)', color: 'var(--brand-vivo)',
                   outline: 'none', textAlign: 'center', letterSpacing: '2px'
                 }}
               />
            </form>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '20px', padding: '16px', backgroundColor: 'var(--bg-dominant)', borderRadius: '12px' }}>
               <StatCard label="Total Sistema" value={estoqueSistema.length} color="gray" />
               <StatCard label="Identificados" value={confers} color="var(--success)" />
               <StatCard label="Pendente" value={faltantes} color="var(--brand-vivo)" />
               <StatCard label="Sobras (Fora)" value={sobras.length} color="var(--warning)" />
            </div>
          </div>

          {/* LISTA DE CONFERIDOS */}
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border-surface)', overflow: 'hidden' }}>
             <table style={{ width: '100%', borderCollapse: 'collapse' }}>
               <thead style={{ backgroundColor: 'var(--bg-dominant)' }}>
                 <tr>
                   <th style={thStyle}>Status</th>
                   <th style={thStyle}>Serial</th>
                   <th style={thStyle}>Material</th>
                   <th style={thStyle}>Local Sistema</th>
                 </tr>
               </thead>
               <tbody>
                 {estoqueSistema.filter(i => i.conferido || inputSerial === '').slice(0, 100).map(i => (
                   <tr key={i.serial} style={{ borderBottom: '1px solid var(--border-surface)', opacity: i.conferido ? 1 : 0.4 }}>
                      <td style={tdStyle}>
                        {i.conferido ? <CheckCircle2 size={18} color="var(--success)" /> : <Search size={18} color="gray" />}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>{i.serial}</td>
                      <td style={tdStyle}>{i.material_descricao || 'Material s/ descrição'}</td>
                      <td style={tdStyle}>{i.local_nome || 'Não definido'}</td>
                      <td style={tdStyle}>
                        {i.conferido && (
                          <button 
                            onClick={() => desmarcarItem(i.serial)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', opacity: 0.7 }}
                            title="Desmarcar conferência"
                          >
                            <RotateCcw size={14} />
                          </button>
                        )}
                      </td>
                   </tr>
                 ))}
               </tbody>
             </table>
          </div>
        </section>

        {/* COLUNA LATERAL: FILA DE SOBRAS */}
        <aside>
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border-surface)', padding: '20px', position: 'sticky', top: '24px' }}>
             <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
               <AlertCircle size={18} color="var(--warning)" /> Fila de Sobras
             </h3>
             <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
               {sobras.length === 0 ? (
                 <p style={{ fontSize: '0.85rem', color: 'gray', textAlign: 'center', padding: '20px' }}>Nenhuma sobra detectada até o momento.</p>
               ) : (
                 sobras.map(s => (
                   <div key={s} style={{ 
                     display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                     padding: '10px 14px', borderRadius: '10px', backgroundColor: 'var(--bg-dominant)',
                     border: '1px solid var(--border-surface)'
                   }}>
                     <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{s}</span>
                     <button onClick={() => removerSobra(s)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--danger)' }}>
                       <Trash2 size={14} />
                     </button>
                   </div>
                 ))
               )}
             </div>

             {sobras.length > 0 && (
               <div style={{ marginTop: '20px', padding: '12px', backgroundColor: 'var(--brand-vivo-light)', borderRadius: '10px', fontSize: '0.75rem', color: 'var(--brand-vivo)' }}>
                  Estes itens bipados não constam no sistema. Ao finalizar, o sistema pedirá o cadastro de cada um.
               </div>
             )}
          </div>
        </aside>
      </div>

      {/* MODAL DE RESOLUÇÃO SEQUENCIAL */}
      {resolvendoSobra && (
        <ModalEntrada 
          show={!!resolvendoSobra}
          onClose={() => setResolvendoSobra(null)}
          onSuccess={handleSucessoEntrada}
          materialInicial=""
          serialForcado={resolvendoSobra} // Passar o serial que estava na fila
        />
      )}
    </div>
  );
};

// Componentes Auxiliares
const StatCard = ({ label, value, color }: any) => (
  <div style={{ textAlign: 'center' }}>
    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: color }}>{value}</div>
    <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'gray', textTransform: 'uppercase' }}>{label}</div>
  </div>
);

const thStyle: React.CSSProperties = { textAlign: 'left', padding: '12px 16px', fontSize: '0.75rem', fontWeight: 700, color: 'gray', textTransform: 'uppercase' };
const tdStyle: React.CSSProperties = { padding: '14px 16px', fontSize: '0.88rem' };

function isMobile() { return window.innerWidth <= 768; }
