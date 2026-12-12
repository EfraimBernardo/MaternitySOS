/**
 * ============================================================================
 * CONTROLADOR DE AMBULÂNCIAS (backend/src/controllers/ambulances.controller.js)
 * ============================================================================
 * Gere a consulta das viaturas de emergência (INEMA, Bombeiros, Cruz Vermelha),
 * atualização dos seus estados operacionais, alertas de falha de comunicação
 * e simulação de avanço GPS no mapa de Luanda.
 * ============================================================================
 */

// Pool de ligações PostgreSQL
const db = require('../db');
// Função de serviço que calcula o próximo ponto GPS na rota da ambulância
const { simulateMovementStep } = require('../services/ambulanceTrackingService');
// Serviço para registar ações no histórico de auditoria
const { logAudit } = require('../services/auditService');
// Emissores WebSocket para atualizar painéis e mapas em tempo real
const { emitToAll, emitToCentral } = require('../realtime/socketHandler');

// Lista todas as ambulâncias junto com os dados da ocorrência ativa que estejam a atender no momento
const getAmbulances = async (req, res, next) => {
  try {
    // Faz LEFT JOIN com 'ocorrencias' para trazer também a missão em curso (excluindo ocorrências já finalizadas)
    const result = await db.query(
      `SELECT a.*,
              o.id AS ocorrencia_ativa_id,
              o.protocolo_codigo AS ocorrencia_protocolo,
              o.bairro AS ocorrencia_bairro,
              o.prioridade AS ocorrencia_prioridade,
              o.latitude AS destino_lat,
              o.longitude AS destino_lon,
              o.ponto_encontro_coordenadas
       FROM ambulancias a
       LEFT JOIN ocorrencias o ON o.ambulancia_id = a.id AND o.estado_ocorrencia NOT IN ('Recepção Confirmada', 'Em Atendimento / Internada', 'Alta Clínica', 'Concluída', 'Cancelada')
       ORDER BY a.instituicao, a.codigo_identificacao`
    );

    // Devolve a lista ordenada por instituição e código da viatura
    res.json({
      success: true,
      ambulancias: result.rows,
    });
  } catch (err) {
    // Encaminha qualquer erro SQL inesperado para o middleware global errorHandler
    next(err);
  }
};

