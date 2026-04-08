/**
 * Utilitários Compartilhados de Integridade e Formatação (v5.0)
 */

/**
 * Normaliza o serial removendo o prefixo internacional '89' (Padrão Vivo Chip)
 * se o comprimento indicar que se trata de um ICCID bruto de 19+ dígitos.
 */
export const normalizeSerial = (s: string): string => {
  const clean = s.trim().toUpperCase();
  if (clean.startsWith('89') && clean.length >= 19) {
    return clean.substring(2);
  }
  return clean;
};

/**
 * Formata data e hora forçando o fuso horário de Brasília (UTC-3)
 */
export const formatDateTimeBR = (iso: string): string => {
  try {
    // Se a string não terminar em Z, assumimos que vem do SQLite e pode precisar de ajuste
    const d = new Date(iso.includes('Z') ? iso : iso + 'Z');
    return d.toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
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
