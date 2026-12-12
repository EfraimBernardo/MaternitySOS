/**
 * ============================================================================
 * MIDDLEWARE DE AUTENTICAÇÃO JWT (backend/src/middlewares/auth.js)
 * ============================================================================
 * Um middleware é uma função executada ANTES do controlador da rota.
 * Este middleware verifica se o pedido traz um Token JWT válido no cabeçalho
 * "Authorization: Bearer <token>". Se for válido, coloca os dados do utilizador
 * em req.user e deixa o pedido continuar. Caso contrário, bloqueia o acesso.
 * ============================================================================
 */

// Biblioteca usada para verificar e descodificar JSON Web Tokens (JWT)
const jwt = require('jsonwebtoken');
// Importa as configurações (precisamos da chave secreta jwtSecret para validar a assinatura do token)
const config = require('../config');
// Importa o acesso ao banco de dados para confirmar se o utilizador ainda existe e está ativo
const db = require('../db');

// Função middleware assíncrona (req = pedido, res = resposta, next = passa para o próximo passo)
const authenticateToken = async (req, res, next) => {
  try {
    // Lê o cabeçalho HTTP 'Authorization' enviado pelo frontend (formato esperado: "Bearer eyJhbGci...")
    const authHeader = req.headers['authorization'];
    // Separa a palavra "Bearer" do token propriamente dito (pega a segunda parte, índice [1])
    const token = authHeader && authHeader.split(' ')[1];

    // Se não houver token no cabeçalho, responde com status 401 (Não Autorizado)
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Acesso negado: Token de autenticação não fornecido.',
      });
    }

    // Verifica se o token foi assinado com a nossa jwtSecret e se não expirou; devolve os dados gravados dentro dele (payload)
    const decoded = jwt.verify(token, config.jwtSecret);
    // Consulta o utilizador no PostgreSQL usando o userId guardado no token para garantir dados atualizados
    const result = await db.query(
      'SELECT id, nome, email, telefone, perfil, ativo FROM users WHERE id = $1',
      [decoded.userId]
    );

    // Se o utilizador foi apagado ou desativado (ativo === false), recusa o acesso
    if (result.rows.length === 0 || !result.rows[0].ativo) {
      return res.status(401).json({
        success: false,
        message: 'Utilizador não encontrado ou inativo no sistema.',
      });
    }

    // Anexa o objeto do utilizador autenticado ao objeto 'req' para que as rotas e controladores saibam quem está a fazer o pedido
    req.user = result.rows[0];
    // Chama next() para entregar o controlo ao próximo middleware (ex: RBAC) ou ao controlador da rota
    next();
  } catch (err) {
    // Se jwt.verify falhar (token adulterado ou expirado), retorna status 403 (Proibido)
    return res.status(403).json({
      success: false,
      message: 'Sessão inválida ou expirada. Efetue login novamente.',
    });
  }
};

// Exporta o middleware para ser importado nos ficheiros de rotas (routes/*.routes.js)
module.exports = {
  authenticateToken,
};
