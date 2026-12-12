/**
 * ============================================================================
 * GAVETA / MODAL DE MENSAGENS SMS (frontend/js/components/smsLogDrawer.js)
 * ============================================================================
 * Permite visualizar as mensagens SMS automáticas e manuais enviadas pelo
 * sistema (confirmação de pedido, despacho da ambulância, ponto de encontro)
 * e simular o envio de um novo SMS pela Central 114.
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Proteção XSS e formatação de hora
import { escapeHtml, formatTimePt } from '../utils.js';
// Modal genérico
import { openModal } from './modal.js';

// Abre o modal com o formulário de disparo e o histórico de mensagens SMS
export const openSmsLogDrawer = () => {
  // Estado interno deste modal
  const state = {
    messages: [],
    loading: true,
    targetPhone: '+244 923 456 789',
    content: '',
    sending: false,
  };

  // HTML inicial com formulário de envio em cima e lista de mensagens em baixo
  const bodyHtml = `
    <div style="display: flex; flex-direction: column; gap: 18px;">
      <form id="sms-send-form" style="background-color: var(--bg-subtle); padding: 16px; border-radius: 8px; border: 1px solid var(--border-subtle);">
        <h4 style="font-size: 13px; font-weight: 700; color: var(--text-main); margin-bottom: 10px;">Simular Disparo de SMS de Emergência:</h4>
        <div style="display: grid; grid-template-columns: 1fr 2fr auto; gap: 10px; align-items: flex-end;">
          <div>
            <label style="display: block; font-size: 11.5px; color: var(--text-dim); margin-bottom: 4px;">Telefone (+244)</label>
            <input type="text" id="sms-phone-input" value="${escapeHtml(state.targetPhone)}" style="width: 100%; font-size: 13px; padding: 8px 10px;" />
          </div>
          <div>
            <label style="display: block; font-size: 11.5px; color: var(--text-dim); margin-bottom: 4px;">Texto da Mensagem</label>
            <input type="text" id="sms-content-input" placeholder="Ex: Ambulância a caminho..." value="" style="width: 100%; font-size: 13px; padding: 8px 10px;" />
          </div>
          <button type="submit" id="sms-submit-btn" style="background-color: #0284C7; color: #FFFFFF; padding: 9px 16px; border-radius: 6px; font-size: 13px; font-weight: 700;">Enviar SMS</button>
        </div>
      </form>

      <div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <span id="sms-count-label" style="font-size: 13px; font-weight: 700; color: var(--text-main);">Histórico Recente de Notificações SMS (0)</span>
          <button type="button" id="sms-refresh-btn" style="font-size: 12px; color: var(--primary); font-weight: 600;">↻ Atualizar</button>
        </div>
        <div id="sms-list-container">
          <div style="padding: 20px; text-align: center; color: var(--text-dim); font-size: 13px;">A carregar histórico...</div>
        </div>
      </div>
    </div>
  `;

  openModal({
    title: 'Gateway de Mensagens SMS (Notificações Luanda)',
    subtitle: 'Registo de notificações automáticas enviadas para grávidas, familiares e equipas hospitalares',
    maxWidth: '680px',
    bodyHtml,
    onMount: (container) => {
      const formEl = container.querySelector('#sms-send-form');
      const phoneInput = container.querySelector('#sms-phone-input');
      const contentInput = container.querySelector('#sms-content-input');
      const submitBtn = container.querySelector('#sms-submit-btn');
      const countLabel = container.querySelector('#sms-count-label');
      const refreshBtn = container.querySelector('#sms-refresh-btn');
      const listContainer = container.querySelector('#sms-list-container');

      // Atualiza o DOM da lista de mensagens consoante state.loading e state.messages
      const renderMessages = () => {
        countLabel.textContent = `Histórico Recente de Notificações SMS (${state.messages.length})`;
        if (state.loading) {
          listContainer.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--text-dim); font-size: 13px;">A carregar histórico...</div>`;
          return;
        }
        if (state.messages.length === 0) {
          listContainer.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--text-faint); font-size: 13px;">Nenhum SMS registado ainda.</div>`;
          return;
        }
        listContainer.innerHTML = `
          <div style="max-height: 340px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;">
            ${state.messages
              .map(
                (sms) => `
              <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px;">
                <div style="display: flex; justify-content: space-between; font-size: 11.5px; color: var(--text-dim);">
                  <span>Para: <strong style="color: var(--text-main);">${escapeHtml(sms.telefone_destino)}</strong></span>
                  <span>${escapeHtml(formatTimePt(sms.created_at || sms.criado_em))}</span>
                </div>
                <p style="font-size: 13px; color: var(--text-strong); line-height: 1.4;">${escapeHtml(sms.conteudo)}</p>
                <div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--text-faint); margin-top: 2px;">
                  <span>Canal: ${escapeHtml(sms.canal || sms.tipo || 'SMS')}</span>
                  <span style="color: var(--tint-green-strong); font-weight: 600;">✓ Entregue (Simulação)</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `;
      };

      // Busca os registos de SMS mais recentes no backend
      const fetchLogs = async () => {
        state.loading = true;
        renderMessages();
        try {
          const res = await api.getSmsLogs();
          if (res.success) {
            state.messages = res.mensagens || [];
          }
        } catch (err) {
          console.error('Falha ao carregar logs SMS:', err);
        } finally {
          state.loading = false;
          renderMessages();
        }
      };

      // Atualiza os campos em memória ao digitar
      phoneInput.addEventListener('input', (e) => {
        state.targetPhone = e.target.value;
      });
      contentInput.addEventListener('input', (e) => {
        state.content = e.target.value;
      });
      refreshBtn.addEventListener('click', fetchLogs);

      // Envia um novo SMS manual/simulado para o backend e recarrega a lista
      formEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!state.content.trim()) return;

        state.sending = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'A enviar...';
        try {
          await api.sendSms({
            telefone_destino: state.targetPhone.replace(/\s+/g, ''),
            conteudo: state.content.trim(),
          });
          state.content = '';
          contentInput.value = '';
          await fetchLogs();
        } catch (err) {
          alert(`Erro: ${err.message}`);
        } finally {
          state.sending = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Enviar SMS';
        }
      });

      // Carrega o histórico imediatamente ao abrir o modal
      fetchLogs();
    },
  });
};
