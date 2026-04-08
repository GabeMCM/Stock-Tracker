import { Request, Response, NextFunction } from 'express';

/**
 * Middleware para normalizar todas as strings do body para UPPERCASE,
 * exceto campos sensíveis como senhas e tokens.
 * Mantém a independência de sistemas e garante integridade (AEP-01-UPPER).
 */

import { normalizeSerial } from '../utils/normalization';

const PROTECTED_KEYS = ['senha', 'hash_senha', 'password', 'token', 'authorization', 'hash'];

/**
 * Normaliza recursivamente o objeto da requisição (UPPERCASE + ICCID-NORM)
 */
function normalizeObject(obj: any): any {
    if (!obj || typeof obj !== 'object') return obj;

    if (Array.isArray(obj)) {
        return obj.map(item => normalizeObject(item));
    }

    const normalized: any = {};
    for (const [key, value] of Object.entries(obj)) {
        // 1. Ignorar chaves protegidas (Senhas, Tokens, Hashes)
        if (PROTECTED_KEYS.some(pk => key.toLowerCase().includes(pk))) {
            normalized[key] = value;
            continue;
        }

        // 2. Tratar Strings (UPPERCASE + NORMALIZAÇÃO DE SERIAL)
        if (typeof value === 'string') {
            let val = value.toUpperCase().trim();
            
            // SE A CHAVE FOR UM SERIAL, APLICA A REGRA DO "89"
            if (key.toLowerCase().includes('serial')) {
                val = normalizeSerial(val);
            }
            
            normalized[key] = val;
        } 
        // 3. Recursividade para objetos aninhados
        else if (typeof value === 'object' && value !== null) {
            normalized[key] = normalizeObject(value);
        } 
        // 4. Outros tipos mantêm o original
        else {
            normalized[key] = value;
        }
    }
    return normalized;
}

export const uppercaseMiddleware = (req: Request, res: Response, next: NextFunction) => {
    if (req.body && Object.keys(req.body).length > 0) {
        req.body = normalizeObject(req.body);
    }
    next();
};
