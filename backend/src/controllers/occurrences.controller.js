/**
 * ============================================================================
 * CONTROLADOR PRINCIPAL DE OCORRÊNCIAS (occurrences.controller.js)
 * ============================================================================
 * Este é o coração do backend! Ele implementa TODO o ciclo de 6 etapas de uma
 * emergência obstétrica no MATERNITY SOS:
 * - Etapa 1 e 2: createOccurrence (recebe pedido de ajuda, verifica via, gera protocolo)
 * - Etapa 3: validateTriage (operador confirma prioridade L1/L2/L3)
 * - Etapa 4: dispatchAmbulance (despacha viatura INEMA/Bombeiros e envia SMS)
 * - Etapa 5: referToMaternity & updateOperationalStatus (encaminhamento e transporte)
 * - Etapa 6: confirmReception (maternidade confirma admissão e liberta viatura)
 * - Contingência: flagSuspicious & reviewSuspicious (revisão humana de trotes)
 * - Leitura segura: getOccurrences & getOccurrenceById (com RBAC e filtro de privacidade)
 * ============================================================================
 */

// Ligação ao PostgreSQL
const db = require('../db');
// Serviços com regras clínicas, verificação de zonas, privacidade e gerador de protocolo
const {
  evaluateObstetricPriority,
  checkZoneAccessibility,
  applyPrivacyFilter,
  generateProtocolCode,
} = require('../services/occurrenceService');
// Serviço de auditoria
const { logAudit } = require('../services/auditService');
// Emissores WebSocket (Socket.IO) para atualizar em tempo real todos os painéis envolvidos
const {
  emitToAll,
  emitToCentral,
  emitToOccurrence,
  emitToRole,
  emitToUser,
} = require('../realtime/socketHandler');

