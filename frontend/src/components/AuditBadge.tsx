import React, { useState } from 'react';
import { User, Clock, Info } from 'lucide-react';

interface AuditBadgeProps {
  autorNome?: string;
  dataHora?: string;
  label?: string;
}

export const AuditBadge: React.FC<AuditBadgeProps> = ({ autorNome, dataHora, label = 'Registrado por' }) => {
  const [show, setShow] = useState(false);

  if (!autorNome) return null;

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  };

  return (
    <div style={{ position: 'relative', display: 'inline-block', marginLeft: '6px' }}>
      <button
        onClick={() => setShow(!show)}
        onMouseLeave={() => setShow(false)}
        style={{
          background: 'none',
          border: 'none',
          padding: '4px',
          cursor: 'pointer',
          color: 'var(--brand-vivo)',
          display: 'flex',
          alignItems: 'center',
          borderRadius: '50%',
          backgroundColor: 'var(--brand-vivo-light)',
          transition: 'all 0.2s ease',
          transform: show ? 'scale(1.1)' : 'scale(1)'
        }}
        title="Detalhes da Auditoria"
      >
        <User size={12} strokeWidth={3} />
      </button>

      {show && (
        <div style={{
          position: 'absolute',
          bottom: '100%',
          right: '50%',
          transform: 'translateX(50%)',
          marginBottom: '8px',
          width: '220px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--brand-vivo)',
          borderRadius: '8px',
          padding: '12px',
          boxShadow: '0 8px 24px rgba(102, 0, 153, 0.2)',
          zIndex: 100,
          textAlign: 'left',
          animation: 'fadeIn 0.2s ease'
        }}>
          <style>{`
            @keyframes fadeIn {
              from { opacity: 0; transform: translateX(50%) translateY(4px); }
              to { opacity: 1; transform: translateX(50%) translateY(0); }
            }
          `}</style>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--brand-vivo)', fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
            <Info size={14} /> Detalhes da Operação
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <User size={14} color="gray" />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '0.65rem', color: 'gray', fontWeight: 500 }}>{label}</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{autorNome}</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={14} color="gray" />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '0.65rem', color: 'gray', fontWeight: 500 }}>Data/Hora</span>
                <span style={{ fontSize: '0.85rem' }}>{formatDate(dataHora)}</span>
              </div>
            </div>
          </div>

          <div style={{
            position: 'absolute',
            top: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            borderWidth: '6px',
            borderStyle: 'solid',
            borderColor: 'var(--brand-vivo) transparent transparent transparent'
          }} />
        </div>
      )}
    </div>
  );
};
