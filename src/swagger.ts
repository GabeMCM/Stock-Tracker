import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'API Estoque - Arquitetura Limpa',
      version: '1.0.0',
      description: 'Painel Central Administrativo de controle de Materiais, Locais de Armazenamento, Usuários e o Fluxo Auditado Integrado.',
    },
    servers: [
      {
        url: 'http://localhost:2458',
        description: 'Servidor Local NodeJS / TypeScript',
      },
    ],
  },
  // Faz o parsing das linhas e blocos documentados com 'swagger_doc' dinamicamente nos controllers
  apis: ['./src/routes/*.ts'], 
};

const specs = swaggerJsdoc(options);

export function setupSwagger(app: Express): void {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, { explorer: true }));
  console.log(`📑 Painel Visual do Swagger disponível (CTRL+Click): http://localhost:2458/api-docs`);
}
