/**
 * ============================================================================
 * CLIENTE DE TEMPO REAL - SOCKET.IO (frontend/js/socket.js)
 * ============================================================================
 * Gere a ligação WebSocket do navegador com o servidor Node.js.
 * Permite que todos os ecrãs (Grávida, Central 114, Equipa, Maternidade,
 * Supervisor) recebam atualizações instantâneas sem precisar de clicar em F5.
 * ============================================================================
 */

// Mapa onde cada nome de evento (ex: 'occurrence:created') guarda um Set de callbacks interessados
const eventListeners = new Map();
// Conjunto de ouvintes para o banner de alertas da supervisão
const alertListeners = new Set();

// Referência à ligação Socket.IO ativa
let socket = null;
// Lista em memória dos alertas recentes exibidos no banner superior
let alerts = [];
// Estado atual da ligação WebSocket
let isConnected = true;

// Avisa o componente notificationBanner.js sempre que a lista de alertas mudar
const notifyAlertListeners = () => {
  alertListeners.forEach((cb) => {
    try {
      cb(alerts);
    } catch (e) {
      console.error('Erro no listener de alertas:', e);
    }
  });
};

// Permite que qualquer vista (ex: callCenter.js) escute um evento em tempo real específico
// Retorna automaticamente uma função de "unsubscribe" para ser chamada ao sair da vista
export const subscribeSocket = (event, callback) => {
  if (!eventListeners.has(event)) {
    eventListeners.set(event, new Set());
  }
  eventListeners.get(event).add(callback);

  return () => {
    const set = eventListeners.get(event);
    if (set) {
      set.delete(callback);
    }
  };
};

// Dispara manualmente todos os callbacks registados para um evento (usado pelo socket e também pelo simulador USSD local)
export const notifyListeners = (event, data) => {
  const set = eventListeners.get(event);
  if (set) {
    set.forEach((cb) => {
      try {
        cb(data);
      } catch (e) {
        console.error('Erro no listener:', e);
      }
    });
  }
};

// Subscreve alterações na lista de alertas do banner
export const subscribeAlerts = (callback) => {
  alertListeners.add(callback);
  return () => alertListeners.delete(callback);
};

// Devolve os alertas atuais
export const getAlerts = () => alerts;

// Adiciona um novo alerta ao topo da lista (mantendo no máximo os 10 mais recentes)
export const addAlert = (alert) => {
  const newAlert = {
    id: Date.now() + Math.random(),
    timestamp: Date.now(),
    ...alert,
  };
  alerts = [newAlert, ...alerts.slice(0, 9)];
  notifyAlertListeners();
};

// Remove um alerta quando o utilizador clica no botão '✕'
export const dismissAlert = (id) => {
  alerts = alerts.filter((a) => String(a.id) !== String(id));
  notifyAlertListeners();
};

// Indica se o WebSocket está ligado neste momento
export const isSocketConnected = () => isConnected;

// Abre a ligação Socket.IO ao servidor e entra nas salas correspondentes ao utilizador
export const connectSocket = (user) => {
  // Fecha qualquer ligação anterior antes de abrir uma nova
  disconnectSocket();

  try {
    // window.io é disponibilizado pelo <script src="/socket.io/socket.io.js"> no index.html
    if (window.io) {
      socket = window.io('/', {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
      });

      // Quando a ligação é estabelecida, envia o evento 'join' para o backend nos colocar nas salas certas
      socket.on('connect', () => {
        isConnected = true;
        if (user) {
          socket.emit('join', { userId: user.id, perfil: user.perfil });
        }
      });

      // Lista de todos os eventos emitidos pelo backend que queremos encaminhar para as vistas
      const events = [
        'occurrence:created',
        'occurrence:updated',
        'occurrence:triaged',
        'occurrence:ambulance_assigned',
        'occurrence:maternity_notified',
        'occurrence:reception_confirmed',
        'ambulance:position_updated',
        'ambulance:status_updated',
        'maternity:capacity_updated',
        'clinical:critical_alert',
        'clinical:vitals_recorded',
        'clinical:exam_updated',
        'clinical:medication_updated',
        'supervisor:alert',
      ];

      // Regista um ouvinte para cada evento da lista acima
      events.forEach((evt) => {
        socket.on(evt, (data) => {
          notifyListeners(evt, data);
          // Se for um alerta crítico clínico ou de supervisão, adiciona ao banner visual no topo do ecrã
          if (evt === 'supervisor:alert' || evt === 'clinical:critical_alert') {
            addAlert(data);
          }
        });
      });

      // Marca como desligado se perder ligação com o servidor
      socket.on('disconnect', () => {
        isConnected = false;
      });
    }
  } catch (e) {
    console.warn('Socket.IO indisponível no ambiente de rede. Operando em modo de sincronização local resiliente.');
  }
};

// Encerra a ligação WebSocket (chamado ao fazer logout)
export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
