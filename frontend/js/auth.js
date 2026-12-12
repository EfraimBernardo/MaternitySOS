/**
 * ============================================================================
 * GESTOR DE ESTADO DE AUTENTICAÇÃO (frontend/js/auth.js)
 * ============================================================================
 * Implementa um pequeno "Store" reativo (padrão Observer/PubSub) sem precisar
 * de React ou Redux. Guarda o utilizador logado, o token JWT no localStorage e
 * avisa todos os subscritores (como o app.js) sempre que alguém entra ou sai.
 * ============================================================================
 */

// Importa o cliente HTTP para chamar /api/auth/*
import { api } from './api.js';

// Conjunto de funções callback que querem ser avisadas quando o login mudar
const listeners = new Set();

// Estado interno privado da autenticação
const state = {
  user: null,
  // Recupera o token JWT salvo anteriormente no navegador (se existir)
  token: localStorage.getItem('mamasalva_token') || null,
  loading: true,
};

// Percorre todos os subscritores e passa-lhes uma cópia do estado atual
const notify = () => {
  listeners.forEach((cb) => {
    try {
      cb(getAuthState());
    } catch (e) {
      console.error('Erro no listener de autenticação:', e);
    }
  });
};

// Devolve um resumo seguro do estado atual da sessão
export const getAuthState = () => ({
  user: state.user,
  token: state.token,
  // Converte state.user para booleano (true se houver utilizador, false se null)
  isAuthenticated: !!state.user,
  loading: state.loading,
});

// Regista uma função para ouvir mudanças de login e devolve uma função para cancelar a subscrição
export const subscribeAuth = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

// Chamado ao abrir a página: se existir token no localStorage, valida-o no backend (/api/auth/me)
export const initAuth = async () => {
  state.loading = true;
  notify();

  if (state.token) {
    try {
      const res = await api.getMe();
      if (res.success && res.user) {
        state.user = res.user;
      } else {
        // Token rejeitado pelo servidor -> limpa sessão sem notificar duas vezes
        logout(false);
      }
    } catch (err) {
      // Token expirado ou backend desligado -> limpa sessão local
      console.warn('Sessão expirada ou indisponível:', err.message);
      logout(false);
    }
  }

  // Terminou a verificação inicial: avisa o app.js para desenhar o ecrã final
  state.loading = false;
  notify();
};

// Efetua login tradicional (email/telefone + palavra-passe) e guarda o JWT
export const login = async (loginIdentifier, password) => {
  const res = await api.login(loginIdentifier, password);
  if (res.success && res.token) {
    localStorage.setItem('mamasalva_token', res.token);
    state.token = res.token;
    state.user = res.user;
    notify();
    return res.user;
  }
  return null;
};

// Efetua login demonstrativo em 1 clique pelo nome do perfil
export const demoLogin = async (perfil) => {
  const res = await api.demoLogin(perfil);
  if (res.success && res.token) {
    localStorage.setItem('mamasalva_token', res.token);
    state.token = res.token;
    state.user = res.user;
    notify();
    return res.user;
  }
  return null;
};

// Encerra a sessão removendo o token do navegador e limpando os dados do utilizador
export const logout = (shouldNotify = true) => {
  localStorage.removeItem('mamasalva_token');
  state.token = null;
  state.user = null;
  if (shouldNotify) {
    notify();
  }
};

// Recarrega os dados do utilizador a partir do backend (útil se o perfil/viatura mudar)
export const refreshUser = async () => {
  if (state.token) {
    const res = await api.getMe();
    if (res.success && res.user) {
      state.user = res.user;
      notify();
    }
  }
};
