import { Router, Request, Response } from 'express';
import { SQLiteBaseAdapter } from '../adapters/SQLiteBaseAdapter';
import { IMaterial, ILocalArmazenamento, ITipoMaterial, ICargo, IColaborador, IStatusItem } from '../domain/entities';
import bcrypt from 'bcrypt';
import { checkPermission } from '../middleware/authMiddleware';
import { uppercaseMiddleware } from '../middleware/uppercaseMiddleware';

import multer from 'multer';
import { ImportacaoCSVService } from '../domain/services/ImportacaoCSVService';

const upload = multer({ storage: multer.memoryStorage() });
const importacaoCSV = new ImportacaoCSVService();

const router = Router();

// Aplicar normalização UPPERCASE em todas as entradas de dados (exceto senhas, tratadas no middleware)
router.use(uppercaseMiddleware);

// Adapters unificados para as entidades de Domínio Livres
const MateriaisRepo = new SQLiteBaseAdapter<IMaterial>('tb_materiais');
const LocaisRepo = new SQLiteBaseAdapter<ILocalArmazenamento>('tb_locais_armazenamento');
const TiposRepo = new SQLiteBaseAdapter<ITipoMaterial>('tb_tipos_materiais');
const CargosRepo = new SQLiteBaseAdapter<ICargo>('tb_cargos');
const ColaboradoresRepo = new SQLiteBaseAdapter<IColaborador>('tb_colaboradores');

/**
 * @swagger
 * tags:
 *   - name: ⚙️ 1. Cadastros e Painel
 *     description: Cadastro de SKUs, Produtos e Categorias disponíveis.
 *   - name: ⚙️ 1. Cadastros e Painel
 *     description: Controle de galpões, corredores e prateleiras virtuais.
 *   - name: ⚙️ 1. Cadastros e Painel
 *     description: Colaboradores, operadores e cargos (Permissões).
 *   - name: ⚙️ 1. Cadastros e Painel
 *     description: Tabela fixada de comportamentos do sistema (Status).
 */

/**
 * @swagger
 * /api/cadastros/materiais:
 *   get:
 *     summary: Lista todos os materiais (SKU) cadastrados
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       200:
 *         description: Retorna array de materiais.
 */
