/**
 * ============================================================================
 * CONTROLADOR DE OCORRÊNCIAS E ATENDIMENTO CLÍNICO (occurrences.controller.js)
 * ============================================================================
 * Gere todo o percurso da gestante na Clínica Sagrada Esperança (Zango 2, Viana):
 * - Call Center Integrado / Admissão (Etapas 1 e 2)
 * - Triagem Obstétrica por 5 Cores (Etapa 3: Vermelho, Laranja, Amarelo, Verde, Azul)
 * - Coordenação do Socorro / Resgate & Aviso Prévio (Etapas 4 e 5)
 * - Recepção Hospitalar, Alocação de Leito, Sinais Vitais, Exames, Medicamentos e Alta (Etapa 6)
 * - Revisão Humana e Alertas Automáticos Multi-Equipa
 * ============================================================================
 */

const db = require('../db');
const {
  evaluateObstetricPriority,
  detectObstetricUrgencyType,
  determineAlertedTeams,
  evaluateVitalSignsAlert,
  checkZoneAccessibility,
  applyPrivacyFilter,
  generateProtocolCode,
} = require('../services/occurrenceService');
const { logAudit } = require('../services/auditService');
const {
  emitToAll,
  emitToCentral,
  emitToOccurrence,
  emitToRole,
} = require('../realtime/socketHandler');

