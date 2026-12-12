/**
 * ============================================================================
 * SERVIÇO DE REGRAS DE NEGÓCIO DE OCORRÊNCIAS (occurrenceService.js)
 * ============================================================================
 * Reúne as regras clínicas e operacionais centrais do MATERNITY SOS:
 * 1. Protocolo automático de sugestão de prioridade obstétrica (L1 / L2 / L3).
 * 2. Cruzamento do bairro/município em Luanda com zonas de difícil acesso.
 * 3. Filtro de privacidade para esconder dados clínicos confidenciais ao perfil 'cidadao'.
 * 4. Geração de códigos de protocolo únicos (ex: MS-2026-0001).
 * ============================================================================
 */

// Ligação à base de dados PostgreSQL
const db = require('../db');
// Importações disponíveis caso o serviço evolua para emitir logs ou eventos diretamente
const { logAudit } = require('./auditService');
const { emitToAll, emitToCentral, emitToOccurrence, emitToRole, emitToUser } = require('../realtime/socketHandler');

// Avalia os sinais de alerta e a descrição para sugerir uma classificação de prioridade (Triagem Etapa 3)
const evaluateObstetricPriority = (sinaisAlerta = [], descricao = '') => {
  // Junta todos os sinais selecionados + texto livre numa única string em minúsculas para facilitar a pesquisa
  const text = `${sinaisAlerta.join(' ')} ${descricao}`.toLowerCase();

  // Palavras-chave de Nível 1 (Vermelho - Crítico): risco imediato de vida para a mãe ou bebé
  const l1Keywords = [
    'hemorragia', 'sangramento abundante', 'convuls', 'eclâmpsia', 'inconsciente',
    'desmaio', 'expulsão', 'saída do feto', 'cabeça a sair', 'prolapso de cordão',
    'falta de ar severa', 'dor súbita intensa', 'pressão muito alta', 'visão turva'
  ];

  // Palavras-chave de Nível 2 (Amarelo - Urgente): requer avaliação rápida mas sem colapso imediato
  const l2Keywords = [
    'perda de líquido', 'bolsa rota', 'líquido amniótico', 'contrações regulares',
    'febre', 'dor moderada', 'queda', 'trauma', 'dor de cabeça moderada', 'vómitos incoercíveis'
  ];

  // Verifica primeiro se alguma palavra crítica (L1) aparece no texto
  const hasL1 = l1Keywords.some((k) => text.includes(k));
  if (hasL1) {
    return {
      prioridadeSugerida: 'Nível 1 - Vermelho',
      justificativa: 'Sinais sugestivos de emergência obstétrica crítica com risco materno-fetal imediato.',
    };
  }

  // Se não for L1, verifica se aparece alguma palavra urgente (L2)
  const hasL2 = l2Keywords.some((k) => text.includes(k));
  if (hasL2) {
    return {
      prioridadeSugerida: 'Nível 2 - Amarelo',
      justificativa: 'Sinais de alerta obstétrico urgente que requerem avaliação e resposta prioritária.',
    };
  }

  // Caso contrário, sugere Nível 3 (Verde - Não Crítico / Estável)
  return {
    prioridadeSugerida: 'Nível 3 - Verde',
    justificativa: 'Situação obstétrica estável sem sinais de complicação aguda iminente.',
  };
};

// Consulta na tabela 'zonas_vulneraveis' se o bairro/município indicado tem vias degradadas ou bloqueios ativos
const checkZoneAccessibility = async (bairro, municipio) => {
  // Procura primeiro correspondência pelo nome do bairro/zona ou pelo município, ordenando pela correspondência mais exata
  const result = await db.query(
    `SELECT id, nome_zona, municipio, classificacao_acesso, descricao_condicoes,
            ponto_encontro_alternativo, latitude_ponto_encontro, longitude_ponto_encontro, bloqueio_ativo
     FROM zonas_vulneraveis
     WHERE LOWER(municipio) = LOWER($1) OR LOWER(nome_zona) LIKE LOWER($2)
     ORDER BY CASE WHEN LOWER(nome_zona) LIKE LOWER($2) THEN 1 ELSE 2 END
     LIMIT 1`,
    [municipio || 'Luanda', `%${bairro}%`]
  );

  // Se encontrou alguma zona cadastrada com restrição ou alerta, devolve os seus dados (incluindo ponto de encontro alternativo)
  if (result.rows.length > 0) {
    return result.rows[0];
  }

  // Se o bairro não estiver listado nas zonas vulneráveis, assume acesso viário normal
  return {
    id: null,
    classificacao_acesso: 'Acesso normal',
    descricao_condicoes: 'Acesso viário padrão sem bloqueios cadastrados.',
    ponto_encontro_alternativo: null,
    bloqueio_ativo: false,
  };
};

// Aplica regras de privacidade aos dados da ocorrência consoante o perfil de quem está a consultar
const applyPrivacyFilter = (occurrence, userRole) => {
  // Se o objeto for nulo, devolve nulo
  if (!occurrence) return null;
  // Cria uma cópia rasa do objeto para não alterar o registo original por acidente
  const filtered = { ...occurrence };

  // Regra estrita de privacidade: um cidadão/acompanhante que pediu ajuda NÃO pode ver o histórico clínico pré-natal da grávida
  if (userRole === 'cidadao') {
    delete filtered.condicoes_clinicas;
    delete filtered.observacoes_prenatal;
    delete filtered.grupo_sanguineo;
    // Substitui por um aviso informativo explicando o motivo da restrição
    filtered.clinica_restrita = 'Informações clínicas detalhadas reservadas a profissionais de saúde e equipa de socorro (Lei de Proteção de Dados de Saúde).';
  }

  // Devolve a ocorrência já filtrada
  return filtered;
};

// Gera um código de protocolo legível e sequencial para cada emergência (ex: MS-2026-0014)
const generateProtocolCode = async () => {
  // Conta quantas ocorrências já existem na base de dados
  const countResult = await db.query('SELECT COUNT(*) FROM ocorrencias');
  // Soma 1 para obter o próximo número sequencial
  const count = parseInt(countResult.rows[0].count, 10) + 1;
  // Obtém o ano atual com 4 dígitos (ex: 2026)
  const year = new Date().getFullYear();
  // Formata o número com zeros à esquerda até ter 4 dígitos (ex: 5 -> "0005")
  return `MS-${year}-${String(count).padStart(4, '0')}`;
};

// Exporta todas as funções de negócio deste serviço
module.exports = {
  evaluateObstetricPriority,
  checkZoneAccessibility,
  applyPrivacyFilter,
  generateProtocolCode,
};
