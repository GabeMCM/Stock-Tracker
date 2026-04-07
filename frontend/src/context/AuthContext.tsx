import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_BASE_URL } from '../api';

interface User {
  id: number;
  nome: string;
  cargo_id: number;
  cargo_nome: string;
  permissoes: string[]; // ['ESTOQUE_VER', 'RESERVA_SOLICITAR', ...]
}

interface AuthContextType {
  user: User | null;
  isLocked: boolean;
  login: (colabId: number, senha: string) => Promise<void>;
  logout: () => void;
  updateActivity: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const INACTIVITY_TIMEOUT = 5 * 60 * 1000; // 5 minutos em milissegundos

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('vivo_user');
    if (!saved) return null;
    const data = JSON.parse(saved);
    // Normaliza para array e garante que não seja undefined
    if (data) {
        if (typeof data.permissoes === 'string') {
            data.permissoes = data.permissoes.split(',').map((p: string) => p.trim());
        } else if (!data.permissoes) {
            data.permissoes = [];
        }
    }
    return data;
  });
  const [isLocked, setIsLocked] = useState(!user);
  const [lastActivity, setLastActivity] = useState(Date.now());

  // Atualiza timestamp de atividade
  const updateActivity = useCallback(() => {
    setLastActivity(Date.now());
    if (isLocked && user) {
        // Se estava bloqueado mas há atividade (e usuário), 
        // mas o lock deve ser controlado pela senha. 
        // Deixamos o isLocked ser setado pelo timer.
    }
  }, [isLocked, user]);

  const login = async (colabId: number, senha: string) => {
    const res = await fetch(`${API_BASE_URL}/cadastros/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ colab_id: colabId, senha }),
    });
    
    const data = await res.json();
    if (!res.ok) throw new Error(data.erro || 'Erro ao fazer login');

    // Normaliza permissões de string para array
    if (data.permissoes && typeof data.permissoes === 'string') {
        data.permissoes = data.permissoes.split(',').map((p: string) => p.trim());
    } else if (!data.permissoes) {
        data.permissoes = [];
    }

    setUser(data);
    setIsLocked(false);
    setLastActivity(Date.now());
    localStorage.setItem('vivo_user', JSON.stringify(data));
  };

  const logout = () => {
    setUser(null);
    setIsLocked(true);
    localStorage.removeItem('vivo_user');
  };

  // Timer de inatividade
  useEffect(() => {
    if (!user || isLocked) return;

    const interval = setInterval(() => {
      const now = Date.now();
      if (now - lastActivity > INACTIVITY_TIMEOUT) {
        setIsLocked(true);
      }
    }, 10000); // Checa a cada 10 segundos

    return () => clearInterval(interval);
  }, [user, isLocked, lastActivity]);

  // Listeners globais
  useEffect(() => {
    const events = ['mousedown', 'keydown', 'touchstart', 'mousemove'];
    const handler = () => updateActivity();
    
    events.forEach(e => window.addEventListener(e, handler));
    return () => events.forEach(e => window.removeEventListener(e, handler));
  }, [updateActivity]);

  return (
    <AuthContext.Provider value={{ user, isLocked, login, logout, updateActivity }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  return context;
};
