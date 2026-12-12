/**
 * ============================================================================
 * CONTROLADOR DE AUTENTICAÇÃO (backend/src/controllers/auth.controller.js)
 * ============================================================================
 * Responsável por validar credenciais (email/telefone + palavra-passe com bcrypt),
 * gerar tokens JWT válidos por 24 horas, suportar o alternador rápido de
 * demonstração (demoLogin) e devolver os dados associados ao perfil (grávida,
 * ambulância ou maternidade vinculada).
 * ============================================================================
 */

// Biblioteca de encriptação para comparar a senha digitada com o hash guardado na base de dados
const bcrypt = require('bcryptjs');
// Biblioteca para gerar Tokens JWT assinados
const jwt = require('jsonwebtoken');
// Acesso ao PostgreSQL
const db = require('../db');
// Configurações (chave secreta jwtSecret)
const config = require('../config');
// Serviço de auditoria para registar logins
const { logAudit } = require('../services/auditService');

// Login tradicional com email ou número de telefone + palavra-passe
const login = async (req, res, next) => {
  try {
    // Extrai login (pode ser email ou telefone) e password do corpo JSON do pedido
    const { login, password } = req.body;

    // Validação básica: ambos os campos são obrigatórios
    if (!login || !password) {
      return res.status(400).json({
        success: false,
        message: 'Por favor, informe o seu email/telefone e a palavra-passe.',
      });
    }

    // Remove espaços em branco acidentais no início ou fim do login digitado
    const trimmedLogin = login.trim();
    // Compatibilidade entre domínios @mamasalva.ao e @maternitysos.ao para facilitar testes dos alunos
    const loginAlt = trimmedLogin.includes('@mamasalva.ao')
      ? trimmedLogin.replace('@mamasalva.ao', '@maternitysos.ao')
      : trimmedLogin.includes('@maternitysos.ao')
      ? trimmedLogin.replace('@maternitysos.ao', '@mamasalva.ao')
      : trimmedLogin;

    // Procura o utilizador pelo email (insensível a maiúsculas/minúsculas) ou pelo número de telefone exato
    const result = await db.query(
      `SELECT u.id, u.nome, u.email, u.telefone, u.perfil, u.password_hash, u.ativo,
              u.municipio_base, u.bairro_base
       FROM users u
       WHERE (LOWER(u.email) = LOWER($1) OR LOWER(u.email) = LOWER($2) OR u.telefone = $1)
       LIMIT 1`,
      [trimmedLogin, loginAlt]
    );

    // Se não encontrou nenhum utilizador, devolve 401 (Não Autorizado)
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Credenciais inválidas. Verifique o email/telefone e tente novamente.',
      });
    }

    const user = result.rows[0];

    // Impede entrada se a conta tiver sido desativada pelo administrador
    if (!user.ativo) {
      return res.status(403).json({
        success: false,
        message: 'Utilizador desativado. Contacte o administrador do sistema.',
      });
    }

    // Compara a palavra-passe em texto limpo enviada pelo utilizador com o hash bcrypt armazenado no PostgreSQL
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Palavra-passe incorreta.',
      });
    }

    // Atualiza a data/hora do último acesso do utilizador na tabela users
    await db.query('UPDATE users SET ultimo_acesso = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);

    // Gera o Token JWT contendo userId, perfil e nome, válido por 24 horas
    const token = jwt.sign(
      { userId: user.id, perfil: user.perfil, nome: user.nome },
      config.jwtSecret,
      { expiresIn: '24h' }
    );

    // Busca dados específicos ligados ao perfil (ficha da grávida, viatura da equipa ou hospital da maternidade)
    let linkedData = null;
    if (user.perfil === 'gravida') {
      const g = await db.query('SELECT * FROM gravidas WHERE user_id = $1', [user.id]);
      linkedData = g.rows[0] || null;
    } else if (user.perfil === 'equipa_emergencia') {
      const amb = await db.query('SELECT * FROM ambulancias WHERE user_id = $1', [user.id]);
      linkedData = amb.rows[0] || null;
    } else if (user.perfil === 'maternidade') {
      const mat = await db.query('SELECT * FROM maternidades WHERE user_id = $1', [user.id]);
      linkedData = mat.rows[0] || null;
    }

    // Grava o evento de LOGIN no registo de auditoria
    await logAudit({
      usuarioId: user.id,
      usuarioNome: user.nome,
      perfil: user.perfil,
      acao: 'LOGIN',
      entidade: 'users',
      entidadeId: user.id,
      ipOrigem: req.ip,
      detalhes: `Login efetuado com sucesso pelo perfil ${user.perfil}`,
    });

    // Devolve o token JWT e os dados seguros do utilizador (NUNCA devolve password_hash!)
    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        telefone: user.telefone,
        perfil: user.perfil,
        municipio_base: user.municipio_base,
        bairro_base: user.bairro_base,
        linkedData,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Alternador rápido para demonstração: permite entrar instantaneamente em qualquer um dos 7 perfis sem digitar senha
const demoLogin = async (req, res, next) => {
  try {
    // Recebe apenas o nome do perfil desejado (ex: 'operador', 'gravida', 'maternidade')
    const { perfil } = req.body;
    if (!perfil) {
      return res.status(400).json({ success: false, message: 'Perfil não especificado.' });
    }

    // Seleciona o primeiro utilizador ativo cadastrado com aquele perfil
    const result = await db.query(
      `SELECT u.id, u.nome, u.email, u.telefone, u.perfil, u.municipio_base, u.bairro_base
       FROM users u
       WHERE u.perfil = $1 AND u.ativo = true
       ORDER BY u.id ASC
       LIMIT 1`,
      [perfil]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: `Nenhum utilizador encontrado com o perfil ${perfil}.` });
    }

    const user = result.rows[0];

    // Gera um JWT válido exatamente igual ao login normal
    const token = jwt.sign(
      { userId: user.id, perfil: user.perfil, nome: user.nome },
      config.jwtSecret,
      { expiresIn: '24h' }
    );

    // Anexa também os dados vinculados (grávida / ambulância / maternidade)
    let linkedData = null;
    if (user.perfil === 'gravida') {
      const g = await db.query('SELECT * FROM gravidas WHERE user_id = $1', [user.id]);
      linkedData = g.rows[0] || null;
    } else if (user.perfil === 'equipa_emergencia') {
      const amb = await db.query('SELECT * FROM ambulancias WHERE user_id = $1', [user.id]);
      linkedData = amb.rows[0] || null;
    } else if (user.perfil === 'maternidade') {
      const mat = await db.query('SELECT * FROM maternidades WHERE user_id = $1', [user.id]);
      linkedData = mat.rows[0] || null;
    }

    res.json({
      success: true,
      token,
      user: {
        ...user,
        linkedData,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Devolve os dados atualizados do utilizador já autenticado (usado ao recarregar a página no navegador)
const getMe = async (req, res, next) => {
  try {
    // req.user já foi preenchido pelo middleware authenticateToken
    let linkedData = null;
    if (req.user.perfil === 'gravida') {
      const g = await db.query('SELECT * FROM gravidas WHERE user_id = $1', [req.user.id]);
      linkedData = g.rows[0] || null;
    } else if (req.user.perfil === 'equipa_emergencia') {
      const amb = await db.query('SELECT * FROM ambulancias WHERE user_id = $1', [req.user.id]);
      linkedData = amb.rows[0] || null;
    } else if (req.user.perfil === 'maternidade') {
      const mat = await db.query('SELECT * FROM maternidades WHERE user_id = $1', [req.user.id]);
      linkedData = mat.rows[0] || null;
    }

    res.json({
      success: true,
      user: {
        ...req.user,
        linkedData,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Exporta os métodos do controlador para auth.routes.js
module.exports = {
  login,
  demoLogin,
  getMe,
};