router.get('/materiais', async (req: Request, res: Response) => {
    try {
        // Ordenado por descrição para facilitar busca visual (A-Z)
        const data = await MateriaisRepo.findAll('descricao ASC');
        res.json(data);
    } catch (err: any) { res.status(500).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/materiais:
 *   post:
 *     summary: Cadastra novo SKU de Material
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               sku_codigo: { type: string, example: 'SKU-5050' }
 *               descricao: { type: string, example: 'Monitor Curvo 24' }
 *               tipo_id: { type: number, example: 1 }
 *     responses:
 *       201:
 *         description: Material SKU criado.
 */
router.post('/materiais', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        await MateriaisRepo.create(req.body);
        res.status(201).json({ message: "Cadastrado com sucesso." });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// A Rota "Tipos", "Locais", "Cargos" e "Colaboradores" seguem a mesma lógica abstrata do Adapter

/**
 * @swagger
 * /api/cadastros/locais:
 *   get:
 *     summary: Lista corredores e prateleiras registrados (Tabela Locais)
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       200:
 *         description: Lista de Locais retornada via SQLite
 */
router.get('/locais', async (req: Request, res: Response) => {
    try { res.json(await LocaisRepo.findAll('nome ASC')); }
    catch (err: any) { res.status(500).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/colaboradores:
 *   get:
 *     summary: Lista Gestores e Funcionários capazes de operar estoque
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       200:
 *         description: Tabela 6 Retornada.
 */
router.get('/colaboradores', async (req: Request, res: Response) => {
    try { res.json(await ColaboradoresRepo.findAll()); }
    catch (err: any) { res.status(500).json({ erro: err.message }) }
});
/**
 * @swagger
 * /api/cadastros/colaboradores:
 *   post:
 *     summary: Criar novo acesso operacional de um Consultor
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       201:
 *         description: OK
 */
router.post('/colaboradores', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        const { nome, cargo_id, senha } = req.body;
        if (!nome || !cargo_id || !senha)
            throw new Error('Campos obrigatórios: nome, cargo_id, senha.');
        const hash_senha = await bcrypt.hash(String(senha), 10);
        await ColaboradoresRepo.create({ nome, cargo_id, hash_senha });
        res.status(201).json({ message: "Colaborador cadastrado com sucesso." });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/login:
 *   post:
 *     summary: Autentica um colaborador por senha
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               colab_id: { type: number, example: 1 }
 *               senha: { type: string, example: '123456' }
 *     responses:
 *       200:
 *         description: OK. Retorna os dados do colaborador.
 *       401:
 *         description: Falha na autenticação.
 */
router.post('/login', async (req: Request, res: Response) => {
    try {
        const { colab_id, senha } = req.body;
        if (!colab_id || !senha) throw new Error('ID e Senha são obrigatórios.');

        const db = (await import('../database/db')).default;
        const colab = db.prepare(`
            SELECT col.id, col.nome, col.cargo_id, col.hash_senha, col.ativo, c.permissoes, c.nome as cargo_nome
            FROM tb_colaboradores col
            JOIN tb_cargos c ON col.cargo_id = c.id
            WHERE col.id = ?
        `).get(colab_id) as any;

        if (!colab) throw new Error('Colaborador não encontrado.');
        if (colab.ativo === 0) throw new Error('Este acesso foi desativado. Entre em contato com o gerente.');
        
        const valida = await bcrypt.compare(String(senha), colab.hash_senha);
        if (!valida) throw new Error('Senha incorreta.');

        delete colab.hash_senha;
        res.json(colab);
    } catch (err: any) { res.status(401).json({ erro: err.message }) }
});


/**
 * @swagger
 * /api/cadastros/locais:
 *   post:
 *     summary: Cadastra um novo local ou corredor no estoque
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nome: { type: string, example: 'Galpão Sul - Prateleira X' }
 *     responses:
 *       201:
 *         description: Local incluído com sucesso.
 */
router.post('/locais', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        await LocaisRepo.create(req.body);
        res.status(201).json({ message: "Local cadastrado" });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/tipos-materiais:
 *   get:
 *     summary: Lista categorias/tipos vinculáveis (Essencial para cadastro de novos SKUs)
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       200:
 *         description: Array de tipos de material
 */
router.get('/tipos-materiais', async (req: Request, res: Response) => {
    try { res.json(await TiposRepo.findAll('nome ASC')); }
    catch (err: any) { res.status(500).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/tipos-materiais:
 *   post:
 *     summary: Cadastra nova Categoria ou Tipo
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nome: { type: string, example: 'Peças Automotivas' }
 *     responses:
 *       201:
 *         description: Categoria adicionada.
 */
router.post('/tipos-materiais', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        await TiposRepo.create(req.body);
        res.status(201).json({ message: "Tipo anexado com sucesso." });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

const StatusRepo = new SQLiteBaseAdapter('tb_status_itens');

/**
 * @swagger
 * /api/cadastros/status:
 *   get:
 *     summary: Lista de Status fixos do sistema (O POST é bloqueado pelo backend para manter integridade da lógica)
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       200:
 *         description: Array contendo (Ex. ID 1 -> Disponível).
 */
router.get('/status', async (req: Request, res: Response) => {
    try { res.json(await StatusRepo.findAll()); }
    catch (err: any) { res.status(500).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/status:
 *   post:
 *     summary: (DEV ONLY) Cadastra NOVO status forçado (Exige Header de Segurança)
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     parameters:
 *       - in: header
 *         name: x-dev-password
 *         required: true
 *         schema:
 *           type: string
 *         description: Senha master de autorização (ex. master_dev_123)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nome_status: { type: string, example: 'Extraviado/Fiscalização' }
 *     responses:
 *       201:
 *         description: Status criado.
 *       403:
 *         description: Acesso Negado (Senha Incorreta).
 */
router.post('/status', async (req: Request, res: Response): Promise<void> => {
    // Interceptador de Segurança (API Key nativa)
    const devAuth = req.headers['x-dev-password'];

    if (devAuth !== (process.env.DEV_PASSWORD || 'master_dev_123')) {
        res.status(403).json({ erro: "ACESSO NEGADO: Você precisa da chave de desenvolvedor para forçar um Status no banco." });
        return;
    }

    try {
        await StatusRepo.create(req.body);
        res.status(201).json({ message: "Status criado! Cuidado ao atrelar comportamentos operacionais não previstos." });
    } catch (err: any) {
        res.status(400).json({ erro: err.message })
    }
});

/**
 * @swagger
 * /api/cadastros/cargos:
 *   get:
 *     summary: Lista todos os cargos (Obrigatório para registrar novos colaboradores)
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     responses:
 *       200:
 *         description: Array de cargos retornados
 */
router.get('/cargos', async (req: Request, res: Response) => {
    try { res.json(await CargosRepo.findAll()); }
    catch (err: any) { res.status(500).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/cargos:
 *   post:
 *     summary: Cadastra um novo cargo administrativo ou operacional
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nome: { type: string, example: 'Supervisor de Logística' }
 *     responses:
 *       201:
 *         description: Cargo registrado com sucesso.
 */
router.post('/cargos', async (req: Request, res: Response) => {
    try {
        await CargosRepo.create(req.body);
        res.status(201).json({ message: "Cargo registrado." });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

/**
 * @swagger
 * /api/cadastros/importar/materiais:
 *   post:
 *     summary: Importação em Massa de Materiais (Arquivo CSV)
 *     tags: [⚙️ 1. Cadastros e Painel]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Relatório da importação e sucesso.
 */
router.post('/importar/materiais', checkPermission('cadastros_sistema'), upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) throw new Error("Nenhum arquivo CSV anexado na requisição.");
        const relatorio = await importacaoCSV.importarMateriaisCsv(req.file.buffer);
        res.status(201).json({ message: "Processamento de importação concluído.", relatorio });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// ── DELETE ROUTES ─────────────────────────────────────────
router.delete('/colaboradores/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    console.log(`==> TENTANDO SOFT DELETE COLAB ID: ${req.params.id}`);
    try {
        await ColaboradoresRepo.deleteSoft(req.params.id);
        res.json({ message: 'Colaborador desativado no sistema (Soft Delete).' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

router.delete('/locais/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    console.log(`[Route] DELETE /locais/${req.params.id}`);
    try {
        await LocaisRepo.deleteSoft(req.params.id);
        res.json({ message: 'Local desativado (Soft Delete).' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

router.delete('/tipos-materiais/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    console.log(`[Route] DELETE /tipos-materiais/${req.params.id}`);
    try {
        await TiposRepo.deleteSoft(req.params.id);
        res.json({ message: 'Tipo desativado (Soft Delete).' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

router.delete('/materiais/:sku', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    console.log(`[Route] DELETE /materiais/${req.params.sku}`);
    try {
        await MateriaisRepo.deleteSoft(req.params.sku, 'sku_codigo');
        res.json({ message: 'Material desativado (Soft Delete).' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

router.delete('/cargos/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        await CargosRepo.deleteSoft(req.params.id);
        res.json({ message: 'Cargo desativado (Soft Delete).' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// ── PUT (UPDATE) ROUTES ─────────────────────────────────────
// Tipos: só renomeia (cascade automático via id nas referências)
router.put('/tipos-materiais/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        const { nome } = req.body;
        if (!nome) throw new Error('Campo "nome" é obrigatório.');
        const db = (await import('../database/db')).default;
        const r = db.prepare('UPDATE tb_tipos_materiais SET nome = ? WHERE id = ?').run(nome, req.params.id);
        if (r.changes === 0) throw new Error('Tipo não encontrado.');
        res.json({ message: `Tipo atualizado. Todos os ${r.changes} materiais vinculados refletem a mudança automaticamente.` });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// Locais: só renomeia (cascade automático via id nas referências)
router.put('/locais/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        const { nome } = req.body;
        if (!nome) throw new Error('Campo "nome" é obrigatório.');
        const db = (await import('../database/db')).default;
        const r = db.prepare('UPDATE tb_locais_armazenamento SET nome = ? WHERE id = ?').run(nome, req.params.id);
        if (r.changes === 0) throw new Error('Local não encontrado.');
        res.json({ message: 'Local atualizado. Todos os itens do estoque vinculados refletem a mudança automaticamente.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// Materiais: atualiza descricao e tipo_id. Se sku_codigo mudar, atualiza tb_estoque_ativo em cascata.
router.put('/materiais/:sku', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        const { sku_codigo: novoSku, descricao, tipo_id } = req.body;
        const skuAtual = req.params.sku;
        if (!descricao || !tipo_id) throw new Error('Campos obrigatórios: descricao, tipo_id.');
        const db = (await import('../database/db')).default;

        db.transaction(() => {
            if (novoSku && novoSku !== skuAtual) {
                // Insert novo SKU, migra estoque, remove antigo
                const mat = db.prepare('SELECT * FROM tb_materiais WHERE sku_codigo = ?').get(skuAtual) as any;
                if(!mat) throw new Error('Material não encontrado.');
                db.prepare('INSERT INTO tb_materiais (sku_codigo, descricao, tipo_id) VALUES (?, ?, ?)').run(novoSku, descricao, tipo_id);
                db.prepare('UPDATE tb_estoque_ativo SET sku_codigo = ? WHERE sku_codigo = ?').run(novoSku, skuAtual);
                db.prepare('DELETE FROM tb_materiais WHERE sku_codigo = ?').run(skuAtual);
            } else {
                db.prepare('UPDATE tb_materiais SET descricao = ?, tipo_id = ? WHERE sku_codigo = ?').run(descricao, tipo_id, skuAtual);
            }
        })();

        res.json({ message: 'Material atualizado. Estoque ativo reflete a mudança.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// Cargos: atualiza nome e permissões dinâmicas (ACL)
router.put('/cargos/:id', checkPermission('gestao_acessos'), async (req: Request, res: Response) => {
    try {
        const { nome, permissoes } = req.body;
        const db = (await import('../database/db')).default;
        
        let query = 'UPDATE tb_cargos SET ';
        const params: any[] = [];
        
        if (nome) {
            query += 'nome = ?, ';
            params.push(nome);
        }
        if (permissoes !== undefined) {
            query += 'permissoes = ?, ';
            params.push(permissoes);
        }
        
        // Remove a última vírgula e espaço
        query = query.slice(0, -2);
        query += ' WHERE id = ?';
        params.push(req.params.id);

        const r = db.prepare(query).run(...params);
        if (r.changes === 0) throw new Error('Cargo não encontrado.');
        res.json({ message: 'Configurações do cargo atualizadas com sucesso.' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

// Colaboradores: atualiza apenas os dados próprios (sem cascade histórico — anti-fraude RN-25)
router.put('/colaboradores/:id', checkPermission('cadastros_sistema'), async (req: Request, res: Response) => {
    try {
        const { nome, cargo_id, senha } = req.body;
        if (!nome || !cargo_id) throw new Error('Campos obrigatórios: nome, cargo_id.');
        const db = (await import('../database/db')).default;
        let r;
        if (senha) {
            const hash_senha = await bcrypt.hash(String(senha), 10);
            r = db.prepare('UPDATE tb_colaboradores SET nome = ?, cargo_id = ?, hash_senha = ? WHERE id = ?').run(nome, cargo_id, hash_senha, req.params.id);
        } else {
            r = db.prepare('UPDATE tb_colaboradores SET nome = ?, cargo_id = ? WHERE id = ?').run(nome, cargo_id, req.params.id);
        }
        if (r.changes === 0) throw new Error('Colaborador não encontrado.');
        // Nenhum histórico é alterado (RN-25 — registros imutáveis)
        res.json({ message: 'Colaborador atualizado. Históricos de movimentação preservados intactos (RN-25).' });
    } catch (err: any) { res.status(400).json({ erro: err.message }) }
});

export default router;