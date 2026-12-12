/**
 * ============================================================================
 * CABEÇALHO INSTITUCIONAL E BOTÃO DE TEMA (frontend/js/components/header.js)
 * ============================================================================
 * Desenha duas versões de cabeçalho:
 * 1. Versão simples e acolhedora para Grávida / Cidadão (logótipo, botão de tema,
 *    atalho direto "Ligar 114" e botão "Sair").
 * 2. Versão institucional completa para Operador, Supervisor, Equipa, Maternidade
 *    e Admin (mostra linhas de socorro 114/112/115, USSD, SMS e Protocolos).
 * ============================================================================
 */

// Proteção XSS
import { escapeHtml } from '../utils.js';
// Leitura e alternância do tema claro/escuro
import { isDarkMode, toggleTheme } from '../theme.js';

// Renderiza o botão reutilizável de alternar entre Modo Claro e Modo Escuro (também usado na página de Login)
export const renderThemeToggleButton = (id = 'header-theme-toggle-btn') => {
  const dark = isDarkMode();
  return `
    <button type="button" id="${escapeHtml(id)}" title="${dark ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}" style="font-size: 13.5px; padding: 8px 13px; background-color: var(--bg-panel); border: 1.5px solid var(--border-strong); border-radius: 8px; color: var(--text-body); font-weight: 700; gap: 6px;">
      <span>${dark ? '☀️' : '🌙'}</span>
      <span>${dark ? 'Modo Claro' : 'Modo Escuro'}</span>
    </button>
  `;
};

// Gera o HTML do cabeçalho conforme o perfil e os botões opcionais ativados
export const renderHeader = ({
  user,
  isAdminView = false,
  hasUssd = false,
  hasSms = false,
  hasContingency = false,
} = {}) => {
  // Verifica se deve usar o cabeçalho simplificado do portal da utente/cidadão
  const isUserPortal = user?.perfil === 'gravida' || user?.perfil === 'cidadao';

  // Cabeçalho simplificado (focado em ligação rápida 114 e poucos elementos visuais para não confundir em emergência)
  if (isUserPortal && !isAdminView) {
    return `
      <header style="background-color: var(--bg-surface); border-bottom: 1px solid var(--border-subtle); padding: 16px 24px; position: sticky; top: 0; z-index: 50; box-shadow: var(--shadow-header);">
        <div style="max-width: 820px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 14px;">
            <div style="width: 48px; height: 48px; border-radius: 12px; background-color: #DC2626; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 800; box-shadow: 0 3px 8px rgba(220, 38, 38, 0.28); flex-shrink: 0;">♥</div>
            <div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <h1 style="font-size: 22px; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">MATERNITY SOS</h1>
                <span style="font-size: 12px; padding: 3px 8px; border-radius: 5px; background-color: var(--tint-blue-pill); color: var(--primary); font-weight: 700;">Clínica Sagrada Esperança</span>
              </div>
              <p style="font-size: 13.5px; color: var(--text-dim); margin-top: 1px;">Urgências Obstétricas • Zango 2, Viana, Luanda</p>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            ${renderThemeToggleButton('header-theme-toggle-btn')}

            <a href="tel:114" style="display: inline-flex; align-items: center; gap: 8px; background-color: #DC2626; color: #FFFFFF; padding: 10px 18px; border-radius: 10px; font-size: 15px; font-weight: 800; text-decoration: none; box-shadow: 0 3px 6px rgba(220, 38, 38, 0.25);">
              <span style="font-size: 17px;">📞</span>
              <span>Ligar 114</span>
            </a>

            <div style="display: flex; align-items: center; gap: 8px;">
              <button type="button" id="header-logout-btn" title="Sair da aplicação" style="padding: 9px 14px; border-radius: 10px; background-color: var(--bg-panel); border: 1px solid var(--border-strong); color: var(--text-muted); font-size: 14px; font-weight: 700;">Sair</button>
            </div>
          </div>
        </div>
      </header>
    `;
  }

  // Cabeçalho institucional completo para operadores, supervisores, equipas, maternidades e admin
  return `
    <header style="background-color: var(--bg-surface); border-bottom: 1px solid var(--border-subtle); padding: 16px 28px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; position: sticky; top: 0; z-index: 50; box-shadow: var(--shadow-xs);">
      <div style="display: flex; align-items: center; gap: 14px;">
        <div style="width: 48px; height: 48px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 16px; color: #FFFFFF; background-color: #DC2626; box-shadow: 0 3px 6px rgba(220, 38, 38, 0.28); flex-shrink: 0;">SOS</div>
        <div>
          <div style="display: flex; align-items: center; gap: 10px;">
            <h1 style="font-size: 21px; font-weight: 800; letter-spacing: -0.02em; color: var(--text-main);">MATERNITY SOS</h1>
            <span style="font-size: 13px; padding: 3px 10px; border-radius: 5px; background-color: var(--tint-red-pill); color: var(--tint-red-strong); font-weight: 700;">Clínica Sagrada Esperança • Zango 2, Viana</span>
          </div>
          <p style="font-size: 14px; color: var(--text-dim); margin-top: 2px;">Sistema Web de Gestão Hospitalar de Urgências Obstétricas e Call Center Integrado</p>
        </div>
      </div>

      <div style="display: flex; align-items: center; gap: 14px; background-color: var(--bg-subtle); padding: 8px 18px; border-radius: 8px; border: 1px solid var(--border-subtle); font-size: 14.5px;">
        <span style="color: var(--text-dim); font-weight: 600;">Canais Clínicos:</span>
        <span style="font-weight: 800; color: #DC2626;">Call Center 114</span>
        <span style="color: var(--border-strong);">|</span>
        <span style="font-weight: 800; color: var(--primary);">Triagem 5 Cores</span>
        <span style="color: var(--border-strong);">|</span>
        <span style="font-weight: 800; color: #059669;">Urgência Obstétrica</span>
      </div>

      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        ${renderThemeToggleButton('header-theme-toggle-btn')}

        ${
          hasUssd
            ? `<button type="button" id="header-ussd-btn" style="font-size: 14px; padding: 8px 15px; background-color: var(--bg-subtle); border: 1.5px solid var(--border-strong); border-radius: 8px; color: var(--text-body); font-weight: 700;">📱 Simulador USSD</button>`
            : ''
        }
        ${
          hasSms
            ? `<button type="button" id="header-sms-btn" style="font-size: 14px; padding: 8px 15px; background-color: var(--bg-subtle); border: 1.5px solid var(--border-strong); border-radius: 8px; color: var(--text-body); font-weight: 700;">✉️ Gateway SMS</button>`
            : ''
        }
        ${
          hasContingency
            ? `<button type="button" id="header-contingency-btn" style="font-size: 14px; padding: 8px 15px; background-color: var(--tint-blue-soft); border: 1.5px solid var(--tint-blue-border-soft); border-radius: 8px; color: var(--tint-blue-link); font-weight: 700;">📋 Protocolos</button>`
            : ''
        }

        <div style="display: flex; align-items: center; gap: 12px; padding-left: 12px; border-left: 1.5px solid var(--border-subtle);">
          <div style="text-align: right;">
            <div style="font-size: 15px; font-weight: 800; color: var(--text-main);">${escapeHtml(user?.nome || 'Administrador')}</div>
            <div style="font-size: 13px; color: var(--primary); font-weight: 700;">${escapeHtml(
              user?.perfil === 'administrador' ? 'Administrador Geral' : user?.perfil || ''
            )}</div>
          </div>

          <button type="button" id="header-logout-btn" style="font-size: 14px; padding: 8px 14px; background-color: var(--tint-red-bg); color: var(--tint-red-strong); border: 1px solid var(--tint-red-border-soft); border-radius: 8px; font-weight: 700;">Sair</button>
        </div>
      </div>
    </header>
  `;
};

