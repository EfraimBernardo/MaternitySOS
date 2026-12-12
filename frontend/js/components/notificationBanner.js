/**
 * ============================================================================
 * BANNER DE NOTIFICAÇÕES EM TEMPO REAL (notificationBanner.js)
 * ============================================================================
 * Desenha os cartões flutuantes de alerta no canto superior direito (#notification-root)
 * sempre que o Socket.IO recebe um evento 'supervisor:alert' (ex: zona de acesso
 * impossível ou suspeita de trote).
 * ============================================================================
 */

// Lê os alertas em memória e permite dispensá-los
import { getAlerts, dismissAlert } from '../socket.js';
// Proteção XSS e formatação da hora
import { escapeHtml, formatTimePt } from '../utils.js';

// Renderiza todos os alertas ativos no #notification-root
export const renderNotificationBanner = () => {
  const root = document.getElementById('notification-root');
  if (!root) return;

  // Obtém a lista de alertas ativos do socket.js
  const alerts = getAlerts();
  // Se não houver alertas, esvazia o contentor e sai
  if (!alerts || alerts.length === 0) {
    root.innerHTML = '';
    return;
  }

  // Gera um cartão vermelho destacado para cada alerta
  const cardsHtml = alerts
    .map(
      (alert) => `
      <div style="background-color: var(--bg-surface); border: 1px solid var(--tint-red-border-soft); border-left: 5px solid #DC2626; border-radius: 10px; padding: 14px 18px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.04);">
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <span style="font-size: 11.5px; font-weight: 800; color: var(--tint-red-strong); letter-spacing: 0.04em; text-transform: uppercase;">${escapeHtml(alert.tipo === 'SINAIS_VITAIS_CRITICOS' || alert.tipo === 'TRIAGEM_CRITICA' || alert.tipo === 'ALERTA_CLINICO_CRITICO' || alert.tipo === 'AVISO_PREVIO_CRITICO' ? 'ALERTA CLÍNICO AUTOMÁTICO — CLÍNICA SAGRADA ESPERANÇA' : 'ALERTA OPERACIONAL DE REGULAÇÃO')}</span>
          <button type="button" class="dismiss-alert-btn" data-alert-id="${escapeHtml(alert.id)}" style="color: var(--text-faint); font-size: 15px; line-height: 1; padding: 2px 6px;">✕</button>
        </div>
        <p style="font-size: 13.5px; color: var(--text-main); margin-top: 6px; font-weight: 600; line-height: 1.45;">${escapeHtml(alert.motivo || alert.message || 'Novo alerta registado.')}</p>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px; font-size: 11px; color: var(--text-dim);">
          <span>Protocolo: ${escapeHtml(alert.protocolo_codigo || alert.protocolo || 'N/A')}</span>
          <span>${escapeHtml(formatTimePt(alert.timestamp))}</span>
        </div>
      </div>
    `
    )
    .join('');

  // Posiciona a pilha de cartões fixa no canto superior direito
  root.innerHTML = `
    <div style="position: fixed; top: 74px; right: 20px; z-index: 90; display: flex; flex-direction: column; gap: 10px; max-width: 440px; width: calc(100% - 40px);">
      ${cardsHtml}
    </div>
  `;

  // Liga o botão '✕' de cada cartão para remover o alerta correspondente
  root.querySelectorAll('.dismiss-alert-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      dismissAlert(btn.dataset.alertId);
    });
  });
};
