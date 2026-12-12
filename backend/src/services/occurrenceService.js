/**
 * ============================================================================
 * SERVIÇO DE REGRAS DE NEGÓCIO CLÍNICO E OPERACIONAL (occurrenceService.js)
 * ============================================================================
 * Reúne as regras centrais do MATERNITY SOS (Caso: Clínica Sagrada Esperança):
 * 1. Triagem Obstétrica por 5 Cores (Vermelho, Laranja, Amarelo, Verde, Azul)
 *    baseada no Protocolo de Manchester adaptado à Obstetrícia (TCC Secção 1.3.2).
 * 2. Identificação automática do Tipo de Urgência Obstétrica (TCC Secção 1.2.3).
 * 3. Alertas automáticos multi-equipa (Obstetrícia, Anestesia, Pediatria).
 * 4. Verificação de acessibilidade viária no Município de Viana / Zango / Luanda.
 * 5. Filtro de privacidade clínica e geração de protocolo CSE-YYYY-XXXX.
 * ============================================================================
 */

const db = require('../db');

// Classifica preliminarmente a prioridade nas 5 cores oficiais da triagem obstétrica
const evaluateObstetricPriority = (sinaisAlerta = [], descricao = '') => {
  const text = `${sinaisAlerta.join(' ')} ${descricao}`.toLowerCase();

  // 1. VERMELHO - EMERGENTE (Atendimento imediato, risco de vida)
  const redKeywords = [
    'hemorragia', 'sangramento abundante', 'sangramento ativo', 'sangue',
    'convuls', 'eclâmpsia', 'inconsciente', 'desmaio', 'expulsão',
    'cabeça a sair', 'prolapso de cordão', 'falta de ar severa',
    'pressão muito alta', 'pressão arterial muito alta', 'visão turva',
    'escotomas', 'dor epigástrica', 'choque', 'sofrimento fetal'
  ];

  // 2. LARANJA - MUITO URGENTE (Atendimento em até 10 minutos)
  const orangeKeywords = [
    'bolsa rota', 'perda de líquido', 'líquido amniótico', 'prematur',
    '32 semanas', 'contrações regulares', 'contrações vigorosas',
    'dor abdominal intensa', 'placenta prévia', 'rotura'
  ];

  // 3. AMARELO - URGENTE (Atendimento em até 60 minutos)
  const yellowKeywords = [
    'febre', 'infecção', 'dor moderada', 'dor pélvica', 'queda',
    'trauma', 'dor de cabeça', 'vómitos', 'tontura'
  ];

  // 4. VERDE - POUCO URGENTE (Atendimento em até 120 minutos)
  const greenKeywords = [
    'contrações ligeiras', 'contrações irregulares', 'desconforto lombar',
    'dor ligeira', 'fase latente', 'cólica leve'
  ];

  if (redKeywords.some((k) => text.includes(k))) {
    return {
      prioridadeSugerida: 'Nível 1 - Vermelho',
      tempoAlvo: 'Atendimento imediato (0 min)',
      justificativa: 'VERMELHO (Emergente): Sinais sugestivos de risco imediato de vida materno-fetal. Alerta automático para Obstetrícia, Anestesia e Pediatria.',
    };
  }

  if (orangeKeywords.some((k) => text.includes(k))) {
    return {
      prioridadeSugerida: 'Nível 2 - Laranja',
      tempoAlvo: 'Até 10 minutos',
      justificativa: 'LARANJA (Muito Urgente): Quadro obstétrico agudo que exige avaliação médica e obstétrica em até 10 minutos.',
    };
  }

  if (yellowKeywords.some((k) => text.includes(k))) {
    return {
      prioridadeSugerida: 'Nível 3 - Amarelo',
      tempoAlvo: 'Até 60 minutos',
      justificativa: 'AMARELO (Urgente): Sinais de alerta obstétrico moderado que requerem observação, exames laboratoriais e acompanhamento em até 60 minutos.',
    };
  }

  if (greenKeywords.some((k) => text.includes(k))) {
    return {
      prioridadeSugerida: 'Nível 4 - Verde',
      tempoAlvo: 'Até 120 minutos',
      justificativa: 'VERDE (Pouco Urgente): Situação obstétrica de baixa gravidade sem risco agudo imediato (atendimento em até 120 minutos).',
    };
  }

  return {
    prioridadeSugerida: 'Nível 5 - Azul',
    tempoAlvo: 'Atendimento programado',
    justificativa: 'AZUL (Não Urgente): Avaliação de rotina, orientação pré-natal ou atendimento programado na Clínica Sagrada Esperança.',
  };
};

// Identifica o tipo principal de urgência obstétrica conforme o TCC (Secção 1.2.3)
const detectObstetricUrgencyType = (sinaisAlerta = [], descricao = '') => {
  const text = `${sinaisAlerta.join(' ')} ${descricao}`.toLowerCase();
  if (text.includes('hemorragia') || text.includes('sangramento') || text.includes('sangue')) {
    return 'Hemorragia obstétrica';
  }
  if (text.includes('eclâmpsia') || text.includes('pressão') || text.includes('escotoma') || text.includes('visão turva') || text.includes('cefaleia')) {
    return 'Pré-eclâmpsia e eclâmpsia';
  }
  if (text.includes('bolsa rota') || text.includes('líquido amniótico') || text.includes('ruptura') || text.includes('rotura')) {
    return 'Ruptura prematura de membranas';
  }
  if (text.includes('prematur') || text.includes('32 semanas') || text.includes('33 semanas') || text.includes('34 semanas')) {
    return 'Trabalho de parto prematuro';
  }
  if (text.includes('sofrimento fetal') || text.includes('bcf') || text.includes('não mexe') || text.includes('movimentos fetais')) {
    return 'Sofrimento fetal';
  }
  if (text.includes('febre') || text.includes('infecção') || text.includes('calafrios')) {
    return 'Infecção grave na gravidez';
  }
  return 'Trabalho de parto activo / Avaliação';
};

