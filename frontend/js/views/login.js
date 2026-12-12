/**
 * ============================================================================
 * VISTA DE LOGIN E PORTAL DE ENTRADA (frontend/js/views/login.js)
 * ============================================================================
 * Desenha o ecrã inicial do sistema com duas abas:
 * 1. "App da Gestante": entrada simplificada em 1 clique para Grávida ou Cidadão.
 * 2. "Área da Administração": formulário clássico (email/telefone + senha) e
 *    botões rápidos de demonstração para os 5 perfis técnicos/institucionais.
 * ============================================================================
 */

// Funções de autenticação (login normal e login demonstrativo)
import { login, demoLogin } from '../auth.js';
// Alternância de tema claro/escuro
import { toggleTheme } from '../theme.js';
// Botão reutilizável do tema
import { renderThemeToggleButton } from '../components/header.js';
// Proteção contra XSS
import { escapeHtml } from '../utils.js';

// Monta a página de login dentro do contentor recebido (ex: #root) e devolve função cleanup
export const mountLoginPage = (container, { initialPortal = 'app' } = {}) => {
  // Estado local da vista de login
  const state = {
    activePortal: initialPortal, // 'app' (Gestante/Cidadão) ou 'admin' (Profissionais)
    identifier: '',              // Email ou telefone digitado no formulário
    password: '',                // Palavra-passe digitada no formulário
    loading: false,              // Desativa botões enquanto aguarda resposta do backend
    error: '',                   // Mensagem de erro exibida em caixa vermelha caso falhe
  };

  const adminAccounts = [
    { role: 'maternidade', label: 'Equipa Clínica & Urgência Obstétrica (Clínica Sagrada Esperança)', name: 'Dra. Luísa Faria (Médica Obstetra)', email: 'maternidade@maternitysos.ao' },
    { role: 'operador', label: 'Call Center Integrado & Técnico de Triagem (5 Cores)', name: 'Teresa Neto', email: 'operador@maternitysos.ao' },
    { role: 'supervisor', label: 'Obstetra Chefe / Regulação & Alertas Automáticos', name: 'Dr. Rui Kapapelo', email: 'supervisor@maternitysos.ao' },
    { role: 'equipa_emergencia', label: 'Enfermagem / Equipa de Resgate da Clínica', name: 'Enf. Mateus Kipupa', email: 'equipa@maternitysos.ao' },
    { role: 'administrador', label: 'Administrador Hospitalar & Relatórios Estatísticos', name: 'Eng. Amílcar Cabral', email: 'admin@maternitysos.ao' },
  ];

  // Reconstrói o HTML do ecrã de login conforme o estado atual e liga os eventos
  const render = () => {
    const isApp = state.activePortal === 'app';

    // Caixa de alerta de erro (só aparece se state.error tiver texto)
    const errorHtml = state.error
      ? `<div style="background-color: var(--tint-red-bg); border: 1.5px solid var(--tint-red-border); color: var(--tint-red-text); padding: 14px 18px; border-radius: 10px; font-size: 15px; margin-bottom: 22px; font-weight: 600;">⚠️ ${escapeHtml(state.error)}</div>`
      : '';

    // Conteúdo da aba "App da Gestante" (foco em simplicidade: 2 botões grandes + dica do 114 / *114#)
    const appSectionHtml = `
      <div>
        <div style="text-align: center; margin-bottom: 26px;">
          <div style="width: 76px; height: 76px; border-radius: 50%; background-color: var(--tint-red-bg); border: 2.5px solid var(--tint-red-border); color: #DC2626; font-size: 36px; display: flex; align-items: center; justify-content: center; margin: 0 auto 16px;">🤰</div>
          <h2 style="font-size: 24px; font-weight: 800; color: var(--text-main);">Portal Web da Gestante — Clínica Sagrada Esperança</h2>
          <p style="font-size: 16px; color: var(--text-dim); margin-top: 6px; line-height: 1.5;">Canal web de emergência obstétrica e pré-natal integrado ao Call Center da Clínica Sagrada Esperança (Zango 2, Viana).</p>
        </div>

        <div style="display: flex; flex-direction: column; gap: 14px;">
          <button type="button" id="login-demo-gravida" ${state.loading ? 'disabled' : ''} style="background-color: #DC2626; color: #FFFFFF; padding: 18px 24px; border-radius: 14px; font-size: 18px; font-weight: 800; box-shadow: 0 5px 14px rgba(220, 38, 38, 0.3); display: flex; align-items: center; justify-content: center; gap: 12px; border: none;">
            <span style="font-size: 20px;">✨</span>
            <span>${state.loading ? 'A aceder ao portal...' : 'Aceder como Gestante (Esperança Manuel — Zango 2)'}</span>
          </button>

          <button type="button" id="login-demo-cidadao" ${state.loading ? 'disabled' : ''} style="background-color: var(--tint-blue-bg); color: var(--primary); border: 1.5px solid var(--tint-blue-border); padding: 15px 20px; border-radius: 12px; font-size: 16px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 10px;">
            <span style="font-size: 18px;">🤝</span>
            <span>Aceder como Acompanhante / Familiar (Zango 3)</span>
          </button>
        </div>

        <div style="margin-top: 26px; padding: 16px 18px; background-color: var(--bg-subtle); border-radius: 12px; border: 1.5px solid var(--border-subtle); font-size: 15px; color: var(--text-muted); line-height: 1.55;">
          <div style="display: flex; align-items: center; gap: 8px; font-weight: 800; color: var(--text-main); margin-bottom: 6px;">
            <span style="font-size: 18px;">ℹ️</span>
            <span>Call Center Integrado — Zango 2, Viana:</span>
          </div>
          Antes mesmo de chegar à clínica, pode ligar para o Call Center <strong>114</strong> ou marcar <strong>*114#</strong> para receber orientação imediata e avisar a nossa equipa obstétrica.
        </div>
      </div>
    `;

    // Conteúdo da aba "Área da Administração" (formulário de login real + botões de demo por perfil)
    const adminSectionHtml = `
      <div>
        <div style="margin-bottom: 22px;">
          <h2 style="font-size: 22px; font-weight: 800; color: var(--text-main);">Equipa Clínica, Call Center & Gestão Hospitalar</h2>
          <p style="font-size: 15px; color: var(--text-dim); margin-top: 4px;">Acesso reservado a médicos obstetras, enfermeiras, parteiras, técnicos de triagem e operadores da Clínica Sagrada Esperança.</p>
        </div>

        <form id="login-standard-form" style="display: flex; flex-direction: column; gap: 16px;">
          <div>
            <label style="display: block; font-size: 14.5px; font-weight: 700; color: var(--text-body); margin-bottom: 6px;">Email Institucional ou Identificador</label>
            <input type="text" id="login-identifier" required placeholder="admin@maternitysos.ao" value="${escapeHtml(state.identifier)}" style="width: 100%;" />
          </div>

          <div>
            <label style="display: block; font-size: 14.5px; font-weight: 700; color: var(--text-body); margin-bottom: 6px;">Palavra-Passe</label>
            <input type="password" id="login-password" required placeholder="••••••••" value="${escapeHtml(state.password)}" style="width: 100%;" />
          </div>

          <button type="submit" ${state.loading ? 'disabled' : ''} style="background-color: #0284C7; color: #FFFFFF; padding: 14px 20px; border-radius: 10px; font-size: 16px; font-weight: 800; margin-top: 6px;">
            ${state.loading ? 'A autenticar...' : 'Entrar no Painel Administrativo'}
          </button>
        </form>

        <div style="margin-top: 28px; padding-top: 22px; border-top: 1.5px solid var(--border-subtle);">
          <span style="font-size: 13px; font-weight: 800; color: var(--text-dim); letter-spacing: 0.04em; text-transform: uppercase; display: block; margin-bottom: 12px;">Acesso Demonstrativo Rápido aos Perfis Técnicos:</span>
          <div style="display: flex; flex-direction: column; gap: 10px;">
            ${adminAccounts
              .map(
                (acc) => `
              <div style="display: flex; align-items: center; justify-content: space-between; background-color: var(--bg-subtle); border: 1.5px solid var(--border-subtle); border-radius: 10px; padding: 10px 16px;">
                <div>
                  <div style="font-size: 15px; font-weight: 800; color: var(--text-main);">${escapeHtml(acc.label)}</div>
                  <div style="font-size: 13px; color: var(--text-dim);">${escapeHtml(acc.name)}</div>
                </div>
                <button type="button" class="login-demo-role-btn" data-role="${escapeHtml(acc.role)}" ${state.loading ? 'disabled' : ''} style="padding: 7px 16px; background-color: var(--bg-surface); border: 1.5px solid var(--border-strong); border-radius: 8px; font-size: 14px; font-weight: 700; color: var(--primary);">Aceder</button>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    // Desenha o cartão centralizado com seletor de abas no topo e botão de tema no canto superior direito
    container.innerHTML = `
      <div style="min-height: 100vh; background-color: var(--bg-app); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 32px 20px; position: relative;">
        <div style="position: fixed; top: 18px; right: 20px; z-index: 40;">
          ${renderThemeToggleButton('login-theme-toggle-btn')}
        </div>

        <div style="text-align: center; margin-bottom: 28px;">
          <div style="width: 60px; height: 60px; border-radius: 16px; background-color: #DC2626; color: #FFFFFF; font-weight: 800; font-size: 28px; display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; box-shadow: 0 4px 14px rgba(220, 38, 38, 0.28);">♥</div>
          <h1 style="font-size: 26px; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">MATERNITY SOS • Clínica Sagrada Esperança</h1>
          <p style="font-size: 15.5px; color: var(--text-dim); margin-top: 4px;">Sistema Web de Gestão Hospitalar para o Atendimento de Urgências Obstétricas (Zango 2, Viana, Luanda)</p>
        </div>

        <div style="width: 100%; max-width: 620px; background-color: var(--bg-surface); border: 1.5px solid var(--border-subtle); border-radius: 20px; padding: 36px 32px; box-shadow: var(--shadow-card-lg);">
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background-color: var(--bg-panel); padding: 6px; border-radius: 12px; margin-bottom: 28px;">
            <button type="button" id="tab-portal-app" style="padding: 13px 16px; border-radius: 10px; font-size: 15.5px; font-weight: ${isApp ? '800' : '600'}; background-color: ${isApp ? 'var(--bg-surface)' : 'transparent'}; color: ${isApp ? 'var(--text-main)' : 'var(--text-dim)'}; box-shadow: ${isApp ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'}; border: ${isApp ? '1px solid var(--border-strong)' : 'none'}; display: flex; align-items: center; justify-content: center; gap: 8px;">
              <span style="font-size: 20px;">🤰</span>
              <span>Portal da Gestante (Web)</span>
            </button>
            <button type="button" id="tab-portal-admin" style="padding: 13px 16px; border-radius: 10px; font-size: 15.5px; font-weight: ${!isApp ? '800' : '600'}; background-color: ${!isApp ? 'var(--bg-surface)' : 'transparent'}; color: ${!isApp ? 'var(--text-main)' : 'var(--text-dim)'}; box-shadow: ${!isApp ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'}; border: ${!isApp ? '1px solid var(--border-strong)' : 'none'}; display: flex; align-items: center; justify-content: center; gap: 8px;">
              <span style="font-size: 20px;">🏥</span>
              <span>Equipa Hospitalar & Call Center</span>
            </button>
          </div>

          ${errorHtml}
          ${isApp ? appSectionHtml : adminSectionHtml}
        </div>

        <div style="text-align: center; margin-top: 28px; font-size: 13.5px; color: var(--text-faint);">Clínica Sagrada Esperança (Zango 2, Viana) • IPAS N.º 3051 Zango Zero • Grupo 03 (2026/2027)</div>
      </div>
    `;

    // Após atualizar o innerHTML, liga todos os eventos aos novos elementos do DOM
    bindEvents();
  };

  // Executa login direto de demonstração para qualquer perfil ('gravida', 'operador', etc.)
  const handleDirectDemo = async (role) => {
    state.error = '';
    state.loading = true;
    render();
    try {
      await demoLogin(role);
    } catch (err) {
      state.error = err.message || 'Falha ao aceder ao perfil demonstrativo.';
      state.loading = false;
      render();
    }
  };

  // Associa ouvintes de clique, digitação e submissão aos elementos visíveis no ecrã
  const bindEvents = () => {
    // Alterna tema claro/escuro e atualiza o texto do botão
    const themeBtn = container.querySelector('#login-theme-toggle-btn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = toggleTheme();
        const dark = next === 'dark';
        themeBtn.title = dark ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro';
        themeBtn.innerHTML = `<span>${dark ? '☀️' : '🌙'}</span><span>${dark ? 'Modo Claro' : 'Modo Escuro'}</span>`;
      });
    }

    // Troca entre a aba "App da Gestante" e "Área da Administração"
    container.querySelector('#tab-portal-app')?.addEventListener('click', () => {
      state.activePortal = 'app';
      state.error = '';
      render();
    });
    container.querySelector('#tab-portal-admin')?.addEventListener('click', () => {
      state.activePortal = 'admin';
      state.error = '';
      render();
    });

    // Botões de entrada rápida da aba App da Gestante
    container.querySelector('#login-demo-gravida')?.addEventListener('click', () => handleDirectDemo('gravida'));
    container.querySelector('#login-demo-cidadao')?.addEventListener('click', () => handleDirectDemo('cidadao'));

    // Sincroniza os campos de email e senha com o estado enquanto o utilizador digita
    container.querySelector('#login-identifier')?.addEventListener('input', (e) => {
      state.identifier = e.target.value;
    });
    container.querySelector('#login-password')?.addEventListener('input', (e) => {
      state.password = e.target.value;
    });

    // Submissão do formulário de login tradicional
    container.querySelector('#login-standard-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      state.error = '';
      state.loading = true;
      render();
      try {
        await login(state.identifier, state.password);
      } catch (err) {
        state.error = err.message || 'Falha ao efetuar autenticação. Verifique os dados.';
        state.loading = false;
        render();
      }
    });

    // Botões "Aceder" de demonstração para os 5 perfis técnicos
    container.querySelectorAll('.login-demo-role-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleDirectDemo(btn.dataset.role));
    });
  };

  // Desenha o ecrã inicial e devolve uma função cleanup vazia (contrato padrão das vistas)
  render();
  return () => {};
};
