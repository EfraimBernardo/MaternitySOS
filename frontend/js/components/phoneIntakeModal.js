/**
 * ============================================================================
 * MODAL DE REGISTO TELEFÓNICO 114 (frontend/js/components/phoneIntakeModal.js)
 * ============================================================================
 * Abre um formulário rápido para o Operador da Central 114 registar uma chamada
 * de voz recebida pelo telefone de emergência, selecionando bairro, ponto de
 * referência e sinais clínicos de alerta.
 * ============================================================================
 */

// Cliente HTTP para enviar a nova ocorrência ao backend
import { api } from '../api.js';
// Proteção XSS
import { escapeHtml } from '../utils.js';
// Janela modal reutilizável
import { openModal } from './modal.js';

// Abre o modal de atendimento telefónico 114 e chama onCreated(ocorrencia) após gravar
export const openPhoneIntakeModal = ({ onCreated } = {}) => {
  // Estado local do formulário preenchido em tempo real conforme o operador digita
  const formData = {
    solicitante_nome: '',
    solicitante_telefone: '',
    gravida_cadastrada: true,
    municipio: 'Viana',
    bairro: 'Zango 2',
    rua: '',
    ponto_referencia: '',
    descricao_sintomas: '',
    sinais_alerta: [],
    prioridade_atribuida: 'Nível 1 - Vermelho',
    observacoes_chamada: '',
  };

  // Lista rápida de sinais obstétricos graves que o operador pode marcar com um clique
  const alertOptions = [
    'Hemorragia vaginal ativa',
    'Dor abdominal severa / em barra',
    'Bolsa rota com líquido escuro',
    'Sensação de expulsão / cabeça a sair',
    'Cefaleia violenta e visão turva',
    'Convulsões prévias / perda de sentidos',
  ];

  // Estrutura HTML do formulário dentro do modal
  const bodyHtml = `
    <form id="phone-intake-form" style="display: flex; flex-direction: column; gap: 16px;">
      <div id="phone-intake-error" style="display: none; background-color: var(--tint-red-bg); border: 1px solid var(--tint-red-border); color: var(--tint-red-text); padding: 10px 14px; border-radius: 6px; font-size: 13px;"></div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
        <div>
          <label style="display: block; font-size: 12px; font-weight: 600; color: var(--text-body); margin-bottom: 4px;">Nome do Solicitante / Grávida</label>
          <input type="text" id="pi-nome" placeholder="Ex: Teresa Sebastião" value="" style="width: 100%;" />
        </div>
        <div>
          <label style="display: block; font-size: 12px; font-weight: 600; color: var(--text-body); margin-bottom: 4px;">Telefone de Contacto *</label>
          <input type="text" id="pi-telefone" required placeholder="+244 9..." value="" style="width: 100%;" />
        </div>
      </div>

      <div style="background-color: var(--bg-subtle); padding: 14px; border-radius: 8px; border: 1px solid var(--border-subtle);">
        <span style="font-size: 12.5px; font-weight: 700; color: var(--text-main); display: block; margin-bottom: 10px;">Localização Informada (Viana / Zango / Luanda):</span>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 10px;">
          <div>
            <label style="display: block; font-size: 11.5px; color: var(--text-dim); margin-bottom: 4px;">Bairro / Zona *</label>
            <input type="text" id="pi-bairro" required placeholder="Ex: Zango 2, Zango 3, Estalagem" value="Zango 2" style="width: 100%;" />
          </div>
          <div>
            <label style="display: block; font-size: 11.5px; color: var(--text-dim); margin-bottom: 4px;">Rua / Zona</label>
            <input type="text" id="pi-rua" placeholder="Ex: Rua dos Comandos" value="" style="width: 100%;" />
          </div>
        </div>
        <div>
          <label style="display: block; font-size: 11.5px; color: var(--text-dim); margin-bottom: 4px;">Ponto de Referência Conhecido (Crucial para socorro em Luanda) *</label>
          <input type="text" id="pi-referencia" required placeholder="Ex: Próximo à Escola Primária ou Paragem de Táxis" value="" style="width: 100%;" />
        </div>
      </div>

      <div>
        <label style="display: block; font-size: 12px; font-weight: 600; color: var(--text-body); margin-bottom: 6px;">Sinais de Alerta Informados na Chamada:</label>
        <div id="pi-alerts-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
          ${alertOptions
            .map(
              (opt, idx) => `
            <div class="pi-alert-opt" data-idx="${idx}" style="padding: 8px 12px; border-radius: 6px; background-color: var(--bg-surface); border: 1px solid var(--border-strong); color: var(--text-body); font-size: 12px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 6px;">
              <span class="pi-alert-box">☐</span>
              <span>${escapeHtml(opt)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div>
        <label style="display: block; font-size: 12px; font-weight: 600; color: var(--text-body); margin-bottom: 4px;">Triagem Inicial por 5 Cores (TCC) *</label>
        <select id="pi-prioridade" style="width: 100%; margin-bottom: 10px;">
          <option value="Nível 1 - Vermelho" selected>🔴 Vermelho — Emergente (Atendimento Imediato)</option>
          <option value="Nível 2 - Laranja">🟠 Laranja — Muito Urgente (até 10 min)</option>
          <option value="Nível 3 - Amarelo">🟡 Amarelo — Urgente (até 60 min)</option>
          <option value="Nível 4 - Verde">🟢 Verde — Pouco Urgente (até 120 min)</option>
          <option value="Nível 5 - Azul">🔵 Azul — Não Urgente (Programado)</option>
        </select>

        <label style="display: block; font-size: 12px; font-weight: 600; color: var(--text-body); margin-bottom: 4px;">Descrição Clínica dos Sintomas / Relato do Chamador *</label>
        <textarea id="pi-sintomas" required rows="3" placeholder="Descreva o que a pessoa relata, tempo de sangramento ou dores..." style="width: 100%;"></textarea>
      </div>

      <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 10px;">
        <button type="button" id="pi-cancel-btn" style="padding: 10px 18px; background-color: var(--bg-panel); color: var(--text-muted); border-radius: 6px; font-size: 13px; font-weight: 600;">Cancelar</button>
        <button type="submit" id="pi-submit-btn" style="padding: 10px 22px; background-color: #DC2626; color: #FFFFFF; border-radius: 6px; font-size: 13.5px; font-weight: 700;">Registar Ocorrência 114</button>
      </div>
    </form>
  `;

  // Abre o modal e liga todos os eventos dos campos e botões dentro de onMount
  openModal({
    title: 'Call Center Integrado — Clínica Sagrada Esperança (114)',
    subtitle: 'Registo rápido de chamada obstétrica, triagem inicial por 5 cores e aviso prévio à equipa médica',
    maxWidth: '720px',
    bodyHtml,
    onMount: (container, handleClose) => {
      const form = container.querySelector('#phone-intake-form');
      const errorEl = container.querySelector('#phone-intake-error');
      const submitBtn = container.querySelector('#pi-submit-btn');
      const cancelBtn = container.querySelector('#pi-cancel-btn');

      // Sincroniza cada input de texto com o objeto formData
      container.querySelector('#pi-nome').addEventListener('input', (e) => {
        formData.solicitante_nome = e.target.value;
      });
      container.querySelector('#pi-telefone').addEventListener('input', (e) => {
        formData.solicitante_telefone = e.target.value;
      });
      container.querySelector('#pi-bairro').addEventListener('input', (e) => {
        formData.bairro = e.target.value;
      });
      container.querySelector('#pi-rua').addEventListener('input', (e) => {
        formData.rua = e.target.value;
      });
      container.querySelector('#pi-referencia').addEventListener('input', (e) => {
        formData.ponto_referencia = e.target.value;
      });
      container.querySelector('#pi-prioridade').addEventListener('change', (e) => {
        formData.prioridade_atribuida = e.target.value;
      });
      container.querySelector('#pi-sintomas').addEventListener('input', (e) => {
        formData.descricao_sintomas = e.target.value;
      });

      // Torna cada caixa de sinal de alerta clicável (marca/desmarca e atualiza estilos visuais)
      container.querySelectorAll('.pi-alert-opt').forEach((el) => {
        el.addEventListener('click', () => {
          const opt = alertOptions[parseInt(el.dataset.idx, 10)];
          const exists = formData.sinais_alerta.includes(opt);
          if (exists) {
            formData.sinais_alerta = formData.sinais_alerta.filter((x) => x !== opt);
          } else {
            formData.sinais_alerta.push(opt);
          }
          const checked = !exists;
          el.style.backgroundColor = checked ? 'var(--tint-red-bg)' : 'var(--bg-surface)';
          el.style.border = checked ? '1px solid #DC2626' : '1px solid var(--border-strong)';
          el.style.color = checked ? 'var(--tint-red-text)' : 'var(--text-body)';
          el.style.fontWeight = checked ? '700' : '500';
          el.querySelector('.pi-alert-box').textContent = checked ? '☑' : '☐';
        });
      });

      // Botão Cancelar fecha o modal
      cancelBtn.addEventListener('click', handleClose);

      // Submissão do formulário para criar a ocorrência via API
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errorEl.style.display = 'none';

        // Valida os campos mínimos necessários
        if (!formData.solicitante_telefone || !formData.descricao_sintomas || !formData.bairro || !formData.ponto_referencia) {
          errorEl.textContent = '⚠️ Telefone, sintomas, bairro e ponto de referência são obrigatórios.';
          errorEl.style.display = 'block';
          return;
        }

        // Desativa o botão enquanto envia para evitar cliques duplicados
        submitBtn.disabled = true;
        submitBtn.textContent = 'A registar...';
        try {
          const payload = {
            solicitante_nome: formData.solicitante_nome || 'Chamador Telefónico 114',
            solicitante_telefone: formData.solicitante_telefone,
            gravida_cadastrada: formData.gravida_cadastrada,
            descricao_sintomas: formData.descricao_sintomas,
            sinais_alerta: formData.sinais_alerta,
            municipio: formData.municipio,
            bairro: formData.bairro,
            rua: formData.rua,
            ponto_referencia: formData.ponto_referencia,
            observacoes_chamada: formData.observacoes_chamada,
            prioridade_atribuida: formData.prioridade_atribuida,
          };

          const res = await api.createPhoneIntake(payload);
          if (res.success) {
            if (onCreated) onCreated(res.ocorrencia);
            handleClose();
          }
        } catch (err) {
          errorEl.textContent = `⚠️ ${err.message || 'Falha ao registar chamada telefónica.'}`;
          errorEl.style.display = 'block';
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Registar Ocorrência 114';
        }
      });
    },
  });
};
