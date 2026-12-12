/**
 * ============================================================================
 * ORQUESTRADOR PRINCIPAL DO FRONTEND (frontend/js/app.js)
 * ============================================================================
 * Este ficheiro é o ponto de entrada do JavaScript no navegador (carregado pelo
 * index.html). Ele funciona como um "roteador de ecrãs":
 * - Verifica se o utilizador está autenticado (via auth.js).
 * - Se não estiver logado, monta a página de Login (views/login.js).
 * - Se estiver logado, liga o WebSocket (socket.js), desenha o Cabeçalho e
 *   escolhe qual painel montar consoante o perfil do utilizador (RBAC visual).
 * ============================================================================
 */

// Gestão de sessão/autenticação
import { getAuthState, subscribeAuth, initAuth, logout } from './auth.js';
// Gestão de WebSockets e alertas em tempo real
import { connectSocket, disconnectSocket, subscribeAlerts, notifyListeners } from './socket.js';
// Inicialização do tema claro/escuro
import { initTheme } from './theme.js';
// Cabeçalho institucional reutilizável
import { renderHeader, bindHeaderEvents } from './components/header.js';
// Faixa de notificações em tempo real para supervisão
import { renderNotificationBanner } from './components/notificationBanner.js';
// Modais e gavetas globais (USSD, SMS e Contingência)
import { openUssdSimulator } from './components/ussdSimulator.js';
import { openSmsLogDrawer } from './components/smsLogDrawer.js';
import { openContingencyModal } from './components/contingencyModal.js';
// As 7 vistas principais (cada uma corresponde a um ecrã/perfil)
import { mountLoginPage } from './views/login.js';
import { mountGravidaPortal } from './views/gravidaPortal.js';
import { mountCallCenterDashboard } from './views/callCenter.js';
import { mountSupervisorDashboard } from './views/supervisor.js';
import { mountEmergencyTeamDashboard } from './views/emergencyTeam.js';
import { mountMaternityDashboard } from './views/maternity.js';
import { mountAdminDashboard } from './views/admin.js';

// Obtém a referência para o elemento <div id="root"></div> do index.html
const rootEl = document.getElementById('root');

// Permite ao Administrador alternar temporariamente para testar a interface da Grávida
let adminTestingAppMode = false;
// Guarda a função de limpeza (cleanup) da vista atual (remove timers e listeners Socket.IO ao trocar de ecrã)
let currentCleanup = null;
// Evita reconectar o WebSocket se o utilizador atual não mudou
let currentSocketUserKey = null;

// Desmonta com segurança a vista anterior antes de desenhar a próxima (evita fugas de memória)
const cleanupCurrentView = () => {
  if (currentCleanup) {
    try {
      currentCleanup();
    } catch (e) {
      console.error('Erro ao desmontar vista:', e);
    }
    currentCleanup = null;
  }
};

