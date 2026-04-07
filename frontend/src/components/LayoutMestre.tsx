import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, PackagePlus, ClipboardList, ArrowRightLeft, 
  Lock, FileCheck, FileWarning, PackageSearch, History, 
  RotateCcw, Settings, LogOut, Menu, X, ChevronLeft, 
  AlertCircle, Clock, Boxes, User, Moon, Sun, Bell, CheckCircle2,
  Package
} from 'lucide-react';
import { ToastContainer } from './ToastContainer';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../context/AuthContext';
import { LoginModal } from './LoginModal';
import { API_BASE_URL } from '../api';
import { canUserAccess } from '../config/features';

export const LayoutMestre: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Detector de Mobile
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (mobile) setCollapsed(true); // Sempre recolhido/fechado no mobile por padrão
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const hasP = (p: string) => canUserAccess(user?.permissoes, p);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%' }}>
      {/* MODAL DE AUTENTICAÇÃO */}
      <LoginModal />

      {/* OVERLAY PARA MOBILE */}
      {isMobile && !collapsed && (
        <div className="sidebar-overlay" onClick={() => setCollapsed(true)} />
      )}

      {/* SIDEBAR */}
      <aside 
        className={isMobile ? `sidebar-drawer ${!collapsed ? 'open' : ''}` : ''}
        style={{
          width: !isMobile && collapsed ? '64px' : '280px',
          minWidth: !isMobile && collapsed ? '64px' : '280px',
          borderRight: '1px solid var(--border-surface)',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--bg-surface)',
          transition: 'width 0.25s ease, min-width 0.25s ease',
          overflow: 'hidden',
          zIndex: isMobile ? 1001 : 1,
        }}
      >
        {/* LOGO */}
        <div style={{ 
          padding: collapsed ? '0 14px' : '0 24px', 
          display: 'flex', 
          alignItems: 'center', 
          gap: '12px', 
          borderBottom: '1px solid var(--border-surface)', 
          height: '64px',
          boxSizing: 'border-box',
          flexShrink: 0
        }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: 'var(--brand-vivo)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Package color="white" size={20} />
          </div>
          {!collapsed && <h2 style={{ fontSize: '1.2rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden' }}>Estoque Vivo</h2>}
        </div>

        {/* NAV */}
        <nav style={{ padding: collapsed ? '10px 8px' : '10px 16px', display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>

          {hasP('estoque_busca') && (
            <>
              {!collapsed && <SectionLabel>Principal</SectionLabel>}
              <NavItem to="/" icon={<LayoutDashboard size={18} />} label="Painel Geral" collapsed={collapsed} />
            </>
          )}

          {(hasP('solicitacoes_registrar') || hasP('solicitacoes_abertas') || hasP('transferencias_registrar')) && (
            <>
              {!collapsed && <SectionLabel>Movimentação Diária</SectionLabel>}
              {hasP('solicitacoes_registrar') && <NavItem to="/solicitacoes/nova" icon={<PackagePlus size={18} />} label="Registro de Solicitação" collapsed={collapsed} />}
              {hasP('solicitacoes_abertas') && <NavItem to="/solicitacoes/abertas" icon={<ClipboardList size={18} />} label="Solicitações Abertas" collapsed={collapsed} />}
              {hasP('transferencias_registrar') && <NavItem to="/transferencias/nova" icon={<ArrowRightLeft size={18} />} label="Transferir Estoque" collapsed={collapsed} />}
            </>
          )}

          {(hasP('reservas_minhas') || hasP('reservas_gestao')) && (
            <>
              {!collapsed && <SectionLabel>Reservas 24h</SectionLabel>}
              <NavItem to="/reservas" icon={<Lock size={18} />} label={hasP('reservas_gestao') ? 'Fila de Reservas' : 'Minhas Reservas'} collapsed={collapsed} />
            </>
          )}

          {(hasP('vendas_lote') || hasP('conferencia_divergencia') || hasP('organizacao_lote')) && (
            <>
              {!collapsed && <SectionLabel>Lotes Auxiliares</SectionLabel>}
              {hasP('vendas_lote') && <NavItem to="/operacoes/vendas-lote" icon={<FileCheck size={18} />} label="Fechamento de Vendas" collapsed={collapsed} />}
              {hasP('conferencia_divergencia') && <NavItem to="/operacoes/conferencia" icon={<FileWarning size={18} />} label="Conferência (Divergência)" collapsed={collapsed} />}
              {hasP('organizacao_lote') && <NavItem to="/operacoes/organizacao-lote" icon={<Boxes size={18} />} label="Organização em Lote" collapsed={collapsed} />}
            </>
          )}

          {hasP('estoque_busca') && (
            <>
              {!collapsed && <SectionLabel>Acervo</SectionLabel>}
              <NavItem to="/estoque-busca" icon={<PackageSearch size={18} />} label="Estoque Completo" collapsed={collapsed} />
              {hasP('historico_vendas') && <NavItem to="/historicos/vendas" icon={<History size={18} />} label="Histórico de Vendas" collapsed={collapsed} />}
              {hasP('historico_transferencias') && <NavItem to="/historicos/transferencias" icon={<ArrowRightLeft size={18} />} label="Histórico de Transferências" collapsed={collapsed} />}
              {hasP('historico_devolucoes') && <NavItem to="/historicos/devolucoes" icon={<RotateCcw size={18} />} label="Histórico de Devoluções" collapsed={collapsed} />}
            </>
          )}

          {hasP('cadastros_sistema') && (
            <>
              {!collapsed && <SectionLabel>Administração</SectionLabel>}
              <NavItem to="/cadastros" icon={<Settings size={18} />} label="Cadastros" collapsed={collapsed} />
            </>
          )}

        </nav>
      </aside>

      {/* ÁREA DE TRABALHO */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0, paddingBottom: isMobile ? '64px' : 0 }}>
        {/* HEADER */}
        <header style={{
          height: '64px',
          borderBottom: '1px solid var(--border-surface)',
          backgroundColor: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          flexShrink: 0,
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={() => setCollapsed(p => !p)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-dominant)', padding: '6px', borderRadius: '6px', display: 'flex', alignItems: 'center' }}
            >
              <Menu size={isMobile ? 24 : 20} />
            </button>

            {user && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', backgroundColor: 'var(--bg-dominant)', borderRadius: '8px', border: '1px solid var(--border-surface)' }}>
                <User size={14} color="var(--brand-vivo)" />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                   <span style={{ fontSize: '0.85rem', fontWeight: 600, lineHeight: 1 }}>{user.nome}</span>
                   {!isMobile && <span style={{ fontSize: '0.65rem', color: 'gray', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{user.cargo_nome}</span>}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={toggleTheme}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '8px 12px', borderRadius: '20px',
                border: '1px solid var(--border-surface)',
                backgroundColor: 'transparent', cursor: 'pointer',
                color: 'var(--text-dominant)', transition: 'all 0.3s ease'
              }}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            {user && <NotificacoesMenu userId={user.id} />}

            {user && (
              <button
                onClick={logout}
                title="Bloquear terminal"
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  padding: '8px 12px', borderRadius: '20px',
                  border: '1px solid var(--border-surface)',
                  backgroundColor: 'rgba(239,68,68,0.1)', cursor: 'pointer',
                  color: 'var(--danger)', transition: 'all 0.3s ease'
                }}
              >
                <Lock size={16} />
                {!isMobile && <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Bloquear</span>}
              </button>
            )}
          </div>
        </header>

        {/* CONTEÚDO */}
        <div className="main-content" style={{ padding: isMobile ? '20px' : '32px', flex: 1, overflowY: 'auto' }}>
          {children}
        </div>

        {/* BOTTOM NAV PARA MOBILE */}
        {isMobile && <BottomNav hasP={hasP} />}
        
        {/* CONTAINER DE NOTIFICAÇÕES (TOASTS) */}
        <ToastContainer />
      </main>
    </div>
  );
};

// Componente de Notificações
function NotificacoesMenu({ userId }: { userId: number }) {
    const [open, setOpen] = useState(false);
    const [notificacoes, setNotificacoes] = useState<any[]>([]);
    
    const fetchNotifs = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/reservas/notificacoes/${userId}`, {
                headers: { 'x-user-id': String(userId) }
            });
            const data = await res.json();
            if (Array.isArray(data)) setNotificacoes(data);
        } catch (e) { console.error(e); }
    };

    const marcarLida = async (id: number) => {
        try {
            await fetch(`${API_BASE_URL}/reservas/notificacoes/${id}/lida`, { 
                method: 'POST',
                headers: { 'x-user-id': String(userId) }
            });
            fetchNotifs();
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        fetchNotifs();
        const interval = setInterval(fetchNotifs, 60000); // 60s - otimização para hardware baixo
        return () => clearInterval(interval);
    }, [userId]);

    const pendentes = notificacoes.filter(n => n.lida === 0);

    return (
        <div style={{ position: 'relative' }}>
            <button 
                onClick={() => setOpen(!open)}
                style={{ 
                  background: 'none', border: 'none', color: 'var(--text-dominant)', 
                  cursor: 'pointer', display: 'flex', position: 'relative',
                  padding: '8px', borderRadius: '50%', transition: 'background 0.2s'
                }}
                className="btn-notif"
            >
                <Bell size={20} />
                {pendentes.length > 0 && (
                    <span style={{ 
                        position: 'absolute', top: '4px', right: '4px', width: '10px', height: '10px', 
                        backgroundColor: 'var(--danger)', borderRadius: '50%', border: '2px solid var(--bg-surface)' 
                    }} />
                )}
            </button>
            {open && (
                <div style={{ 
                  position: 'absolute', top: '44px', right: 0, width: '320px', 
                  backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-surface)', 
                  borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)', zIndex: 100, 
                  padding: '0', overflow: 'hidden' 
                }} className="animate-fade-in">
                    <div style={{ padding: '16px', borderBottom: '1px solid var(--border-surface)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>Notificações</h4>
                        {pendentes.length > 0 && <span style={{ fontSize: '0.7rem', color: 'gray' }}>{pendentes.length} novas</span>}
                    </div>
                    <div style={{ maxHeight: '360px', overflowY: 'auto' }}>
                        {notificacoes.length === 0 ? (
                            <div style={{ padding: '24px', textAlign: 'center', color: 'gray', fontSize: '0.8rem' }}>Sem notificações.</div>
                        ) : (
                            notificacoes.map(n => (
                                <div key={n.id} 
                                    onClick={() => marcarLida(n.id)}
                                    style={{ 
                                      padding: '12px 16px', borderBottom: '1px solid var(--border-surface)', 
                                      cursor: 'pointer', backgroundColor: n.lida ? 'transparent' : 'var(--brand-vivo-light)',
                                      display: 'flex', gap: '12px', opacity: n.lida ? 0.7 : 1
                                    }}
                                    className="notif-item"
                                >
                                    <div style={{ marginTop: '2px' }}>
                                        {n.tipo === 'confirmacao' ? <CheckCircle2 size={16} color="var(--success)" /> : 
                                         n.tipo === 'expiracao' ? <Clock size={16} color="var(--danger)" /> : 
                                         <AlertCircle size={16} color="#f59e0b" />}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-dominant)' }}>{n.titulo}</div>
                                        <div style={{ fontSize: '0.75rem', color: 'gray', marginTop: '2px' }}>{n.mensagem}</div>
                                        <div style={{ fontSize: '0.65rem', color: 'gray', marginTop: '4px' }}>{new Date(n.data_criacao).toLocaleString()}</div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
            <style>{`
              .btn-notif:hover { background-color: var(--bg-dominant); }
              .notif-item:hover { background-color: var(--bg-dominant); }
            `}</style>
        </div>
    );
}

// ─── Sub-componentes ─────────────────────────────────────
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'gray', marginTop: '18px', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.6px', paddingLeft: '6px' }}>
      {children}
    </div>
  );
}

function NavItem({ to, icon, label, collapsed }: { to: string; icon: React.ReactNode; label: string; collapsed: boolean }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      title={collapsed ? label : undefined}
      style={({ isActive }) => ({
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: collapsed ? '10px' : '10px 14px',
        borderRadius: '8px',
        textDecoration: 'none',
        color: isActive ? 'var(--brand-vivo)' : 'var(--text-dominant)',
        backgroundColor: isActive ? 'var(--brand-vivo-light)' : 'transparent',
        fontWeight: isActive ? 600 : 500,
        fontSize: '0.88rem',
        transition: 'all 0.15s ease',
        justifyContent: collapsed ? 'center' : 'flex-start',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      })}
    >
      <span style={{ flexShrink: 0 }}>{icon}</span>
      {!collapsed && <span>{label}</span>}
    </NavLink>
  );
}

function BottomNav({ hasP }: { hasP: (p: string) => boolean }) {
    return (
        <div style={{
            position: 'fixed', bottom: 0, left: 0, right: 0, height: '64px',
            backgroundColor: 'var(--bg-surface)', borderTop: '1px solid var(--border-surface)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-around',
            zIndex: 900, paddingBottom: 'env(safe-area-inset-bottom)'
        }}>
            <BottomNavItem to="/" icon={<LayoutDashboard size={20} />} label="Início" />
            {hasP('solicitacoes_registrar') && <BottomNavItem to="/solicitacoes/nova" icon={<PackagePlus size={20} />} label="Retirar" />}
            {(hasP('reservas_minhas') || hasP('reservas_gestao')) && <BottomNavItem to="/reservas" icon={<Lock size={20} />} label="Reservas" />}
            <BottomNavItem to="/estoque-busca" icon={<PackageSearch size={20} />} label="Estoque" />
        </div>
    );
}

function BottomNavItem({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
    return (
        <NavLink to={to} end style={({ isActive }) => ({
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px',
            color: isActive ? 'var(--brand-vivo)' : 'gray', textDecoration: 'none',
            fontSize: '0.65rem', fontWeight: 600, transition: 'color 0.2s'
        })}>
            {icon}
            <span>{label}</span>
        </NavLink>
    );
}
