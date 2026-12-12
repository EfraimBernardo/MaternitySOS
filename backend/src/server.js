/**
 * ============================================================================
 * PONTO DE ENTRADA DO BACKEND NODE.JS (backend/src/server.js)
 * ============================================================================
 * Este ficheiro monta e inicia o servidor completo do MATERNITY SOS:
 * 1. Cria a aplicação Express (API REST) e o servidor HTTP.
 * 2. Liga o Socket.IO para atualizações em tempo real (mapas, alertas, filas).
 * 3. Regista middlewares globais (CORS, leitor de JSON) e todas as rotas /api/*.
 * 4. Serve os ficheiros estáticos do frontend caso o aluno aceda direto pela porta 5000.
 * 5. Testa a ligação ao PostgreSQL e inicia o servidor TCP e Unix Socket.
 * ============================================================================
 */

// Módulo nativo para criar o servidor HTTP base (necessário para acoplar o Socket.IO ao Express)
const http = require('http');
// Módulo nativo para manipular ficheiros (usado para verificar e limpar o ficheiro de socket Unix)
const fs = require('fs');
// Módulo nativo para resolver caminhos de pastas com segurança
const path = require('path');
// Framework web Express para criar rotas e APIs REST
const express = require('express');
// Middleware CORS que permite pedidos vindos de outras origens/portas (ex: porta 5173 -> 5000)
const cors = require('cors');
// Classe Server do Socket.IO para comunicação bidirecional em tempo real via WebSockets
const { Server } = require('socket.io');
// Carrega as configurações do projeto (porta, banco de dados, etc.)
const config = require('./config');
// Carrega o pool de conexões com o PostgreSQL
const db = require('./db');
// Carrega o gestor de eventos e salas do Socket.IO
const { initSocket } = require('./realtime/socketHandler');
// Carrega o middleware global de tratamento de erros
const { errorHandler } = require('./middlewares/errorHandler');

// --- Importação dos ficheiros de Rotas da API ---
// Rotas de autenticação (/login, /demo-login, /me)
const authRoutes = require('./routes/auth.routes');
// Rotas do ciclo de vida das emergências obstétricas
const occurrencesRoutes = require('./routes/occurrences.routes');
// Rotas de estado e movimentação das ambulâncias
const ambulancesRoutes = require('./routes/ambulances.routes');
// Rotas de capacidade e camas das maternidades
const maternitiesRoutes = require('./routes/maternities.routes');
// Rotas das zonas vulneráveis e estado das vias em Luanda
const zonesRoutes = require('./routes/zones.routes');
// Rotas dos canais alternativos (USSD *114#, chamada verbal 114 e SMS)
const channelsRoutes = require('./routes/channels.routes');
// Rotas de indicadores (KPIs) e logs de auditoria
const reportsRoutes = require('./routes/reports.routes');
// Rotas de gestão de utilizadores, pesquisa de grávidas e turnos da central
const usersRoutes = require('./routes/users.routes');

// Cria a instância principal da aplicação Express
const app = express();
// Envolve a aplicação Express num servidor HTTP nativo (o Socket.IO liga-se a este servidor)
const server = http.createServer(app);

// Configuração do Socket.IO anexado ao servidor HTTP para sincronização em tempo real
const io = new Server(server, {
  cors: {
    // Permite conexões WebSocket de qualquer origem durante desenvolvimento/demonstração
    origin: '*',
    // Métodos HTTP permitidos no handshake inicial do Socket.IO
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

// Inicializa os ouvintes de salas e eventos do Socket.IO (guarda a instância io para os controllers usarem)
initSocket(io);

// --- Middlewares essenciais aplicados a TODAS as requisições ---
// Habilita cabeçalhos CORS para aceitar requisições do frontend
app.use(cors());
// Faz o Express interpretar automaticamente corpos de requisição no formato JSON (req.body)
app.use(express.json());
// Faz o Express interpretar também dados vindos de formulários HTML tradicionais (urlencoded)
app.use(express.urlencoded({ extended: true }));

// Rota simples de verificação de saúde (Health Check) para testar se o backend está vivo
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    system: 'MATERNITY SOS — Coordenação de Emergências Obstétricas (Luanda)',
    timestamp: new Date().toISOString(),
  });
});