// Função principal que decide o que desenhar no #root sempre que o estado de autenticação muda
const renderApp = () => {
  // Lê o estado atual: utilizador logado, se está autenticado e se ainda está a carregar
  const { user, isAuthenticated, loading } = getAuthState();

  // Limpa ouvintes/intervalos da vista anterior
  cleanupCurrentView();

  // 1) Enquanto valida o token guardado no arranque, mostra um spinner de carregamento
  if (loading) {
    rootEl.innerHTML = `
      <div style="min-height: 100vh; background-color: var(--bg-surface); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;">
        <div style="width: 42px; height: 42px; border-radius: 50%; border: 3px solid var(--tint-blue-pill); border-top-color: #0284C7; animation: spin 1s linear infinite;"></div>
        <span style="font-size: 14px; font-weight: 700; color: var(--text-main);">A carregar MATERNITY SOS — Clínica Sagrada Esperança...</span>
      </div>
    `;
    return;
  }

  // 2) Se NÃO está autenticado, desliga o WebSocket e monta a página de Login
  if (!isAuthenticated || !user) {
    adminTestingAppMode = false;
    if (currentSocketUserKey !== null) {
      currentSocketUserKey = null;
      disconnectSocket();
    }
    currentCleanup = mountLoginPage(rootEl);
    return;
  }

  // 3) Se está autenticado, garante que o Socket.IO está conectado com os dados deste utilizador
  const nextSocketKey = `${user.id}:${user.perfil}`;
  if (currentSocketUserKey !== nextSocketKey) {
    currentSocketUserKey = nextSocketKey;
    connectSocket(user);
  }

  // Verifica se o utilizador é do grupo simplificado (Grávida/Cidadão) ou Administrador
  const isPregnantOrCitizen = user.perfil === 'gravida' || user.perfil === 'cidadao';
  const isAdmin = user.perfil === 'administrador';

  // Callback partilhado para abrir o simulador USSD e atualizar painéis quando criar ocorrência
  const handleOpenUssd = () =>
    openUssdSimulator({
      onOccurrenceCreated: () => notifyListeners('occurrence:created', {}),
    });

  // 4) Interface simplificada para Grávida, Cidadão ou Admin em modo de teste visual
  if (isPregnantOrCitizen || (isAdmin && adminTestingAppMode)) {
    // Se for o Administrador a testar o ecrã da Grávida, mostra uma barra azul com botão para voltar
    const adminBannerHtml =
      isAdmin && adminTestingAppMode
        ? `
        <div style="background-color: var(--tint-blue-soft); border-bottom: 1px solid var(--tint-blue-border-soft); padding: 8px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 12.5px;">
          <span style="color: var(--tint-blue-heading); font-weight: 700;">👁️ Modo de Teste: Está a visualizar o Portal Web simplificado da Gestante.</span>
          <button type="button" id="app-exit-test-mode-btn" style="background-color: #0284C7; color: #FFFFFF; padding: 4px 12px; border-radius: 6px; font-size: 12px; font-weight: 700;">⬅️ Voltar ao Painel do Administrador</button>
        </div>
      `
        : '';

    // Desenha o esqueleto da página (banner opcional + cabeçalho simples + contentor principal)
    rootEl.innerHTML = `
      <div style="min-height: 100vh; background-color: var(--bg-app); color: var(--text-main); display: flex; flex-direction: column;">
        ${adminBannerHtml}
        ${renderHeader({ user, isAdminView: false })}
        <main id="app-main-content" style="flex: 1; padding-bottom: 30px;"></main>
      </div>
    `;

    // Liga os eventos do cabeçalho (botão de tema e botão Sair)
    bindHeaderEvents({ onLogout: () => logout() });
    // Liga o botão "Voltar ao Painel do Administrador" caso exista no DOM
    document.getElementById('app-exit-test-mode-btn')?.addEventListener('click', () => {
      adminTestingAppMode = false;
      renderApp();
    });

    // Monta o Portal da Grávida/Cidadão dentro do <main id="app-main-content">
    const mainEl = document.getElementById('app-main-content');
    currentCleanup = mountGravidaPortal(mainEl, { user });
    return;
  }

  // 5) Interface institucional completa para perfis operacionais (Operador, Supervisor, Equipa, Maternidade, Admin)
  // Se for Administrador, inclui uma faixa escura no topo com atalho para testar a App da Grávida
  const adminTopStripHtml = isAdmin
    ? `
      <div style="background-color: #0F172A; color: #F8FAFC; padding: 7px 24px; font-size: 12px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; border-bottom: 1px solid #1E293B;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="width: 8px; height: 8px; border-radius: 50%; background-color: #10B981;"></span>
          <span style="font-weight: 700; letter-spacing: 0.03em;">MATERNITY SOS • CLÍNICA SAGRADA ESPERANÇA (ZANGO 2, VIANA) — SESSÃO SEGURA</span>
        </div>
        <div style="display: flex; align-items: center; gap: 10px;">
          <button type="button" id="app-enter-test-mode-btn" style="background-color: #1E293B; color: #38BDF8; border: 1px solid #334155; padding: 4px 12px; border-radius: 6px; font-size: 11.5px; font-weight: 700;">📱 Visualizar App da Grávida</button>
        </div>
      </div>
    `
    : '';

  // Desenha o cabeçalho institucional completo (com botões USSD, SMS e Contingência)
  rootEl.innerHTML = `
    <div style="min-height: 100vh; background-color: var(--bg-app); color: var(--text-main);">
      ${adminTopStripHtml}
      ${renderHeader({
        user,
        isAdminView: true,
        hasUssd: true,
        hasSms: true,
        hasContingency: true,
      })}
      <main id="app-main-content" style="padding-bottom: 40px;"></main>
    </div>
  `;

  // Liga os cliques do cabeçalho aos seus respetivos modais/funções
  bindHeaderEvents({
    onLogout: () => logout(),
    onOpenUssd: handleOpenUssd,
    onOpenSms: () => openSmsLogDrawer(),
    onOpenContingency: () => openContingencyModal(),
  });

  // Liga o botão do Admin para entrar no modo de visualização da App da Grávida
  document.getElementById('app-enter-test-mode-btn')?.addEventListener('click', () => {
    adminTestingAppMode = true;
    renderApp();
  });

  // Seleciona qual dashboard montar dentro de #app-main-content conforme user.perfil
  const mainEl = document.getElementById('app-main-content');
  switch (user.perfil) {
    case 'administrador':
      currentCleanup = mountAdminDashboard(mainEl, { user });
      break;
    case 'operador':
      currentCleanup = mountCallCenterDashboard(mainEl, { user });
      break;
    case 'supervisor':
      currentCleanup = mountSupervisorDashboard(mainEl, { user });
      break;
    case 'equipa_emergencia':
      currentCleanup = mountEmergencyTeamDashboard(mainEl, { user });
      break;
    case 'maternidade':
      currentCleanup = mountMaternityDashboard(mainEl, { user });
      break;
    default:
      currentCleanup = mountAdminDashboard(mainEl, { user });
      break;
  }
};

// --- Sequência de arranque da aplicação no navegador ---
// 1. Aplica o tema salvo (claro/escuro)
initTheme();
// 2. Re-renderiza a aplicação automaticamente sempre que o estado de login mudar
subscribeAuth(renderApp);
// 3. Atualiza o banner de alertas sempre que chegar uma notificação de supervisão
subscribeAlerts(renderNotificationBanner);

// 4. Desenha o banner inicial (vazio) e verifica se já existe uma sessão salva no localStorage
renderNotificationBanner();
initAuth();
