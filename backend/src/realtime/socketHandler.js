/**
 * ============================================================================
 * GESTOR DE TEMPO REAL - SOCKET.IO (backend/src/realtime/socketHandler.js)
 * ============================================================================
 * Gere as ligações WebSocket entre o servidor e os navegadores ligados.
 * O sistema usa "Salas" (rooms) do Socket.IO para enviar alertas apenas a quem
 * precisa: um utilizador específico, um perfil (ex: 'maternidade'), uma ocorrência
 * específica ou a sala da Central de Regulação ('central_dispatch').
 * ============================================================================
 */

// Guarda a referência única da instância do Socket.IO após ser inicializada no server.js
let ioInstance = null;

// Função chamada no arranque do servidor para configurar os eventos de cada cliente ligado
const initSocket = (io) => {
  // Armazena o objeto io na variável do módulo para uso nas funções emitTo* abaixo
  ioInstance = io;

  // Evento disparado sempre que um navegador abre uma ligação Socket.IO com o servidor
  io.on('connection', (socket) => {
    // console.log(`[Socket.io] Client connected: ${socket.id}`);

    // O frontend envia o evento 'join' logo após o login para entrar nas salas adequadas ao seu utilizador
    socket.on('join', ({ userId, perfil }) => {
      // Sala individual do utilizador (para mensagens/notificações privadas como alertas à grávida)
      if (userId) socket.join(`user_${userId}`);
      // Sala do perfil (ex: todos os utilizadores 'maternidade' ou 'equipa_emergencia' recebem juntos)
      if (perfil) socket.join(`role_${perfil}`);
      // Sala partilhada da Central 114: operadores, supervisores e administradores recebem tudo em conjunto
      if (['operador', 'supervisor', 'administrador'].includes(perfil)) {
        socket.join('central_dispatch');
      }
    });

    // Permite que um ecrã (ex: grávida ou equipa) acompanhe as atualizações de uma ocorrência específica
    socket.on('join_occurrence', (occurrenceId) => {
      socket.join(`occurrence_${occurrenceId}`);
    });

    // Sai da sala da ocorrência quando o utilizador deixa de a acompanhar
    socket.on('leave_occurrence', (occurrenceId) => {
      socket.leave(`occurrence_${occurrenceId}`);
    });

    // Evento disparado automaticamente quando o utilizador fecha a aba ou perde a internet
    socket.on('disconnect', () => {
      // console.log(`[Socket.io] Client disconnected: ${socket.id}`);
    });
  });

  // Devolve a instância configurada
  return io;
};

// Retorna a instância atual do Socket.IO (pode ser null se chamado antes de initSocket)
const getIO = () => {
  return ioInstance;
};

// Envia um evento em tempo real para TODOS os clientes ligados ao sistema
const emitToAll = (event, data) => {
  if (ioInstance) {
    ioInstance.emit(event, data);
  }
};

// Envia um evento apenas para a sala da Central 114 (operadores, supervisores, administradores)
const emitToCentral = (event, data) => {
  if (ioInstance) {
    ioInstance.to('central_dispatch').emit(event, data);
  }
};

// Envia um evento para quem está a acompanhar a ocorrência específica E também para a Central 114
const emitToOccurrence = (occurrenceId, event, data) => {
  if (ioInstance) {
    ioInstance.to(`occurrence_${occurrenceId}`).emit(event, data);
    ioInstance.to('central_dispatch').emit(event, data);
  }
};

// Envia um evento apenas para todos os utilizadores ligados com um determinado perfil (ex: 'maternidade')
const emitToRole = (role, event, data) => {
  if (ioInstance) {
    ioInstance.to(`role_${role}`).emit(event, data);
  }
};

// Envia um evento privado apenas para um utilizador específico (pelo seu ID na tabela users)
const emitToUser = (userId, event, data) => {
  if (ioInstance) {
    ioInstance.to(`user_${userId}`).emit(event, data);
  }
};

// Exporta as funções de inicialização e emissão de eventos para os controladores e serviços
module.exports = {
  initSocket,
  getIO,
  emitToAll,
  emitToCentral,
  emitToOccurrence,
  emitToRole,
  emitToUser,
};
