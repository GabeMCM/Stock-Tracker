const { spawn } = require('child_process');
const path = require('path');

/**
 * Script de inicialização centralizado para o Sistema de Controle de Estoque.
 * Este script inicia tanto o backend quanto o frontend simultaneamente
 * e canaliza as saídas para este console.
 */

// Helper para colorizar as saídas sem dependências externas
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  blue: "\x1b[34m",
  green: "\x1b[32m",
  magenta: "\x1b[35m",
};

/**
 * Função para executar um comando
 * @param {string} name - Nome amigável do serviço
 * @param {string} command - Comando para rodar (npm)
 * @param {string[]} args - Argumentos do comando
 * @param {string} cwd - Diretório de execução
 * @param {string} color - Cor para os prefixos
 */
function runService(name, command, args, cwd, color) {
  const service = spawn(command, args, { 
    cwd, 
    shell: true,
    env: { ...process.env, PATH: process.env.PATH + ';C:\\Program Files\\nodejs' } 
  });

  service.stdout.on('data', (data) => {
    const lines = data.toString().split('\n');
    lines.forEach(line => {
      if (line.trim()) {
        console.log(`${color}${name}${colors.reset} | ${line}`);
      }
    });
  });

  service.stderr.on('data', (data) => {
    console.error(`${color}${name} [ERRO]${colors.reset} | ${data.toString()}`);
  });

  service.on('close', (code) => {
    console.log(`${color}${name}${colors.reset} | Saindo com código ${code}`);
  });

  return service;
}

console.log(`${colors.bright}=== INICIANDO SISTEMA DE ESTOQUE ===${colors.reset}\n`);

// 1. Iniciar Backend (Raiz)
runService('BACKEND ', 'npm', ['run', 'dev'], '.', colors.blue);

// 2. Iniciar Frontend (Pasta frontend)
runService('FRONTEND', 'npm', ['run', 'dev'], './frontend', colors.magenta);

console.log(`${colors.green}>>> Ambos os servidores estão em inicialização...${colors.reset}`);
console.log(`>>> Backend (API): http://localhost:2458`);
console.log(`>>> Frontend: (Verifique a porta no console do Vite)\n`);