// Liga os eventos de clique (listeners) aos botões inseridos pelo renderHeader()
export const bindHeaderEvents = ({ onLogout, onOpenUssd, onOpenSms, onOpenContingency }) => {
  // Botão de alternância de tema: troca entre claro e escuro e atualiza o ícone e texto do próprio botão
  const themeBtn = document.getElementById('header-theme-toggle-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = toggleTheme();
      const dark = next === 'dark';
      themeBtn.title = dark ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro';
      themeBtn.innerHTML = `<span>${dark ? '☀️' : '🌙'}</span><span>${dark ? 'Modo Claro' : 'Modo Escuro'}</span>`;
    });
  }

  // Botão Sair (logout)
  const logoutBtn = document.getElementById('header-logout-btn');
  if (logoutBtn && onLogout) {
    logoutBtn.addEventListener('click', onLogout);
  }

  // Botão para abrir o simulador de telemóvel USSD *114#
  const ussdBtn = document.getElementById('header-ussd-btn');
  if (ussdBtn && onOpenUssd) {
    ussdBtn.addEventListener('click', onOpenUssd);
  }

  // Botão para abrir a gaveta de histórico e envio de SMS
  const smsBtn = document.getElementById('header-sms-btn');
  if (smsBtn && onOpenSms) {
    smsBtn.addEventListener('click', onOpenSms);
  }

  // Botão para abrir o guia de protocolos de contingência
  const contingencyBtn = document.getElementById('header-contingency-btn');
  if (contingencyBtn && onOpenContingency) {
    contingencyBtn.addEventListener('click', onOpenContingency);
  }
};
