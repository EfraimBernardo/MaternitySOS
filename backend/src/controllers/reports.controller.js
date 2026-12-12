/**
 * ============================================================================
 * CONTROLADOR DE RELATÓRIOS E KPIs (backend/src/controllers/reports.controller.js)
 * ============================================================================
 * Alimenta os relatórios estatísticos e indicadores operacionais do MATERNITY SOS
 * (Estudo de Caso: Clínica Sagrada Esperança — Zango 2, Viana, Luanda).
 * ============================================================================
 */

const db = require('../db');

const getDashboardKPIs = async (req, res, next) => {
  try {
    // 1. Ocorrências e distribuição pelas 5 cores da Triagem Obstétrica
    const countsResult = await db.query(`
      SELECT
        COUNT(*) AS total_ocorrencias,
        COUNT(*) FILTER (WHERE estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas,
        COUNT(*) FILTER (WHERE prioridade = 'Nível 1 - Vermelho' AND estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas_vermelho,
        COUNT(*) FILTER (WHERE prioridade = 'Nível 2 - Laranja' AND estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas_laranja,
        COUNT(*) FILTER (WHERE prioridade = 'Nível 3 - Amarelo' AND estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas_amarelo,
        COUNT(*) FILTER (WHERE prioridade = 'Nível 4 - Verde' AND estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas_verde,
        COUNT(*) FILTER (WHERE prioridade = 'Nível 5 - Azul' AND estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas_azul,
        COUNT(*) FILTER (WHERE prioridade = 'Nível 1 - Vermelho' AND estado_ocorrencia NOT IN ('Concluída', 'Alta Clínica', 'Cancelada')) AS ativas_nivel_1,
        COUNT(*) FILTER (WHERE prioridade = 'Pendente') AS pendentes_triagem,
        COUNT(*) FILTER (WHERE maternidade_confirmou_recepcao = true) AS recepcao_confirmada,
        COUNT(*) FILTER (WHERE estado_ocorrencia = 'Em Atendimento / Internada') AS internadas_em_atendimento,
        COUNT(*) FILTER (WHERE estado_ocorrencia IN ('Alta Clínica', 'Concluída')) AS altas_clinicas,
        COUNT(*) FILTER (WHERE classificacao_acesso_local = 'Acesso impossível para ambulância convencional') AS zona_dificil_acesso,
        COUNT(*) FILTER (WHERE alerta_supervisor_ativo = true) AS alertas_supervisor_ativos,
        COUNT(*) FILTER (WHERE is_suspeita_trote = true) AS pedidos_suspeitos
      FROM ocorrencias;
    `);

    // 2. Distribuição total por Cor de Triagem (histórico + ativo)
    const coresResult = await db.query(`
      SELECT prioridade, COUNT(*) AS total
      FROM ocorrencias
      GROUP BY prioridade
      ORDER BY CASE
        WHEN prioridade = 'Nível 1 - Vermelho' THEN 1
        WHEN prioridade = 'Nível 2 - Laranja' THEN 2
        WHEN prioridade = 'Nível 3 - Amarelo' THEN 3
        WHEN prioridade = 'Nível 4 - Verde' THEN 4
        WHEN prioridade = 'Nível 5 - Azul' THEN 5
        ELSE 6
      END;
    `);

    // 3. Distribuição por Tipo de Urgência Obstétrica (Secção 1.2.3 do TCC)
    const urgenciasResult = await db.query(`
      SELECT COALESCE(tipo_urgencia_obstetrica, 'Em Avaliação Obstétrica') AS tipo_urgencia, COUNT(*) AS total
      FROM ocorrencias
      GROUP BY tipo_urgencia
      ORDER BY total DESC;
    `);

    // 4. Frota de resgate
    const ambCounts = await db.query(`
      SELECT
        COUNT(*) AS total_ambulancias,
        COUNT(*) FILTER (WHERE estado_operacional = 'Livre') AS livres,
        COUNT(*) FILTER (WHERE estado_operacional IN ('A caminho da ocorrência', 'No local', 'Em transporte')) AS ocupadas,
        COUNT(*) FILTER (WHERE estado_operacional = 'Indisponível') AS indisponiveis,
        COUNT(*) FILTER (WHERE alerta_falha_comunicacao = true) AS falhas_comunicacao
      FROM ambulancias;
    `);

    // 5. Maternidades & Leitos reais
    const matCounts = await db.query(`
      SELECT
        COUNT(*) AS total_maternidades,
        COALESCE(SUM(camas_obstetricas_livres), 0) AS camas_obstetricas_totais_livres,
        COUNT(*) FILTER (WHERE estado_funcionamento = 'Sobrecarga') AS em_sobrecarga
      FROM maternidades;
    `);

    const leitosCounts = await db.query(`
      SELECT
        COUNT(*) AS total_leitos,
        COUNT(*) FILTER (WHERE estado = 'Livre') AS leitos_livres,
        COUNT(*) FILTER (WHERE estado = 'Ocupado') AS leitos_ocupados,
        COUNT(*) FILTER (WHERE estado IN ('Higienização', 'Manutenção')) AS leitos_indisponiveis
      FROM leitos;
    `);

    // 6. Indicadores Clínicos (Sinais Vitais, Exames, Medicamentos e Farmácia)
    const clinicalCounts = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM sinais_vitais WHERE alerta_critico = true) AS sinais_vitais_criticos,
        (SELECT COUNT(*) FROM exames_clinicos WHERE estado IN ('Solicitado', 'Em Análise')) AS exames_pendentes,
        (SELECT COUNT(*) FROM exames_clinicos WHERE estado = 'Concluído') AS exames_concluidos,
        (SELECT COUNT(*) FROM medicamentos_prescricoes WHERE estado = 'Administrado') AS medicacoes_administradas,
        (SELECT COUNT(*) FROM medicamentos_estoque WHERE estado_estoque IN ('Baixo', 'Crítico')) AS itens_estoque_baixo;
    `);

    // 7. Médias de tempo operacional
    const timeAverages = await db.query(`
      SELECT
        ROUND(AVG(EXTRACT(EPOCH FROM (tempo_primeira_resposta - tempo_inicio)) / 60)::numeric, 1) AS media_minutos_primeira_resposta,
        ROUND(AVG(EXTRACT(EPOCH FROM (tempo_atribuicao_equipa - tempo_inicio)) / 60)::numeric, 1) AS media_minutos_atribuicao_equipa,
        ROUND(AVG(EXTRACT(EPOCH FROM (tempo_conclusao - tempo_inicio)) / 60)::numeric, 1) AS media_minutos_ciclo_completo
      FROM ocorrencias
      WHERE tempo_primeira_resposta IS NOT NULL;
    `);

    const geoPerc = await db.query(`
      SELECT
        ROUND((COUNT(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL)::numeric / NULLIF(COUNT(*), 0) * 100), 1) AS perc_geolocalizacao_identificada
      FROM ocorrencias;
    `);

    const canaisResult = await db.query(`
      SELECT canal_entrada, COUNT(*) AS total
      FROM ocorrencias
      GROUP BY canal_entrada
      ORDER BY total DESC;
    `);

    const municipiosResult = await db.query(`
      SELECT bairro AS municipio, COUNT(*) AS total
      FROM ocorrencias
      GROUP BY bairro
      ORDER BY total DESC;
    `);

    res.json({
      success: true,
      kpis: {
        ocorrencias: countsResult.rows[0],
        distribuicao_cores: coresResult.rows,
        distribuicao_urgencias: urgenciasResult.rows,
        ambulancias: ambCounts.rows[0],
        maternidades: matCounts.rows[0],
        leitos: leitosCounts.rows[0],
        clinico: clinicalCounts.rows[0],
        tempos_medios_minutos: timeAverages.rows[0],
        geolocalizacao: geoPerc.rows[0],
        distribuicao_canais: canaisResult.rows,
        distribuicao_municipios: municipiosResult.rows,
      },
    });
  } catch (err) {
    next(err);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT * FROM audit_logs
       ORDER BY created_at DESC
       LIMIT 100`
    );

    res.json({
      success: true,
      logs: result.rows,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getDashboardKPIs,
  getAuditLogs,
};
