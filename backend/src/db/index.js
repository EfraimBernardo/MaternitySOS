/**
 * ============================================================================
 * CONEXÃO COM O BANCO DE DADOS POSTGRESQL (backend/src/db/index.js)
 * ============================================================================
 * Cria um "Pool" (piscina) de ligações reutilizáveis ao PostgreSQL usando o pacote 'pg'.
 * Um Pool evita abrir e fechar uma nova ligação em cada consulta SQL, tornando a API muito mais rápida.
 * ============================================================================
 */

// Importa a classe Pool da biblioteca 'pg' (driver oficial do PostgreSQL para Node.js)
const { Pool } = require('pg');
// Importa as configurações de banco de dados definidas em config/index.js
const config = require('../config');

// Objeto que vai guardar as opções de ligação conforme o ambiente
let poolConfig = {};

// Se dbHost começar com '/' (Unix socket local, como '/tmp') ou não existir DATABASE_URL no .env:
if (config.dbHost.startsWith('/') || !process.env.DATABASE_URL) {
  // Configura usando parâmetros separados (host, porta, utilizador, senha, base de dados)
  poolConfig = {
    host: config.dbHost,
    port: config.dbPort,
    user: config.dbUser,
    password: config.dbPassword,
    database: config.dbName,
  };
} else {
  // Caso contrário (ex: servidor na nuvem com DATABASE_URL), usa a string de conexão única
  poolConfig = {
    connectionString: config.databaseUrl,
  };
}

// Instancia o Pool de ligações com a configuração escolhida
const pool = new Pool(poolConfig);

// Regista um ouvinte para capturar erros inesperados em ligações ociosas e impedir que o servidor caia sem log
pool.on('error', (err) => {
  console.error('Erro inesperado no cliente PostgreSQL inativo:', err);
});

// Exporta uma função simplificada 'query' (para executar SQL parametrizado) e o próprio 'pool' (para transações)
module.exports = {
  // Executa uma consulta SQL recebendo o texto da query e o array de parâmetros ($1, $2, ...) para evitar SQL Injection
  query: (text, params) => pool.query(text, params),
  pool,
};
