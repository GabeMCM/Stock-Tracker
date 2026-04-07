import { useState, useEffect, useRef } from 'react';
import { UserCheck, Barcode, PackagePlus, Trash2, CheckCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE_URL } from '../api';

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
  const [seriais, setSeriais] = useState<SerialItem[]>([]);
  const [inputSerial, setInputSerial] = useState('');
  const [resultado, setResultado] = useState<{ message: string; processados: string[]; total: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  // Carrega lista de possíveis solicitantes
  useEffect(() => {
    fetch(`${API}/cadastros/colaboradores`, {
      headers: { 'x-user-id': String(operador?.id) }
    })
      .then(r => r.json())
      .then(data => setColaboradores(Array.isArray(data) ? data : []))
      .catch(() => setColaboradores([]));
  }, [operador]);

  useEffect(() => {
    if (etapa === 'seriais') {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [etapa]);

  const adicionarSerial = () => {
    const s = inputSerial.trim().toUpperCase();
    if (!s) return;
    if (seriais.find(x => x.serial === s)) { setInputSerial(''); return; }
    setSeriais(prev => [...prev, { serial: s, status: 'pendente' }]);
    setInputSerial('');
    inputRef.current?.focus();
  };

  const confirmarSolicitacao = async () => {
    if (!solicitante || seriais.length === 0) return;
    setEtapa('confirmando');
    setLoading(true);

    try {
      const res = await fetch(`${API}/registros/estoque/retirada-lote`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-id': String(operador?.id)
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
    setInputSerial('');
    setResultado(null);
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
            <UserCheck size={20} color="var(--brand-vivo)" />
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600 }}>Quem está solicitando os itens?</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
            {colaboradores.map(c => (
              <button key={c.id} onClick={() => { setSolicitante(c); setEtapa('seriais'); }}
                style={{ padding: '16px', borderRadius: '10px', border: '2px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', cursor: 'pointer', color: 'var(--text-dominant)', fontWeight: 500, fontSize: '0.95rem', textAlign: 'left', transition: 'all 0.2s ease' }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--brand-vivo)')}
                onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border-surface)')}>
                👤 {c.nome}
              </button>
            ))}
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

          {seriais.length > 0 && (
            <div className="surface-card" style={{ padding: '0', overflow: 'hidden' }}>
              {seriais.map((s, i) => (
                <div key={s.serial} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '13px 18px', borderBottom: i < seriais.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                  <span style={{ fontSize: '0.75rem', color: 'gray', width: '24px', textAlign: 'right' }}>{i + 1}</span>
                  <code style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.95rem' }}>{s.serial}</code>
                  {s.status === 'ok' && <CheckCircle size={18} color="var(--success)" />}
                  {s.status === 'pendente' && !loading && (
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
