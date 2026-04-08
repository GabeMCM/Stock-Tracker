import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, Upload, CheckCircle2, 
  AlertTriangle, XCircle, Loader2, Package, Smartphone, CreditCard, Play, Trash2
} from 'lucide-react';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ModalEntrada } from '../components/ModalEntrada';

interface ResultadoVenda {
    serial: string;
    material: string;
    vendedor: string;
    status: 'SUCESSO' | 'AVISO' | 'ERRO' | 'SOBRA';
    mensagem: string;
    tipo?: 'APARELHO' | 'ACESSORIO' | 'SIMCARD';
}

export const FechamentoVendas: React.FC = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    
    const [stagedFiles, setStagedFiles] = useState<Record<string, File | null>>({
        APARELHO: null,
        ACESSORIO: null,
        SIMCARD: null
    });

    const [processing, setProcessing] = useState(false);
    const [resultados, setResultados] = useState<ResultadoVenda[]>([]);
    const [filaRegularizacao, setFilaRegularizacao] = useState<any[]>([]);

    const carregarFila = async () => {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila`);
            const data = await res.json();
            setFilaRegularizacao(data);
        } catch (err) {
            console.error("Erro ao carregar fila:", err);
        }
    };

    useEffect(() => {
        carregarFila();
    }, []);

    // Sobras e Modal
    const [modalAberto, setModalAberto] = useState(false);
    const [sobraParaCadastrar, setSobraParaCadastrar] = useState<string | null>(null);

    const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>, tipo: 'APARELHO' | 'ACESSORIO' | 'SIMCARD') => {
        const file = e.target.files?.[0];
        if (file) {
            setStagedFiles(prev => ({ ...prev, [tipo]: file }));
        }
        e.target.value = '';
    };

    const removeFile = (tipo: string) => {
        setStagedFiles(prev => ({ ...prev, [tipo]: null }));
    };

    const iniciarProcessamento = async () => {
        const filesToProcess = Object.entries(stagedFiles).filter(([_, f]) => f !== null) as [string, File][];
        
        if (filesToProcess.length === 0) {
            showToast('Selecione ao menos um arquivo.', 'warning');
            return;
        }

        setProcessing(true);
        setResultados([]); 

        try {
            for (const [tipo, file] of filesToProcess) {
                const formData = new FormData();
                formData.append('arquivo', file);
                formData.append('tipoRelatorio', tipo);
                formData.append('autorId', String(user?.id));

                const res = await fetchWithAuth(`${API_BASE_URL}/registros/venda-lote-relatorios`, {
                    method: 'POST',
                    body: formData
                });

                const data = await res.json();
                setResultados(data);
                carregarFila(); // Atualiza a fila global após o processamento
                showToast('Relatório processado com sucesso!', 'success');
            }
        } catch (err: any) {
            showToast('Falha na comunicação com o servidor.', 'error');
        } finally {
            setProcessing(false);
            setStagedFiles({ APARELHO: null, ACESSORIO: null, SIMCARD: null });
        }
    };

    const stats = {
        sucesso: resultados.filter(r => r.status === 'SUCESSO').length,
        aviso: resultados.filter(r => r.status === 'AVISO').length,
        erro: resultados.filter(r => r.status === 'ERRO').length,
        sobra: filaRegularizacao.length
    };

    return (
        <div style={{ maxWidth: '1000px', margin: '0 auto' }} className="animate-fade-in">
            {/* TÍTULO PADRÃO DO PROJETO */}
            <header style={{ marginBottom: '28px', borderBottom: '1px solid var(--border-surface)', paddingBottom: '16px' }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-dominant)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <FileSpreadsheet size={24} color="var(--brand-vivo)" /> Fechamento de Vendas (Massa)
                </h1>
                <p style={{ color: 'gray', fontSize: '0.9rem', marginTop: '4px' }}>Auditoria de estoque baseada nos relatórios de venda da administradora.</p>
            </header>

            {/* SEÇÃO DE ARQUIVOS - CLEAN CARDS */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginBottom: '32px' }}>
                
                <FileBox 
                    tipo="APARELHO" 
                    icon={<Smartphone size={22} />} 
                    label="Relatório Aparelhos" 
                    desc="Busca por IMEI"
                    file={stagedFiles.APARELHO}
                    onSelect={handleSelectFile}
                    onRemove={removeFile}
                />

                <FileBox 
                    tipo="ACESSORIO" 
                    icon={<Package size={22} />} 
                    label="Relatório Acessórios" 
                    desc="Busca por S/N"
                    file={stagedFiles.ACESSORIO}
                    onSelect={handleSelectFile}
                    onRemove={removeFile}
                />

                <FileBox 
                    tipo="SIMCARD" 
                    icon={<CreditCard size={22} />} 
                    label="Relatório Chips" 
                    desc="Busca por ICCID"
                    file={stagedFiles.SIMCARD}
                    onSelect={handleSelectFile}
                    onRemove={removeFile}
                />

            </div>

            {/* AÇÃO PRINCIPAL - PADRONIZADA */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '20px', marginBottom: '40px' }}>
                <button 
                    onClick={iniciarProcessamento}
                    disabled={processing || !Object.values(stagedFiles).some(f => f !== null)}
                    className="btn-primary"
                    style={{ 
                        padding: '12px 32px', display: 'flex', alignItems: 'center', gap: '10px',
                        fontSize: '0.95rem', fontWeight: 600, opacity: processing ? 0.6 : 1
                    }}
                >
                    {processing ? <Loader2 className="spin" size={18} /> : <Play size={18} fill="currentColor" />}
                    {processing ? 'PROCESSANDO...' : 'INITIAR FECHAMENTO MASSIVO'}
                </button>

                {Object.values(stagedFiles).some(f => f !== null) && !processing && (
                    <button 
                        onClick={() => setStagedFiles({ APARELHO: null, ACESSORIO: null, SIMCARD: null })}
                        className="btn-secondary"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                    >
                        <Trash2 size={16} /> Limpar Seleção
                    </button>
                )}
            </div>

            {/* FILA DE REGULARIZAÇÃO (DIVERGÊNCIAS PERSISTENTES NO BANCO) */}
            {filaRegularizacao.length > 0 && (
                <div className="surface-card animate-fade-in" style={{ padding: '24px', marginBottom: '32px', border: '1.5px solid var(--warning)', backgroundColor: 'rgba(245, 158, 11, 0.05)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#D97706', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                            <AlertTriangle size={22} /> Itens Pendentes de Cadastro ({filaRegularizacao.length})
                        </h3>
                        <button 
                            onClick={carregarFila}
                            style={{ background: 'none', border: 'none', color: 'gray', cursor: 'pointer', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                        >
                            <Loader2 size={14} /> Atualizar Fila
                        </button>
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'gray', marginBottom: '20px' }}>
                        Estes itens foram detectados em auditorias mas não existem no sistema. Esta lista é <b>persistente</b> e compartilhada entre os usuários.
                    </p>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {filaRegularizacao.map((s: any, i: number) => (
                            <div key={i} style={{ 
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', 
                                backgroundColor: 'white', borderRadius: '12px', border: '1px solid #fde68a'
                            }}>
                                <div>
                                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-dominant)' }}>{s.serial}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'gray' }}>
                                        Origem: <b style={{color:'var(--brand-vivo)'}}>{s.origem_fluxo} ({s.tipo_item})</b> | Vendedor: <b>{s.detalhe_vendedor}</b>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                     <button 
                                        onClick={async () => {
                                            if (window.confirm("Remover este item da fila de pendências?")) {
                                                try {
                                                    await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila/${s.serial}`, {
                                                        method: 'DELETE'
                                                    });
                                                    carregarFila();
                                                    showToast('Item removido da fila.', 'success');
                                                } catch (err) {
                                                    showToast('Falha ao remover item.', 'error');
                                                }
                                            }
                                        }}
                                        style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', opacity: 0.7 }}
                                        title="Remover sem cadastrar"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                    <button 
                                        onClick={() => {
                                            setSobraParaCadastrar(s.serial);
                                            setModalAberto(true);
                                        }}
                                        className="btn-primary" 
                                        style={{ padding: '8px 20px', fontSize: '0.8rem', backgroundColor: 'var(--brand-vivo)' }}
                                    >
                                        Regularizar Entrada
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* RESUMO E LISTA - DESIGN CLEAN */}
            {resultados.filter(r => r.status !== 'SOBRA').length > 0 && (
                <div className="surface-card" style={{ padding: '0', overflow: 'hidden' }}>
                    <div style={{ padding: '20px', borderBottom: '1px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Resumo de Conferência</h3>
                        <div style={{ display: 'flex', gap: '15px', fontSize: '0.85rem' }}>
                            <span style={{ color: 'var(--success)', fontWeight: 700 }}>{stats.sucesso} Baixados</span>
                            <span style={{ color: '#F59E0B', fontWeight: 700 }}>{stats.aviso} Histórico</span>
                            <span style={{ color: 'var(--danger)', fontWeight: 700 }}>{stats.erro} Falhas</span>
                        </div>
                    </div>

                    <div style={{ maxHeight: '450px', overflowY: 'auto' }}>
                        {resultados.filter(r => r.status !== 'SOBRA').map((res, i) => (
                            <div key={i} style={{ 
                                display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 20px', 
                                borderBottom: '1px solid var(--border-surface)',
                                backgroundColor: i % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.01)'
                            }}>
                                <div style={{ color: res.status === 'SUCESSO' ? 'var(--success)' : res.status === 'AVISO' ? '#F59E0B' : 'var(--danger)' }}>
                                    {res.status === 'SUCESSO' ? <CheckCircle2 size={18} /> : res.status === 'AVISO' ? <AlertTriangle size={18} /> : <XCircle size={18} />}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{res.serial}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'gray' }}>{res.material} | <b style={{color:'var(--brand-vivo)'}}>{res.vendedor}</b></div>
                                </div>
                                {res.mensagem && <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'gray' }}>{res.mensagem}</div>}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* MODAL DE ENTRADA PARA REGULARIZAÇÃO */}
            {modalAberto && (
                <ModalEntrada 
                    show={modalAberto} 
                    onClose={() => {
                        setModalAberto(false);
                        setSobraParaCadastrar(null);
                    }}
                    serialForcado={sobraParaCadastrar || ''}
                    onSuccess={() => {
                        showToast('Item cadastrado com sucesso!', 'success');
                        carregarFila(); // Atualiza a fila global do banco
                        setModalAberto(false);
                        setSobraParaCadastrar(null);
                    }}
                />
            )}
        </div>
    );
};

// ─── Sub-componentes Simplificados ───

const FileBox: React.FC<any> = ({ tipo, icon, label, desc, file, onSelect, onRemove }) => (
    <div className="surface-card" style={{ padding: '20px', textAlign: 'center', border: file ? '2px solid var(--brand-vivo)' : '1px solid var(--border-surface)' }}>
        <div style={{ color: 'var(--brand-vivo)', marginBottom: '10px', display: 'flex', justifyContent: 'center' }}>{icon}</div>
        <h4 style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '2px' }}>{label}</h4>
        <p style={{ fontSize: '0.7rem', color: 'gray', marginBottom: '15px' }}>{desc}</p>
        
        {!file ? (
            <label className="btn-secondary" style={{ padding: '8px 16px', fontSize: '0.75rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Upload size={14} /> Selecionar
                <input type="file" accept=".csv" hidden onChange={(e) => onSelect(e, tipo)} />
            </label>
        ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '8px', backgroundColor: 'var(--brand-vivo-light)', borderRadius: '6px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand-vivo)', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {file.name}
                </span>
                <button onClick={() => onRemove(tipo)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)' }}>
                    <Trash2 size={14} />
                </button>
            </div>
        )}
    </div>
);
