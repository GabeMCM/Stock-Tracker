import { useState, useEffect, useRef } from 'react';
import { UserCheck, Barcode, PackagePlus, Trash2, CheckCircle, Loader2, Search, AlertTriangle, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { normalizeSerial } from '../utils';

const API = API_BASE_URL;

interface Colaborador {
  id: number;
  nome: string;
}

interface SerialItem {
  serial: string;
  status: 'pendente' | 'ok' | 'erro';
  mensagem?: string;
}

type Etapa = 'colaborador' | 'seriais' | 'confirmando' | 'resultado';

export const Solicitacoes = () => {
  const { user: operador } = useAuth(); // Operador do sistema (segurança)
  const [etapa, setEtapa] = useState<Etapa>('colaborador');
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
    const [solicitante, setSolicitante] = useState<Colaborador | null>(null); // Quem recebe o item
    const [inputSerial, setInputSerial] = useState('');
    const [seriais, setSeriais] = useState<SerialItem[]>([]); // Itens VALIDADOS (Salvos no banco)
    const [sobrasStandby, setSobrasStandby] = useState<SerialItem[]>([]); // Itens não encontrados (Standby)
    const [resultado, setResultado] = useState<{ message: string; processados: string[]; total: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [buscaColab, setBuscaColab] = useState(''); // Filtro de colaboradores
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  // Carrega lista de possíveis solicitantes
  useEffect(() => {
    fetchWithAuth(`${API}/cadastros/colaboradores`)
      .then(r => r.json())
      .then(data => setColaboradores(Array.isArray(data) ? data : []))
      .catch(() => setColaboradores([]));
  }, [operador]);

  useEffect(() => {
    if (etapa === 'seriais') {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [etapa]);

  const adicionarSerial = async () => {
    const s = normalizeSerial(inputSerial);
    if (!s) return;
    
    // Evitar duplicados na lista atual (Trava de UI)
    if (seriais.find(x => x.serial === s) || sobrasStandby.find(x => x.serial === s)) { 
      showToast(`O serial ${s} já está na lista abaixo.`, 'warning');
      setInputSerial(''); 
      return; 
    }

    setLoading(true);
    try {
      // VALIDAR CONTRA ESTOQUE EM TEMPO REAL
      const res = await fetchWithAuth(`${API}/registros/estoque`);
      const estoque = await res.json();
      const item = estoque.find((i: any) => i.serial === s);

      if (item) {
        // ITEM OK: Adiciona à lista de saída
        setSeriais(prev => [...prev, { serial: s, status: 'ok', mensagem: item.material_descricao }]);
        showToast(`✅ Item Validado: ${s}`, 'success');
      } else {
        // SOBRA: Vai para Standby
        setSobrasStandby(prev => [...prev, { serial: s, status: 'erro', mensagem: 'Não encontrado no estoque' }]);
        showToast(`⚠️ Divergência: ${s}`, 'warning');
      }
    } catch (err) {
      showToast('Erro ao validar serial.', 'error');
    } finally {
      setLoading(false);
      setInputSerial('');
      inputRef.current?.focus();
    }
  };

  const enviarParaFilaGlobal = async (s: string) => {
    try {
      await fetchWithAuth(`${API}/registros/regularizacao/fila`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serial: s,
          origem: 'SOLICITACAO',
          detalhe: `Tentativa de retirada por ${solicitante?.nome}`,
          contexto_id: solicitante?.id || null,
          contexto_tipo: 'COLABORADOR'
        })
      });
      setSobrasStandby(prev => prev.filter(x => x.serial !== s));
      showToast('Item enviado para Fila de Regularização.', 'success');
    } catch {
      showToast('Erro ao enviar para fila.', 'error');
    }
  };

  const confirmarSolicitacao = async () => {
    if (!solicitante || seriais.length === 0) return;
    setEtapa('confirmando');
    setLoading(true);

    try {
      const res = await fetchWithAuth(`${API}/registros/estoque/retirada-lote`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          seriais: seriais.map(s => s.serial),
          colab_id: solicitante.id,
          autor_id: operador?.id // Segurança: quem operou a ferramenta
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erro || 'Erro desconhecido');
      setSeriais(prev => prev.map(s => ({ ...s, status: 'ok' })));
      setResultado(json);
      setEtapa('resultado');
      showToast('Solicitação registrada com sucesso!', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
      setEtapa('seriais');
    } finally {
      setLoading(false);
    }
  };

  const reiniciar = () => {
    setEtapa('colaborador');
    setSolicitante(null);
    setSeriais([]);
    setSobrasStandby([]); // Limpa as sobras locais
    setInputSerial('');
    setResultado(null);
  };

  return (
    <div style={{ maxWidth: '760px' }}>

      {/* TÍTULO */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '32px' }}>
        <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
          <PackagePlus size={24} />
        </div>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 600 }}>Registro de Solicitação</h1>
          <p style={{ color: 'gray', fontSize: '0.9rem' }}>Informe quem está solicitando e bipie os seriais para retirada.</p>
        </div>
      </div>

      {/* STEPPER */}
      <div style={{ display: 'flex', gap: '0', marginBottom: '32px', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-surface)' }}>
        {['1. Solicitante', '2. Seriais', '3. Conclusão'].map((label, i) => {
          const eAtuais: Etapa[] = ['colaborador', 'seriais', 'resultado'];
          const stepAtual = etapa === 'confirmando' ? 1 : eAtuais.indexOf(etapa);
          const concluido = i < stepAtual;
          const ativo = i === stepAtual;
          return (
            <div key={label} style={{
              flex: 1, padding: '12px 16px', textAlign: 'center', fontSize: '0.85rem', fontWeight: 600,
              backgroundColor: concluido ? 'var(--brand-vivo)' : ativo ? 'var(--brand-vivo-light)' : 'var(--bg-surface)',
              color: concluido ? '#fff' : ativo ? 'var(--brand-vivo)' : 'gray',
              borderRight: i < 2 ? '1px solid var(--border-surface)' : 'none',
              transition: 'all 0.3s ease'
            }}>
              {label}
            </div>
          );
        })}
      </div>

      {/* ── ETAPA 1: SOLICITANTE ── */}
      {etapa === 'colaborador' && (
        <div className="surface-card" style={{ padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '15px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <UserCheck size={20} color="var(--brand-vivo)" />
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>Quem está solicitando os itens?</h2>
            </div>
            
            {/* BUSCA RÁPIDA - AGILIDADE PARA 20+ NOMES */}
            <div style={{ position: 'relative', width: '100%', maxWidth: '300px' }}>
              <input 
                type="text"
                placeholder="Buscar colaborador..."
                value={buscaColab}
                onChange={e => setBuscaColab(e.target.value)}
                style={{ 
                  width: '100%', padding: '10px 15px 10px 35px', borderRadius: '8px',
                  border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)',
                  fontSize: '0.85rem', outline: 'none'
                }}
              />
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
            </div>
          </div>

          <div style={{ 
            display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', 
            gap: '10px', maxHeight: '400px', overflowY: 'auto', paddingRight: '10px'
          }}>
            {colaboradores.filter(c => c.nome.toLowerCase().includes(buscaColab.toLowerCase())).map(c => (
              <button 
                key={c.id} 
                onClick={() => { setSolicitante(c); setEtapa('seriais'); }}
                className="colab-card"
                style={{ 
                  padding: '12px 15px', borderRadius: '8px', border: '1px solid var(--border-surface)', 
                  backgroundColor: 'white', cursor: 'pointer', textAlign: 'left',
                  display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem',
                  fontWeight: 600, color: 'var(--text-dominant)', transition: 'all 0.15s ease'
                }}
              >
                <div style={{ 
                  width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#f0f0f0', 
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', color: 'var(--brand-vivo)'
                }}>
                  {c.nome.substring(0, 2).toUpperCase()}
                </div>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.nome}</span>
              </button>
            ))}
            
            {colaboradores.filter(c => c.nome.toLowerCase().includes(buscaColab.toLowerCase())).length === 0 && (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'gray', fontSize: '0.85rem' }}>
                Nenhum colaborador encontrado com "{buscaColab}"
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── ETAPA 2: SERIAIS ── */}
      {(etapa === 'seriais' || etapa === 'confirmando') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Badge Solicitante */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '10px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', fontWeight: 600 }}>
            <UserCheck size={18} />
            Solicitante: {solicitante?.nome}
            <button onClick={() => setEtapa('colaborador')} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brand-vivo)', fontSize: '0.8rem', fontWeight: 500 }}>Trocar</button>
          </div>

          <div className="surface-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Barcode size={20} color="var(--brand-vivo)" />
              <h2 style={{ fontSize: '1rem', fontWeight: 600 }}>Bipe os seriais</h2>
              <span style={{ marginLeft: 'auto', fontSize: '0.85rem', color: 'gray' }}>{seriais.length} item(s)</span>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input ref={inputRef} value={inputSerial} onChange={e => setInputSerial(e.target.value)} onKeyDown={e => e.key === 'Enter' && adicionarSerial()} placeholder="Serial + Enter" disabled={loading} style={{ flex: 1, padding: '12px 14px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', fontSize: '0.95rem', outline: 'none' }} />
              <button className="btn-primary" onClick={adicionarSerial} disabled={loading} style={{ padding: '12px 18px' }}>+ Add</button>
            </div>
          </div>

          {/* FILA DE STANDBY (DIVERGÊNCIAS IDENTIFICADAS) */}
          {sobrasStandby.length > 0 && (
            <div style={{ backgroundColor: '#fffbe6', padding: '16px', borderRadius: '10px', border: '1.5px solid #ffe58f' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <AlertTriangle size={18} color="#faad14" />
                <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#856404', fontWeight: 700 }}>Divergências Identificadas ({sobrasStandby.length})</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {sobrasStandby.map(s => (
                  <div key={s.serial} style={{ 
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', 
                    padding: '8px 12px', backgroundColor: 'white', borderRadius: '6px', border: '1px solid #f0f0f0' 
                  }}>
                    <code style={{ fontSize: '0.85rem', fontWeight: 600 }}>{s.serial}</code>
                    <button 
                      onClick={() => enviarParaFilaGlobal(s.serial)}
                      style={{ 
                        padding: '4px 8px', fontSize: '0.7rem', backgroundColor: '#faad14', 
                        color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 600
                      }}
                    >
                      Enviar p/ Regularização
                    </button>
                    <button onClick={() => setSobrasStandby(p => p.filter(x => x.serial !== s.serial))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LISTA DE ITENS VALIDADOS (PRONTOS PARA SAÍDA) */}
          {seriais.length > 0 && (
            <div className="surface-card" style={{ padding: '0', overflow: 'hidden' }}>
              <div style={{ padding: '12px 18px', backgroundColor: '#f9f9f9', borderBottom: '1px solid var(--border-surface)', fontSize: '0.8rem', fontWeight: 700, color: 'gray' }}>
                ITENS VALIDADOS NO ESTOQUE
              </div>
              {seriais.map((s, i) => (
                <div key={s.serial} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 18px', borderBottom: i < seriais.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                  <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle size={12} color="white" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <code style={{ fontFamily: 'monospace', fontSize: '0.9rem', fontWeight: 700 }}>{s.serial}</code>
                    <div style={{ fontSize: '0.7rem', color: 'gray' }}>{s.mensagem}</div>
                  </div>
                  {!loading && (
                    <button onClick={() => setSeriais(p => p.filter(x => x.serial !== s.serial))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}><Trash2 size={16} /></button>
                  )}
                </div>
              ))}
            </div>
          )}

          {seriais.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={reiniciar} disabled={loading} style={{ padding: '12px 20px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', background: 'transparent', cursor: 'pointer', color: 'var(--text-dominant)', fontWeight: 500 }}>Cancelar</button>
              <button className="btn-primary" onClick={confirmarSolicitacao} disabled={loading} style={{ padding: '12px 24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                {loading ? <Loader2 size={16} className="spin" /> : <>Confirmar Retirada ({seriais.length})</>}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── ETAPA 3: RESULTADO ── */}
      {etapa === 'resultado' && resultado && (
        <div className="surface-card" style={{ padding: '32px', textAlign: 'center' }}>
          <CheckCircle size={56} color="var(--success)" style={{ marginBottom: '16px' }} />
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>Registrado!</h2>
          <p style={{ color: 'gray', marginBottom: '24px' }}>Entregue para: <strong>{solicitante?.nome}</strong></p>
          <button className="btn-primary" onClick={reiniciar}>Nova Solicitação</button>
        </div>
      )}
    </div>
  );
};
