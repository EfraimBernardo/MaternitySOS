/**
 * ============================================================================
 * PAINEL DO OPERADOR CALL CENTER 114 (frontend/js/views/callCenter.js)
 * ============================================================================
 * Mesa de trabalho do operador da Central 114:
 * - À esquerda: Fila de ocorrências ordenadas por gravidade (L1 -> L2 -> L3) e
 *   tempo de espera em minutos.
 * - À direita: Painel detalhado da ocorrência selecionada para executar:
 *   1. Triagem Clínica (Etapa 3).
 *   2. Despacho de Ambulância (Etapa 4).
 *   3. Encaminhamento e Aviso Prévio à Maternidade (Etapa 5).
 *   4. Sinalização de suspeita de trote para o Supervisor.
 * - No topo: Botão de estado de turno e botão "Atender Chamada 114".
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Subscrição de eventos em tempo real
import { subscribeSocket } from '../socket.js';
// Proteção XSS e cálculo de minutos de espera
import { escapeHtml, calculateWaitMinutes } from '../utils.js';
// Componentes visuais (badges e barra de 6 etapas)
import {
  renderPriorityBadge,
  renderStatusBadge,
  renderRoadAccessibilityBadge,
  renderLifecycleStepTracker,
} from '../components/badges.js';
// Modal para registar chamada telefónica verbal 114
import { openPhoneIntakeModal } from '../components/phoneIntakeModal.js';

// Monta a mesa de operações do Call Center 114
export const mountCallCenterDashboard = (container, { user }) => {
  // Estado reativo local da mesa do operador
  const state = {
    occurrences: [],
    selectedOccurrence: null,
    ambulances: [],
    maternities: [],
    loading: true,
    shiftStatus: 'Disponível',
    triagePriority: 'Nível 1 - Vermelho',
    triageUrgencyType: 'Hemorragia obstétrica',
    triageGuidance: '',
    triageJustification: '',
    selectedAmbulanceId: '',
    selectedMaternityId: '1',
    suspiciousReason: '',
    actionLoading: false,
  };

  let unmounted = false;

  // Sincroniza ocorrências, ambulâncias e maternidades em paralelo com o servidor
  const loadAllData = async () => {
    try {
      const [ocRes, ambRes, matRes] = await Promise.all([
        api.getOccurrences(),
        api.getAmbulances(),
        api.getMaternities(),
      ]);

      if (unmounted) return;

      if (ocRes.success) {
        state.occurrences = ocRes.ocorrencias || [];
        if (!state.selectedOccurrence && state.occurrences.length > 0) {
          state.selectedOccurrence = state.occurrences[0];
          state.triagePriority = state.selectedOccurrence.prioridade || 'Nível 1 - Vermelho';
          state.triageUrgencyType = state.selectedOccurrence.tipo_urgencia_obstetrica || 'Hemorragia obstétrica';
          state.triageGuidance = state.selectedOccurrence.orientacao_call_center || '';
        } else if (state.selectedOccurrence) {
          const updatedSelected = state.occurrences.find((o) => o.id === state.selectedOccurrence.id);
          if (updatedSelected) state.selectedOccurrence = updatedSelected;
        }
      }
      if (ambRes.success) state.ambulances = ambRes.ambulancias || [];
      if (matRes.success) state.maternities = matRes.maternidades || [];
    } catch (err) {
      console.error('Falha ao sincronizar dados da central:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  // Ao clicar num cartão da fila, busca os detalhes completos dessa ocorrência (incluindo histórico/SMS)
  const handleSelectOccurrence = async (oc) => {
    try {
      const res = await api.getOccurrenceById(oc.id);
      if (unmounted) return;
      if (res.success) {
        state.selectedOccurrence = res.ocorrencia;
        state.triagePriority = res.ocorrencia.prioridade || 'Nível 1 - Vermelho';
        state.triageUrgencyType = res.ocorrencia.tipo_urgencia_obstetrica || 'Hemorragia obstétrica';
        state.triageGuidance = res.ocorrencia.orientacao_call_center || '';
      }
    } catch (_) {
      state.selectedOccurrence = oc;
    }
    render();
  };

  // Etapa 3: Triagem por 5 Cores + Tipo de Urgência + Orientação do Call Center
  const handleValidateTriage = async () => {
    if (!state.selectedOccurrence) return;
    state.actionLoading = true;
    render();
    try {
      await api.validateTriage(state.selectedOccurrence.id, {
        prioridade: state.triagePriority,
        tipo_urgencia_obstetrica: state.triageUrgencyType,
        orientacao_call_center: state.triageGuidance,
        justificativa_prioridade: state.triageJustification || `Triagem 5 Cores (${state.triagePriority}) validada pelo Call Center da Clínica Sagrada Esperança.`,
      });
      state.triageJustification = '';
      await loadAllData();
    } catch (err) {
      alert(`Erro na validação de triagem: ${err.message}`);
    } finally {
      state.actionLoading = false;
      if (!unmounted) render();
    }
  };

  // Etapa 4: Despacha a ambulância escolhida no <select> para a ocorrência selecionada
  const handleDispatchAmbulance = async () => {
    if (!state.selectedOccurrence || !state.selectedAmbulanceId) return;
    state.actionLoading = true;
    render();
    try {
      await api.dispatchAmbulance(state.selectedOccurrence.id, {
        ambulancia_id: parseInt(state.selectedAmbulanceId, 10),
      });
      await loadAllData();
    } catch (err) {
      alert(`Erro no despacho de ambulância: ${err.message}`);
    } finally {
      state.actionLoading = false;
      if (!unmounted) render();
    }
  };

  // Etapa 5: Encaminha a ocorrência para a maternidade selecionada e envia aviso prévio
  const handleReferMaternity = async () => {
    if (!state.selectedOccurrence || !state.selectedMaternityId) return;
    state.actionLoading = true;
    render();
    try {
      await api.referToMaternity(state.selectedOccurrence.id, {
        maternidade_id: parseInt(state.selectedMaternityId, 10),
        comunicacao_previa: true,
      });
      await loadAllData();
    } catch (err) {
      alert(`Erro no encaminhamento hospitalar: ${err.message}`);
    } finally {
      state.actionLoading = false;
      if (!unmounted) render();
    }
  };

  // Sinaliza uma ocorrência como suspeita de trote para revisão humana do Supervisor
  const handleFlagSuspicious = async () => {
    if (!state.selectedOccurrence || !state.suspiciousReason.trim()) return;
    state.actionLoading = true;
    render();
    try {
      await api.flagSuspicious(state.selectedOccurrence.id, {
        motivo_suspeita: state.suspiciousReason,
      });
      state.suspiciousReason = '';
      await loadAllData();
    } catch (err) {
      alert(`Erro ao sinalizar suspeita: ${err.message}`);
    } finally {
      state.actionLoading = false;
      if (!unmounted) render();
    }
  };

  // Desenha a coluna direita com os detalhes clínicos e botões de ação da ocorrência selecionada
  const renderDetailPanel = (sel) => {
    if (!sel) {
      return `
        <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); padding: 40px; text-align: center; color: var(--text-dim); border-radius: 12px; font-size: 14px;">
          Selecione uma ocorrência na fila para visualizar os dados clínicos e conduzir as ações operacionais.
        </div>
      `;
    }

    // Exibe condições pré-natais se a grávida for cadastrada e tiver fatores de risco registados
    const condicoesHtml =
      sel.condicoes_clinicas && sel.condicoes_clinicas.length > 0
        ? `<div style="font-size: 12px; color: var(--tint-amber-strong); font-weight: 600;">Condições Pré-Natais: ${escapeHtml(sel.condicoes_clinicas.join(', '))}</div>`
        : '';

    // Opções do seletor de ambulâncias mostrando código, instituição e estado atual
    const ambulanceOptionsHtml = state.ambulances
      .map(
        (amb) =>
          `<option value="${escapeHtml(amb.id)}" ${String(state.selectedAmbulanceId) === String(amb.id) ? 'selected' : ''}>${escapeHtml(
            amb.codigo_identificacao
          )} (${escapeHtml(amb.instituicao)}) — ${escapeHtml(amb.estado_operacional)}</option>`
      )
      .join('');

    // Opções do seletor de maternidades mostrando sigla e camas obstétricas livres em tempo real
    const maternityOptionsHtml = state.maternities
      .map(
        (m) =>
          `<option value="${escapeHtml(m.id)}" ${String(state.selectedMaternityId) === String(m.id) ? 'selected' : ''}>${escapeHtml(
            m.nome
          )} (${escapeHtml(m.sigla)}) — ${escapeHtml(m.camas_obstetricas_livres)} camas livres</option>`
      )
      .join('');

    return `
      <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 18px; box-shadow: var(--shadow-xs);">
        <div style="border-bottom: 1px solid var(--border-subtle); padding-bottom: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
            <div>
              <span style="font-size: 11px; color: var(--primary); font-weight: 800; letter-spacing: 0.04em;">PAINEL DETALHADO DA OCORRÊNCIA</span>
              <h3 style="font-size: 20px; font-weight: 800; color: var(--text-main); margin-top: 2px;">${escapeHtml(sel.protocolo_codigo)}</h3>
              <div style="font-size: 13px; color: var(--text-dim); margin-top: 3px;">
                Solicitante: <strong>${escapeHtml(sel.solicitante_nome)}</strong> (${escapeHtml(sel.solicitante_telefone)}) | Canal: ${escapeHtml(sel.canal_entrada)}
              </div>
            </div>
            <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
              ${renderPriorityBadge(sel.prioridade)}
              ${renderStatusBadge(sel.estado_ocorrencia)}
            </div>
          </div>

          <div style="margin-top: 14px;">
            ${renderLifecycleStepTracker(sel.etapa_atual, sel.estado_ocorrencia)}
          </div>
        </div>

        <div style="background-color: var(--bg-subtle); padding: 16px; border-radius: 10px; border: 1px solid var(--border-subtle);">
          <div style="font-size: 12.5px; font-weight: 700; color: var(--primary); margin-bottom: 8px;">Sintomas e Descrição da Emergência:</div>
          <p style="font-size: 14px; color: var(--text-main); line-height: 1.5; margin-bottom: 10px; font-weight: 600;">${escapeHtml(sel.descricao_sintomas)}</p>
          ${condicoesHtml}
        </div>

        <div style="background-color: var(--bg-subtle); padding: 16px; border-radius: 10px; border: 1px solid var(--border-subtle);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
            <span style="font-size: 12.5px; font-weight: 700; color: var(--primary);">Localização e Acessibilidade (Viana / Zango):</span>
            ${renderRoadAccessibilityBadge(sel.classificacao_acesso_local, sel.ponto_encontro_coordenadas)}
          </div>
          <div style="font-size: 13px; color: var(--text-body);">Bairro/Zona: <strong>${escapeHtml(sel.bairro)}</strong> (${escapeHtml(sel.municipio || 'Viana')}) | Rua: ${escapeHtml(sel.rua || 'Não indicada')}</div>
          <div style="font-size: 13px; color: var(--text-body); margin-top: 3px;">Ponto de Referência: <strong>${escapeHtml(sel.ponto_referencia)}</strong></div>
          ${
            sel.equipas_alertadas && sel.equipas_alertadas.length > 0
              ? `<div style="margin-top: 8px; font-size: 12px; color: var(--tint-red-strong); font-weight: 700;">🔔 Equipas Alertadas: ${escapeHtml(sel.equipas_alertadas.join(' • '))}</div>`
              : ''
          }
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px;">
          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
            <div style="font-size: 13px; font-weight: 700; color: var(--text-main); margin-bottom: 8px;">1. Triagem Obstétrica por 5 Cores (TCC)</div>
            <select id="cc-triage-select" style="width: 100%; margin-bottom: 8px; font-size: 13px; padding: 8px 10px;">
              <option value="Nível 1 - Vermelho" ${state.triagePriority === 'Nível 1 - Vermelho' ? 'selected' : ''}>🔴 Vermelho — Emergente (Imediato)</option>
              <option value="Nível 2 - Laranja" ${state.triagePriority === 'Nível 2 - Laranja' ? 'selected' : ''}>🟠 Laranja — Muito Urgente (até 10 min)</option>
              <option value="Nível 3 - Amarelo" ${state.triagePriority === 'Nível 3 - Amarelo' ? 'selected' : ''}>🟡 Amarelo — Urgente (até 60 min)</option>
              <option value="Nível 4 - Verde" ${state.triagePriority === 'Nível 4 - Verde' ? 'selected' : ''}>🟢 Verde — Pouco Urgente (até 120 min)</option>
              <option value="Nível 5 - Azul" ${state.triagePriority === 'Nível 5 - Azul' ? 'selected' : ''}>🔵 Azul — Não Urgente (Programado)</option>
            </select>
            <select id="cc-urgency-type-select" style="width: 100%; margin-bottom: 8px; font-size: 12.5px; padding: 7px 10px;">
              <option value="Hemorragia obstétrica" ${state.triageUrgencyType === 'Hemorragia obstétrica' ? 'selected' : ''}>Tipo: Hemorragia obstétrica</option>
              <option value="Pré-eclâmpsia e eclâmpsia" ${state.triageUrgencyType === 'Pré-eclâmpsia e eclâmpsia' ? 'selected' : ''}>Tipo: Pré-eclâmpsia e eclâmpsia</option>
              <option value="Ruptura prematura de membranas" ${state.triageUrgencyType === 'Ruptura prematura de membranas' ? 'selected' : ''}>Tipo: Ruptura prematura de membranas</option>
              <option value="Trabalho de parto prematuro" ${state.triageUrgencyType === 'Trabalho de parto prematuro' ? 'selected' : ''}>Tipo: Trabalho de parto prematuro</option>
              <option value="Sofrimento fetal" ${state.triageUrgencyType === 'Sofrimento fetal' ? 'selected' : ''}>Tipo: Sofrimento fetal</option>
              <option value="Infecção grave na gravidez" ${state.triageUrgencyType === 'Infecção grave na gravidez' ? 'selected' : ''}>Tipo: Infecção grave na gravidez</option>
              <option value="Trabalho de parto activo / Avaliação" ${state.triageUrgencyType === 'Trabalho de parto activo / Avaliação' ? 'selected' : ''}>Tipo: Trabalho de parto activo / Avaliação</option>
            </select>
            <input type="text" id="cc-triage-guidance" placeholder="Orientação à gestante até chegar à clínica..." value="${escapeHtml(state.triageGuidance)}" style="width: 100%; margin-bottom: 8px; font-size: 12.5px; padding: 8px 10px;" />
            <input type="text" id="cc-triage-just" placeholder="Justificativa clínica da triagem..." value="${escapeHtml(state.triageJustification)}" style="width: 100%; margin-bottom: 8px; font-size: 12.5px; padding: 8px 10px;" />
            <button type="button" id="cc-triage-btn" ${state.actionLoading ? 'disabled' : ''} style="width: 100%; background-color: #0284C7; color: #FFFFFF; padding: 8px 14px; border-radius: 6px; font-size: 13px; font-weight: 700;">Confirmar Triagem &amp; Alertar Equipas</button>
          </div>

          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
            <div style="font-size: 13px; font-weight: 700; color: var(--text-main); margin-bottom: 8px;">2. Despacho de Viatura da Clínica</div>
            <select id="cc-amb-select" style="width: 100%; margin-bottom: 8px; font-size: 13px; padding: 8px 10px;">
              <option value="">Selecione a viatura...</option>
              ${ambulanceOptionsHtml}
            </select>
            <button type="button" id="cc-dispatch-btn" ${state.actionLoading || !state.selectedAmbulanceId ? 'disabled' : ''} style="width: 100%; background-color: #DC2626; color: #FFFFFF; padding: 8px 14px; border-radius: 6px; font-size: 13px; font-weight: 700;">Despachar Viatura</button>
            <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border-subtle);">
              <div style="font-size: 12.5px; font-weight: 700; color: var(--text-main); margin-bottom: 6px;">3. Aviso Prévio à Clínica / Urgência</div>
              <select id="cc-mat-select" style="width: 100%; margin-bottom: 8px; font-size: 12.5px; padding: 8px 10px;">
                <option value="">Selecione a unidade...</option>
                ${maternityOptionsHtml}
              </select>
              <button type="button" id="cc-refer-btn" ${state.actionLoading || !state.selectedMaternityId ? 'disabled' : ''} style="width: 100%; background-color: #059669; color: #FFFFFF; padding: 8px 14px; border-radius: 6px; font-size: 13px; font-weight: 700;">Enviar Aviso Prévio à Equipa</button>
            </div>
          </div>
        </div>

        <div style="border-top: 1px solid var(--border-subtle); padding-top: 12px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <input type="text" id="cc-suspicious-input" placeholder="Motivo de suspeita (para revisão do supervisor)..." value="${escapeHtml(state.suspiciousReason)}" style="flex: 1; min-width: 220px; font-size: 12.5px; padding: 7px 10px;" />
          <button type="button" id="cc-suspicious-btn" ${state.actionLoading || !state.suspiciousReason.trim() ? 'disabled' : ''} style="background-color: var(--tint-red-bg); color: var(--tint-red-strong); padding: 7px 14px; border-radius: 6px; font-size: 12px; font-weight: 700; border: 1px solid var(--tint-red-border);">Sinalizar Suspeita</button>
        </div>
      </div>
    `;
  };

  // Renderiza o ecrã completo da Central 114 preservando a posição do scroll da fila e foco do teclado
  const render = () => {
    const activeElId = document.activeElement?.id || null;
    const selStart = document.activeElement?.selectionStart ?? null;
    const selEnd = document.activeElement?.selectionEnd ?? null;
    const queueListEl = container.querySelector('#cc-queue-list');
    const prevQueueScroll = queueListEl ? queueListEl.scrollTop : 0;

    // Filtra quantas viaturas estão livres neste momento
    const freeAmbulances = state.ambulances.filter((a) => a.estado_operacional === 'Livre');

    // Botões de estado do operador no turno atual
    const shiftButtons = ['Disponível', 'Em atendimento', 'Pausa Técnica']
      .map((st) => {
        const isCurrent = state.shiftStatus === st;
        const bg = isCurrent
          ? st === 'Disponível'
            ? 'var(--tint-green-bg)'
            : st === 'Em atendimento'
            ? 'var(--tint-amber-bg)'
            : 'var(--bg-panel)'
          : 'var(--bg-surface)';
        const color = isCurrent
          ? st === 'Disponível'
            ? 'var(--tint-green-strong)'
            : st === 'Em atendimento'
            ? 'var(--tint-amber-strong)'
            : 'var(--text-muted)'
          : 'var(--text-dim)';
        const border = isCurrent ? '1px solid currentColor' : '1px solid var(--border-strong)';
        return `<button type="button" class="cc-shift-btn" data-status="${escapeHtml(st)}" style="padding: 5px 12px; border-radius: 6px; font-size: 12px; font-weight: ${isCurrent ? '700' : '500'}; min-height: 32px; background-color: ${bg}; color: ${color}; border: ${border};">${escapeHtml(st)}</button>`;
      })
      .join('');

    // Cartões clicáveis da fila de prioridades (coluna esquerda)
    const queueCardsHtml = state.occurrences
      .map((oc) => {
        const isSelected = state.selectedOccurrence?.id === oc.id;
        const waitMins = calculateWaitMinutes(oc.tempo_inicio);
        return `
          <div class="cc-occ-item" data-id="${escapeHtml(oc.id)}" style="background-color: ${isSelected ? 'var(--tint-blue-bg)' : 'var(--bg-subtle)'}; border: ${isSelected ? '2px solid #0284C7' : '1px solid var(--border-subtle)'}; border-radius: 8px; padding: 14px 16px; cursor: pointer; transition: all 0.15s ease;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; gap: 8px;">
              <div>
                <span class="tabular-nums" style="font-size: 14.5px; font-weight: 800; color: var(--text-main);">${escapeHtml(oc.protocolo_codigo)}</span>
                <span style="font-size: 12px; color: var(--text-dim); margin-left: 8px;">via ${escapeHtml(oc.canal_entrada)}</span>
              </div>
              ${renderPriorityBadge(oc.prioridade)}
            </div>

            <div style="font-size: 14px; color: var(--text-strong); margin-bottom: 6px; font-weight: 700;">
              ${escapeHtml(oc.gravida_nome || oc.solicitante_nome)}${oc.gravida_semanas ? ` (${escapeHtml(oc.gravida_semanas)} semanas)` : ''}
            </div>

            <div style="font-size: 12.5px; color: var(--text-dim); margin-bottom: 10px;">
              Zona: <strong style="color: var(--text-main);">${escapeHtml(oc.bairro)}</strong> (${escapeHtml(oc.ponto_referencia)})
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px;">
              ${renderStatusBadge(oc.estado_ocorrencia)}
              <span class="tabular-nums" style="color: ${waitMins > 15 ? '#DC2626' : 'var(--text-dim)'}; font-weight: 600;">
                Espera: <strong>${waitMins} min</strong>
              </span>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="max-width: 1600px; margin: 0 auto; padding: 24px 28px;">
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 16px 24px; margin-bottom: 24px; gap: 16px; box-shadow: var(--shadow-xs);">
          <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
            <div>
              <span style="font-size: 11px; color: var(--primary); font-weight: 800; letter-spacing: 0.04em;">CALL CENTER INTEGRADO — CLÍNICA SAGRADA ESPERANÇA (ZANGO 2)</span>
              <h2 style="font-size: 20px; font-weight: 800; color: var(--text-main); margin-top: 2px;">Operador / Triagem: ${escapeHtml(user.nome)}</h2>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; margin-left: 8px; flex-wrap: wrap;">
              <span style="font-size: 12.5px; color: var(--text-dim); font-weight: 600;">Estado:</span>
              ${shiftButtons}
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 12px;">
            <button type="button" id="cc-open-phone-btn" style="padding: 10px 18px; border-radius: 8px; background-color: #DC2626; color: #FFFFFF; font-size: 13.5px; font-weight: 700; display: flex; align-items: center; gap: 8px; min-height: 40px; box-shadow: 0 2px 4px rgba(220, 38, 38, 0.2);">
              <span style="font-size: 15px;">☎</span> Atender Chamada 114
            </button>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: minmax(380px, 1.05fr) minmax(460px, 1.45fr); gap: 22px;">
          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 20px; display: flex; flex-direction: column; box-shadow: var(--shadow-xs);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--border-subtle);">
              <h3 style="font-size: 15px; font-weight: 800; color: var(--text-main);">Fila Operacional por Prioridade (${state.occurrences.length})</h3>
              <span style="font-size: 12.5px; color: var(--text-dim);">Ambulâncias Livres: <strong style="color: var(--tint-green-strong);">${freeAmbulances.length}</strong> de ${state.ambulances.length}</span>
            </div>

            <div id="cc-queue-list" style="display: flex; flex-direction: column; gap: 10px; overflow-y: auto; max-height: 760px;">
              ${queueCardsHtml}
            </div>
          </div>

          <div>
            ${renderDetailPanel(state.selectedOccurrence)}
          </div>
        </div>
      </div>
    `;

    // Restaura a posição anterior da barra de rolagem da fila
    const newQueueList = container.querySelector('#cc-queue-list');
    if (newQueueList) newQueueList.scrollTop = prevQueueScroll;

    bindEvents();

    // Restaura o foco do teclado caso o utilizador estivesse a digitar durante uma atualização Socket.IO
    if (activeElId) {
      const el = container.querySelector(`#${activeElId}`);
      if (el) {
        el.focus();
        if (selStart !== null && typeof el.setSelectionRange === 'function') {
          try {
            el.setSelectionRange(selStart, selEnd);
          } catch (_) {}
        }
      }
    }
  };

  // Liga todos os ouvintes de clique e entrada de dados desta vista
  const bindEvents = () => {
    // Botões de estado do turno (Disponível / Em atendimento / Pausa Técnica)
    container.querySelectorAll('.cc-shift-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shiftStatus = btn.dataset.status;
        api.updateMyShiftStatus(state.shiftStatus).catch(() => {});
        render();
      });
    });

    // Botão que abre o modal de atendimento telefónico verbal 114
    container.querySelector('#cc-open-phone-btn')?.addEventListener('click', () => {
      openPhoneIntakeModal({ onCreated: loadAllData });
    });

    // Clique em qualquer ocorrência da fila para a abrir no painel direito
    container.querySelectorAll('.cc-occ-item').forEach((card) => {
      card.addEventListener('click', () => {
        const oc = state.occurrences.find((o) => String(o.id) === String(card.dataset.id));
        if (oc) handleSelectOccurrence(oc);
      });
    });

    // Controlos de Triagem (Etapa 3)
    container.querySelector('#cc-triage-select')?.addEventListener('change', (e) => {
      state.triagePriority = e.target.value;
    });
    container.querySelector('#cc-urgency-type-select')?.addEventListener('change', (e) => {
      state.triageUrgencyType = e.target.value;
    });
    container.querySelector('#cc-triage-guidance')?.addEventListener('input', (e) => {
      state.triageGuidance = e.target.value;
    });
    container.querySelector('#cc-triage-just')?.addEventListener('input', (e) => {
      state.triageJustification = e.target.value;
    });
    container.querySelector('#cc-triage-btn')?.addEventListener('click', handleValidateTriage);

    // Controlos de Despacho de Ambulância (Etapa 4)
    container.querySelector('#cc-amb-select')?.addEventListener('change', (e) => {
      state.selectedAmbulanceId = e.target.value;
      const btn = container.querySelector('#cc-dispatch-btn');
      if (btn) btn.disabled = state.actionLoading || !state.selectedAmbulanceId;
    });
    container.querySelector('#cc-dispatch-btn')?.addEventListener('click', handleDispatchAmbulance);

    // Controlos de Encaminhamento à Maternidade (Etapa 5)
    container.querySelector('#cc-mat-select')?.addEventListener('change', (e) => {
      state.selectedMaternityId = e.target.value;
      const btn = container.querySelector('#cc-refer-btn');
      if (btn) btn.disabled = state.actionLoading || !state.selectedMaternityId;
    });
    container.querySelector('#cc-refer-btn')?.addEventListener('click', handleReferMaternity);

    // Controlos de Sinalização de Trote para o Supervisor
    container.querySelector('#cc-suspicious-input')?.addEventListener('input', (e) => {
      state.suspiciousReason = e.target.value;
      const btn = container.querySelector('#cc-suspicious-btn');
      if (btn) btn.disabled = state.actionLoading || !state.suspiciousReason.trim();
    });
    container.querySelector('#cc-suspicious-btn')?.addEventListener('click', handleFlagSuspicious);
  };

  render();
  loadAllData();

  // Subscreve eventos WebSocket relevantes para atualizar a mesa automaticamente quando algo muda
  const unsubs = [
    subscribeSocket('occurrence:created', loadAllData),
    subscribeSocket('occurrence:updated', loadAllData),
    subscribeSocket('occurrence:triaged', loadAllData),
    subscribeSocket('occurrence:ambulance_assigned', loadAllData),
    subscribeSocket('occurrence:reception_confirmed', loadAllData),
    subscribeSocket('ambulance:status_updated', loadAllData),
    subscribeSocket('maternity:capacity_updated', loadAllData),
  ];

  // Limpa todas as subscrições Socket.IO quando o utilizador sai do ecrã
  return () => {
    unmounted = true;
    unsubs.forEach((unsub) => unsub());
  };
};