// ============================================================================
// 1. CRIAR OCORRÊNCIA (Etapas 1 e 2 — Suporta App Grávida, Cidadão, Não Cadastrada, USSD, etc.)
// ============================================================================
const createOccurrence = async (req, res, next) => {
  try {
    // Extrai os dados enviados no corpo JSON (definindo valores padrão caso não venham)
    const {
      canal_entrada = 'App Grávida',
      numero_processo,
      gravida_id: directGravidaId,
      solicitante_nome,
      solicitante_telefone,
      tipo_solicitante = 'propria_gravida',
      relacao_gravida = 'Própria',
      gravida_cadastrada = true,
      descricao_sintomas,
      sinais_alerta = [],
      municipio = 'Luanda',
      bairro,
      rua,
      ponto_referencia,
      latitude,
      longitude,
      origem_coordenadas = 'GPS Automático',
    } = req.body;

    // Garante que os 5 dados essenciais de localização, contacto e sintomas estão presentes
    if (!solicitante_nome || !solicitante_telefone || !descricao_sintomas || !bairro || !ponto_referencia) {
      return res.status(400).json({
        success: false,
        message: 'Preencha todos os campos obrigatórios (nome, telefone, sintomas, bairro e ponto de referência).',
      });
    }

    // Tenta identificar a ficha clínica da gestante pelo Nº de processo ou pelo utilizador logado
    let resolvedGravidaId = directGravidaId || null;
    let resolvedGravida = null;

    if (numero_processo) {
      // Se foi informado o número de processo pré-natal, procura na tabela gravidas
      const gResult = await db.query('SELECT * FROM gravidas WHERE numero_processo = $1', [numero_processo.trim()]);
      if (gResult.rows.length > 0) {
        resolvedGravida = gResult.rows[0];
        resolvedGravidaId = resolvedGravida.id;
      }
    } else if (req.user && req.user.perfil === 'gravida') {
      // Se quem pediu é a própria grávida autenticada, liga automaticamente à sua ficha clínica
      const gResult = await db.query('SELECT * FROM gravidas WHERE user_id = $1', [req.user.id]);
      if (gResult.rows.length > 0) {
        resolvedGravida = gResult.rows[0];
        resolvedGravidaId = resolvedGravida.id;
      }
    }

    // Gera o código único sequencial (ex: MS-2026-0008)
    const protocolo_codigo = await generateProtocolCode();

    // Executa o protocolo automático de triagem para sugerir Nível 1, 2 ou 3
    const triagemPreliminar = evaluateObstetricPriority(sinais_alerta, descricao_sintomas);

    // Verifica na base de dados se o bairro tem ruas alagadas, degradadas ou acesso impossível
    const zonaInfo = await checkZoneAccessibility(bairro, municipio);

    // Se a via for impossível para ambulância convencional, aciona automaticamente alerta ao Supervisor!
    const isAcessoImpossivel = zonaInfo.classificacao_acesso === 'Acesso impossível para ambulância convencional';
    const alertaSupervisor = isAcessoImpossivel;
    const motivoAlerta = isAcessoImpossivel
      ? `Acesso viário classificado como impossível para viatura convencional no bairro ${bairro}. Definido ponto de encontro alternativo: ${zonaInfo.ponto_encontro_alternativo || 'A designar'}.`
      : null;

    // Formata o texto do ponto de encontro alternativo (ex: Largo da 5ª Avenida + coordenadas)
    const pontoEncontro = zonaInfo.ponto_encontro_alternativo
      ? `${zonaInfo.ponto_encontro_alternativo} (Lat: ${zonaInfo.latitude_ponto_encontro || ''}, Lon: ${zonaInfo.longitude_ponto_encontro || ''})`
      : null;

    // Prioridade de coordenadas: 1º GPS enviado, 2º residência da grávida, 3º centro da zona, 4º centro de Luanda
    const finalLat = latitude || (resolvedGravida ? resolvedGravida.latitude_residencia : null) || zonaInfo.latitude || -8.8383;
    const finalLon = longitude || (resolvedGravida ? resolvedGravida.longitude_residencia : null) || zonaInfo.longitude || 13.2344;

    // Instrução SQL INSERT para gravar a ocorrência já na Etapa 2 ('Nova')
    const query = `
      INSERT INTO ocorrencias (
        protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone,
        tipo_solicitante, relacao_gravida, gravida_cadastrada, descricao_sintomas, sinais_alerta,
        prioridade, justificativa_prioridade, municipio, bairro, rua, ponto_referencia,
        latitude, longitude, origem_coordenadas, zona_vulneravel_id, classificacao_acesso_local,
        ponto_encontro_coordenadas, etapa_atual, estado_ocorrencia, alerta_supervisor_ativo,
        motivo_alerta_supervisor, tempo_inicio
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, CURRENT_TIMESTAMP
      ) RETURNING *;
    `;

    // Array de valores correspondentes aos placeholders $1..$26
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
      triagemPreliminar.prioridadeSugerida,
      `Sugestão preliminar do protocolo de triagem: ${triagemPreliminar.justificativa} (Aguardando validação do operador)`,
      municipio,
      bairro,
      rua || 'Não especificada',
      ponto_referencia,
      finalLat,
      finalLon,
      origem_coordenadas,
      zonaInfo.id || null,
      zonaInfo.classificacao_acesso,
      pontoEncontro,
      2, // Etapa 2: Registo da Ocorrência
      'Nova',
      alertaSupervisor,
      motivoAlerta,
    ];

    const result = await db.query(query, values);
    const novaOcorrencia = result.rows[0];

    // Regista o evento inicial na linha temporal (histórico de estados) da ocorrência
    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        novaOcorrencia.id,
        2,
        null,
        'Nova',
        req.user ? req.user.id : null,
        `Ocorrência registada via canal '${canal_entrada}'.`,
        JSON.stringify({ canal_entrada, prioridade_sugerida: triagemPreliminar.prioridadeSugerida, classificacao_acesso: zonaInfo.classificacao_acesso }),
      ]
    );

    // Regista o envio automático de SMS informativo para o telefone do solicitante
    const smsContent = `MATERNITY SOS: O seu pedido de emergência ${protocolo_codigo} foi registado. A Central 114 de Luanda está a avaliar a sua prioridade. Mantenha a linha livre.`;
    await db.query(
      `INSERT INTO mensagens_sms_ussd (ocorrencia_id, telefone_destino, tipo, conteudo)
       VALUES ($1, $2, 'SMS_ENVIADO', $3)`,
      [novaOcorrencia.id, solicitante_telefone, smsContent]
    );

    // Grava no log de auditoria do sistema
    await logAudit({
      usuarioId: req.user ? req.user.id : null,
      usuarioNome: req.user ? req.user.nome : solicitante_nome,
      perfil: req.user ? req.user.perfil : 'solicitante',
      acao: 'CRIAR_OCORRENCIA',
      entidade: 'ocorrencias',
      entidadeId: novaOcorrencia.id,
      ipOrigem: req.ip,
      detalhes: `Nova emergência gerada: ${protocolo_codigo} em ${bairro}, Luanda. Prioridade preliminar: ${triagemPreliminar.prioridadeSugerida}`,
    });

    // Notifica imediatamente a Central 114 via WebSockets para a ocorrência aparecer no topo da fila
    emitToCentral('occurrence:created', novaOcorrencia);
    // Se for zona de acesso impossível, dispara alerta especial em tempo real para o perfil 'supervisor'
    if (alertaSupervisor) {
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
      message: 'Emergência registada com sucesso.',
      ocorrencia: novaOcorrencia,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 2. LISTAR OCORRÊNCIAS (Com controlo de acesso por perfil e privacidade clínica)
// ============================================================================
const getOccurrences = async (req, res, next) => {
  try {
    const user = req.user;
    // Consulta base juntando dados da grávida, ambulância, maternidade e operador responsável
    let query = `
      SELECT o.*,
             g.nome_completo AS gravida_nome,
             g.numero_processo AS gravida_processo,
             g.idade AS gravida_idade,
             g.semanas_gestacao AS gravida_semanas,
             g.condicoes_clinicas,
             g.observacoes_prenatal,
             g.grupo_sanguineo,
             a.codigo_identificacao AS ambulancia_codigo,
             a.instituicao AS ambulancia_instituicao,
             a.estado_operacional AS ambulancia_estado,
             m.nome AS maternidade_nome,
             m.sigla AS maternidade_sigla,
             u_op.nome AS operador_nome
      FROM ocorrencias o
      LEFT JOIN gravidas g ON o.gravida_id = g.id
      LEFT JOIN ambulancias a ON o.ambulancia_id = a.id
      LEFT JOIN maternidades m ON o.maternidade_destino_id = m.id
      LEFT JOIN users u_op ON o.operador_atribuido_id = u_op.id
    `;
    const params = [];

    // Regras de filtragem por perfil (cada utilizador só vê o que lhe diz respeito)
    if (user.perfil === 'gravida') {
      // A grávida vê ocorrências ligadas à sua ficha ou feitas pelo seu telefone
      query += ` WHERE (o.gravida_id IN (SELECT id FROM gravidas WHERE user_id = $1) OR o.solicitante_telefone = $2)`;
      params.push(user.id, user.telefone);
    } else if (user.perfil === 'cidadao') {
      // O cidadão só vê ocorrências solicitadas pelo seu próprio telefone
      query += ` WHERE o.solicitante_telefone = $1`;
      params.push(user.telefone);
    } else if (user.perfil === 'equipa_emergencia') {
      // A equipa de resgate vê apenas ocorrências atribuídas à sua ambulância
      query += ` WHERE o.ambulancia_id IN (SELECT id FROM ambulancias WHERE user_id = $1)`;
      params.push(user.id);
    } else if (user.perfil === 'maternidade') {
      // A maternidade vê apenas ocorrências encaminhadas para a sua unidade hospitalar
      query += ` WHERE o.maternidade_destino_id IN (SELECT id FROM maternidades WHERE user_id = $1)`;
      params.push(user.id);
    }
    // Os perfis 'operador', 'supervisor' e 'administrador' não entram nos IFs acima e veem TODAS as ocorrências

    // Ordenação clínica: primeiro Nível 1 (Vermelho), depois Nível 2 (Amarelo), Nível 3 (Verde) e por fim mais recentes primeiro
    query += ` ORDER BY
      CASE
        WHEN o.prioridade = 'Nível 1 - Vermelho' THEN 1
        WHEN o.prioridade = 'Nível 2 - Amarelo' THEN 2
        WHEN o.prioridade = 'Nível 3 - Verde' THEN 3
        ELSE 4
      END,
      o.tempo_inicio DESC`;

    const result = await db.query(query, params);

    // Aplica o filtro de privacidade: se for perfil 'cidadao', apaga condições clínicas e observações pré-natais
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
// 3. OBTER DETALHES DE UMA OCORRÊNCIA POR ID (inclui histórico de etapas e SMS)
// ============================================================================
const getOccurrenceById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = req.user;

    // Busca todos os detalhes da ocorrência + entidade grávida + viatura + maternidade
    const result = await db.query(
      `SELECT o.*,
              g.nome_completo AS gravida_nome,
              g.numero_processo AS gravida_processo,
              g.idade AS gravida_idade,
              g.semanas_gestacao AS gravida_semanas,
              g.condicoes_clinicas,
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
              u_op.nome AS operador_nome
       FROM ocorrencias o
       LEFT JOIN gravidas g ON o.gravida_id = g.id
       LEFT JOIN ambulancias a ON o.ambulancia_id = a.id
       LEFT JOIN maternidades m ON o.maternidade_destino_id = m.id
       LEFT JOIN users u_op ON o.operador_atribuido_id = u_op.id
       WHERE o.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }

    const row = result.rows[0];

    // Busca a linha temporal completa de transições de estado (Etapas 1 a 6)
    const histResult = await db.query(
      `SELECT h.*, u.nome AS usuario_nome, u.perfil AS usuario_perfil
       FROM ocorrencia_historico_estados h
       LEFT JOIN users u ON h.atualizado_por_usuario_id = u.id
       WHERE h.ocorrencia_id = $1
       ORDER BY h.created_at ASC`,
      [id]
    );

    // Busca todas as mensagens SMS/USSD enviadas relacionadas com esta ocorrência
    const smsResult = await db.query(
      `SELECT * FROM mensagens_sms_ussd WHERE ocorrencia_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    // Oculta dados clínicos sensíveis caso o utilizador seja um cidadão comum
    const filtered = applyPrivacyFilter(row, user.perfil);

    res.json({
      success: true,
      ocorrencia: {
        ...filtered,
        historico_estados: histResult.rows,
        mensagens_sms: smsResult.rows,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 4. ETAPA 3: VALIDAÇÃO DA TRIAGEM E PRIORIDADE PELO OPERADOR
// ============================================================================
const validateTriage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { prioridade, justificativa_prioridade } = req.body;

    // Obriga a informar tanto o nível (Vermelho/Amarelo/Verde) como a justificação clínica
    if (!prioridade || !justificativa_prioridade) {
      return res.status(400).json({
        success: false,
        message: 'A prioridade (Nível 1, 2 ou 3) e a fundamentação clínica da triagem são obrigatórias.',
      });
    }

    const currentResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (currentResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const current = currentResult.rows[0];

    // Avança a ocorrência para a Etapa 3 ('Aguardando Despacho') e regista o tempo da primeira resposta
    const updateResult = await db.query(
      `UPDATE ocorrencias
       SET prioridade = $1,
           justificativa_prioridade = $2,
           triagem_validada_por = $3,
           triagem_data = CURRENT_TIMESTAMP,
           etapa_atual = 3,
           estado_ocorrencia = 'Aguardando Despacho',
           tempo_primeira_resposta = COALESCE(tempo_primeira_resposta, CURRENT_TIMESTAMP),
           operador_atribuido_id = COALESCE(operador_atribuido_id, $3),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [prioridade, justificativa_prioridade, req.user.id, id]
    );

    const updated = updateResult.rows[0];

    // Regista o marco da Etapa 3 no histórico de estados
    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 3, $2, 'Aguardando Despacho', $3, $4, $5)`,
      [
        id,
        current.estado_ocorrencia,
        req.user.id,
        `Triagem clínica validada: ${prioridade}. ${justificativa_prioridade}`,
        JSON.stringify({ prioridade, justificativa_prioridade }),
      ]
    );

    // Regista na auditoria com dados anteriores e novos
    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'VALIDAR_TRIAGEM',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      dadosAnteriores: { prioridade: current.prioridade, estado: current.estado_ocorrencia },
      dadosNovos: { prioridade: updated.prioridade, estado: updated.estado_ocorrencia },
      detalhes: `Triagem validada como ${prioridade} para ocorrência ${updated.protocolo_codigo}`,
    });

    // Notifica quem acompanha a ocorrência e toda a Central 114
    emitToOccurrence(id, 'occurrence:triaged', updated);
    emitToCentral('occurrence:triaged', updated);

    res.json({
      success: true,
      message: 'Triagem validada com sucesso pelo operador.',
      ocorrencia: updated,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 5. ETAPA 4: COORDENAÇÃO DO SOCORRO (Despachar ambulância para a ocorrência)
// ============================================================================
const dispatchAmbulance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { ambulancia_id } = req.body;

    if (!ambulancia_id) {
      return res.status(400).json({ success: false, message: 'Selecione uma ambulância para despacho.' });
    }

    // Verifica que tanto a ocorrência como a ambulância escolhida existem
    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const ocorrencia = ocResult.rows[0];

    const ambResult = await db.query('SELECT * FROM ambulancias WHERE id = $1', [ambulancia_id]);
    if (ambResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ambulância não encontrada.' });
    }
    const ambulancia = ambResult.rows[0];

    // Vincula a ambulância à ocorrência, avança para Etapa 4 e muda estado para 'Ambulância a Caminho'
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

    // Atualiza o estado da viatura para 'A caminho da ocorrência' para não ser despachada para outro caso
    await db.query(
      `UPDATE ambulancias
       SET estado_operacional = 'A caminho da ocorrência',
           ultima_comunicacao = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [ambulancia_id]
    );

    // Regista o despacho no histórico da ocorrência
    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 4, $2, 'Ambulância a Caminho', $3, $4, $5)`,
      [
        id,
        ocorrencia.estado_ocorrencia,
        req.user.id,
        `Ambulância ${ambulancia.codigo_identificacao} (${ambulancia.instituicao}) despachada para o local.`,
        JSON.stringify({ ambulancia: ambulancia.codigo_identificacao, equipa: ambulancia.equipa_responsavel }),
      ]
    );

    // Envia SMS à grávida/solicitante com o código da ambulância e telefone da equipa de resgate
    const sms = `MATERNITY SOS: A ambulância ${ambulancia.codigo_identificacao} está a caminho de ${ocorrencia.bairro}. Contacto da equipa de resgate: ${ambulancia.contato_radio_telefone}.`;
    await db.query(
      `INSERT INTO mensagens_sms_ussd (ocorrencia_id, telefone_destino, tipo, conteudo)
       VALUES ($1, $2, 'SMS_ENVIADO', $3)`,
      [id, ocorrencia.solicitante_telefone, sms]
    );

    // Regista o despacho na auditoria
    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'DESPACHO_AMBULANCIA',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Despachada ambulância ${ambulancia.codigo_identificacao} para ocorrência ${ocorrencia.protocolo_codigo}`,
    });

    // Emite eventos Socket.IO para atualizar em tempo real o portal da grávida, equipa e Central
    emitToOccurrence(id, 'occurrence:ambulance_assigned', {
      ocorrencia: updatedOc.rows[0],
      ambulancia,
    });
    emitToCentral('occurrence:ambulance_assigned', {
      ocorrencia: updatedOc.rows[0],
      ambulancia,
    });

    res.json({
      success: true,
      message: `Ambulância ${ambulancia.codigo_identificacao} despachada com sucesso.`,
      ocorrencia: updatedOc.rows[0],
      ambulancia,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 6. ETAPA 5: ENCAMINHAMENTO HOSPITALAR (Escolher maternidade e emitir aviso prévio)
// ============================================================================
const referToMaternity = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { maternidade_id, observacoes_encaminhamento } = req.body;

    if (!maternidade_id) {
      return res.status(400).json({ success: false, message: 'Selecione a maternidade de destino.' });
    }

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const ocorrencia = ocResult.rows[0];

    const matResult = await db.query('SELECT * FROM maternidades WHERE id = $1', [maternidade_id]);
    if (matResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Maternidade não encontrada.' });
    }
    const maternidade = matResult.rows[0];

    // Grava a maternidade de destino, marca que foi comunicada previamente e avança para Etapa 5
    const updatedResult = await db.query(
      `UPDATE ocorrencias
       SET maternidade_destino_id = $1,
           maternidade_comunicada = true,
           maternidade_comunicada_em = CURRENT_TIMESTAMP,
           etapa_atual = 5,
           observacoes_gerais = COALESCE(observacoes_gerais || E'\n', '') || $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [
        maternidade_id,
        `[Encaminhamento]: Maternidade ${maternidade.sigla} comunicada previamente. ${observacoes_encaminhamento || ''}`,
        id,
      ]
    );

    // Regista o encaminhamento no histórico da ocorrência
    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 5, $2, $3, $4, $5, $6)`,
      [
        id,
        ocorrencia.estado_ocorrencia,
        ocorrencia.estado_ocorrencia,
        req.user.id,
        `Encaminhamento obstétrico comunicado à ${maternidade.nome} (${maternidade.sigla}).`,
        JSON.stringify({ maternidade: maternidade.nome, camas_livres: maternidade.camas_obstetricas_livres }),
      ]
    );

    // Regista na auditoria
    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'ENCAMINHAMENTO_MATERNIDADE',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Ocorrência ${ocorrencia.protocolo_codigo} encaminhada para ${maternidade.nome}`,
    });

    // Notifica a ocorrência E todos os utilizadores com perfil 'maternidade' para prepararem a sala de parto
    emitToOccurrence(id, 'occurrence:maternity_notified', {
      ocorrencia: updatedResult.rows[0],
      maternidade,
    });
    emitToRole('maternidade', 'occurrence:maternity_notified', {
      ocorrencia: updatedResult.rows[0],
      maternidade,
    });

    res.json({
      success: true,
      message: `Comunicação prévia enviada à ${maternidade.nome}.`,
      ocorrencia: updatedResult.rows[0],
      maternidade,
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 7. ETAPAS 4/5: ATUALIZAR ESTADO OPERACIONAL (Equipa no Local, Em Transporte, Chegada)
// ============================================================================
const updateOperationalStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { novo_estado, observacao } = req.body;

    // Lista fechada de transições válidas que a equipa de ambulância pode reportar
    const validStates = [
      'Equipa no Local',
      'Em Transporte para Maternidade',
      'Chegada à Maternidade',
    ];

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

    // Define qual etapa (4 ou 5) e qual estado correspondente na tabela 'ambulancias' devem ser sincronizados
    let etapa = oc.etapa_atual;
    let ambState = null;
    let updateFields = '';
    const params = [novo_estado, id];

    if (novo_estado === 'Equipa no Local') {
      etapa = 4;
      ambState = 'No local';
      // Regista a hora em que a equipa chegou junto da gestante
      updateFields = ', tempo_chegada_local = COALESCE(tempo_chegada_local, CURRENT_TIMESTAMP)';
    } else if (novo_estado === 'Em Transporte para Maternidade') {
      etapa = 5;
      ambState = 'Em transporte';
    } else if (novo_estado === 'Chegada à Maternidade') {
      etapa = 5;
      ambState = 'No local';
    }

    // Atualiza o estado e a etapa da ocorrência no PostgreSQL
    const updateQuery = `
      UPDATE ocorrencias
      SET estado_ocorrencia = $1,
          etapa_atual = ${etapa}
          ${updateFields},
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `;

    const updated = await db.query(updateQuery, params);

    // Se existir ambulância atribuída, sincroniza também o estado operacional da viatura
    if (oc.ambulancia_id && ambState) {
      await db.query(
        'UPDATE ambulancias SET estado_operacional = $1, ultima_comunicacao = CURRENT_TIMESTAMP WHERE id = $2',
        [ambState, oc.ambulancia_id]
      );
    }

    // Regista a mudança no histórico da ocorrência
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

    // Emite atualização em tempo real para todos os interessados
    emitToOccurrence(id, 'occurrence:updated', updated.rows[0]);
    emitToCentral('occurrence:updated', updated.rows[0]);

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
// 8. ETAPA 6: CONFIRMAÇÃO DE RECEPÇÃO NA MATERNIDADE (Conclui o ciclo e liberta viatura)
// ============================================================================
const confirmReception = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { responsavel_recepcao, observacoes_admissao } = req.body;

    const ocResult = await db.query('SELECT * FROM ocorrencias WHERE id = $1', [id]);
    if (ocResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ocorrência não encontrada.' });
    }
    const oc = ocResult.rows[0];

    // Usa o nome digitado no formulário ou o nome do utilizador da maternidade logado
    const nomeResponsavel = responsavel_recepcao || (req.user ? req.user.nome : 'Equipa Obstétrica de Admissão');

    // Fecha o ciclo na Etapa 6 ('Recepção Confirmada') e grava tempo_conclusao para cálculo de KPIs
    const updateResult = await db.query(
      `UPDATE ocorrencias
       SET maternidade_confirmou_recepcao = true,
           maternidade_confirmacao_em = CURRENT_TIMESTAMP,
           maternidade_responsavel_recepcao = $1,
           etapa_atual = 6,
           estado_ocorrencia = 'Recepção Confirmada',
           tempo_conclusao = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [nomeResponsavel, id]
    );

    // Liberta imediatamente a ambulância (estado 'Livre') para ficar disponível para novas emergências
    if (oc.ambulancia_id) {
      await db.query(
        "UPDATE ambulancias SET estado_operacional = 'Livre', ultima_comunicacao = CURRENT_TIMESTAMP WHERE id = $1",
        [oc.ambulancia_id]
      );
    }

    // Regista o fecho formal no histórico de estados
    await db.query(
      `INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
       VALUES ($1, 6, $2, 'Recepção Confirmada', $3, $4, $5)`,
      [
        id,
        oc.estado_ocorrencia,
        req.user.id,
        `Recepção formal confirmada na unidade hospitalar por: ${nomeResponsavel}. Ocorrência concluída com sucesso.`,
        JSON.stringify({ responsavel: nomeResponsavel, observacoes_admissao }),
      ]
    );

    // Regista na auditoria
    await logAudit({
      usuarioId: req.user.id,
      usuarioNome: req.user.nome,
      perfil: req.user.perfil,
      acao: 'CONFIRMAR_RECEPCAO',
      entidade: 'ocorrencias',
      entidadeId: id,
      ipOrigem: req.ip,
      detalhes: `Recepção confirmada na maternidade para ${oc.protocolo_codigo}. Viatura desmobilizada.`,
    });

    // Notifica a ocorrência e a Central que o caso foi concluído com sucesso
    emitToOccurrence(id, 'occurrence:reception_confirmed', updateResult.rows[0]);
    emitToCentral('occurrence:reception_confirmed', updateResult.rows[0]);

    res.json({
      success: true,
      message: 'Recepção da grávida confirmada na maternidade. Ciclo de emergência concluído.',
      ocorrencia: updateResult.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 9. CONTINGÊNCIA: SINALIZAR PEDIDO SUSPEITO (TROTE) PARA REVISÃO HUMANA
// ============================================================================
const flagSuspicious = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { motivo_suspeita } = req.body;

    if (!motivo_suspeita) {
      return res.status(400).json({ success: false, message: 'Indique o motivo da suspeita.' });
    }

    // Marca a ocorrência como suspeita e ativa o alerta para o Supervisor decidir (nunca cancela automaticamente!)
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
      [
        motivo_suspeita,
        `Pedido sob análise humana por suspeita de inconsistência: ${motivo_suspeita}`,
        id,
      ]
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
      detalhes: `Ocorrência colocada sob revisão humana do supervisor: ${motivo_suspeita}`,
    });

    // Envia alerta imediato para o painel do Supervisor
    emitToRole('supervisor', 'supervisor:alert', {
      tipo: 'PEDIDO_SUSPEITO',
      ocorrenciaId: id,
      motivo: motivo_suspeita,
    });

    res.json({
      success: true,
      message: 'Ocorrência encaminhada para fila de revisão humana do supervisor.',
      ocorrencia: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// 10. CONTINGÊNCIA: REVISÃO HUMANA PELO SUPERVISOR (Manter válida ou Cancelar trote)
// ============================================================================
const reviewSuspicious = async (req, res, next) => {
  try {
    const { id } = req.params;
    // acao esperada: 'MANTER_VALIDA' (volta à fila de despacho) ou 'CANCELAR_TROTE' (encerra como cancelada)
    const { parecer_supervisor, acao } = req.body;

    if (!parecer_supervisor || !acao) {
      return res.status(400).json({ success: false, message: 'Informe o parecer técnico e a decisão.' });
    }

    // Decide o novo estado conforme a deliberação humana do supervisor
    let novoEstado = acao === 'MANTER_VALIDA' ? 'Aguardando Despacho' : 'Cancelada';

    // Regista o parecer técnico, desliga o alerta de supervisão e aplica o novo estado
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
      detalhes: `Supervisor avaliou ocorrência. Decisão: ${acao}. Parecer: ${parecer_supervisor}`,
    });

    // Atualiza a fila da Central 114 em tempo real
    emitToCentral('occurrence:updated', result.rows[0]);

    res.json({
      success: true,
      message: `Revisão de supervisão concluída com decisão: ${acao}.`,
      ocorrencia: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
};

// Exporta todos os controladores de ocorrências para occurrences.routes.js
module.exports = {
  createOccurrence,
  getOccurrences,
  getOccurrenceById,
  validateTriage,
  dispatchAmbulance,
  referToMaternity,
  updateOperationalStatus,
  confirmReception,
  flagSuspicious,
  reviewSuspicious,
};
