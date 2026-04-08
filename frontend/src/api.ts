/**
 * Configuração centralizada da URL da API.
 */
// Detecta automaticamente o host atual para evitar erros de IP fixo em rede local
export const API_BASE_URL = `http://${window.location.hostname}:2458/api`;

/**
 * Utilitário de fetch que injeta automaticamente o cabeçalho de autenticação (x-user-id)
 * necessário para a blindagem do backend. Ele busca os dados do usuário direto do localStorage.
 */
export async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const saved = localStorage.getItem('vivo_user');
  const user = saved ? JSON.parse(saved) : null;
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
    'x-user-id': user?.id ? String(user.id) : '',
  };

  return fetch(url, { ...options, headers });
}
