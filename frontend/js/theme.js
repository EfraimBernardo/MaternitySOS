/**
 * ============================================================================
 * GESTOR DE TEMA CLARO / ESCURO (frontend/js/theme.js)
 * ============================================================================
 * Controla a alternância entre o Modo Claro Hospitalar e o Modo Escuro Noturno,
 * guardando a preferência no localStorage e aplicando data-theme="..." no <html>.
 * ============================================================================
 */

// Chave usada para guardar a escolha do utilizador no navegador
const THEME_KEY = 'mamasalva_theme';
// Subscritores avisados quando o tema muda (ex: para atualizar ícones ou gráficos)
const listeners = new Set();

// Lê o tema guardado no localStorage ao iniciar; por padrão devolve 'light'
const readInitialTheme = () => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch (_) {
    return 'light';
  }
};

// Guarda o tema ativo em memória
let currentTheme = readInitialTheme();

// Aplica o atributo data-theme="light" ou data-theme="dark" na tag <html> para o CSS reagir
const applyThemeToDom = (theme) => {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.setAttribute('data-theme', theme);
  }
};

// Devolve 'light' ou 'dark'
export const getTheme = () => currentTheme;

// Atalho booleano: true se estiver no modo escuro
export const isDarkMode = () => currentTheme === 'dark';

// Define explicitamente o tema, guarda no localStorage, atualiza o HTML e avisa os subscritores
export const setTheme = (theme) => {
  currentTheme = theme === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(THEME_KEY, currentTheme);
  } catch (_) {}
  applyThemeToDom(currentTheme);
  listeners.forEach((cb) => {
    try {
      cb(currentTheme);
    } catch (e) {
      console.error('Erro no listener de tema:', e);
    }
  });
};

// Alterna entre claro <-> escuro ao clicar no botão do cabeçalho
export const toggleTheme = () => {
  setTheme(currentTheme === 'dark' ? 'light' : 'dark');
  return currentTheme;
};

// Permite que componentes se atualizem quando o tema mudar
export const subscribeTheme = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

// Inicializa e aplica o tema ao carregar a aplicação
export const initTheme = () => {
  currentTheme = readInitialTheme();
  applyThemeToDom(currentTheme);
};
