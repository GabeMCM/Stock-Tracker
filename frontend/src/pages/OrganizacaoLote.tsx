import React, { useState, useEffect, useRef } from 'react';
import { 
  Package, MapPin, Barcode, CheckCircle2, 
  AlertCircle, ArrowRightLeft, Trash2, Save
} from 'lucide-react';
import { API_BASE_URL, fetchWithAuth } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ModalEntrada } from '../components/ModalEntrada';
import { normalizeSerial } from '../utils';

interface ItemHistorico {
    serial: string;
    material: string;
    status: 'OK' | 'MOVIDO' | 'NOVO';
    localAnterior?: string;
    localAnteriorId?: number; // Para permitir estorno automático
}

export const OrganizacaoLote: React.FC = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const inputRef = useRef<HTMLInputElement>(null);

    const [localDestinoId, setLocalDestinoId] = useState<string>('');
    const [locais, setLocais] = useState<any[]>([]);
    const [inputSerial, setInputSerial] = useState('');
    const [historico, setHistorico] = useState<ItemHistorico[]>([]);
    
    // Fila de Espera (Itens não encontrados no sistema)
    const [sobras, setSobras] = useState<string[]>([]);
    const [resolvendoSobra, setResolvendoSobra] = useState<string | null>(null);

    const isMobile = window.innerWidth <= 768;

    // Carregar locais disponíveis (A-Z)
    const carregarDados = async () => {
        try {
            const resLocais = await fetchWithAuth(`${API_BASE_URL}/cadastros/locais`);
            const dLocais = await resLocais.json();
            setLocais(Array.isArray(dLocais) ? dLocais : []);
            
            // BUSCAR SOBRAS PERSISTENTES DO BANCO
            const resSobras = await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila`);
            const dSobras = await resSobras.json();
            setSobras(dSobras.filter((s: any) => s.origem_fluxo === 'ORGANIZACAO').map((s: any) => s.serial));
        } catch {
            showToast('Erro ao carregar dados.', 'error');
        }
    };

    useEffect(() => {
        carregarDados();
    }, []);

    // Foco constante (Desktop)
    useEffect(() => {
        if (isMobile) return;
        const timer = setInterval(() => {
            if (document.activeElement?.tagName !== 'INPUT' && 
                document.activeElement?.tagName !== 'SELECT' && 
                !resolvendoSobra && localDestinoId) {
                inputRef.current?.focus();
            }
        }, 500);
        return () => clearInterval(timer);
    }, [resolvendoSobra, localDestinoId]);

    const handleBip = async (e: React.FormEvent) => {
        e.preventDefault();
        let bipado = inputSerial.trim().toUpperCase();
        
        // Normalização Inteligente de ICCID
        if (bipado.startsWith('89') && bipado.length >= 19) {
            bipado = bipado.substring(2);
        }

        if (!bipado || !localDestinoId) return;

        try {
            // 1. Verificar se o item existe no sistema
            const resBusca = await fetchWithAuth(`${API_BASE_URL}/registros/estoque`);
            const estoque = await resBusca.json();
            const item = estoque.find((i: any) => i.serial === bipado);

            if (item) {
                // Se existe, verificar local
                if (String(item.local_id) === localDestinoId) {
                    showToast(`✅ ${bipado} já está no local correto.`, 'success');
                    setHistorico(prev => [{ serial: bipado, material: item.material_descricao, status: 'OK' }, ...prev.slice(0, 49)]);
                } else {
                    // Mover sistema para cá
                    const resMove = await fetchWithAuth(`${API_BASE_URL}/registros/estoque/alterar-local`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            serial: bipado,
                            novoLocalId: Number(localDestinoId),
                            colab_id: user?.id,
                            autor_id: user?.id
                        })
                    });
                    const dMove = await resMove.json();
                    if (!resMove.ok) throw new Error(dMove.erro || 'Erro ao mover item.');

                    showToast(`🔄 ${bipado} MOVIDO PARA ESTE LOCAL.`, 'info');
                    setHistorico(prev => [{ 
                        serial: bipado, 
                        material: item.material_descricao, 
                        status: 'MOVIDO',
                        localAnterior: item.local_nome || 'SEM LOCAL',
                        localAnteriorId: item.local_id
                    }, ...prev.slice(0, 49)]);
                }
            } else {
                // Não encontrado -> PERSISTIR NA Fila de Sobras do Banco
                if (!sobras.includes(bipado)) {
                    await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila`, {
                        method: 'POST',
                        body: JSON.stringify({
                            serial: bipado,
                            origem: 'ORGANIZACAO',
                            detalhe: `Bipagem no local ${locais.find(l => String(l.id) === localDestinoId)?.nome || 'N/A'}`,
                        })
                    });
                    
                    setSobras(prev => [...prev, bipado]);
                    setHistorico(prev => [{ serial: bipado, material: 'CADASTRO PENDENTE', status: 'NOVO' }, ...prev.slice(0, 49)]);
                    showToast(`⚠️ ${bipado} não identificado. Salvo na fila global.`, 'warning');
                }
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        } finally {
            setInputSerial('');
        }
    };

    const removerSobra = async (s: string) => {
        try {
            await fetchWithAuth(`${API_BASE_URL}/registros/regularizacao/fila/${s}`, { method: 'DELETE' });
            setSobras(sobras.filter(item => item !== s));
            setHistorico(historico.filter(h => h.serial !== s));
            showToast('Item removido da fila.', 'info');
        } catch {
            showToast('Erro ao remover da fila.', 'error');
        }
    };

    const estornarAcao = async (h: ItemHistorico) => {
        if (!h.localAnteriorId) return;
        try {
            await fetchWithAuth(`${API_BASE_URL}/registros/estoque/alterar-local`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    serial: h.serial,
                    novoLocalId: h.localAnteriorId,
                    colab_id: user?.id,
                    autor_id: user?.id
                })
            });
            showToast(`🔄 Item ${h.serial} retornado para ${h.localAnterior}.`, 'info');
            setHistorico(historico.filter(item => item.serial !== h.serial));
        } catch {
            showToast('Erro ao estornar movimentação.', 'error');
        }
    };

    const handleSucessoEntrada = () => {
        // Ao cadastrar, ele já sai do banco automaticamente pelo Adapter do backend
        const restam = sobras.slice(1);
        setSobras(restam);
        if (restam.length > 0) {
            setResolvendoSobra(restam[0]);
        } else {
            setResolvendoSobra(null);
            showToast('Regularização concluída!', 'success');
        }
    };

    return (
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
            <header style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-dominant)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Package size={32} color="var(--brand-vivo)" /> Organização em Lote
                    </h1>
                    <p style={{ color: 'gray', marginTop: '4px' }}>Auditoria Corretiva: Mapeie itens físicos para seus locais reais.</p>
                </div>
                
                <div style={{ display: 'flex', gap: '12px' }}>
                    {sobras.length > 0 && (
                        <button 
                            onClick={() => setResolvendoSobra(sobras[0])}
                            className="btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--brand-vivo)' }}
                        >
                            <Save size={16} /> Regularizar ({sobras.length})
                        </button>
                    )}
                </div>
            </header>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 340px', gap: '24px' }}>
                <section>
                    {/* PASSO 1: SELECIONAR LOCAL */}
                    <div className="surface-card" style={{ padding: '24px', border: '2px solid var(--brand-vivo)', marginBottom: '24px' }}>
                        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '8px', color: 'gray' }}>
                            <MapPin size={14} /> 1. ONDE VOCÊ ESTÁ AGORA? (LOCAL DESTINO)
                        </label>
                        <select 
                            value={localDestinoId}
                            onChange={(e) => setLocalDestinoId(e.target.value)}
                            style={{ 
                                width: '100%', padding: '16px', fontSize: '1.2rem', fontWeight: 700, 
                                borderRadius: '12px', border: '1.5px solid var(--border-surface)',
                                backgroundColor: 'var(--bg-dominant)', color: 'var(--brand-vivo)', outline: 'none'
                            }}
                        >
                            <option value="">-- SELECIONE O LOCAL --</option>
                            {locais.map(l => (
                                <option key={l.id} value={l.id}>{l.nome}</option>
                            ))}
                        </select>
                    </div>

                    {/* PASSO 2: BIPAGEM */}
                    <div 
                        className="surface-card" 
                        style={{ 
                            padding: '24px', opacity: localDestinoId ? 1 : 0.5, pointerEvents: localDestinoId ? 'all' : 'none',
                            transition: 'all 0.3s ease'
                        }}
                    >
                        <form onSubmit={handleBip}>
                            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '12px', color: 'gray' }}>
                                <Barcode size={14} /> 2. BIPANDO ITENS DESTE LOCAL...
                            </label>
                            <input 
                                ref={inputRef}
                                value={inputSerial}
                                onChange={(e) => setInputSerial(normalizeSerial(e.target.value))}
                                placeholder={localDestinoId ? "Bipe o serial do item físico..." : "Selecione o local acima primeiro"}
                                style={{ 
                                    width: '100%', padding: '20px', fontSize: '1.4rem', fontWeight: 800,
                                    borderRadius: '12px', border: '2px solid var(--border-surface)',
                                    backgroundColor: 'var(--bg-dominant)', textAlign: 'center', outline: 'none',
                                    color: 'var(--brand-vivo)', letterSpacing: '2px'
                                }}
                            />
                        </form>
                    </div>

                    {/* LISTA DE ATIVIDADES RECENTES */}
                    <div style={{ marginTop: '24px' }}>
                        <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'gray', marginBottom: '12px' }}>CONFERÊNCIA NESTA SESSÃO</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {historico.length === 0 && <div style={{ padding: '40px', textAlign: 'center', color: 'lightgray' }}>Aguardando primeira bipagem...</div>}
                            {historico.map((h, idx) => (
                                <div key={idx} style={{ 
                                    display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', 
                                    backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-surface)'
                                }}>
                                    <div style={{ 
                                        width: '40px', height: '40px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        backgroundColor: h.status === 'OK' ? 'rgba(16,185,129,0.1)' : h.status === 'MOVIDO' ? 'rgba(59,130,246,0.1)' : 'rgba(239,68,68,0.1)',
                                        color: h.status === 'OK' ? 'var(--success)' : h.status === 'MOVIDO' ? 'var(--info)' : 'var(--danger)'
                                    }}>
                                        {h.status === 'OK' ? <CheckCircle2 size={24} /> : h.status === 'MOVIDO' ? <ArrowRightLeft size={24} /> : <AlertCircle size={24} />}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{h.serial}</div>
                                        <div style={{ fontSize: '0.8rem', color: 'gray' }}>{h.material}</div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span style={{ 
                                            fontSize: '0.65rem', fontWeight: 800, padding: '4px 8px', borderRadius: '4px',
                                            backgroundColor: h.status === 'OK' ? 'var(--success)' : h.status === 'MOVIDO' ? '#3B82F6' : 'var(--danger)',
                                            color: '#fff'
                                        }}>
                                            {h.status === 'OK' ? 'CORRETO' : h.status === 'MOVIDO' ? `DE: ${h.localAnterior}` : 'SOBRA'}
                                        </span>
                                        {h.status === 'MOVIDO' && (
                                            <button 
                                              onClick={() => estornarAcao(h)}
                                              style={{ background: 'none', border: '1px solid var(--border-surface)', borderRadius: '4px', cursor: 'pointer', fontSize: '0.6rem', padding: '2px 6px', color: 'gray' }}
                                            >
                                                Desfazer
                                            </button>
                                        )}
                                        {h.status === 'NOVO' && (
                                            <button 
                                              onClick={() => removerSobra(h.serial)}
                                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', display: 'flex' }}
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <aside>
                    <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border-surface)', padding: '20px', position: 'sticky', top: '24px' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <AlertCircle size={18} color="var(--warning)" /> Sobras ({sobras.length})
                        </h3>
                        {sobras.length === 0 ? (
                            <p style={{ fontSize: '0.85rem', color: 'gray', textAlign: 'center', padding: '20px' }}>Nenhuma sobra detectada.</p>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {sobras.map(s => (
                                    <div key={s} style={{ 
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        padding: '10px 14px', borderRadius: '10px', backgroundColor: 'var(--bg-dominant)',
                                        border: '1px solid var(--border-surface)', fontSize: '0.85rem', fontWeight: 700
                                    }}>
                                        {s}
                                        <button 
                                            onClick={() => removerSobra(s)} 
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)' }}
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </aside>
            </div>

            {resolvendoSobra && (
                <ModalEntrada 
                    show={!!resolvendoSobra}
                    onClose={() => setResolvendoSobra(null)}
                    onSuccess={handleSucessoEntrada}
                    serialForcado={resolvendoSobra}
                    localForcado={localDestinoId}
                    materialInicial=""
                />
            )}
        </div>
    );
};
