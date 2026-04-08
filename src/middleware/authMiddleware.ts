import { Request, Response, NextFunction } from 'express';
import db from '../database/db';

/**
 * Middleware para validar permissões de acesso baseadas no cargo do colaborador.
 * @param permissaoNecessaria A string da permissão exigida (ex: 'CADASTRO_EDITAR')
 */
export const checkPermission = (permissaoNecessaria: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      // O frontend deve enviar o ID do usuário logado no header para validação server-side
      const userId = req.headers['x-user-id'];

      if (!userId) {
        return res.status(401).json({ erro: 'Usuário não autenticado no header da requisição.' });
      }

      const user = db.prepare(`
        SELECT c.permissoes 
        FROM tb_colaboradores col 
        JOIN tb_cargos c ON col.cargo_id = c.id 
        WHERE col.id = ? AND col.ativo = 1
      `).get(userId) as { permissoes: string } | undefined;

      if (!user) {
        return res.status(401).json({ erro: 'Colaborador não encontrado ou inválido.' });
      }

      const permissoes = user.permissoes ? user.permissoes.split(',') : [];

      // ADM (TOTAL) tem acesso a tudo
      if (permissoes.includes('TOTAL')) {
        return next();
      }

      if (!permissoes.includes(permissaoNecessaria)) {
        return res.status(403).json({ 
          erro: `Acesso negado. Seu cargo não possui a permissão: ${permissaoNecessaria}` 
        });
      }

      next();
    } catch (err: any) {
      res.status(500).json({ erro: 'Erro interno na validação de permissões: ' + err.message });
    }
  };
};
