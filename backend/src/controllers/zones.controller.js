/**
 * ============================================================================
 * CONTROLADOR DE ZONAS VULNERÁVEIS E VIAS (backend/src/controllers/zones.controller.js)
 * ============================================================================
 * Gere os bairros e vias críticas da Província de Luanda (ex: Tala Hady,
 * Ngola Kiluanje, Zango), permitindo consultar acessibilidade, reportar
 * bloqueios/alagamentos e validá-los oficialmente na Central de Regulação.
 * ============================================================================
 */

// Pool PostgreSQL
const db = require('../db');
// Serviço de auditoria
const { logAudit } = require('../services/auditService');
// Emissores WebSocket para notificar a Central e todos os mapas sobre bloqueios viários
const { emitToAll, emitToCentral } = require('../realtime/socketHandler');

// Lista todas as zonas ordenando primeiro as mais críticas ("Acesso impossível", depois "Condicionado", depois "Normal")
const getZones = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT * FROM zonas_vulneraveis
       ORDER BY
         CASE
           WHEN classificacao_acesso = 'Acesso impossível para ambulância convencional' THEN 1
           WHEN classificacao_acesso = 'Acesso condicionado' THEN 2
           ELSE 3
         END,
         municipio, nome_zona`
    );

    res.json({
      success: true,
      zonas: result.rows,
    });
  } catch (err) {
    next(err);
  }
};

// Obtém os detalhes de uma zona vulnerável específica pelo ID
const getZoneById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await db.query('SELECT * FROM zonas_vulneraveis WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Zona não encontrada.' });
    }

    res.json({
      success: true,
      zona: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// Permite a um cidadão, equipa de emergência ou operador reportar bloqueio/alagamento numa via
const reportRoadCondition = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { motivo_bloqueio, classificacao_sugerida, descricao } = req.body;

    // Confirma se a zona existe
    const zoneResult = await db.query('SELECT * FROM zonas_vulneraveis WHERE id = $1', [id]);
    if (zoneResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Zona não encontrada.' });
    }
    const zone = zoneResult.rows[0];

    // Verifica se quem está a reportar tem perfil técnico da Central (operador/supervisor/admin)
    const isOperator = req.user && ['operador', 'supervisor', 'administrador'].includes(req.user.perfil);

    // Se reportado por cidadão/equipa externa, marca bloqueio_verificado = false até validação da Central;
    // Se for operador/supervisor, já marca como verificado = true e pode alterar a classificação imediatamente
    const result = await db.query(
      `UPDATE zonas_vulneraveis
       SET bloqueio_ativo = true,
           motivo_bloqueio = $1,
           bloqueio_verificado = $2,
           reportado_por = $3,
           descricao_condicoes = COALESCE($4, descricao_condicoes),
           classificacao_acesso = CASE WHEN $2 = true AND $5 IS NOT NULL THEN $5 ELSE classificacao_acesso END,
           data_atualizacao = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING *`,
      [
        motivo_bloqueio,
        isOperator,
        req.user ? `${req.user.nome} (${req.user.perfil})` : 'Cidadão via App',
        descricao,
        classificacao_sugerida || null,
        id,
      ]
    );

    const updated = result.rows[0];

    // Grava o reporte viário no log de auditoria
    await logAudit({
      usuarioId: req.user ? req.user.id : null,
      usuarioNome: req.user ? req.user.nome : 'Reporte Comunitário',
      perfil: req.user ? req.user.perfil : 'cidadao',
      acao: 'REPORTE_CONDICAO_VIA',
      entidade: 'zonas_vulneraveis',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Alerta de via em ${zone.nome_zona}: ${motivo_bloqueio} (Verificado: ${isOperator})`,
    });

    // Notifica a Central 114 em tempo real sobre o novo alerta viário
    emitToCentral('zone:road_reported', updated);

    res.json({
      success: true,
      message: isOperator
        ? 'Estado da via atualizado e verificado com sucesso.'
        : 'Condição da via comunicada. Aguarda verificação técnica da Central de Coordenação.',
      zona: updated,
    });
  } catch (err) {
    next(err);
  }
};

// Verificação e validação oficial de uma via pelo Operador, Supervisor ou Administrador
const verifyRoadCondition = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { classificacao_acesso, bloqueio_ativo, motivo_bloqueio, ponto_encontro_alternativo } = req.body;

    // COALESCE mantém o valor antigo caso algum campo opcional venha nulo/omitido
    const result = await db.query(
      `UPDATE zonas_vulneraveis
       SET classificacao_acesso = COALESCE($1, classificacao_acesso),
           bloqueio_ativo = COALESCE($2, bloqueio_ativo),
           motivo_bloqueio = $3,
           ponto_encontro_alternativo = COALESCE($4, ponto_encontro_alternativo),
           bloqueio_verificado = true,
           data_atualizacao = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING *`,
      [classificacao_acesso, bloqueio_ativo, motivo_bloqueio, ponto_encontro_alternativo, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Zona não encontrada.' });
    }

    // Atualiza o mapa de todos os utilizadores ligados com o novo estado verificado da via
    emitToAll('zone:updated', result.rows[0]);

    res.json({
      success: true,
      message: 'Condições da via verificadas e validadas oficialmente.',
      zona: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// Exporta as funções para zones.routes.js
module.exports = {
  getZones,
  getZoneById,
  reportRoadCondition,
  verifyRoadCondition,
};
