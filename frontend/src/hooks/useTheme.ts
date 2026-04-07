import { useState, useEffect } from 'react';

type Theme = 'light' | 'dark';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    // 1. Checa se o usuário já salvou a preferência manualmente
    const savedTheme = localStorage.getItem('estoque_theme') as Theme;
    if (savedTheme) {
      return savedTheme;
    }
    // 2. Se não salvou, pega a vibe do Sistema Operacional dele (Automático)
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    // Padrao fallback
    return 'light';
  });

  useEffect(() => {
    // Injeta na raiz do HTML a flag que comuta e ativa as variáveis de cor (data-theme)
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('estoque_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  return { theme, toggleTheme };
}
