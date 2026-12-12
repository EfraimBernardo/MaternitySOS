/**
 * ============================================================================
 * CONTROLADOR DE UTILIZADORES E TURNOS (backend/src/controllers/users.controller.js)
 * ============================================================================
 * Gere a listagem e criação de contas (apenas Administrador), pesquisa segura
 * de gestantes (com filtro de privacidade clínica para cidadãos) e consulta/
 * atualização das escalas dos operadores da Central 114.
 * ============================================================================
 */

// Biblioteca bcrypt para encriptar palavras-passe antes de gravar no banco de dados
const bcrypt = require('bcryptjs');
// Pool PostgreSQL
const db = require('../db');
// Serviço de auditoria
const { logAudit } = require('../services/auditService');

// Lista todos os utilizadores cadastrados (sem nunca selecionar a coluna password_hash!)
const getUsers = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT id, nome, email, telefone, perfil, municipio_base, bairro_base, ativo, ultimo_acesso, created_at
       FROM users
       ORDER BY perfil, nome`
    );

    res.json({
      success: true,
      users: result.rows,
    });
  } catch (err) {
    next(err);
  }
};

// Cria um novo utilizador no sistema (usado no painel de Administração)
const createUser = async (req, res, next) => {
  try {
    // Extrai os campos do formulário enviados no JSON
    const { nome, email, telefone, password, perfil, municipio_base, bairro_base } = req.body;

    // Valida que todos os campos obrigatórios foram preenchidos
    if (!nome || !email || !telefone || !password || !perfil) {
      return res.status(400).json({ success: false, message: 'Todos os campos obrigatórios devem ser preenchidos.' });
    }

    // Gera um "sal" aleatório (fator de custo 10) e encripta a palavra-passe
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insere o novo utilizador e devolve os dados públicos (excluindo password_hash)
    const result = await db.query(
      `INSERT INTO users (nome, email, telefone, password_hash, perfil, municipio_base, bairro_base)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, nome, email, telefone, perfil, municipio_base, bairro_base, ativo, created_at`,
      [nome, email, telefone, passwordHash, perfil, municipio_base || 'Luanda', bairro_base || null]
    );

    // Regista a criação da conta na auditoria
    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'CRIAR_UTILIZADOR',
      entidade: 'users',
      entidadeId: result.rows[0].id,
      ipOrigem: req.ip,
      detalhes: `Novo utilizador cadastrado: ${nome} com perfil ${perfil}`,
    });

    // Status 201 = Created (Recurso criado com sucesso)
    res.status(201).json({
      success: true,
      message: 'Utilizador criado com sucesso.',
      user: result.rows[0],
    });
  } catch (err) {
    // Código '23505' no PostgreSQL significa violação de restrição UNIQUE (email ou telefone repetido)
    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'Já existe um utilizador com este email ou telefone.' });
    }
    next(err);
  }
};

// Pesquisa gestantes por nome ou número de processo (com proteção estrita de privacidade para o perfil 'cidadao')
const searchGravidas = async (req, res, next) => {
  try {
    // Lê o parâmetro de pesquisa ?q=... da query string
    const { q } = req.query;
    const userRole = req.user.perfil;

    // Exige pelo menos 2 caracteres para evitar listar toda a base de dados de uma vez
    if (!q || q.trim().length < 2) {
      return res.json({ success: true, gravidas: [] });
    }

    // Prepara o padrão LIKE para procurar em qualquer parte do nome ou número de processo
    const searchTerm = `%${q.trim()}%`;

    let query = '';
    if (userRole === 'cidadao') {
      // Cidadão pesquisando para ajudar outra gestante: devolve apenas identificação e bairro, SEM histórico clínico confidencial
      query = `
        SELECT g.id, g.nome_completo, g.numero_processo, g.bairro_residencia, g.municipio_residencia,
               m.nome AS maternidade_acompanhamento
        FROM gravidas g
        LEFT JOIN maternidades m ON g.maternidade_acompanhamento_id = m.id
        WHERE LOWER(g.nome_completo) LIKE LOWER($1) OR LOWER(g.numero_processo) LIKE LOWER($1)
        LIMIT 10
      `;
    } else {
      // Profissionais de saúde, operadores, equipa de emergência e administradores: acesso aos dados clínicos completos
      query = `
        SELECT g.*, m.nome AS maternidade_acompanhamento
        FROM gravidas g
        LEFT JOIN maternidades m ON g.maternidade_acompanhamento_id = m.id
        WHERE LOWER(g.nome_completo) LIKE LOWER($1) OR LOWER(g.numero_processo) LIKE LOWER($1)
        LIMIT 10
      `;
    }

    const result = await db.query(query, [searchTerm]);

    res.json({
      success: true,
      gravidas: result.rows,
    });
  } catch (err) {
    next(err);
  }
};

// Lista as escalas/turnos dos operadores da Central 114 com o nome do supervisor responsável
const getOperatorShifts = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT e.*, u.nome AS operador_nome, u.telefone AS operador_telefone,
              s.nome AS supervisor_nome
       FROM escalas_operadores e
       JOIN users u ON e.usuario_id = u.id
       LEFT JOIN users s ON e.supervisor_responsavel_id = s.id
       ORDER BY e.data_escala DESC, e.turno`
    );

    res.json({
      success: true,
      escalas: result.rows,
    });
  } catch (err) {
    next(err);
  }
};

// Atualiza o estado atual do operador logado no turno de hoje (ex: Disponível, Em chamada, Pausa)
const updateOperatorStatus = async (req, res, next) => {
  try {
    const { status_operador } = req.body;
    const userId = req.user.id;

    // Atualiza apenas a escala pertencente ao utilizador logado na data de hoje (CURRENT_DATE)
    const result = await db.query(
      `UPDATE escalas_operadores
       SET status_operador = $1
       WHERE usuario_id = $2 AND data_escala = CURRENT_DATE
       RETURNING *`,
      [status_operador, userId]
    );

    res.json({
      success: true,
      message: 'Estado do operador atualizado com sucesso.',
      escala: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// Exporta as 5 funções para users.routes.js
module.exports = {
  getUsers,
  createUser,
  searchGravidas,
  getOperatorShifts,
  updateOperatorStatus,
};
