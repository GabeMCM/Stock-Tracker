import React, { useState, useEffect } from 'react';
import { Loader2, Lock, Eye, EyeOff, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api';

export const LoginModal: React.FC<{ show: boolean }> = ({ show }) => {
  const { login, user } = useAuth();
  const [colaboradores, setColaboradores] = useState<{ id: number, nome: string, ativo: number }[]>([]);
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [senha, setSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    if (show) {
      fetch(`${API_BASE_URL}/cadastros/colaboradores`)
        .then(r => r.json())
        .then(data => {
            // Se 'ativo' não existir (undefined), assume 1 (Ativo) para evitar lista vazia em migrações
            const ativos = Array.isArray(data) ? data.filter((c: any) => c.ativo !== 0) : [];
            setColaboradores(ativos);
        })
        .catch(() => setColaboradores([]));
      
      if (user) setSelectedId(user.id);
    }
  }, [show, user]);

  if (!show) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !senha) return;

    setLoading(true);
    setErro('');
    try {
      await login(Number(selectedId), senha);
      // Se chegou aqui, logou com sucesso. O modal fechará via AuthContext (prop show mudará)
    } catch (err: any) {
      setErro(err.message || 'Senha incorreta ou usuário inativo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(10, 10, 20, 0.8)', backdropFilter: 'blur(12px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
    }}>
      <div className="modal-content animate-fade-in" style={{
        backgroundColor: 'var(--bg-surface)', borderRadius: '24px',
        width: '90%', maxWidth: '400px', padding: '40px 32px',
        boxShadow: '0 25px 50px -12px rgba(102, 0, 153, 0.4)',
        border: '1px solid rgba(102, 0, 153, 0.2)', textAlign: 'center'
      }}>
        
        <div style={{ 
          width: '64px', height: '64px', borderRadius: '20px', 
          backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 24px'
        }}>
          <Lock size={32} />
        </div>

        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '8px' }}>Sistema Bloqueado</h2>
        <p style={{ color: 'gray', fontSize: '0.9rem', marginBottom: '32px' }}>Acesse sua conta para continuar.</p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ textAlign: 'left' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand-vivo)', textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>Vendedor / Operador</label>
            <div style={{ position: 'relative' }}>
               <UserCheck size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'gray' }} />
               <select 
                value={selectedId}
                onChange={e => setSelectedId(e.target.value ? Number(e.target.value) : '')}
                style={{ width: '100%', padding: '14px 14px 14px 40px', borderRadius: '12px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none', appearance: 'none', cursor: 'pointer' }}
                required
               >
                 <option value="">Selecione seu nome...</option>
                 {colaboradores.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
               </select>
            </div>
          </div>

          <div style={{ textAlign: 'left' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand-vivo)', textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>Senha de Acesso</label>
            <div style={{ position: 'relative' }}>
               <input 
                type={showPass ? 'text' : 'password'}
                value={senha}
                onChange={e => setSenha(e.target.value)}
                placeholder="••••••••"
                style={{ width: '100%', padding: '14px 14px 14px 14px', borderRadius: '12px', border: '1.5px solid var(--border-surface)', backgroundColor: 'var(--bg-dominant)', color: 'var(--text-dominant)', outline: 'none' }}
                required
               />
               <button type="button" onClick={() => setShowPass(!showPass)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'gray', cursor: 'pointer' }}>
                 {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
               </button>
            </div>
          </div>

          {erro && (
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', fontSize: '0.85rem', fontWeight: 500 }}>
              ⚠️ {erro}
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading || !selectedId || !senha}
            style={{ 
              marginTop: '12px', padding: '16px', borderRadius: '14px', border: 'none',
              backgroundColor: 'var(--brand-vivo)', color: '#fff', fontWeight: 700, fontSize: '1rem',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px',
              transition: 'all 0.2s', boxShadow: '0 10px 20px -5px rgba(102, 0, 153, 0.4)'
            }}
            className="btn-login"
          >
            {loading ? <Loader2 size={20} className="spin" /> : 'Entrar no Sistema'}
          </button>
        </form>

        <p style={{ marginTop: '24px', fontSize: '0.75rem', color: 'gray' }}>
           Vivo Inventory System • v1.0.0
        </p>
      </div>

      <style>{`
        .btn-login:hover:not(:disabled) {
          transform: translateY(-2px);
          filter: brightness(1.1);
        }
        .btn-login:active:not(:disabled) {
          transform: translateY(0);
        }
      `}</style>
    </div>
  );
};