// Obtém os detalhes completos de uma única ambulância pelo seu ID, incluindo a maternidade de destino da missão ativa
const getAmbulanceById = async (req, res, next) => {
  try {
    // Extrai o parâmetro :id do URL (ex: /api/ambulances/3 -> id = "3")
    const { id } = req.params;
    // Consulta a ambulância, a ocorrência ativa atribuída e o nome/sigla da maternidade de destino
    const result = await db.query(
      `SELECT a.*,
              o.id AS ocorrencia_ativa_id,
              o.protocolo_codigo AS ocorrencia_protocolo,
              o.descricao_sintomas AS ocorrencia_sintomas,
              o.bairro AS ocorrencia_bairro,
              o.rua AS ocorrencia_rua,
              o.ponto_referencia AS ocorrencia_ponto_referencia,
              o.latitude AS ocorrencia_latitude,
              o.longitude AS ocorrencia_longitude,
              o.prioridade AS ocorrencia_prioridade,
              o.classificacao_acesso_local,
              o.ponto_encontro_coordenadas,
              m.nome AS maternidade_destino_nome,
              m.sigla AS maternidade_destino_sigla
       FROM ambulancias a
       LEFT JOIN ocorrencias o ON o.ambulancia_id = a.id AND o.estado_ocorrencia NOT IN ('Recepção Confirmada', 'Em Atendimento / Internada', 'Alta Clínica', 'Concluída', 'Cancelada')
       LEFT JOIN maternidades m ON o.maternidade_destino_id = m.id
       WHERE a.id = $1`,
      [id]
    );

    // Se nenhuma viatura corresponder ao ID, devolve erro 404 (Não Encontrado)
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ambulância não encontrada.' });
    }

    // Devolve o registo encontrado
    res.json({
      success: true,
      ambulancia: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// Atualiza o estado operacional, coordenadas GPS ou indicador de falha de comunicação de uma ambulância
const updateAmbulanceStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    // Campos opcionais enviados no corpo JSON do pedido PUT
    const { estado_operacional, latitude_atual, longitude_atual, alerta_falha_comunicacao } = req.body;

    // Verifica primeiro se a ambulância existe e guarda o estado anterior para auditoria
    const currentResult = await db.query('SELECT * FROM ambulancias WHERE id = $1', [id]);
    if (currentResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ambulância não encontrada.' });
    }
    const current = currentResult.rows[0];

    // Monta dinamicamente apenas as colunas que foram enviadas no req.body (UPDATE parcial seguro)
    const fields = [];
    const values = [];
    // Contador de placeholders SQL ($1, $2, ...)
    let idx = 1;

    if (estado_operacional) {
      fields.push(`estado_operacional = $${idx++}`);
      values.push(estado_operacional);
    }
    if (latitude_atual !== undefined && longitude_atual !== undefined) {
      fields.push(`latitude_atual = $${idx++}`, `longitude_atual = $${idx++}`);
      values.push(latitude_atual, longitude_atual);
    }
    if (alerta_falha_comunicacao !== undefined) {
      fields.push(`alerta_falha_comunicacao = $${idx++}`);
      values.push(alerta_falha_comunicacao);
    }

    // Atualiza sempre os carimbos de última comunicação e modificação
    fields.push(`ultima_comunicacao = CURRENT_TIMESTAMP`, `updated_at = CURRENT_TIMESTAMP`);
    // O último parâmetro é o ID da ambulância para a cláusula WHERE
    values.push(id);

    // Constrói a instrução SQL UPDATE com RETURNING * para receber o registo já atualizado
    const updateQuery = `
      UPDATE ambulancias
      SET ${fields.join(', ')}
      WHERE id = $${idx}
      RETURNING *
    `;

    const result = await db.query(updateQuery, values);
    const updated = result.rows[0];

    // Regista a alteração na tabela de auditoria
    await logAudit({
      usuarioId: req.user ? req.user.id : null,
      usuarioNome: req.user ? req.user.nome : 'Equipa Ambulância',
      perfil: req.user ? req.user.perfil : 'equipa_emergencia',
      acao: 'ATUALIZAR_AMBULANCIA',
      entidade: 'ambulancias',
      entidadeId: id,
      ipOrigem: req.ip,
      dadosAnteriores: { estado: current.estado_operacional },
      dadosNovos: { estado: updated.estado_operacional },
      detalhes: `Estado da viatura ${updated.codigo_identificacao} alterado para ${updated.estado_operacional}`,
    });

    // Notifica todos os utilizadores e a Central 114 em tempo real via WebSockets
    emitToAll('ambulance:status_updated', updated);
    emitToCentral('ambulance:status_updated', updated);

    res.json({
      success: true,
      message: 'Estado da ambulância atualizado com sucesso.',
      ambulancia: updated,
    });
  } catch (err) {
    next(err);
  }
};

// Simula um passo de deslocamento na rota rumo ao destino (usado na demonstração em tempo real)
const simulateMovement = async (req, res, next) => {
  try {
    const { id } = req.params;
    // Recebe as coordenadas do destino e a fração do caminho a percorrer neste passo (padrão 30% = 0.3)
    const { target_lat, target_lon, step_fraction = 0.3 } = req.body;

    // Garante que latitude e longitude de destino foram informadas
    if (!target_lat || !target_lon) {
      return res.status(400).json({ success: false, message: 'Coordenadas de destino necessárias.' });
    }

    // Executa o cálculo de interpolação e emite o evento 'ambulance:position_updated' pelo Socket.IO
    const stepResult = await simulateMovementStep(id, target_lat, target_lon, step_fraction);
    if (!stepResult) {
      return res.status(404).json({ success: false, message: 'Ambulância não encontrada.' });
    }

    res.json({
      success: true,
      data: stepResult,
    });
  } catch (err) {
    next(err);
  }
};

// Exporta as 4 funções do controlador para o ficheiro ambulances.routes.js
module.exports = {
  getAmbulances,
  getAmbulanceById,
  updateAmbulanceStatus,
  simulateMovement,
};
