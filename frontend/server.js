/**
 * ============================================================================
 * SERVIDOR HTTP + PROXY DO FRONTEND (frontend/server.js)
 * ============================================================================
 * Este ficheiro Node.js tem duas responsabilidades principais:
 * 1. Servir os ficheiros estáticos do frontend (HTML, CSS, JS, imagens).
 * 2. Atuar como "Proxy": qualquer pedido que comece por /api ou /socket.io
 *    é encaminhado automaticamente para o servidor Backend (porta 5000).
 *    Isso evita problemas de CORS e permite aceder tudo pela mesma porta (5173).
 * ============================================================================
 */

// Módulo nativo do Node.js para criar servidores e fazer requisições HTTP
import http from 'http';
// Módulo nativo do Node.js para ler e verificar ficheiros no disco
import fs from 'fs';
// Módulo nativo para manipular caminhos de pastas e ficheiros de forma segura (Linux/Windows)
import path from 'path';
// Módulo nativo para ligações TCP de baixo nível (usado aqui para encaminhar WebSockets)
import net from 'net';
// Utilitário para converter a URL do módulo ES (import.meta.url) em caminho de ficheiro normal
import { fileURLToPath } from 'url';

// Em módulos ES ("type": "module"), __filename e __dirname não existem por padrão; criamo-los manualmente:
// Obtém o caminho absoluto deste ficheiro server.js
const __filename = fileURLToPath(import.meta.url);
// Obtém o caminho da pasta onde este ficheiro está (pasta frontend/)
const __dirname = path.dirname(__filename);

// Porta onde o frontend vai escutar (usa a variável de ambiente PORT ou 5173 por padrão)
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 5173;
// Endereço IP/host onde o backend está a correr (padrão: 127.0.0.1 = máquina local)
const BACKEND_HOST = process.env.BACKEND_HOST || '127.0.0.1';
// Porta onde o backend está a correr (padrão: 5000)
const BACKEND_PORT = process.env.BACKEND_PORT ? parseInt(process.env.BACKEND_PORT, 10) : 5000;

// Tabela de tipos MIME: diz ao navegador como interpretar cada extensão de ficheiro
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// Função auxiliar que verifica se a rota deve ser encaminhada (proxy) para o backend
const isProxyRoute = (urlPath) => {
  // Retorna true se o URL começar com /api (REST) ou /socket.io (tempo real)
  return urlPath.startsWith('/api') || urlPath.startsWith('/socket.io');
};

// Cria o servidor HTTP principal que recebe todas as requisições do navegador
const server = http.createServer((req, res) => {
  // Obtém o URL pedido pelo navegador (ou '/' caso venha vazio)
  const reqUrl = req.url || '/';

  // 1) Se for uma rota de API ou Socket.IO, encaminha o pedido para o Backend
  if (isProxyRoute(reqUrl)) {
    // Abre uma requisição HTTP do servidor frontend para o servidor backend
    const proxyReq = http.request(
      {
        hostname: BACKEND_HOST,
        port: BACKEND_PORT,
        path: reqUrl,
        method: req.method,
        // Copia todos os cabeçalhos originais (ex: Authorization JWT, Content-Type), atualizando apenas o 'host'
        headers: {
          ...req.headers,
          host: `${BACKEND_HOST}:${BACKEND_PORT}`,
        },
      },
      // Quando o backend responder, repassa o código de status, cabeçalhos e corpo diretamente para o navegador
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      }
    );

    // Se o backend estiver desligado ou inacessível, devolve um erro JSON amigável (502 Bad Gateway)
    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            success: false,
            message: `Backend indisponível em ${BACKEND_HOST}:${BACKEND_PORT}: ${err.message}`,
          })
        );
      }
    });

    // Encaminha o corpo da requisição do navegador (ex: JSON de um POST/PUT) para o backend
    req.pipe(proxyReq, { end: true });
    // Encerra a execução aqui para não tentar procurar um ficheiro estático no disco
    return;
  }

  // 2) Se não for rota de proxy, trata como pedido de ficheiro estático do frontend
  // Remove parâmetros de query (ex: ?v=123) para obter apenas o caminho do ficheiro
  const cleanPath = reqUrl.split('?')[0];
  // Constrói o caminho completo no disco; se pediu '/', aponta para 'index.html'
  let filePath = path.join(__dirname, cleanPath === '/' ? 'index.html' : cleanPath);

  // Medida de segurança (Path Traversal): impede que alguém aceda ficheiros fora da pasta frontend/ usando '../'
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // Se o ficheiro não existir ou for uma pasta, faz fallback para o index.html (padrão de Single Page Applications - SPA)
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(__dirname, 'index.html');
  }

  // Descobre a extensão do ficheiro (ex: .js, .css) para definir o Content-Type correto
  const ext = path.extname(filePath).toLowerCase();
  // Procura na tabela MIME_TYPES ou usa binário genérico caso não reconheça a extensão
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  // Lê o ficheiro do disco de forma assíncrona
  fs.readFile(filePath, (err, content) => {
    // Se houver falha de leitura no disco, retorna erro 500
    if (err) {
      res.writeHead(500);
      res.end('Erro interno ao carregar ficheiro.');
      return;
    }
    // Envia código 200 (OK), o tipo de conteúdo e os bytes do ficheiro para o navegador
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

// 3) Suporte a WebSockets (/socket.io): o protocolo WebSocket começa com um pedido HTTP "upgrade"
server.on('upgrade', (req, socket, head) => {
  // Só aceita upgrade se for para /api ou /socket.io; caso contrário fecha a ligação
  if (!isProxyRoute(req.url || '')) {
    socket.destroy();
    return;
  }

  // Abre uma ligação TCP direta até ao backend para formar um túnel bidirecional
  const backendSocket = net.connect(BACKEND_PORT, BACKEND_HOST, () => {
    // Reconstrói manualmente a linha inicial e os cabeçalhos HTTP do pedido de upgrade
    let rawHeaders = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      rawHeaders += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    }
    rawHeaders += '\r\n';
    // Envia os cabeçalhos reconstruídos ao backend
    backendSocket.write(rawHeaders);
    // Se já houver bytes iniciais no buffer (head), encaminha-os também
    if (head && head.length > 0) {
      backendSocket.write(head);
    }
    // Liga os dois fluxos (navegador <-> backend) em tempo real nos dois sentidos
    socket.pipe(backendSocket).pipe(socket);
  });

  // Se ocorrer erro na ligação ao backend, fecha o socket do navegador
  backendSocket.on('error', () => {
    socket.destroy();
  });

  // Se o navegador desligar abruptamente, fecha o socket ligado ao backend
  socket.on('error', () => {
    backendSocket.destroy();
  });
});

// Inicia o servidor na porta configurada e imprime mensagens informativas no terminal
server.listen(PORT, () => {
  console.log(`[MATERNITY SOS Frontend] Servidor HTML/CSS/JS puro ativo em http://localhost:${PORT}`);
  console.log(`[Proxy API & WebSockets] Encaminhando /api e /socket.io para http://${BACKEND_HOST}:${BACKEND_PORT}`);
});
