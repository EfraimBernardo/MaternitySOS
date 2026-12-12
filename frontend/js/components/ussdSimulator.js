/**
 * ============================================================================
 * SIMULADOR DE TELEMÓVEL USSD *114# (frontend/js/components/ussdSimulator.js)
 * ============================================================================
 * Desenha um telemóvel clássico com ecrã verde monocromático e teclado numérico
 * para demonstrar como uma gestante ou cidadão sem internet (rede 2G/GSM) pode
 * pedir socorro discando *114#. Comunica com POST /api/channels/ussd.
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Proteção XSS
import { escapeHtml } from '../utils.js';
// Modal genérico
import { openModal } from './modal.js';

// Abre o simulador USSD; recebe callback onOccurrenceCreated para atualizar listas se o fluxo terminar com pedido criado
export const openUssdSimulator = ({ onOccurrenceCreated } = {}) => {
  // Estado da sessão USSD atual (sessionId único por abertura usando timestamp)
  const state = {
    phoneNumber: '+244 923 000 114',
    sessionId: `sess_${Date.now()}`,
    screenText:
      'CLÍNICA SAGRADA ESPERANÇA (*114#)\n1. Estou grávida e preciso de ajuda\n2. Pedir ajuda para outra grávida\n3. Grávida não cadastrada — Emergência\n4. Sair',
    inputVal: '',
    isEnd: false,
    loading: false,
  };

  // Teclas físicas do teclado numérico de telemóvel
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

  // HTML simulando a carcaça do telefone, visor LCD verde, caixa de resposta e teclado 3x4
  const bodyHtml = `
    <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
      <div style="width: 320px; background-color: #0F172A; border-radius: 24px; padding: 20px 16px; border: 8px solid #334155; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.2);">
        <div style="width: 40px; height: 4px; background-color: #475569; border-radius: 2px; margin: 0 auto 12px;"></div>

        <div style="background-color: #C5D8B6; border: 2px solid #829C71; border-radius: 6px; padding: 12px; font-family: monospace; font-size: 12px; color: #1A2E1A; min-height: 170px; white-space: pre-wrap; box-shadow: inset 0 2px 4px rgba(0,0,0,0.15); display: flex; flex-direction: column; justify-content: space-between;">
          <div id="ussd-screen-text">${escapeHtml(state.screenText)}</div>
          <div id="ussd-loading-text" style="font-weight: bold; margin-top: 6px; display: none;">A processar...</div>
        </div>

        <div id="ussd-input-row" style="margin-top: 12px; display: flex; gap: 6px;">
          <input type="text" id="ussd-input" placeholder="Resposta..." value="" style="flex: 1; background-color: #1E293B; color: #FFFFFF; border: 1px solid #475569; border-radius: 4px; padding: 6px 10px; font-size: 13px;" />
          <button type="button" id="ussd-send-btn" style="background-color: #0284C7; color: #FFFFFF; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 700;">OK</button>
        </div>

        <div style="margin-top: 16px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;">
          ${keys
            .map(
              (k) => `
              <button type="button" class="ussd-key-btn" data-key="${k}" style="background-color: #1E293B; color: #CBD5E1; border: 1px solid #334155; padding: 8px 0; border-radius: 4px; font-size: 13px; font-weight: 600;">${k}</button>
            `
            )
            .join('')}
        </div>

        <div style="margin-top: 12px; display: flex; justify-content: space-between;">
          <button type="button" id="ussd-reset-btn" style="background-color: #DC2626; color: #FFFFFF; padding: 6px 12px; border-radius: 4px; font-size: 11px; font-weight: 700;">Reiniciar *114#</button>
          <button type="button" id="ussd-exit-btn" style="background-color: #334155; color: #CBD5E1; padding: 6px 12px; border-radius: 4px; font-size: 11px;">Sair</button>
        </div>
      </div>
    </div>
  `;

  openModal({
    title: 'Simulador de Canal USSD (*114# Luanda)',
    subtitle: 'Canal de telecomunicação sem dados móveis (2G/GSM) para acesso universal e inclusivo em Angola',
    maxWidth: '460px',
    bodyHtml,
    onMount: (container, handleClose) => {
      const screenEl = container.querySelector('#ussd-screen-text');
      const loadingEl = container.querySelector('#ussd-loading-text');
      const inputRow = container.querySelector('#ussd-input-row');
      const inputEl = container.querySelector('#ussd-input');
      const sendBtn = container.querySelector('#ussd-send-btn');
      const resetBtn = container.querySelector('#ussd-reset-btn');
      const exitBtn = container.querySelector('#ussd-exit-btn');

      // Atualiza o visor e os controlos conforme o estado atual
      const syncUi = () => {
        screenEl.textContent = state.screenText;
        loadingEl.style.display = state.loading ? 'block' : 'none';
        inputRow.style.display = state.isEnd ? 'none' : 'flex';
        inputEl.value = state.inputVal;
        sendBtn.disabled = state.loading;
      };

      // Envia a opção digitada ao backend USSD e mostra a próxima pergunta no visor
      const handleSend = async (valToSend) => {
        const textToSend = valToSend !== undefined ? valToSend : state.inputVal;
        if (!textToSend && !state.isEnd) return;

        state.loading = true;
        syncUi();
        try {
          const res = await api.sendUssd(state.sessionId, state.phoneNumber.replace(/\s+/g, ''), textToSend);
          state.screenText = res.message;
          state.isEnd = !!res.isEnd;
          state.inputVal = '';
          // Se a sessão terminou com criação de ocorrência, notifica o callback para atualizar a fila
          if (res.isEnd && onOccurrenceCreated) {
            onOccurrenceCreated();
          }
        } catch (err) {
          state.screenText = `Erro de rede USSD: ${err.message}`;
        } finally {
          state.loading = false;
          syncUi();
        }
      };

      // Reinicia a sessão discando *114# novamente
      const handleReset = async () => {
        state.loading = true;
        syncUi();
        try {
          const res = await api.sendUssd(state.sessionId, state.phoneNumber.replace(/\s+/g, ''), '*114#');
          state.screenText = res.message;
          state.isEnd = false;
          state.inputVal = '';
        } catch (err) {
          state.screenText = `Erro: ${err.message}`;
        } finally {
          state.loading = false;
          syncUi();
        }
      };

      // Eventos do campo de entrada, tecla Enter, botão OK e botões numéricos virtuais
      inputEl.addEventListener('input', (e) => {
        state.inputVal = e.target.value;
      });
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleSend();
        }
      });
      sendBtn.addEventListener('click', () => handleSend());

      // Ao clicar numa tecla do telemóvel virtual, acrescenta o dígito ao campo de resposta
      container.querySelectorAll('.ussd-key-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!state.isEnd) {
            state.inputVal += btn.dataset.key;
            inputEl.value = state.inputVal;
            inputEl.focus();
          }
        });
      });

      resetBtn.addEventListener('click', handleReset);
      exitBtn.addEventListener('click', handleClose);
    },
  });
};