// --- Registo dos prefixos de rotas da API REST ---
// Liga cada conjunto de rotas ao seu caminho base correspondente
app.use('/api/auth', authRoutes);
app.use('/api/occurrences', occurrencesRoutes);
app.use('/api/ambulances', ambulancesRoutes);
app.use('/api/maternities', maternitiesRoutes);
app.use('/api/zones', zonesRoutes);
app.use('/api/channels', channelsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/users', usersRoutes);

// --- Servir o frontend estático diretamente pelo backend (útil em produção ou acesso direto à porta 5000) ---
// Calcula o caminho absoluto para a pasta frontend/
const frontendPath = path.resolve(__dirname, '../../frontend');
// Disponibiliza todos os ficheiros da pasta frontend/ (CSS, JS, imagens) como estáticos
app.use(express.static(frontendPath));
// Qualquer rota GET que não seja /api ou /socket.io devolve o index.html (suporte a navegação SPA)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
    return next();
  }
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// Regista o middleware de tratamento de erros (deve ficar sempre DEPOIS de todas as rotas)
app.use(errorHandler);

// Caminho do ficheiro de Unix Domain Socket para comunicação local ultra-rápida entre processos Linux
const socketPath = '/tmp/mamasalva.sock';

// Função assíncrona responsável por testar o PostgreSQL e subir o servidor
const startServer = async () => {
  try {
    // Executa uma query simples para confirmar que o PostgreSQL está a responder antes de abrir a porta HTTP
    const res = await db.query('SELECT NOW() AS db_time, current_database() AS db_name');
    console.log(`[Database] PostgreSQL conectado com sucesso à base: ${res.rows[0].db_name}`);

    // Se já existir um ficheiro /tmp/mamasalva.sock de uma execução anterior, remove-o para evitar erro EADDRINUSE
    if (fs.existsSync(socketPath)) {
      try { fs.unlinkSync(socketPath); } catch (e) {}
    }

    // Trata erros ao tentar abrir a porta TCP (especialmente se a porta 5000 já estiver ocupada por outro processo)
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`\n[Erro de Porta] A porta ${config.port} já está em uso.`);
        console.error(`Para liberar a porta no terminal Linux, execute:`);
        console.error(`  fuser -k ${config.port}/tcp`);
        console.error(`ou encontre e termine o processo com:`);
        console.error(`  kill -9 $(lsof -t -i:${config.port} 2>/dev/null || ss -tlpn | grep :${config.port} | awk '{print $NF}' | sed -E 's/.*pid=([0-9]+).*/\\1/')\n`);
      } else {
        console.error('[HTTP Server Error]:', err);
      }
      // Encerra o processo com código 1 (erro)
      process.exit(1);
    });

    // Coloca o servidor HTTP + Socket.IO a escutar na porta configurada (ex: 5000)
    server.listen(config.port, () => {
      console.log(`[HTTP Server] MATERNITY SOS Backend escutando na porta: ${config.port}`);
    });

    // Inicia também um servidor HTTP adicional escutando num Unix Socket local (usado em integrações locais no mesmo host)
    const unixServer = http.createServer(app);
    unixServer.listen(socketPath, () => {
      console.log(`[Unix Socket] API acessível localmente via socket: ${socketPath}`);
    });

    // Mensagem visual de confirmação de que tudo arrancou corretamente
    console.log(`================================================================`);
    console.log(` MATERNITY SOS Backend operacional.`);
    console.log(` Ambiente: ${config.nodeEnv}`);
    console.log(` API REST & WebSockets ativos.`);
    console.log(`================================================================`);
  } catch (err) {
    // Se falhar a ligação inicial ao PostgreSQL, exibe o erro e encerra o servidor
    console.error('[Database Error] Falha crítica ao conectar ao PostgreSQL:', err.message);
    process.exit(1);
  }
};

// Só arranca o servidor automaticamente se este ficheiro for executado diretamente ("node src/server.js")
// Isso permite importar { app } noutros scripts (como testes) sem iniciar a porta automaticamente
if (require.main === module) {
  startServer();
}

// Exporta a aplicação, o servidor HTTP e a função de arranque
module.exports = { app, server, startServer };
