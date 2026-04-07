import { useEffect, useState } from 'react';
import { PackageX, AlertTriangle, Activity, Lock, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api';

interface DashboardInsights {
  semPrateleira: number;
  solicitacoesAtrasadas: number;
  reservasPendentes: number;
  reservasAtivas: number;
}

export const Dashboard = () => {
  const [data, setData] = useState<DashboardInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!user) return;
    fetch(`${API_BASE_URL}/registros/dashboard/insights`, {
      headers: { 'x-user-id': String(user.id) }
    })
      .then(res => res.json())
      .then(json => {
        if(json.alertas) {
          setData(json.alertas);
        }
      })
      .catch(err => console.error("Falha ao puxar dashboard:", err))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: isMobile ? '20px' : '32px' }}>
         <div style={{ padding: '8px', backgroundColor: 'var(--brand-vivo-light)', color: 'var(--brand-vivo)', borderRadius: '8px' }}>
            <Activity size={isMobile ? 20 : 24} />
         </div>
         <h1 style={{ fontSize: isMobile ? '1.5rem' : '1.8rem', fontWeight: 600 }}>Visão Geral</h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(280px, 1fr))', gap: isMobile ? '12px' : '24px' }}>
        
        {/* WIDGET: Solicitações Atrasadas */}
        <div className="surface-card" style={{ padding: isMobile ? '16px 20px' : '24px', borderLeft: '4px solid var(--danger)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ color: 'gray', fontSize: '0.9rem', marginBottom: '10px' }}>Solicitações Atrasadas</h3>
              <p style={{ fontSize: '2.5rem', fontWeight: 700, color: data?.solicitacoesAtrasadas && data.solicitacoesAtrasadas > 0 ? 'var(--danger)' : 'var(--success)' }}>
                {loading ? '...' : (data?.solicitacoesAtrasadas || 0)}
              </p>
            </div>
            <div style={{ padding: '10px', backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: '50%' }}>
              <AlertTriangle color="var(--danger)" size={24} />
            </div>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'gray', marginTop: '10px', display: 'block' }}>Itens "Em Trânsito" pendentes.</span>
        </div>

        {/* WIDGET: Reservas Pendentes */}
        <div className="surface-card" style={{ padding: isMobile ? '16px 20px' : '24px', borderLeft: '4px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ color: 'gray', fontSize: '0.9rem', marginBottom: '10px' }}>Aguardando Reserva</h3>
              <p style={{ fontSize: '2.5rem', fontWeight: 700, color: '#f59e0b' }}>
                {loading ? '...' : (data?.reservasPendentes || 0)}
              </p>
            </div>
            <div style={{ padding: '10px', backgroundColor: 'rgba(245,158,11,0.1)', borderRadius: '50%' }}>
              <Clock color="#f59e0b" size={24} />
            </div>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'gray', marginTop: '10px', display: 'block' }}>Solicitações aguardando aprovação.</span>
        </div>

        {/* WIDGET: Reservas Ativas */}
        <div className="surface-card" style={{ padding: isMobile ? '16px 20px' : '24px', borderLeft: '4px solid #0891b2' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ color: 'gray', fontSize: '0.9rem', marginBottom: '10px' }}>Reservas Ativas</h3>
              <p style={{ fontSize: '2.5rem', fontWeight: 700, color: '#0891b2' }}>
                {loading ? '...' : (data?.reservasAtivas || 0)}
              </p>
            </div>
            <div style={{ padding: '10px', backgroundColor: 'rgba(6,182,212,0.1)', borderRadius: '50%' }}>
              <Lock color="#0891b2" size={24} />
            </div>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'gray', marginTop: '10px', display: 'block' }}>Itens garantidos por 24 horas.</span>
        </div>

        {/* WIDGET: Sem Local */}
        <div className="surface-card" style={{ padding: isMobile ? '16px 20px' : '24px', borderLeft: '4px solid gray' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ color: 'gray', fontSize: '0.9rem', marginBottom: '10px' }}>Fora da Prateleira</h3>
              <p style={{ fontSize: '2.5rem', fontWeight: 700, color: 'gray' }}>
                {loading ? '...' : (data?.semPrateleira || 0)}
              </p>
            </div>
            <div style={{ padding: '10px', backgroundColor: 'rgba(107,114,128,0.1)', borderRadius: '50%' }}>
              <PackageX color="gray" size={24} />
            </div>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'gray', marginTop: '10px', display: 'block' }}>Itens sem localização definida.</span>
        </div>

      </div>
    </div>
  );
};
