import { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Download, RefreshCw, X, Loader2, ChevronDown, Filter, Search,
  TrendingDown, TrendingUp, ShoppingCart, ArrowRightLeft, Clock, 
  CheckCircle2, GitCompareArrows, FileText, Upload, AlertTriangle
} from 'lucide-react'; // Ícones necessários para a interface de conferência
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api'; // Centralização da URL da API

const API = API_BASE_URL;

// ─── TIPOS ───────────────────────────────────────────────────────────────────
interface Resumo {
  totalBase: number; ok: number; emTransito: number;
  vendidos: number; transferidos: number; faltas: number;
  sobras: number; registrosLimpos: number;
}
interface ItemResultado {
  serial: string; sku_codigo?: string; descricao?: string; nome_status?: string;
  status_id?: number; resultado?: string; material_base?: string;
  denominacao_base?: string; numero_venda?: string; data_hora_venda?: string;
  hub_destino?: string; data_hora_transferencia?: string;
}
interface ResultadoConferencia {
  resumo: Resumo;
  resultados: {
    ok: ItemResultado[]; emTransito: ItemResultado[];
    vendidos: ItemResultado[]; transferidos: ItemResultado[];
    faltas: ItemResultado[]; sobras: ItemResultado[];
  };
  limpeza: string[];
}

