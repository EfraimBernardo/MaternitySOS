/**
 * ============================================================================
 * CLIENTE HTTP DA API REST (frontend/js/api.js)
 * ============================================================================
 * Centraliza TODAS as chamadas fetch() do frontend para o backend (/api/...).
 * Automaticamente lê o Token JWT do localStorage, envia-o no cabeçalho
 * Authorization e transforma respostas de erro HTTP em exceções JavaScript fáceis
 * de tratar com try/catch nas vistas e componentes.
 * ============================================================================
 */

// Prefixo base das rotas da API (encaminhado ao backend pelo proxy em frontend/server.js)
const API_BASE = '/api';

// Monta os cabeçalhos padrão para pedidos autenticados
const getAuthHeaders = () => {
  // Lê o token JWT guardado após o login
  const token = localStorage.getItem('mamasalva_token');
  return {
    'Content-Type': 'application/json',
    // Só adiciona o cabeçalho Authorization se existir token guardado
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// Função auxiliar que lê a resposta JSON e lança um Error descritivo caso o status HTTP não seja 2xx
const handleResponse = async (res) => {
  // Tenta converter o corpo da resposta em JSON (se falhar, devolve objeto vazio)
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Extrai a mensagem amigável enviada pelo backend ou cria uma mensagem com o código HTTP
    const errorMsg = data.message || `Erro na requisição HTTP: ${res.status}`;
    const error = new Error(errorMsg);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
};

// Objeto exportado contendo todos os métodos organizados por módulo do sistema
export const api = {
  // --- Módulo de Autenticação (/api/auth) ---
  // Login normal com email/telefone e senha
  login: async (login, password) => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
    return handleResponse(res);
  },

  // Login rápido de demonstração escolhendo apenas o nome do perfil
  demoLogin: async (perfil) => {
    const res = await fetch(`${API_BASE}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ perfil }),
    });
    return handleResponse(res);
  },

  // Consulta os dados atualizados do utilizador autenticado atualmente
  getMe: async () => {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // --- Módulo de Ocorrências Obstétricas (/api/occurrences) ---
  // Lista todas as ocorrências visíveis para o perfil do utilizador
  getOccurrences: async () => {
    const res = await fetch(`${API_BASE}/occurrences`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Obtém os detalhes completos de uma ocorrência pelo ID (inclui histórico e SMS)
  getOccurrenceById: async (id) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Etapa 1/2: Cria uma nova ocorrência de emergência
  createOccurrence: async (data) => {
    const res = await fetch(`${API_BASE}/occurrences`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Etapa 3: Valida a prioridade clínica (Nível 1/2/3) e justificação
  validateTriage: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/triage`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Etapa 4: Despacha uma ambulância para a ocorrência
  dispatchAmbulance: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/dispatch`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Etapa 5: Encaminha a ocorrência e envia aviso prévio à maternidade selecionada
  referToMaternity: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/refer-maternity`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Atualiza estado operacional no terreno ('Equipa no Local', 'Em Transporte para Maternidade', etc.)
  updateOccurrenceStatus: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/status`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Etapa 6: Confirma a recepção formal da gestante na clínica (com leito opcional)
  confirmReception: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/confirm-reception`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // --- Módulos Clínicos Hospitalares (Admissão até Alta) ---
  assignBed: async (id, leito_id) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/bed`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ leito_id }),
    });
    return handleResponse(res);
  },

  addVitalSigns: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/vitals`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  requestExam: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/exams`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  updateExam: async (id, examId, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/exams/${examId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  prescribeMedication: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/medications`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  updateMedicationStatus: async (id, medId, estado) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/medications/${medId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ estado }),
    });
    return handleResponse(res);
  },

  dischargePatient: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/discharge`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Sinaliza uma ocorrência suspeita de trote para revisão do supervisor
  flagSuspicious: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/flag-suspicious`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Regista a decisão do supervisor ('MANTER_VALIDA' ou 'CANCELAR_TROTE')
  reviewSuspicious: async (id, data) => {
    const res = await fetch(`${API_BASE}/occurrences/${id}/review-suspicious`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // --- Módulo de Ambulâncias (/api/ambulances) ---
  // Lista todas as ambulâncias e missões ativas
  getAmbulances: async () => {
    const res = await fetch(`${API_BASE}/ambulances`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Obtém os detalhes de uma ambulância específica
  getAmbulanceById: async (id) => {
    const res = await fetch(`${API_BASE}/ambulances/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Atualiza estado operacional ou falha de comunicação de uma ambulância
  updateAmbulanceStatus: async (id, data) => {
    const res = await fetch(`${API_BASE}/ambulances/${id}/status`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Simula 1 passo de movimento GPS da viatura rumo ao destino
  simulateAmbulanceStep: async (id, data) => {
    const res = await fetch(`${API_BASE}/ambulances/${id}/simulate-step`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // --- Módulo de Maternidades (/api/maternities) ---
  // Lista todas as maternidades com vagas e chegadas iminentes
  getMaternities: async () => {
    const res = await fetch(`${API_BASE}/maternities`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Obtém detalhes de uma maternidade e ocorrências encaminhadas para ela
  getMaternityById: async (id) => {
    const res = await fetch(`${API_BASE}/maternities/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Atualiza camas livres, bloco operatório e estado da maternidade
  updateMaternityCapacity: async (id, data) => {
    const res = await fetch(`${API_BASE}/maternities/${id}/capacity`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Lista leitos da unidade hospitalar
  getMaternityBeds: async (id) => {
    const res = await fetch(`${API_BASE}/maternities/${id}/beds`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Atualiza estado de um leito
  updateBedStatus: async (bedId, data) => {
    const res = await fetch(`${API_BASE}/maternities/beds/${bedId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Lista stock de medicamentos essenciais e banco de sangue
  getMaternityInventory: async (id) => {
    const res = await fetch(`${API_BASE}/maternities/${id}/inventory`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Atualiza stock de medicamento / sangue
  updateInventoryItem: async (itemId, quantidade_atual) => {
    const res = await fetch(`${API_BASE}/maternities/inventory/${itemId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ quantidade_atual }),
    });
    return handleResponse(res);
  },

  // --- Módulo de Zonas Vulneráveis e Acessibilidade Viária (/api/zones) ---
  // Lista todas as zonas cadastradas e respetiva acessibilidade
  getZones: async () => {
    const res = await fetch(`${API_BASE}/zones`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Reporta bloqueio ou alagamento numa via
  reportRoadCondition: async (id, data) => {
    const res = await fetch(`${API_BASE}/zones/${id}/report`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Valida oficialmente o estado da via e ponto de encontro alternativo
  verifyRoadCondition: async (id, data) => {
    const res = await fetch(`${API_BASE}/zones/${id}/verify`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // --- Módulo de Canais Alternativos (/api/channels) ---
  // Envia um comando/tecla ao simulador USSD (*114#)
  sendUssd: async (sessionId, phoneNumber, text) => {
    const res = await fetch(`${API_BASE}/channels/ussd`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, phoneNumber, text }),
    });
    return handleResponse(res);
  },

  // Regista uma ocorrência atendida por chamada verbal 114
  createPhoneIntake: async (data) => {
    const res = await fetch(`${API_BASE}/channels/phone-call`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Lista o histórico de SMS enviados/recebidos
  getSmsLogs: async () => {
    const res = await fetch(`${API_BASE}/channels/sms`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Envia/simula um SMS manual pela central
  sendSms: async (data) => {
    const res = await fetch(`${API_BASE}/channels/sms/send`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // --- Módulo de Relatórios & Indicadores (/api/reports) ---
  // Obtém os KPIs agregados do painel
  getDashboardKPIs: async () => {
    const res = await fetch(`${API_BASE}/reports/kpis`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Obtém os últimos 100 registos de auditoria
  getAuditLogs: async () => {
    const res = await fetch(`${API_BASE}/reports/audit-logs`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // --- Módulo de Utilizadores, Pesquisa e Turnos (/api/users) ---
  // Pesquisa gestantes (encodeURIComponent protege espaços e acentos no URL)
  searchGravidas: async (q) => {
    const res = await fetch(`${API_BASE}/users/search-gravidas?q=${encodeURIComponent(q)}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Lista todos os utilizadores (apenas Admin)
  getUsers: async () => {
    const res = await fetch(`${API_BASE}/users`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Cria novo utilizador (apenas Admin)
  createUser: async (data) => {
    const res = await fetch(`${API_BASE}/users`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Obtém escalas de turno dos operadores 114
  getOperatorShifts: async () => {
    const res = await fetch(`${API_BASE}/users/shifts`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Atualiza o estado de turno do operador autenticado
  updateMyShiftStatus: async (status_operador) => {
    const res = await fetch(`${API_BASE}/users/my-shift-status`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ status_operador }),
    });
    return handleResponse(res);
  },
};
