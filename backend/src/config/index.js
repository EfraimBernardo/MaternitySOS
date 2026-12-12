/**
 * ============================================================================
 * CONFIGURAÇÕES CENTRAIS DO BACKEND (backend/src/config/index.js)
 * ============================================================================
 * Carrega as variáveis de ambiente do ficheiro .env e define valores padrão
 * para porta do servidor, chave secreta JWT, ligação ao PostgreSQL e CORS.
 * Os alunos podem alterar valores padrão aqui ou criar um ficheiro backend/.env.
 * ============================================================================
 */

// Importa o módulo nativo 'path' para montar caminhos de pastas compatíveis com qualquer sistema operativo
const path = require('path');
// Carrega as variáveis definidas no ficheiro .env (localizado dois níveis acima, em backend/.env) para process.env
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

// Exporta um objeto com todas as configurações acessíveis ao resto da aplicação via require('../config')
module.exports = {
  // Porta TCP onde o servidor Express/HTTP vai escutar (padrão: 5000)
  port: process.env.PORT || 5000,
  // Ambiente atual da aplicação: 'development' (desenvolvimento) ou 'production' (produção)
  nodeEnv: process.env.NODE_ENV || 'development',
  // Chave secreta usada para assinar e validar os tokens JWT de autenticação (deve ser alterada em produção!)
  jwtSecret: process.env.JWT_SECRET || 'mamasalva_default_secret_key_change_in_prod',
  // String completa de ligação ao PostgreSQL (usada quando DB_HOST não é um socket Unix local)
  databaseUrl: process.env.DATABASE_URL || 'postgres://mamasalva_user:mamasalva_secret@localhost:5432/mamasalva',
  // Host da base de dados: começa com '/' quando usa Unix domain socket local (ex: /tmp)
  dbHost: process.env.DB_HOST || '/tmp',
  // Porta do PostgreSQL convertida para número inteiro base 10 (padrão: 5433)
  dbPort: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 5433,
  // Nome do utilizador da base de dados PostgreSQL
  dbUser: process.env.DB_USER || 'mamasalva_user',
  // Palavra-passe do utilizador PostgreSQL
  dbPassword: process.env.DB_PASSWORD || 'mamasalva_secret',
  // Nome da base de dados PostgreSQL onde estão as tabelas do projeto
  dbName: process.env.DB_NAME || 'mamasalva',
  // Origem permitida para pedidos CORS (normalmente o URL do frontend)
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
