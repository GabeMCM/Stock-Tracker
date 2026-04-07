import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface ConfirmModalProps {
  show: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'danger' | 'primary' | 'warning';
  children?: React.ReactNode;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  show, onClose, onConfirm, title, message, 
  confirmText = 'Confirmar', cancelText = 'Cancelar', 
  type = 'primary', children
}) => {
  if (!show) return null;

  const getThemeColor = () => {
    if (type === 'danger') return 'var(--danger)';
    if (type === 'warning') return '#f59e0b';
    return 'var(--brand-vivo)';
  };

  const getBgLight = () => {
    if (type === 'danger') return 'rgba(239, 68, 68, 0.1)';
    if (type === 'warning') return 'rgba(245, 158, 11, 0.1)';
    return 'var(--brand-vivo-light)';
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex',
      alignItems: 'center', justifyContent: 'center',
      zIndex: 3000, backdropFilter: 'blur(4px)',
      padding: '20px'
    }}>
      <div className="surface-card animate-fade-in" style={{ 
        width: '100%', maxWidth: '400px', padding: '24px', 
        borderRadius: '16px', position: 'relative',
        boxShadow: '0 20px 50px rgba(0,0,0,0.3)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <div style={{ 
            padding: '10px', 
            backgroundColor: getBgLight(), 
            color: getThemeColor(), 
            borderRadius: '12px' 
          }}>
            <AlertCircle size={24} />
          </div>
          <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>{title}</h3>
        </div>

        <p style={{ color: 'gray', fontSize: '0.95rem', lineHeight: 1.5, marginBottom: '24px' }}>
          {message}
        </p>

        {children && <div style={{ marginBottom: '24px' }}>{children}</div>}

        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            onClick={onClose} 
            className="btn-secondary" 
            style={{ flex: 1, padding: '12px', borderRadius: '10px' }}
          >
            {cancelText}
          </button>
          <button 
            onClick={() => { onConfirm(); onClose(); }} 
            className="btn-primary" 
            style={{ 
              flex: 1, 
              padding: '12px', 
              borderRadius: '10px',
              backgroundColor: getThemeColor(),
              boxShadow: type === 'primary' ? '0 4px 12px rgba(102,0,153,0.3)' : 'none'
            }}
          >
            {confirmText}
          </button>
        </div>
        
        <button onClick={onClose} style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', color: 'gray' }}>
          <X size={20} />
        </button>
      </div>
    </div>
  );
};
