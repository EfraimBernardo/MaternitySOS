/**
 * ============================================================================
 * MIDDLEWARE DE CONTROLO DE ACESSO BASEADO EM PAPÉIS - RBAC (backend/src/middlewares/rbac.js)
 * ============================================================================
 * RBAC = Role-Based Access Control.
 * Este middleware garante que apenas utilizadores com determinados perfis
 * (ex: 'operador', 'supervisor', 'maternidade', 'administrador') possam aceder
 * a determinadas rotas sensíveis. Deve ser usado SEMPRE depois de authenticateToken.
 * ============================================================================
 */

// Função geradora (factory): recebe uma lista variável de perfis permitidos (...allowedRoles) e retorna um middleware Express
const authorizeRoles = (...allowedRoles) => {
  // Middleware retornado que será executado em cada requisição à rota protegida
  return (req, res, next) => {
    // Verifica se o middleware de autenticação já preencheu req.user e se o utilizador tem um perfil definido
    if (!req.user || !req.user.perfil) {
      return res.status(401).json({
        success: false,
        message: 'Utilizador não autenticado para esta operação.',
      });
    }

    // Verifica se o perfil do utilizador logado está incluído na lista de perfis autorizados para esta rota
    if (!allowedRoles.includes(req.user.perfil)) {
      // Se não tiver permissão, devolve 403 (Forbidden) explicando qual perfil tentou aceder
      return res.status(403).json({
        success: false,
        message: `Acesso negado: Perfil '${req.user.perfil}' não tem autorização para realizar esta operação.`,
      });
    }

    // Se o perfil for autorizado, avança para o controlador da rota
    next();
  };
};

// Exporta authorizeRoles para ser usado nas rotas (ex: authorizeRoles('operador', 'supervisor'))
module.exports = {
  authorizeRoles,
};
