import React from 'react';
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const ToastContainer: React.FC = () => {
  const { toasts, hideToast } = useToast();

  if (toasts.length === 0) return null;

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle2 size={18} />;
      case 'error': return <AlertCircle size={18} />;
      case 'warning': return <AlertTriangle size={18} />;
      default: return <Info size={18} />;
    }
  };

  const getColor = (type: string) => {
    switch (type) {
      case 'success': return 'var(--success)';
      case 'error': return 'var(--danger)';
      case 'warning': return '#f59e0b';
      default: return 'var(--brand-vivo)';
    }
  };

  const getBg = (type: string) => {
    switch (type) {
      case 'success': return 'rgba(16, 185, 129, 0.1)';
      case 'error': return 'rgba(239, 68, 68, 0.1)';
      case 'warning': return 'rgba(245, 158, 11, 0.1)';
      default: return 'var(--brand-vivo-light)';
    }
  };

  return (
    <div style={{
      position: 'fixed', bottom: '24px', right: '24px', 
      display: 'flex', flexDirection: 'column', gap: '10px', 
      zIndex: 9999, pointerEvents: 'none'
    }}>
      {toasts.map(toast => (
        <div 
          key={toast.id}
          className="animate-slide-up"
          style={{
            pointerEvents: 'auto',
            padding: '14px 20px',
            borderRadius: '12px',
            backgroundColor: 'var(--bg-surface)',
            border: `1px solid ${getBg(toast.type).replace('0.1', '0.2')}`,
            boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            minWidth: '280px',
            maxWidth: '420px',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div style={{ color: getColor(toast.type), flexShrink: 0 }}>
            {getIcon(toast.type)}
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600, flex: 1, color: 'var(--text-dominant)' }}>
            {toast.message}
          </p>
          <button 
            onClick={() => hideToast(toast.id)}
            style={{ 
              background: 'none', border: 'none', cursor: 'pointer', 
              color: 'gray', padding: '4px', borderRadius: '6px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <X size={16} />
          </button>
        </div>
      ))}

      <style>{`
        @keyframes slideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .animate-slide-up {
          animation: slideUp 0.3s ease-out forwards;
        }
      `}</style>
    </div>
  );
};