// Define quais equipas hospitalares da Clínica Sagrada Esperança devem receber alerta automático
const determineAlertedTeams = (prioridade) => {
  if (prioridade === 'Nível 1 - Vermelho') {
    return ['Obstetrícia', 'Anestesia / Bloco Operatório', 'Pediatria / Neonatologia', 'Laboratório', 'Farmácia'];
  }
  if (prioridade === 'Nível 2 - Laranja') {
    return ['Obstetrícia', 'Pediatria / Neonatologia', 'Laboratório'];
  }
  if (prioridade === 'Nível 3 - Amarelo') {
    return ['Obstetrícia', 'Laboratório'];
  }
  return ['Triagem Obstétrica'];
};

// Avalia se os sinais vitais registados ultrapassam limiares críticos obstétricos
const evaluateVitalSignsAlert = (vitals = {}) => {
  const reasons = [];
  const sys = Number(vitals.pressao_sistolica);
  const dia = Number(vitals.pressao_diastolica);
  const fc = Number(vitals.frequencia_cardiaca);
  const temp = Number(vitals.temperatura);
  const spo2 = Number(vitals.saturacao_spo2);
  const bcf = Number(vitals.batimentos_fetais_bcf);

  if (sys >= 140 || dia >= 90) {
    reasons.push(`Hipertensão arterial (${sys}/${dia} mmHg) — risco de pré-eclâmpsia/eclâmpsia`);
  } else if (sys > 0 && sys <= 90) {
    reasons.push(`Hipotensão severa (PAS ${sys} mmHg) — risco de choque hipovolémico`);
  }
  if (fc >= 110 || (fc > 0 && fc < 50)) {
    reasons.push(`Frequência cardíaca materna alterada (${fc} bpm)`);
  }
  if (temp >= 38.0) {
    reasons.push(`Febre materna (${temp} °C) — rastrear infecção obstétrica`);
  }
  if (spo2 > 0 && spo2 < 94) {
    reasons.push(`Dessaturação de oxigénio (SpO2 ${spo2}%)`);
  }
  if (bcf > 0 && (bcf < 110 || bcf > 160)) {
    reasons.push(`Alteração dos batimentos cardíacos fetais (BCF ${bcf} bpm) — suspeita de sofrimento fetal`);
  }

  return {
    alertaCritico: reasons.length > 0,
    motivoAlerta: reasons.length > 0 ? reasons.join(' | ') : null,
  };
};

// Consulta na tabela 'zonas_vulneraveis' se o bairro/município em Viana/Luanda tem acesso condicionado ou impossível
const checkZoneAccessibility = async (bairro, municipio = 'Viana') => {
  const safeBairro = (bairro || '').trim();
  const result = await db.query(
    `SELECT id, nome_zona, municipio, classificacao_acesso, latitude, longitude, descricao_condicoes,
            ponto_encontro_alternativo, latitude_ponto_encontro, longitude_ponto_encontro, bloqueio_ativo
     FROM zonas_vulneraveis
     WHERE LOWER(nome_zona) LIKE LOWER($2) OR LOWER(municipio) = LOWER($1)
     ORDER BY CASE WHEN LOWER(nome_zona) LIKE LOWER($2) THEN 1 ELSE 2 END
     LIMIT 1`,
    [municipio || 'Viana', `%${safeBairro}%`]
  );

  if (result.rows.length > 0) {
    return result.rows[0];
  }

  return {
    id: null,
    classificacao_acesso: 'Acesso normal',
    descricao_condicoes: 'Acesso viário regular à Clínica Sagrada Esperança (Zango 2, Viana).',
    ponto_encontro_alternativo: null,
    bloqueio_ativo: false,
  };
};

// Aplica regras de privacidade aos dados clínicos (oculta histórico confidencial ao perfil 'cidadao')
const applyPrivacyFilter = (occurrence, userRole) => {
  if (!occurrence) return null;
  const filtered = { ...occurrence };

  if (userRole === 'cidadao') {
    delete filtered.condicoes_clinicas;
    delete filtered.observacoes_prenatal;
    delete filtered.grupo_sanguineo;
    delete filtered.alergias;
    filtered.clinica_restrita = 'Dados clínicos confidenciais (alergias, grupo sanguíneo e histórico pré-natal) reservados à equipa médica da Clínica Sagrada Esperança.';
  }

  return filtered;
};

// Gera código de protocolo único e sequencial para a Clínica Sagrada Esperança (ex: CSE-2026-0094)
const generateProtocolCode = async () => {
  const year = new Date().getFullYear();
  const prefix = `CSE-${year}-`;
  const res = await db.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(protocolo_codigo FROM '([0-9]+)$') AS INT)), 90) AS max_num
     FROM ocorrencias
     WHERE protocolo_codigo LIKE $1`,
    [`${prefix}%`]
  );
  const nextNum = parseInt(res.rows[0].max_num, 10) + 1;
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
};

module.exports = {
  evaluateObstetricPriority,
  detectObstetricUrgencyType,
  determineAlertedTeams,
  evaluateVitalSignsAlert,
  checkZoneAccessibility,
  applyPrivacyFilter,
  generateProtocolCode,
};