// Helper: recalcula camas_obstetricas_livres na tabela maternidades com base nos leitos reais livres
const syncMaternityFreeBedsCount = async (maternidadeId) => {
  if (!maternidadeId) return;
  const countRes = await db.query(
    `SELECT COUNT(*) AS livres FROM leitos WHERE maternidade_id = $1 AND estado = 'Livre'`,
    [maternidadeId]
  );
  const livres = parseInt(countRes.rows[0].livres, 10);
  const totalRes = await db.query(`SELECT COUNT(*) AS total FROM leitos WHERE maternidade_id = $1`, [maternidadeId]);
  const total = parseInt(totalRes.rows[0].total, 10);
  if (total > 0) {
    await db.query(
      `UPDATE maternidades SET camas_obstetricas_livres = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [livres, maternidadeId]
    );
  }
};

// ============================================================================
// 1. CRIAR OCORRÊNCIA / CHAMADA CALL CENTER / ADMISSÃO NA URGÊNCIA
// ============================================================================
const createOccurrence = async (req, res, next) => {
  try {
    const {
      canal_entrada = 'Portal Web Gestante',
      numero_processo,
      gravida_id: directGravidaId,
      solicitante_nome,
      solicitante_telefone,
      tipo_solicitante = 'propria_gravida',
      relacao_gravida = 'Própria',
      gravida_cadastrada = true,
      descricao_sintomas,
      sinais_alerta = [],
      tipo_urgencia_obstetrica,
      orientacao_call_center,
      municipio = 'Viana',
      bairro,
      rua,
      ponto_referencia,
      latitude,
      longitude,
      origem_coordenadas = 'Entrada Manual',
    } = req.body;

    if (!solicitante_nome || !solicitante_telefone || !descricao_sintomas || !bairro || !ponto_referencia) {
      return res.status(400).json({
        success: false,
        message: 'Preencha todos os campos obrigatórios (nome, telefone, sintomas, bairro/zona e ponto de referência).',
      });
    }

    let resolvedGravidaId = directGravidaId || null;
    let resolvedGravida = null;

    if (numero_processo) {
      const gResult = await db.query('SELECT * FROM gravidas WHERE numero_processo = $1', [numero_processo.trim()]);
      if (gResult.rows.length > 0) {
        resolvedGravida = gResult.rows[0];
        resolvedGravidaId = resolvedGravida.id;
      }
    } else if (req.user && req.user.perfil === 'gravida') {
      const gResult = await db.query('SELECT * FROM gravidas WHERE user_id = $1', [req.user.id]);
      if (gResult.rows.length > 0) {
        resolvedGravida = gResult.rows[0];
        resolvedGravidaId = resolvedGravida.id;
      }
    }

    // Obtém a unidade principal do estudo de caso (Clínica Sagrada Esperança)
    const matPrincipalRes = await db.query(
      `SELECT id, nome FROM maternidades ORDER BY is_unidade_principal DESC, id ASC LIMIT 1`
    );
    const defaultMatId = matPrincipalRes.rows.length > 0 ? matPrincipalRes.rows[0].id : null;

    const protocolo_codigo = await generateProtocolCode();
    const triagemPreliminar = evaluateObstetricPriority(sinais_alerta, descricao_sintomas);
    const urgencyType = tipo_urgencia_obstetrica || detectObstetricUrgencyType(sinais_alerta, descricao_sintomas);
    const equipasAlertadas = determineAlertedTeams(triagemPreliminar.prioridadeSugerida);
    const zonaInfo = await checkZoneAccessibility(bairro, municipio);

    const isAcessoImpossivel = zonaInfo.classificacao_acesso === 'Acesso impossível para ambulância convencional';
    const isCriticalColor =
      triagemPreliminar.prioridadeSugerida === 'Nível 1 - Vermelho' ||
      triagemPreliminar.prioridadeSugerida === 'Nível 2 - Laranja';

    const alertaSupervisor = isAcessoImpossivel || isCriticalColor;
    const motivoAlerta = isAcessoImpossivel
      ? `Acesso viário impossível para viatura convencional em ${bairro}. Ponto de encontro: ${zonaInfo.ponto_encontro_alternativo || 'A designar'}.`
      : isCriticalColor
      ? `Alerta Automático (${triagemPreliminar.prioridadeSugerida}): ${urgencyType}. Equipas notificadas: ${equipasAlertadas.join(', ')}.`
      : null;

    const pontoEncontro = zonaInfo.ponto_encontro_alternativo
      ? `${zonaInfo.ponto_encontro_alternativo} (Lat: ${zonaInfo.latitude_ponto_encontro || ''}, Lon: ${zonaInfo.longitude_ponto_encontro || ''})`
      : null;

    // Coordenadas padrão no Zango 2 / Clínica Sagrada Esperança (-8.9650, 13.3850)
    const finalLat = latitude || (resolvedGravida ? resolvedGravida.latitude_residencia : null) || zonaInfo.latitude || -8.9650;
    const finalLon = longitude || (resolvedGravida ? resolvedGravida.longitude_residencia : null) || zonaInfo.longitude || 13.3850;

    const isDirectAdmission = canal_entrada === 'Admissão Direta Urgência';

    const query = `
      INSERT INTO ocorrencias (
        protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone,
        tipo_solicitante, relacao_gravida, gravida_cadastrada, descricao_sintomas, sinais_alerta,
        tipo_urgencia_obstetrica, prioridade, justificativa_prioridade, municipio, bairro, rua, ponto_referencia,
        latitude, longitude, origem_coordenadas, zona_vulneravel_id, classificacao_acesso_local,
        ponto_encontro_coordenadas, etapa_atual, estado_ocorrencia, maternidade_destino_id,
        maternidade_comunicada, maternidade_comunicada_em, equipas_alertadas, orientacao_call_center,
        alerta_supervisor_ativo, motivo_alerta_supervisor, tempo_inicio
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, ${isCriticalColor || isDirectAdmission ? 'CURRENT_TIMESTAMP' : 'NULL'},
        $28, $29, $30, $31, CURRENT_TIMESTAMP
      ) RETURNING *;
    `;

    const values = [
      protocolo_codigo,
      canal_entrada,
      resolvedGravidaId,
      solicitante_nome,
      solicitante_telefone,
      tipo_solicitante,
      relacao_gravida,
      gravida_cadastrada,
      descricao_sintomas,
      sinais_alerta,
      urgencyType,
      triagemPreliminar.prioridadeSugerida,
      `Classificação preliminar: ${triagemPreliminar.justificativa}`,
      municipio || 'Viana',
      bairro,
      rua || 'Não especificada',
      ponto_referencia,
      finalLat,
      finalLon,
      origem_coordenadas,
      zonaInfo.id || null,
      zonaInfo.classificacao_acesso,
      pontoEncontro,
      isDirectAdmission ? 3 : 2,
      isDirectAdmission ? 'Em Triagem' : 'Nova',
      defaultMatId,
      isCriticalColor || isDirectAdmission,
      equipasAlertadas,
      orientacao_call_center || 'Manter repouso, ter cartão pré-natal em mãos e aguardar contacto da Clínica Sagrada Esperança.',
      alertaSupervisor,
      motivoAlerta,
    ];

    const result = await db.query(query, values);
    const novaOcorrencia = result.rows[0];

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, $2, NULL, $3, $4, $5, $6)`,
      [
        novaOcorrencia.id,
        novaOcorrencia.etapa_atual,
        novaOcorrencia.estado_ocorrencia,
        req.user ? req.user.id : null,
        `Atendimento registado via '${canal_entrada}' (${urgencyType}).`,
        JSON.stringify({ canal_entrada, prioridade_sugerida: triagemPreliminar.prioridadeSugerida, equipas_alertadas: equipasAlertadas }),
      ]
    );

    const smsContent = `CLÍNICA SAGRADA ESPERANÇA (MATERNITY SOS): Pedido ${protocolo_codigo} registado (${triagemPreliminar.prioridadeSugerida}). A nossa equipa obstétrica no Zango 2 foi notificada.`;
    await db.query(
      `INSERT INTO mensagens_sms_ussd (ocorrencia_id, telefone_destino, tipo, conteudo)
       VALUES ($1, $2, 'SMS_ENVIADO', $3)`,
      [novaOcorrencia.id, solicitante_telefone, smsContent]
    );

    await logAudit({
      usuarioId: req.user ? req.user.id : null,
      usuarioNome: req.user ? req.user.nome : solicitante_nome,
      perfil: req.user ? req.user.perfil : 'solicitante',
      acao: 'CRIAR_OCORRENCIA',
      entidade: 'ocorrencias',
      entidadeId: novaOcorrencia.id,
      ipOrigem: req.ip,
      detalhes: `Nova urgência obstétrica ${protocolo_codigo} (${urgencyType}) em ${bairro}, ${municipio}. Prioridade: ${triagemPreliminar.prioridadeSugerida}`,
    });

    emitToCentral('occurrence:created', novaOcorrencia);
    emitToRole('maternidade', 'occurrence:created', novaOcorrencia);

    if (isCriticalColor) {
      const criticalPayload = {
        tipo: 'ALERTA_CLINICO_CRITICO',
        ocorrenciaId: novaOcorrencia.id,
        protocolo_codigo,
        prioridade: triagemPreliminar.prioridadeSugerida,
        tipo_urgencia_obstetrica: urgencyType,
        equipas_alertadas: equipasAlertadas,
        bairro,
        motivo: `Alerta automático para ${equipasAlertadas.join(', ')}: ${urgencyType} (${triagemPreliminar.prioridadeSugerida}).`,
      };
      emitToRole('maternidade', 'clinical:critical_alert', criticalPayload);
      emitToRole('supervisor', 'supervisor:alert', criticalPayload);
    } else if (isAcessoImpossivel) {
      emitToRole('supervisor', 'supervisor:alert', {
        tipo: 'ZONA_DIFICIL_ACESSO',
        ocorrenciaId: novaOcorrencia.id,
        protocolo_codigo,
        bairro,
        motivo: motivoAlerta,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Urgência obstétrica registada com sucesso na Clínica Sagrada Esperança.',
      ocorrencia: novaOcorrencia,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 2. LISTAR OCORRÊNCIAS (Ordenadas pelas 5 Cores da Triagem Obstétrica)
// ============================================================================
const getOccurrences = async (req, res, next) => {
  try {
    const user = req.user;
    let query = `
      SELECT o.*,
             g.nome_completo AS gravida_nome,
             g.numero_processo AS gravida_processo,
             g.idade AS gravida_idade,
             g.semanas_gestacao AS gravida_semanas,
             g.condicoes_clinicas,
             g.alergias,
             g.observacoes_prenatal,
             g.grupo_sanguineo,
             a.codigo_identificacao AS ambulancia_codigo,
             a.instituicao AS ambulancia_instituicao,
             a.estado_operacional AS ambulancia_estado,
             m.nome AS maternidade_nome,
             m.sigla AS maternidade_sigla,
             l.codigo_leito AS leito_codigo,
             l.ala_setor AS leito_ala,
             u_op.nome AS operador_nome
      FROM ocorrencias o
      LEFT JOIN gravidas g ON o.gravida_id = g.id
      LEFT JOIN ambulancias a ON o.ambulancia_id = a.id
      LEFT JOIN maternidades m ON o.maternidade_destino_id = m.id
      LEFT JOIN leitos l ON o.leito_alocado_id = l.id
      LEFT JOIN users u_op ON o.operador_atribuido_id = u_op.id
    `;
    const params = [];

    if (user.perfil === 'gravida') {
      query += ` WHERE (o.gravida_id IN (SELECT id FROM gravidas WHERE user_id = $1) OR o.solicitante_telefone = $2)`;
      params.push(user.id, user.telefone);
    } else if (user.perfil === 'cidadao') {
      query += ` WHERE o.solicitante_telefone = $1`;
      params.push(user.telefone);
    } else if (user.perfil === 'equipa_emergencia') {
      query += ` WHERE o.ambulancia_id IN (SELECT id FROM ambulancias WHERE user_id = $1)`;
      params.push(user.id);
    } else if (user.perfil === 'maternidade') {
      query += ` WHERE (o.maternidade_destino_id IN (SELECT id FROM maternidades WHERE user_id = $1) OR o.maternidade_destino_id = 1)`;
      params.push(user.id);
    }

    query += ` ORDER BY
      CASE
        WHEN o.prioridade = 'Nível 1 - Vermelho' THEN 1
        WHEN o.prioridade = 'Nível 2 - Laranja' THEN 2
        WHEN o.prioridade = 'Nível 3 - Amarelo' THEN 3
        WHEN o.prioridade = 'Nível 4 - Verde' THEN 4
        WHEN o.prioridade = 'Nível 5 - Azul' THEN 5
        ELSE 6
      END,
      o.tempo_inicio DESC`;

    const result = await db.query(query, params);
    const sanitizedRows = result.rows.map((row) => applyPrivacyFilter(row, user.perfil));

    res.json({
      success: true,
      total: sanitizedRows.length,
      ocorrencias: sanitizedRows,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 3. DETALHES COMPLETOS DA PACIENTE/OCORRÊNCIA (Inclui Sinais Vitais, Exames, Medicamentos)
// ============================================================================
const getOccurrenceById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const result = await db.query(
      `SELECT o.*,
              g.nome_completo AS gravida_nome,
              g.numero_processo AS gravida_processo,
              g.idade AS gravida_idade,
              g.semanas_gestacao AS gravida_semanas,
              g.condicoes_clinicas,
              g.alergias,
              g.observacoes_prenatal,
              g.grupo_sanguineo,
              g.telefone_contato AS gravida_telefone,
              a.codigo_identificacao AS ambulancia_codigo,
              a.instituicao AS ambulancia_instituicao,
              a.estado_operacional AS ambulancia_estado,
              a.latitude_atual AS ambulancia_lat,
              a.longitude_atual AS ambulancia_lon,
              a.equipa_responsavel AS ambulancia_equipa,
              a.contato_radio_telefone AS ambulancia_contato,
              m.nome AS maternidade_nome,
              m.sigla AS maternidade_sigla,
              m.telefone_emergencia AS maternidade_telefone,
              m.camas_obstetricas_livres,
              m.bloco_operatorio_disponivel,
              m.neonatologia_ativa,
              l.codigo_leito AS leito_codigo,
              l.ala_setor AS leito_ala,
              u_op.nome AS operador_nome
       FROM ocorrencias o
       LEFT JOIN gravidas g ON o.gravida_id = g.id
       LEFT JOIN ambulancias a ON o.ambulancia_id = a.id
       LEFT JOIN maternidades m ON o.maternidade_destino_id = m.id
       LEFT JOIN leitos l ON o.leito_alocado_id = l.id
       LEFT JOIN users u_op ON o.operador_atribuido_id = u_op.id
       WHERE o.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }

    const row = result.rows[0];

    const [histResult, smsResult, vitalsResult, examsResult, medsResult] = await Promise.all([
      db.query(
        `SELECT h.*, u.nome AS usuario_nome, u.perfil AS usuario_perfil
         FROM ocorrencia_historico_estados h
         LEFT JOIN users u ON h.atualizado_por_usuario_id = u.id
         WHERE h.ocorrencia_id = $1 ORDER BY h.created_at ASC`,
        [id]
      ),
      db.query(`SELECT * FROM mensagens_sms_ussd WHERE ocorrencia_id = $1 ORDER BY created_at ASC`, [id]),
      user.perfil === 'cidadao'
        ? Promise.resolve({ rows: [] })
        : db.query(`SELECT * FROM sinais_vitais WHERE ocorrencia_id = $1 ORDER BY created_at DESC`, [id]),
      user.perfil === 'cidadao'
        ? Promise.resolve({ rows: [] })
        : db.query(`SELECT * FROM exames_clinicos WHERE ocorrencia_id = $1 ORDER BY created_at DESC`, [id]),
      user.perfil === 'cidadao'
        ? Promise.resolve({ rows: [] })
        : db.query(`SELECT * FROM medicamentos_prescricoes WHERE ocorrencia_id = $1 ORDER BY created_at DESC`, [id]),
    ]);

    const filtered = applyPrivacyFilter(row, user.perfil);

    res.json({
      success: true,
      ocorrencia: {
        ...filtered,
        historico_estados: histResult.rows,
        mensagens_sms: smsResult.rows,
        sinais_vitais: vitalsResult.rows,
        exames_clinicos: examsResult.rows,
        medicamentos_prescricoes: medsResult.rows,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 4. ETAPA 3: VALIDAÇÃO DA TRIAGEM POR 5 CORES + ALERTAS AUTOMÁTICOS
// ============================================================================
const validateTriage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { prioridade, justificativa_prioridade, tipo_urgencia_obstetrica, orientacao_call_center } = req.body;

    if (!prioridade || !justificativa_prioridade) {
      return res.status(400).json({
        success: false,
        message: 'A cor de prioridade (Vermelho, Laranja, Amarelo, Verde ou Azul) e a fundamentação clínica são obrigatórias.',
      });
    }

    const currentResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (currentResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const current = currentResult.rows[0];
    const equipasAlertadas = determineAlertedTeams(prioridade);
    const isCritical = prioridade === 'Nível 1 - Vermelho' || prioridade === 'Nível 2 - Laranja';

    const updateResult = await db.query(
      `UPDATE ocorrencias
       SET prioridade = $1,
           justificativa_prioridade = $2,
           tipo_urgencia_obstetrica = COALESCE($3, tipo_urgencia_obstetrica),
           orientacao_call_center = COALESCE($4, orientacao_call_center),
           equipas_alertadas = $5,
           triagem_validada_por = $6,
           triagem_data = CURRENT_TIMESTAMP,
           etapa_atual = GREATEST(etapa_atual, 3),
           estado_ocorrencia = CASE WHEN estado_ocorrencia IN ('Nova', 'Em Triagem') THEN 'Aguardando Despacho' ELSE estado_ocorrencia END,
           tempo_primeira_resposta = COALESCE(tempo_primeira_resposta, CURRENT_TIMESTAMP),
           operador_atribuido_id = COALESCE(operador_atribuido_id, $6),
           alerta_supervisor_ativo = CASE WHEN $7 THEN true ELSE alerta_supervisor_ativo END,
           motivo_alerta_supervisor = CASE WHEN $7 THEN $8 ELSE motivo_alerta_supervisor END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $9
       RETURNING *`,
      [
        prioridade,
        justificativa_prioridade,
        tipo_urgencia_obstetrica || null,
        orientacao_call_center || null,
        equipasAlertadas,
        req.user.id,
        isCritical,
        isCritical ? `Triagem ${prioridade} validada — alerta automático para ${equipasAlertadas.join(', ')}.` : null,
        id,
      ]
    );

    const updated = updateResult.rows[0];

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 3, $2, $3, $4, $5, $6)`,
      [
        id,
        current.estado_ocorrencia,
        updated.estado_ocorrencia,
        req.user.id,
        `Triagem 5 cores validada: ${prioridade}. ${justificativa_prioridade}`,
        JSON.stringify({ prioridade, justificativa_prioridade, equipas_alertadas: equipasAlertadas }),
      ]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'VALIDAR_TRIAGEM_5_CORES',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      dadosAnteriores: { prioridade: current.prioridade },
      dadosNovos: { prioridade: updated.prioridade, equipas: equipasAlertadas },
      detalhes: `Triagem validada como ${prioridade} para ${updated.protocolo_codigo}`,
    });

    emitToOccurrence(id, 'occurrence:triaged', updated);
    emitToCentral('occurrence:triaged', updated);
    if (isCritical) {
      emitToRole('maternidade', 'clinical:critical_alert', {
        tipo: 'TRIAGEM_CRITICA',
        ocorrenciaId: updated.id,
        protocolo_codigo: updated.protocolo_codigo,
        prioridade,
        equipas_alertadas: equipasAlertadas,
        motivo: `Alerta automático (${prioridade}): ${updated.tipo_urgencia_obstetrica}. Equipas acionadas: ${equipasAlertadas.join(', ')}.`,
      });
    }

    res.json({
      success: true,
      message: 'Triagem por cores validada com sucesso.',
      ocorrencia: updated,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 5. ETAPA 4: DESPACHO DE VIATURA DE RESGATE
// ============================================================================
const dispatchAmbulance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { ambulancia_id } = req.body;

    if (!ambulancia_id) {
      return res.status(400).json({ success: false, message: 'Selecione uma viatura de resgate para despacho.' });
    }

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const ocorrencia = ocResult.rows[0];

    const ambResult = await db.query('SELECT * FROM ambulancias WHERE id = $1', [ambulancia_id]);
    if (ambResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Viatura não encontrada.' });
    }
    const ambulancia = ambResult.rows[0];

    const updatedOc = await db.query(
      `UPDATE ocorrencias
       SET ambulancia_id = $1,
           etapa_atual = 4,
           estado_ocorrencia = 'Ambulância a Caminho',
           tempo_atribuicao_equipa = CURRENT_TIMESTAMP,
           operador_atribuido_id = COALESCE(operador_atribuido_id, $2),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [ambulancia_id, req.user.id, id]
    );

    await db.query(
      `UPDATE ambulancias
       SET estado_operacional = 'A caminho da ocorrência',
           ultima_comunicacao = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [ambulancia_id]
    );

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 4, $2, 'Ambulância a Caminho', $3, $4, $5)`,
      [
        id,
        ocorrencia.estado_ocorrencia,
        req.user.id,
        `Viatura ${ambulancia.codigo_identificacao} (${ambulancia.instituicao}) despachada para ${ocorrencia.bairro}.`,
        JSON.stringify({ ambulancia: ambulancia.codigo_identificacao, equipa: ambulancia.equipa_responsavel }),
      ]
    );

    const sms = `CLÍNICA SAGRADA ESPERANÇA: A viatura ${ambulancia.codigo_identificacao} está a caminho de ${ocorrencia.bairro}. Contacto da equipa: ${ambulancia.contato_radio_telefone}.`;
    await db.query(
      `INSERT INTO mensagens_sms_ussd (ocorrencia_id, telefone_destino, tipo, conteudo)
       VALUES ($1, $2, 'SMS_ENVIADO', $3)`,
      [id, ocorrencia.solicitante_telefone, sms]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'DESPACHO_AMBULANCIA',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Viatura ${ambulancia.codigo_identificacao} despachada para ${ocorrencia.protocolo_codigo}`,
    });

    emitToOccurrence(id, 'occurrence:ambulance_assigned', { ocorrencia: updatedOc.rows[0], ambulancia });
    emitToCentral('occurrence:ambulance_assigned', { ocorrencia: updatedOc.rows[0], ambulancia });

    res.json({
      success: true,
      message: `Viatura ${ambulancia.codigo_identificacao} despachada com sucesso.`,
      ocorrencia: updatedOc.rows[0],
      ambulancia,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 6. ETAPA 5: ENCAMINHAMENTO E AVISO PRÉVIO À CLÍNICA / MATERNIDADE
// ============================================================================
const referToMaternity = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { maternidade_id, observacoes_encaminhamento } = req.body;

    if (!maternidade_id) {
      return res.status(400).json({ success: false, message: 'Selecione a unidade hospitalar de destino.' });
    }

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const ocorrencia = ocResult.rows[0];

    const matResult = await db.query('SELECT * FROM maternidades WHERE id = $1', [maternidade_id]);
    if (matResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Unidade hospitalar não encontrada.' });
    }
    const maternidade = matResult.rows[0];

    const updatedResult = await db.query(
      `UPDATE ocorrencias
       SET maternidade_destino_id = $1,
           maternidade_comunicada = true,
           maternidade_comunicada_em = CURRENT_TIMESTAMP,
           etapa_atual = GREATEST(etapa_atual, 5),
           observacoes_gerais = COALESCE(observacoes_gerais || E'\n', '') || $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [
        maternidade_id,
        `[Aviso Prévio Call Center]: ${maternidade.nome} alertada antes da chegada. ${observacoes_encaminhamento || ''}`,
        id,
      ]
    );

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 5, $2, $3, $4, $5, $6)`,
      [
        id,
        ocorrencia.estado_ocorrencia,
        ocorrencia.estado_ocorrencia,
        req.user.id,
        `Aviso prévio enviado à equipa clínica da ${maternidade.nome} (${maternidade.sigla}).`,
        JSON.stringify({ maternidade: maternidade.nome, camas_livres: maternidade.camas_obstetricas_livres }),
      ]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'AVISO_PREVIO_MATERNIDADE',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Aviso prévio enviado para ${maternidade.nome} (${ocorrencia.protocolo_codigo})`,
    });

    emitToOccurrence(id, 'occurrence:maternity_notified', { ocorrencia: updatedResult.rows[0], maternidade });
    emitToRole('maternidade', 'occurrence:maternity_notified', { ocorrencia: updatedResult.rows[0], maternidade });

    res.json({
      success: true,
      message: `Aviso prévio enviado à ${maternidade.nome}.`,
      ocorrencia: updatedResult.rows[0],
      maternidade,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 7. ATUALIZAÇÃO DE ESTADO OPERACIONAL DO RESGATE
// ============================================================================
const updateOperationalStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { novo_estado, observacao } = req.body;

    const validStates = ['Equipa no Local', 'Em Transporte para Maternidade', 'Chegada à Maternidade'];
    if (!validStates.includes(novo_estado)) {
      return res.status(400).json({
        success: false,
        message: `Estado inválido. Valores aceites: ${validStates.join(', ')}`,
      });
    }

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const oc = ocResult.rows[0];

    let etapa = oc.etapa_atual;
    let ambState = null;
    let updateFields = '';
    if (novo_estado === 'Equipa no Local') {
      etapa = 4;
      ambState = 'No local';
      updateFields = ', tempo_chegada_local = COALESCE(tempo_chegada_local, CURRENT_TIMESTAMP)';
    } else if (novo_estado === 'Em Transporte para Maternidade') {
      etapa = 5;
      ambState = 'Em transporte';
    } else if (novo_estado === 'Chegada à Maternidade') {
      etapa = 5;
      ambState = 'No local';
    }

    const updated = await db.query(
      `UPDATE ocorrencias
       SET estado_ocorrencia = $1,
           etapa_atual = ${etapa}
           ${updateFields},
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [novo_estado, id]
    );

    if (oc.ambulancia_id && ambState) {
      await db.query(
        'UPDATE ambulancias SET estado_operacional = $1, ultima_comunicacao = CURRENT_TIMESTAMP WHERE id = $2',
        [ambState, oc.ambulancia_id]
      );
    }

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        etapa,
        oc.estado_ocorrencia,
        novo_estado,
        req.user.id,
        observacao || `Estado operacional alterado para: ${novo_estado}`,
        JSON.stringify({ estado_operacional_ambulancia: ambState }),
      ]
    );

    emitToOccurrence(id, 'occurrence:updated', updated.rows[0]);
    emitToCentral('occurrence:updated', updated.rows[0]);
    emitToRole('maternidade', 'occurrence:updated', updated.rows[0]);

    res.json({
      success: true,
      message: `Estado atualizado para '${novo_estado}'.`,
      ocorrencia: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 8. ETAPA 6: CONFIRMAÇÃO DE RECEPÇÃO E ADMISSÃO HOSPITALAR (Com Leito Opcional)
// ============================================================================
const confirmReception = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { responsavel_recepcao, observacoes_admissao, leito_id } = req.body;

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const oc = ocResult.rows[0];
    const nomeResponsavel = responsavel_recepcao || (req.user ? req.user.nome : 'Equipa Obstétrica de Admissão');
    const novoEstado = leito_id ? 'Em Atendimento / Internada' : 'Recepção Confirmada';

    const updateResult = await db.query(
      `UPDATE ocorrencias
       SET maternidade_confirmou_recepcao = true,
           maternidade_confirmacao_em = CURRENT_TIMESTAMP,
           maternidade_responsavel_recepcao = $1,
           leito_alocado_id = COALESCE($2, leito_alocado_id),
           etapa_atual = 6,
           estado_ocorrencia = $3,
           tempo_chegada_local = COALESCE(tempo_chegada_local, CURRENT_TIMESTAMP),
           tempo_conclusao = CASE WHEN $2 IS NULL THEN CURRENT_TIMESTAMP ELSE tempo_conclusao END,
           observacoes_gerais = COALESCE(observacoes_gerais || E'\n', '') || COALESCE($4, ''),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING *`,
      [nomeResponsavel, leito_id || null, novoEstado, observacoes_admissao ? `[Admissão]: ${observacoes_admissao}` : null, id]
    );

    if (leito_id) {
      await db.query(
        `UPDATE leitos SET estado = 'Ocupado', ocorrencia_atual_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
        [id, leito_id]
      );
      await syncMaternityFreeBedsCount(oc.maternidade_destino_id || 1);
    }

    if (oc.ambulancia_id) {
      await db.query(
        "UPDATE ambulancias SET estado_operacional = 'Livre', ultima_comunicacao = CURRENT_TIMESTAMP WHERE id = $1",
        [oc.ambulancia_id]
      );
    }

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 6, $2, $3, $4, $5, $6)`,
      [
        id,
        oc.estado_ocorrencia,
        novoEstado,
        req.user.id,
        `Admissão hospitalar confirmada na Clínica por: ${nomeResponsavel}.${leito_id ? ` Leito #${leito_id} alocado.` : ''}`,
        JSON.stringify({ responsavel: nomeResponsavel, leito_id, observacoes_admissao }),
      ]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'CONFIRMAR_ADMISSAO_HOSPITALAR',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Admissão confirmada para ${oc.protocolo_codigo} (${novoEstado}).`,
    });

    emitToOccurrence(id, 'occurrence:reception_confirmed', updateResult.rows[0]);
    emitToCentral('occurrence:reception_confirmed', updateResult.rows[0]);
    emitToAll('maternity:capacity_updated', { maternidade_id: oc.maternidade_destino_id || 1 });

    res.json({
      success: true,
      message: 'Recepção e admissão hospitalar confirmadas com sucesso.',
      ocorrencia: updateResult.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 9. GESTÃO DE LEITOS: ALOCAR / TRANSFERIR LEITO DA PACIENTE
// ============================================================================
const assignBed = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { leito_id } = req.body;

    if (!leito_id) {
      return res.status(400).json({ success: false, message: 'Selecione um leito disponível.' });
    }

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const oc = ocResult.rows[0];

    const bedResult = await db.query('SELECT * FROM leitos WHERE id = $1', [leito_id]);
    if (bedResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Leito não encontrado.' });
    }
    const bed = bedResult.rows[0];

    if (bed.estado !== 'Livre' && bed.ocorrencia_atual_id !== parseInt(id, 10)) {
      return res.status(400).json({ success: false, message: `O leito ${bed.codigo_leito} não está disponível (${bed.estado}).` });
    }

    // Se a paciente já ocupava outro leito, liberta o anterior
    if (oc.leito_alocado_id && oc.leito_alocado_id !== parseInt(leito_id, 10)) {
      await db.query(
        `UPDATE leitos SET estado = 'Livre', ocorrencia_atual_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [oc.leito_alocado_id]
      );
    }

    await db.query(
      `UPDATE leitos SET estado = 'Ocupado', ocorrencia_atual_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [id, leito_id]
    );

    const updatedOc = await db.query(
      `UPDATE ocorrencias
       SET leito_alocado_id = $1,
           etapa_atual = 6,
           estado_ocorrencia = 'Em Atendimento / Internada',
           maternidade_confirmou_recepcao = true,
           maternidade_confirmacao_em = COALESCE(maternidade_confirmacao_em, CURRENT_TIMESTAMP),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [leito_id, id]
    );

    await syncMaternityFreeBedsCount(bed.maternidade_id);

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 6, $2, 'Em Atendimento / Internada', $3, $4, $5)`,
      [id, oc.estado_ocorrencia, req.user.id, `Leito ${bed.codigo_leito} (${bed.ala_setor}) alocado à paciente.`, JSON.stringify({ leito: bed.codigo_leito })]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'ALOCAR_LEITO',
      entidade: 'leitos',
      entidadeId: leito_id,
      ipOrigem: req.ip,
      detalhes: `Leito ${bed.codigo_leito} alocado à ocorrência ${oc.protocolo_codigo}`,
    });

    emitToOccurrence(id, 'occurrence:updated', updatedOc.rows[0]);
    emitToAll('maternity:capacity_updated', { maternidade_id: bed.maternidade_id });

    res.json({
      success: true,
      message: `Leito ${bed.codigo_leito} alocado com sucesso.`,
      ocorrencia: updatedOc.rows[0],
      leito: bed,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 10. MÓDULO CLÍNICO: SINAIS VITAIS (Com Detecção Automática de Alerta Crítico)
// ============================================================================
const addVitalSigns = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      pressao_sistolica,
      pressao_diastolica,
      frequencia_cardiaca,
      temperatura,
      frequencia_respiratoria,
      saturacao_spo2,
      batimentos_fetais_bcf,
      glicemia,
      nivel_dor,
      observacoes,
    } = req.body;

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const oc = ocResult.rows[0];

    const alertCheck = evaluateVitalSignsAlert({
      pressao_sistolica,
      pressao_diastolica,
      frequencia_cardiaca,
      temperatura,
      saturacao_spo2,
      batimentos_fetais_bcf,
    });

    const insertRes = await db.query(
      `INSERT INTO sinais_vitais (
        ocorrencia_id, gravida_id, pressao_sistolica, pressao_diastolica, frequencia_cardiaca,
        temperatura, frequencia_respiratoria, saturacao_spo2, batimentos_fetais_bcf,
        glicemia, nivel_dor, alerta_critico, motivo_alerta, observacoes,
        registado_por_id, registado_por_nome
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        id,
        oc.gravida_id,
        pressao_sistolica || null,
        pressao_diastolica || null,
        frequencia_cardiaca || null,
        temperatura || null,
        frequencia_respiratoria || null,
        saturacao_spo2 || null,
        batimentos_fetais_bcf || null,
        glicemia || null,
        nivel_dor !== undefined && nivel_dor !== '' ? nivel_dor : null,
        alertCheck.alertaCritico,
        alertCheck.motivoAlerta,
        observacoes || null,
        req.user.id,
        req.user.nome,
      ]
    );

    const vital = insertRes.rows[0];

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'REGISTAR_SINAIS_VITAIS',
      entidade: 'sinais_vitais',
      entidadeId: vital.id,
      ipOrigem: req.ip,
      detalhes: `Sinais vitais registados para ${oc.protocolo_codigo}. Alerta crítico: ${alertCheck.alertaCritico ? alertCheck.motivoAlerta : 'Não'}`,
    });

    if (alertCheck.alertaCritico) {
      await db.query(
        `UPDATE ocorrencias SET alerta_supervisor_ativo = true, motivo_alerta_supervisor = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
        [`Sinais Vitais Críticos: ${alertCheck.motivoAlerta}`, id]
      );
      const alertPayload = {
        tipo: 'SINAIS_VITAIS_CRITICOS',
        ocorrenciaId: oc.id,
        protocolo_codigo: oc.protocolo_codigo,
        motivo: `ALERTA CLÍNICO (${oc.protocolo_codigo}): ${alertCheck.motivoAlerta}`,
      };
      emitToRole('maternidade', 'clinical:critical_alert', alertPayload);
      emitToRole('supervisor', 'supervisor:alert', alertPayload);
    }

    emitToOccurrence(id, 'clinical:vitals_recorded', vital);

    res.status(201).json({
      success: true,
      message: alertCheck.alertaCritico
        ? `Sinais vitais registados com ALERTA CRÍTICO: ${alertCheck.motivoAlerta}`
        : 'Sinais vitais registados com sucesso.',
      sinal_vital: vital,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 11. MÓDULO CLÍNICO: EXAMES LABORATORIAIS E ECOGRAFIA
// ============================================================================
const requestExam = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { tipo_exame, setor_responsavel = 'Laboratório', prioridade_exame = 'Urgente', observacoes } = req.body;

    if (!tipo_exame) {
      return res.status(400).json({ success: false, message: 'Informe o tipo de exame a solicitar.' });
    }

    const insertRes = await db.query(
      `INSERT INTO exames_clinicos (ocorrencia_id, tipo_exame, setor_responsavel, prioridade_exame, observacoes, solicitado_por_id, solicitado_por_nome)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [id, tipo_exame, setor_responsavel, prioridade_exame, observacoes || null, req.user.id, req.user.nome]
    );

    emitToOccurrence(id, 'clinical:exam_updated', insertRes.rows[0]);

    res.status(201).json({
      success: true,
      message: `Exame '${tipo_exame}' solicitado ao setor ${setor_responsavel}.`,
      exame: insertRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

const updateExam = async (req, res, next) => {
  try {
    const { id, examId } = req.params;
    const { estado, resultado, observacoes } = req.body;

    const updateRes = await db.query(
      `UPDATE exames_clinicos
       SET estado = COALESCE($1, estado),
           resultado = COALESCE($2, resultado),
           observacoes = COALESCE($3, observacoes),
           concluido_por_id = CASE WHEN $1 = 'Concluído' THEN $4 ELSE concluido_por_id END,
           concluido_em = CASE WHEN $1 = 'Concluído' THEN CURRENT_TIMESTAMP ELSE concluido_em END
       WHERE id = $5 AND ocorrencia_id = $6
       RETURNING *`,
      [estado || null, resultado || null, observacoes || null, req.user.id, examId, id]
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Exame não encontrado.' });
    }

    emitToOccurrence(id, 'clinical:exam_updated', updateRes.rows[0]);

    res.json({
      success: true,
      message: 'Exame atualizado com sucesso.',
      exame: updateRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 12. MÓDULO CLÍNICO: MEDICAMENTOS & FARMÁCIA HOSPITALAR
// ============================================================================
const prescribeMedication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { nome_medicamento, dosagem, via_administracao = 'Endovenosa (EV)', frequencia = 'Dose única / Imediata', observacoes } = req.body;

    if (!nome_medicamento || !dosagem) {
      return res.status(400).json({ success: false, message: 'Informe o nome do medicamento e a dosagem.' });
    }

    const insertRes = await db.query(
      `INSERT INTO medicamentos_prescricoes (ocorrencia_id, nome_medicamento, dosagem, via_administracao, frequencia, observacoes, prescrito_por_id, prescrito_por_nome)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [id, nome_medicamento, dosagem, via_administracao, frequencia, observacoes || null, req.user.id, req.user.nome]
    );

    emitToOccurrence(id, 'clinical:medication_updated', insertRes.rows[0]);

    res.status(201).json({
      success: true,
      message: `Medicamento '${nome_medicamento}' prescrito com sucesso.`,
      medicamento: insertRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

const updateMedicationStatus = async (req, res, next) => {
  try {
    const { id, medId } = req.params;
    const { estado } = req.body;

    const validStates = ['Prescrito', 'Dispensado (Farmácia)', 'Administrado', 'Suspenso'];
    if (!validStates.includes(estado)) {
      return res.status(400).json({ success: false, message: 'Estado de medicação inválido.' });
    }

    const updateRes = await db.query(
      `UPDATE medicamentos_prescricoes
       SET estado = $1,
           administrado_por_id = CASE WHEN $1 = 'Administrado' THEN $2 ELSE administrado_por_id END,
           administrado_por_nome = CASE WHEN $1 = 'Administrado' THEN $3 ELSE administrado_por_nome END,
           administrado_em = CASE WHEN $1 = 'Administrado' THEN CURRENT_TIMESTAMP ELSE administrado_em END
       WHERE id = $4 AND ocorrencia_id = $5
       RETURNING *`,
      [estado, req.user.id, req.user.nome, medId, id]
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Prescrição não encontrada.' });
    }

    emitToOccurrence(id, 'clinical:medication_updated', updateRes.rows[0]);

    res.json({
      success: true,
      message: `Medicação marcada como '${estado}'.`,
      medicamento: updateRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 13. ALTA CLÍNICA DA GESTANTE (Liberta Leito e Conclui Percurso Admissão->Alta)
// ============================================================================
const dischargePatient = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { desfecho_clinico = 'Alta Melhorada', resumo_alta } = req.body;

    if (!resumo_alta) {
      return res.status(400).json({ success: false, message: 'O resumo clínico de alta é obrigatório.' });
    }

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const oc = ocResult.rows[0];

    const updatedOc = await db.query(
      `UPDATE ocorrencias
       SET estado_ocorrencia = 'Alta Clínica',
           etapa_atual = 6,
           desfecho_clinico = $1,
           resumo_alta = $2,
           tempo_alta = CURRENT_TIMESTAMP,
           tempo_conclusao = COALESCE(tempo_conclusao, CURRENT_TIMESTAMP),
           alerta_supervisor_ativo = false,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [desfecho_clinico, resumo_alta, id]
    );

    if (oc.leito_alocado_id) {
      await db.query(
        `UPDATE leitos SET estado = 'Livre', ocorrencia_atual_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [oc.leito_alocado_id]
      );
      await syncMaternityFreeBedsCount(oc.maternidade_destino_id || 1);
    }

    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 6, $2, 'Alta Clínica', $3, $4, $5)`,
      [id, oc.estado_ocorrencia, req.user.id, `Alta Clínica registada (${desfecho_clinico}). ${resumo_alta}`, JSON.stringify({ desfecho_clinico })]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'ALTA_CLINICA',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Alta Clínica registada para ${oc.protocolo_codigo}: ${desfecho_clinico}. Leito libertado.`,
    });

    emitToOccurrence(id, 'occurrence:updated', updatedOc.rows[0]);
    emitToCentral('occurrence:updated', updatedOc.rows[0]);
    emitToAll('maternity:capacity_updated', { maternidade_id: oc.maternidade_destino_id || 1 });

    res.json({
      success: true,
      message: 'Alta clínica registada com sucesso e leito libertado.',
      ocorrencia: updatedOc.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 14. CONTINGÊNCIA: SINALIZAR SUSPEITA E REVISÃO DO SUPERVISOR
// ============================================================================
const flagSuspicious = async (req, res, next) => {
  try {
    const { id } = req.params;
    const motivo_suspeita = req.body.motivo_suspeita || req.body.motivo;

    if (!motivo_suspeita) {
      return res.status(400).json({ success: false, message: 'Indique o motivo da suspeita.' });
    }

    const result = await db.query(
      `UPDATE ocorrencias
       SET is_suspeita_trote = true,
           motivo_suspeita = $1,
           estado_ocorrencia = 'Sob Revisão de Suspeita',
           alerta_supervisor_ativo = true,
           motivo_alerta_supervisor = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [motivo_suspeita, `Pedido sob análise humana: ${motivo_suspeita}`, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'SINALIZAR_SUSPEITA',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Ocorrência encaminhada para revisão: ${motivo_suspeita}`,
    });

    emitToRole('supervisor', 'supervisor:alert', { tipo: 'PEDIDO_SUSPEITO', ocorrenciaId: id, motivo: motivo_suspeita });

    res.json({
      success: true,
      message: 'Ocorrência encaminhada para revisão humana do supervisor.',
      ocorrencia: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

const reviewSuspicious = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { parecer_supervisor, acao } = req.body;

    if (!parecer_supervisor || !acao) {
      return res.status(400).json({ success: false, message: 'Informe o parecer técnico e a decisão.' });
    }

    const novoEstado = acao === 'MANTER_VALIDA' ? 'Aguardando Despacho' : 'Cancelada';
    const result = await db.query(
      `UPDATE ocorrencias
       SET revisao_supervisor_feita = true,
           parecer_supervisor = $1,
           estado_ocorrencia = $2,
           alerta_supervisor_ativo = false,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [parecer_supervisor, novoEstado, id]
    );

    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'REVISAO_SUPERVISOR_PEDIDO',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Revisão concluída (${acao}): ${parecer_supervisor}`,
    });

    emitToCentral('occurrence:updated', result.rows[0]);

    res.json({
      success: true,
      message: `Revisão concluída com decisão: ${acao}.`,
      ocorrencia: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createOccurrence,
  getOccurrences,
  getOccurrenceById,
  validateTriage,
  dispatchAmbulance,
  referToMaternity,
  updateOperationalStatus,
  confirmReception,
  assignBed,
  addVitalSigns,
  requestExam,
  updateExam,
  prescribeMedication,
  updateMedicationStatus,
  dischargePatient,
  flagSuspicious,
  reviewSuspicious,
};
