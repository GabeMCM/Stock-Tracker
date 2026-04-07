import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Loader2, Lock, Eye, EyeOff, UserCheck } from 'lucide-react';
import { API_BASE_URL } from '../api';

export const LoginModal: React.FC = () => {
  const { login, isLocked, user } = useAuth();
  const [colaboradores, setColaboradores] = useState<{ id: number, nome: string }[]>([]);
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [senha, setSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    if (isLocked) {
      fetch(`${API_BASE_URL}/cadastros/colaboradores`)
        .then(r => r.json())
        .then(d => setColaboradores(Array.isArray(d) ? d : []));
      
      // Se já houver um usuário logado (bloqueio), pré-seleciona ele
      if (user) setSelectedId(user.id);
    }
  }, [isLocked, user]);

  if (!isLocked) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !senha) return;
    
    setLoading(true);
    setErro('');
    try {
      await login(Number(selectedId), senha);
      setSenha('');
    } catch (err: any) {
      setErro(err.message || 'Erro ao autenticar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      backgroundColor: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '20px'
    }}>
      <div className="surface-card" style={{ width: '400px', padding: '40px', borderRadius: '20px', textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
          <Lock size={32} />
        </div>

        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '8px' }}>
          {user ? 'Sessão Bloqueada' : 'Acesso Requerido'}
        </h2>
        <p style={{ color: 'gray', fontSize: '0.9rem', marginBottom: '32px' }}>
          Insira sua senha de atividade para prosseguir.
        </p>

        {erro && (
            <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--danger)', color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '20px', fontWeight: 500 }}>
                {erro}
            </div>
        )}

        <form onSubmit={handleSubmit} style={{ textAlign: 'left' }}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'gray', display: 'block', marginBottom: '6px' }}>Colaborador</label>
            <div style={{ position: 'relative' }}>
                <select 
                    value={selectedId} 
                    onChange={e => setSelectedId(Number(e.target.value))}
                    required
                    style={{ 
                        width: '100%', padding: '12px 14px', borderRadius: '10px', 
                        border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', 
                        color: 'var(--text-dominant)', fontSize: '1rem', outline: 'none', cursor: 'pointer', appearance: 'none'
                    }}
                >
                    <option value="">Selecione seu nome...</option>
                    {colaboradores.map(c => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                </select>
                <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', opacity: 0.5 }}>
                    <UserCheck size={16} />
                </div>
            </div>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'gray', display: 'block', marginBottom: '6px' }}>Senha de Atividade</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPass ? 'text' : 'password'}
                autoFocus
                placeholder="••••••"
                value={senha}
                onChange={e => setSenha(e.target.value)}
                required
                style={{ 
                    width: '100%', padding: '12px 40px 12px 14px', borderRadius: '10px', 
                    border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', 
                    color: 'var(--text-dominant)', fontSize: '1.2rem', outline: 'none', letterSpacing: !showPass ? '4px' : 'normal'
                }}
              />
              <button 
                type="button" 
                onClick={() => setShowPass(!showPass)}
                style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}
              >
                {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button 
            className="btn-primary" 
            type="submit" 
            disabled={loading || !selectedId || !senha}
            style={{ width: '100%', padding: '14px', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            {loading ? <Loader2 size={20} className="spin" /> : 'Desbloquear Sistema'}
          </button>
        </form>

        <div style={{ marginTop: '24px', opacity: 0.5, fontSize: '0.75rem' }}>
            Sessão expira após 5 minutos de inatividade.
        </div>
      </div>
    </div>
  );
};