type AbaAtiva = 'faltas' | 'sobras' | 'vendidos' | 'transferidos' | 'emTransito' | 'ok';

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const categorias: { key: AbaAtiva; label: string; icon: React.ReactNode; cor: string; bg: string }[] = [
  { key: 'faltas',       label: 'Faltas',       icon: <TrendingDown size={16} />,       cor: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { key: 'sobras',       label: 'Sobras',       icon: <TrendingUp size={16} />,         cor: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  { key: 'vendidos',     label: 'Vendidos',     icon: <ShoppingCart size={16} />,       cor: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
  { key: 'transferidos', label: 'Transferidos', icon: <ArrowRightLeft size={16} />,     cor: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  { key: 'emTransito',   label: 'Em Trânsito',  icon: <Clock size={16} />,              cor: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  { key: 'ok',           label: 'OK',           icon: <CheckCircle2 size={16} />,       cor: '#10b981', bg: 'rgba(16,185,129,0.1)' },
];

function exportarCSV(items: ItemResultado[], categoria: string) {
  const header = 'Serial;Categoria;SKU;Descrição;Info Extra\n';
  const rows = items.map(i => {
    const extra = i.numero_venda ? `Venda: ${i.numero_venda}` :
      i.hub_destino ? `Destino: ${i.hub_destino}` : '';
    return `${i.serial};${categoria};${i.sku_codigo || ''};${i.descricao || i.denominacao_base || ''};${extra}`;
  }).join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `conferencia_${categoria}_${new Date().toISOString().slice(0,10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

function exportarTudo(resultado: ResultadoConferencia['resultados']) {
  let csv = 'Serial;Categoria;SKU;Descrição;Info Extra\n';
  const cats = [
    { key: 'faltas' as AbaAtiva, label: 'Falta' },
    { key: 'sobras' as AbaAtiva, label: 'Sobra' },
    { key: 'vendidos' as AbaAtiva, label: 'Vendido' },
    { key: 'transferidos' as AbaAtiva, label: 'Transferido' },
    { key: 'emTransito' as AbaAtiva, label: 'Em Trânsito' },
    { key: 'ok' as AbaAtiva, label: 'OK' },
  ];
  for (const { key, label } of cats) {
    for (const i of resultado[key]) {
      const extra = i.numero_venda ? `Venda: ${i.numero_venda}` :
        i.hub_destino ? `Destino: ${i.hub_destino}` : '';
      csv += `${i.serial};${label};${i.sku_codigo || ''};${i.descricao || i.denominacao_base || ''};${extra}\n`;
    }
  }
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `conferencia_completa_${new Date().toISOString().slice(0,10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────
export const Conferencia = () => {
  const { user } = useAuth();
  const [fase, setFase] = useState<'upload' | 'processing' | 'resultado'>('upload');
  const [resultado, setResultado] = useState<ResultadoConferencia | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<AbaAtiva>('faltas');
  const [busca, setBusca] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleArquivo = (f: File) => {
    if (!f.name.toLowerCase().endsWith('.csv')) {
      setErro('O arquivo deve ser um CSV.');
      return;
    }
    setArquivo(f); setErro(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDrag(false);
    const f = e.dataTransfer.files[0];
    if (f) handleArquivo(f);
  };

  const handleProcessar = async () => {
    if (!arquivo) return;
    setFase('processing'); setErro(null);
    try {
      const form = new FormData();
      form.append('arquivo', arquivo);
      const res = await fetch(`${API}/registros/conferencia-base`, { 
        method: 'POST', 
        body: form,
        headers: { 'x-user-id': String(user?.id) }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro || 'Erro ao processar conferência.');
      setResultado(data);
      setFase('resultado');
      // Ir direto para a aba com mais divergências
      const r = data.resumo;
      if (r.faltas > 0) setAbaAtiva('faltas');
      else if (r.sobras > 0) setAbaAtiva('sobras');
      else setAbaAtiva('ok');
    } catch (err: any) {
      setErro(err.message);
      setFase('upload');
    }
  };

  const itensFiltrados = useMemo(() => {
    if (!resultado) return [];
    const lista = resultado.resultados[abaAtiva];
    if (!busca) return lista;
    const q = busca.toLowerCase();
    return lista.filter(i =>
      i.serial.toLowerCase().includes(q) ||
      (i.sku_codigo || '').toLowerCase().includes(q) ||
      (i.descricao || i.denominacao_base || '').toLowerCase().includes(q)
    );
  }, [resultado, abaAtiva, busca]);

  const catInfo = categorias.find(c => c.key === abaAtiva)!;

  // ── FASE: UPLOAD ────────────────────────────────────────────────────────────
  if (fase === 'upload') return (
    <div>
      <div style={{ 
        display: 'flex', 
        gap: '12px', 
        marginBottom: isMobile ? '24px' : '32px', 
        flexDirection: isMobile ? 'column' : 'row', 
        alignItems: isMobile ? 'flex-start' : 'center' 
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
            <GitCompareArrows size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Conferência</h1>
            {!isMobile && <p style={{ color: 'gray', fontSize: '0.9rem' }}>Compare o CSV da administradora com o estoque interno.</p>}
          </div>
        </div>
      </div>

      {/* INSTRUÇÕES */}
      <div className="surface-card" style={{ padding: '20px 24px', marginBottom: '24px', borderLeft: '4px solid var(--brand-vivo)', display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
        <FileText size={20} color="var(--brand-vivo)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>Formato esperado</div>
          <p style={{ fontSize: '0.85rem', color: 'gray', margin: 0 }}>
            CSV exportado pela administradora com cabeçalho. O sistema detecta automaticamente a coluna
            <strong> "Nº de série"</strong> e as colunas de Material e Denominação (quando presentes). Separador
            vírgula ou ponto-e-vírgula são aceitos.
          </p>
        </div>
      </div>

      {/* DROPZONE */}
      <div
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
        onClick={() => fileRef.current?.click()}
        style={{
          border: `2px dashed ${drag ? 'var(--brand-vivo)' : arquivo ? '#10b981' : 'var(--border-surface)'}`,
          borderRadius: '16px',
          padding: '60px 24px',
          textAlign: 'center',
          cursor: 'pointer',
          backgroundColor: drag ? 'var(--brand-vivo-light)' : arquivo ? 'rgba(16,185,129,0.05)' : 'var(--bg-surface)',
          transition: 'all 0.2s',
          marginBottom: '24px',
        }}
      >
        <input ref={fileRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && handleArquivo(e.target.files[0])} />
        
        {arquivo ? (
          <>
            <CheckCircle2 size={48} color="#10b981" style={{ marginBottom: '12px' }} />
            <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#10b981', marginBottom: '4px' }}>
              {arquivo.name}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'gray' }}>
              {(arquivo.size / 1024).toFixed(1)} KB — clique para trocar o arquivo
            </div>
          </>
        ) : (
          <>
            <Upload size={48} style={{ marginBottom: '16px', color: 'var(--brand-vivo)', opacity: 0.5 }} />
            <div style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: '6px' }}>
              Arraste o CSV aqui ou clique para selecionar
            </div>
            <div style={{ fontSize: '0.84rem', color: 'gray' }}>Apenas arquivos .csv</div>
          </>
        )}
      </div>

      {erro && (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', padding: '14px 18px', borderRadius: '10px', backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', marginBottom: '20px', fontSize: '0.88rem' }}>
          <AlertTriangle size={18} /> {erro}
        </div>
      )}

      <button
        onClick={handleProcessar}
        disabled={!arquivo}
        className="btn-primary"
        style={{ width: '100%', padding: '16px', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
      >
        <GitCompareArrows size={20} /> Iniciar Conferência
      </button>
    </div>
  );

  // ── FASE: PROCESSANDO ───────────────────────────────────────────────────────
  if (fase === 'processing') return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '20px' }}>
      <Loader2 size={52} className="spin" color="var(--brand-vivo)" />
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontWeight: 700, fontSize: '1.2rem', marginBottom: '6px' }}>Processando conferência...</div>
        <p style={{ color: 'gray', fontSize: '0.9rem' }}>Comparando seriais e realizando limpeza automática.</p>
      </div>
    </div>
  );

  // ── FASE: RESULTADO ─────────────────────────────────────────────────────────
  if (!resultado) return null;
  const { resumo, resultados } = resultado;

  return (
    <div>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', marginBottom: '28px', flexDirection: isMobile ? 'column' : 'row', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
            <GitCompareArrows size={isMobile ? 20 : 24} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.4rem' : '1.8rem', fontWeight: 600 }}>Resultado</h1>
            <p style={{ color: 'gray', fontSize: '0.82rem' }}>
              {isMobile ? arquivo?.name : `${arquivo?.name} — ${resumo.totalBase.toLocaleString()} seriais`}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', width: isMobile ? '100%' : 'auto' }}>
          <button onClick={() => exportarTudo(resultados)} className="btn-secondary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px 12px', fontSize: '0.8rem' }}>
            <Download size={14} /> {isMobile ? 'CSV' : 'Exportar Tudo'}
          </button>
          <button onClick={() => { setFase('upload'); setResultado(null); setArquivo(null); }} className="btn-secondary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px 12px', fontSize: '0.8rem' }}>
            <RefreshCw size={14} /> {isMobile ? 'Novo' : 'Nova Conferência'}
          </button>
        </div>
      </div>

      {/* CARDS DE RESUMO */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(150px, 1fr))', gap: isMobile ? '10px' : '14px', marginBottom: '24px' }}>
        {categorias.map(cat => {
          const count = resumo[cat.key === 'emTransito' ? 'emTransito' : cat.key] as number;
          return (
            <div
              key={cat.key}
              onClick={() => setAbaAtiva(cat.key)}
              className="surface-card"
              style={{
                padding: '16px', borderRadius: '12px', cursor: 'pointer',
                borderLeft: `4px solid ${cat.cor}`,
                outline: abaAtiva === cat.key ? `2px solid ${cat.cor}` : 'none',
                transition: 'all 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', color: cat.cor }}>
                {cat.icon}
                <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{cat.label}</span>
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: count > 0 ? cat.cor : 'var(--text-dominant)' }}>{count.toLocaleString()}</div>
            </div>
          );
        })}
      </div>

      {/* LIMPEZA AUTOMÁTICA */}
      {resumo.registrosLimpos > 0 && (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', padding: '14px 18px', borderRadius: '10px', backgroundColor: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', marginBottom: '20px', fontSize: '0.87rem' }}>
          <CheckCircle2 size={18} color="#10b981" />
          <span>
            <strong>{resumo.registrosLimpos}</strong> {resumo.registrosLimpos === 1 ? 'registro de venda foi removido' : 'registros de venda foram removidos'} automaticamente
            — itens com mais de 7 dias que não constam mais na base da administradora.
          </span>
        </div>
      )}

      {/* TABELA DE ITENS */}
      <div className="surface-card" style={{ padding: 0, overflow: 'hidden' }}>
        {/* TABS */}
        <div style={{ 
            display: 'flex', 
            borderBottom: '1px solid var(--border-surface)', 
            overflowX: 'auto',
            scrollbarWidth: 'none'
        }} className="hide-scrollbar">
          {categorias.map(cat => {
            const count = resumo[cat.key === 'emTransito' ? 'emTransito' : cat.key] as number;
            const ativo = abaAtiva === cat.key;
            return (
              <button
                key={cat.key}
                onClick={() => { setAbaAtiva(cat.key); setBusca(''); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '14px 18px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
                  borderBottom: ativo ? `3px solid ${cat.cor}` : '3px solid transparent',
                  backgroundColor: 'transparent', color: ativo ? cat.cor : 'gray',
                  fontWeight: ativo ? 700 : 500, fontSize: '0.85rem', transition: 'all 0.15s',
                }}
              >
                {cat.icon} {cat.label}
                <span style={{ padding: '1px 7px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 700, backgroundColor: ativo ? cat.bg : 'var(--bg-dominant)', color: ativo ? cat.cor : 'gray' }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* SEARCH + EXPORT DA ABA */}
        <div style={{ padding: '14px 18px', display: 'flex', gap: '10px', borderBottom: '1px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', flexDirection: isMobile ? 'column' : 'row' }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
            <input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder={`Filtrar ${catInfo.label.toLowerCase()}...`}
              style={{ width: '100%', padding: '9px 9px 9px 34px', borderRadius: '8px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none', fontSize: '0.85rem', boxSizing: 'border-box' }}
            />
          </div>
          <button
            onClick={() => exportarCSV(resultados[abaAtiva], catInfo.label)}
            className="btn-secondary"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '9px 14px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
          >
            <Download size={14} /> Exportar {catInfo.label}
          </button>
        </div>

        {/* CONTEÚDO DA ABA */}
        {itensFiltrados.length === 0 ? (
          <div style={{ padding: '50px', textAlign: 'center', color: 'gray' }}>
            <CheckCircle2 size={40} style={{ marginBottom: '10px', opacity: 0.2 }} />
            <p style={{ fontSize: '0.9rem' }}>{busca ? 'Nenhum resultado para este filtro.' : `Nenhum item na categoria ${catInfo.label}.`}</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-dominant)', borderBottom: '1px solid var(--border-surface)' }}>
                  {['Serial', 'Denominação / Descrição', 'SKU / Material', 'Info Extra'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, color: 'gray', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {itensFiltrados.map((item, i) => (
                  <tr key={item.serial + i} style={{ borderBottom: i < itensFiltrados.length - 1 ? '1px solid var(--border-surface)' : 'none' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <code style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.87rem', color: catInfo.cor }}>
                        {item.serial}
                      </code>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '0.85rem' }}>
                      {item.descricao || item.denominacao_base || <em style={{ color: 'gray' }}>—</em>}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{item.material_base || item.sku_codigo || '—'}</div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '0.82rem', color: 'gray' }}>
                      {item.numero_venda && <span>Nº Venda: <strong>{item.numero_venda}</strong></span>}
                      {item.hub_destino && <span>Destino: <strong>{item.hub_destino}</strong></span>}
                      {item.data_hora_venda && <span style={{ marginLeft: '6px' }}>{new Date(item.data_hora_venda).toLocaleDateString('pt-BR')}</span>}
                      {item.data_hora_transferencia && <span style={{ marginLeft: '6px' }}>{new Date(item.data_hora_transferencia).toLocaleDateString('pt-BR')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* RODAPÉ */}
        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border-surface)', backgroundColor: 'var(--bg-surface)', fontSize: '0.8rem', color: 'gray' }}>
          {busca ? `${itensFiltrados.length} de ${resultados[abaAtiva].length}` : `${itensFiltrados.length}`} {itensFiltrados.length === 1 ? 'item' : 'itens'}
        </div>
      </div>
    </div>
  );
};
