import { useState, useEffect, useRef } from 'react';
import { ArrowRightLeft, Barcode, Building2, Trash2, CheckCircle, XCircle, Loader2, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { normalizeSerial } from '../utils';

const API = API_BASE_URL;

interface SerialItem {
  serial: string;
  status: 'pendente' | 'ok' | 'erro';
}

type Etapa = 'destino' | 'seriais' | 'confirmando' | 'resultado';

export const Transferencias = () => {
  const { user } = useAuth();
  const [etapa, setEtapa] = useState<Etapa>('destino');
  const [hubDestino, setHubDestino] = useState('');
  const [seriais, setSeriais] = useState<SerialItem[]>([]);
  const [inputSerial, setInputSerial] = useState('');
  const [resultado, setResultado] = useState<{ message: string; processados: string[]; hub_destino: string; total: number } | null>(null);
  const [erroGeral, setErroGeral] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const destinoRef = useRef<HTMLInputElement>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (etapa === 'destino') setTimeout(() => destinoRef.current?.focus(), 100);
    if (etapa === 'seriais') setTimeout(() => inputRef.current?.focus(), 100);
  }, [etapa]);

  const adicionarSerial = () => {
    const s = inputSerial.trim().toUpperCase();
    if (!s) return;
    if (seriais.find(x => x.serial === s)) { setInputSerial(''); return; }
    setSeriais(prev => [...prev, { serial: s, status: 'pendente' }]);
    setInputSerial('');
    inputRef.current?.focus();
  };

  const confirmar = async () => {
    if (!user || !hubDestino.trim() || seriais.length === 0) return;
    setEtapa('confirmando');
    setLoading(true);
    setErroGeral('');
    try {
      const res = await fetchWithAuth(`${API}/registros/estoque/transferencia-lote`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          seriais: seriais.map(s => s.serial),
          hub_destino: hubDestino.trim(),
          colab_id: user.id,
          autor_id: user.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.erro || 'Erro desconhecido');
      setSeriais(prev => prev.map(s => ({ ...s, status: 'ok' })));
      setResultado(json);
      setEtapa('resultado');
    } catch (err: any) {
      setErroGeral(err.message);
      setEtapa('seriais');
    } finally {
      setLoading(false);
    }
  };

  const reiniciar = () => {
    setEtapa('destino');
    setHubDestino('');
    setSeriais([]);
    setInputSerial('');
    setResultado(null);
    setErroGeral('');
  };

  // Stepper visual — 3 etapas agora
  const stepLabels = ['1. Destino', '2. Seriais', '3. Conclusão'];
  const stepEtapas: Etapa[] = ['destino', 'seriais', 'resultado'];
  const stepAtual = etapa === 'confirmando' ? 1 : stepEtapas.indexOf(etapa);

  return (
    <div style={{ maxWidth: '760px', width: '100%' }}>

      {/* TÍTULO */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: isMobile ? '24px' : '32px' }}>
        <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
          <ArrowRightLeft size={isMobile ? 20 : 24} />
        </div>
        <div>
          <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Transferência</h1>
          {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Envio para outro hub ou filial (RN-08, RN-09).</p>}
        </div>
      </div>

      {/* USUÁRIO ATUAL */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-surface)', marginBottom: '20px' }}>
        <User size={18} color="var(--brand-vivo)" />
        <span style={{ fontSize: '0.9rem', color: 'gray' }}>Responsável:</span>
        <span style={{ fontSize: '0.9rem', fontWeight: 700 }}>{user?.nome}</span>
      </div>

      {/* AVISO RN-09 */}
      <div style={{ padding: '12px 16px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid var(--danger)', color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '24px', display: 'flex', gap: '10px', alignItems: 'center' }}>
        <XCircle size={16} style={{ flexShrink: 0 }} />
        <span><strong>Atenção (RN-09):</strong> A transferência é irreversível e remove os itens deste estoque.</span>
      </div>

      {/* STEPPER */}
      <div style={{ display: 'flex', gap: '0', marginBottom: isMobile ? '20px' : '32px', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-surface)' }}>
        {stepLabels.map((label, i) => {
          const concluido = i < stepAtual;
          const ativo = i === stepAtual;
          return (
            <div key={label} style={{
              flex: 1, padding: '12px 10px', textAlign: 'center', fontSize: isMobile ? '0.7rem' : '0.82rem', fontWeight: 600,
              backgroundColor: concluido ? 'var(--brand-vivo)' : ativo ? 'var(--brand-vivo-light)' : 'var(--bg-surface)',
              color: concluido ? '#fff' : ativo ? 'var(--brand-vivo)' : 'gray',
              borderRight: i < 2 ? '1px solid var(--border-surface)' : 'none',
              transition: 'all 0.3s ease',
            }}>
              {isMobile ? (i + 1) : label}
            </div>
          );
        })}
      </div>

      {/* ── ETAPA 1: DESTINO ── */}
      {etapa === 'destino' && (
        <div className="surface-card" style={{ padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
            <Building2 size={20} color="var(--brand-vivo)" />
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600 }}>Qual é o destino da transferência?</h2>
          </div>
          <input
            ref={destinoRef}
            value={hubDestino}
            onChange={e => setHubDestino(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && hubDestino.trim() && setEtapa('seriais')}
            placeholder="Ex: Loja Shopping Norte, Depósito Central..."
            style={{ width: '100%', padding: '14px 16px', borderRadius: '10px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', fontFamily: 'Inter, sans-serif', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }}
          />
          <button
            className="btn-primary"
            onClick={() => hubDestino.trim() && setEtapa('seriais')}
            disabled={!hubDestino.trim()}
            style={{ marginTop: '16px', padding: '12px 24px', width: '100%', justifyContent: 'center' }}
          >
            Prosseguir →
          </button>
        </div>
      )}

      {/* ── ETAPA 2: SERIAIS ── */}
      {(etapa === 'seriais' || etapa === 'confirmando') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Badge de contexto */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', color: 'var(--danger)', fontWeight: 600, fontSize: '0.88rem', width: 'fit-content' }}>
            <Building2 size={16} /> → {hubDestino}
            <button onClick={() => setEtapa('destino')} style={{ marginLeft: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', fontSize: '0.75rem' }}>✕</button>
          </div>

          {/* Input serial */}
          <div className="surface-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Barcode size={20} color="var(--brand-vivo)" />
              <h2 style={{ fontSize: '1rem', fontWeight: 600 }}>Bipe os seriais</h2>
              <span style={{ marginLeft: 'auto', fontSize: '0.85rem', color: 'gray' }}>{seriais.length} item(s)</span>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                ref={inputRef}
                value={inputSerial}
                onChange={e => setInputSerial(normalizeSerial(e.target.value))}
                onKeyDown={e => e.key === 'Enter' && adicionarSerial()}
                placeholder="Serial + Enter"
                disabled={loading}
                style={{ flex: 1, padding: '12px 14px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', fontFamily: 'Inter, sans-serif', fontSize: '0.95rem', outline: 'none' }}
              />
              <button className="btn-primary" onClick={adicionarSerial} disabled={loading} style={{ padding: '12px 18px' }}>
                + Add
              </button>
            </div>
          </div>

          {/* Erro geral */}
          {erroGeral && (
            <div style={{ padding: '14px 16px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--danger)', color: 'var(--danger)', fontSize: '0.9rem', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
              <XCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span><strong>Erro:</strong> {erroGeral}</span>
            </div>
          )}

          {/* Lista de seriais */}
          {seriais.length > 0 && (
            <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
              {seriais.map((s, i) => (
                <div key={s.serial} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 18px', borderBottom: i < seriais.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                  <span style={{ fontSize: '0.75rem', color: 'gray', width: '24px', textAlign: 'right' }}>{i + 1}</span>
                  <code style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.95rem' }}>{s.serial}</code>
                  {s.status === 'ok' && <CheckCircle size={18} color="var(--success)" />}
                  {s.status === 'pendente' && !loading && (
                    <button onClick={() => setSeriais(p => p.filter(x => x.serial !== s.serial))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}><Trash2 size={15} /></button>
                  )}
                </div>
              ))}
            </div>
          )}

          {seriais.length > 0 && (
            <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={reiniciar} disabled={loading} style={{ padding: '12px 20px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', background: 'transparent', cursor: 'pointer', color: 'var(--text-dominant)', fontWeight: 500, order: isMobile ? 2 : 1 }}>Cancelar</button>
              <button className="btn-primary" onClick={confirmar} disabled={loading} style={{ padding: '12px 24px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', backgroundColor: 'var(--danger)', borderColor: 'var(--danger)', order: isMobile ? 1 : 2 }}>
                {loading ? <><Loader2 size={16} className="spin" /> Processando...</> : <><ArrowRightLeft size={16} /> Transferir {seriais.length} Item(s)</>}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── ETAPA 3: RESULTADO ── */}
      {etapa === 'resultado' && resultado && (
        <div className="surface-card" style={{ padding: '32px', textAlign: 'center' }}>
          <CheckCircle size={56} color="var(--success)" style={{ marginBottom: '16px' }} />
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>Enviado com Sucesso!</h2>
          <p style={{ color: 'gray', marginBottom: '6px' }}>{resultado.message}</p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', color: 'var(--danger)', fontWeight: 600, marginBottom: '24px', fontSize: '0.9rem' }}>
            <Building2 size={16} /> Destino: {resultado.hub_destino}
          </div>
          <button className="btn-primary" onClick={reiniciar}>Nova Transferência</button>
        </div>
      )}
    </div>
  );
};
