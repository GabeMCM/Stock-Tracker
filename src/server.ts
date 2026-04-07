import 'dotenv/config'; 
import express from 'express';
import cors from 'cors';
import { setupSwagger } from './swagger';
import cadastrosRouter from './routes/cadastros';
import registrosRouter from './routes/registros';
import reservasRouter from './routes/reservas';

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 2458;

app.use(cors());
app.use(express.json());

setupSwagger(app);

app.use('/api/cadastros', cadastrosRouter);
app.use('/api/registros', registrosRouter);
app.use('/api/reservas', reservasRouter);

app.get('/api', (req, res) => {
    res.json({ status: "API do Sistema de Estoque rodando limpa.", version: "1.0.0" });
});

app.use((req, res) => {
    res.status(404).json({ 
        erro: "Rota não encontrada ou método inválido.", 
        url: req.originalUrl,
        metodo: req.method
    });
});

// Global Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("FATAL ERROR:", err);
    res.status(500).json({ 
        erro: "Erro interno no servidor. Verifique os logs do backend.",
        detalhes: err.message 
    });
});

app.listen(PORT, () => {
    console.log(`\n============== SERVIDOR INICIADO ==============`);
    console.log(`🚀 Sistema rodando ativamente na Porta ${PORT}`);
    console.log(`=============================================\n`);
});
