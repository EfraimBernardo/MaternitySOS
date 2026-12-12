/**
 * ============================================================================
 * PAINEL DO SUPERVISOR DA CENTRAL (frontend/js/views/supervisor.js)
 * ============================================================================
 * Sala de situação e regulação médica do Supervisor de Turno:
 * - Cartões KPI superiores (Emergências L1, Sem Equipa, Vias Impossíveis, Trotes).
 * - Mapa global de Luanda + lista de zonas vulneráveis com acesso limitado.
 * - Fila de Revisão Humana de Pedidos Suspeitos (salvaguarda contra bloqueio
 *   automático injusto: o Supervisor decide "Validar como Real" ou "Confirmar Trote").
 * - Escala de turnos dos operadores da Central 114.
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Subscrição Socket.IO em tempo real
import { subscribeSocket } from '../socket.js';
// Proteção XSS
import { escapeHtml } from '../utils.js';
// Badge de acessibilidade e mapa SVG de Luanda
import { renderRoadAccessibilityBadge } from '../components/badges.js';
import { renderLuandaMap } from '../components/luandaMap.js';

// Monta a sala de supervisão e retorna função cleanup
export const mountSupervisorDashboard = (container) => {
  const state = {
    kpis: null,
    occurrences: [],
    ambulances: [],
    maternities: [],
    zones: [],
    shifts: [],
    loading: true,
    selectedSuspicious: null,
    supervisorParecer: '',
    reviewLoading: false,
  };

  let unmounted = false;

  // Carrega todos os dados operacionais em paralelo (KPIs, ocorrências, frota, hospitais, zonas e escalas)
  const loadData = async () => {
    try {
      const [kpiRes, ocRes, ambRes, matRes, zonRes, shfRes] = await Promise.all([
        api.getDashboardKPIs(),
        api.getOccurrences(),
        api.getAmbulances(),
        api.getMaternities(),
        api.getZones(),
        api.getOperatorShifts(),
      ]);

      if (unmounted) return;

      if (kpiRes.success) state.kpis = kpiRes.kpis;
      if (ocRes.success) state.occurrences = ocRes.ocorrencias || [];
      if (ambRes.success) state.ambulances = ambRes.ambulancias || [];
      if (matRes.success) state.maternities = matRes.maternidades || [];
      if (zonRes.success) state.zones = zonRes.zonas || [];
      if (shfRes.success) state.shifts = shfRes.escalas || [];
    } catch (err) {
      console.error('Falha ao carregar dados do supervisor:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  // Submete a decisão humana do supervisor ('MANTER_VALIDA' ou 'CANCELAR_TROTE') com parecer obrigatório
  const handleReviewSuspicious = async (acao) => {
    if (!state.selectedSuspicious || !state.supervisorParecer.trim()) {
      alert('Por favor, informe o parecer técnico do supervisor.');
      return;
    }
    state.reviewLoading = true;
    render();
    try {
      await api.reviewSuspicious(state.selectedSuspicious.id, {
        parecer_supervisor: state.supervisorParecer,
        acao,
      });
      state.selectedSuspicious = null;
      state.supervisorParecer = '';
      await loadData();
    } catch (err) {
      alert(`Erro: ${err.message}`);
    } finally {
      state.reviewLoading = false;
      if (!unmounted) render();
    }
  };

  // Renderiza toda a sala de supervisão preservando o foco caso esteja a escrever o parecer
  const render = () => {
    const activeElId = document.activeElement?.id || null;
    const selStart = document.activeElement?.selectionStart ?? null;
    const selEnd = document.activeElement?.selectionEnd ?? null;

    const activeL1 = state.occurrences.filter(
      (o) => (o.prioridade === 'Nível 1 - Vermelho' || o.prioridade === 'Nível 2 - Laranja') && o.estado_ocorrencia !== 'Concluída' && o.estado_ocorrencia !== 'Alta Clínica' && o.estado_ocorrencia !== 'Cancelada'
    );
    const unassigned = state.occurrences.filter(
      (o) => !o.ambulancia_id && o.estado_ocorrencia !== 'Concluída' && o.estado_ocorrencia !== 'Alta Clínica' && o.estado_ocorrencia !== 'Em Atendimento / Internada' && o.estado_ocorrencia !== 'Cancelada'
    );
    const difficultAccessCases = state.occurrences.filter(
      (o) => o.classificacao_acesso_local === 'Acesso impossível para ambulância convencional'
    );
    const suspiciousCases = state.occurrences.filter((o) => o.is_suspeita_trote && !o.revisao_supervisor_feita);

    // Lista apenas as zonas que NÃO têm acesso normal (condicionado ou impossível)
    const vulnerableZonesHtml = state.zones
      .filter((z) => z.classificacao_acesso !== 'Acesso normal')
      .map(
        (z) => `
        <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; padding: 10px 14px; border-radius: 8px; font-size: 12.5px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
          <div>
            <strong style="color: #0F172A;">${escapeHtml(z.nome_zona)}</strong>
            <div style="color: #64748B; margin-top: 2px;">${escapeHtml(z.descricao_condicoes)}</div>
          </div>
          ${renderRoadAccessibilityBadge(z.classificacao_acesso)}
        </div>
      `
      )
      .join('');

    // Lista de chamados sinalizados para revisão humana do supervisor
    const suspiciousHtml =
      suspiciousCases.length === 0
        ? `<p style="font-size: 12.5px; color: #64748B; padding: 14px 0;">Nenhuma ocorrência sob suspeita de inconsistência pendente de parecer.</p>`
        : `<div style="display: flex; flex-direction: column; gap: 10px;">
            ${suspiciousCases
              .map((sc) => {
                const isEvaluating = state.selectedSuspicious?.id === sc.id;
                // Se o supervisor clicou "Avaliar Chamado", abre a caixa de texto e os botões de decisão
                const actionArea = isEvaluating
                  ? `
                    <div style="margin-top: 8px; border-top: 1px solid #FDE68A; padding-top: 8px;">
                      <textarea id="sup-parecer-textarea" rows="2" placeholder="Parecer técnico fundamentado do supervisor..." style="width: 100%; font-size: 12.5px; margin-bottom: 8px;">${escapeHtml(state.supervisorParecer)}</textarea>
                      <div style="display: flex; gap: 8px; justify-content: flex-end;">
                        <button type="button" id="sup-close-review-btn" style="padding: 4px 10px; font-size: 12px; color: #64748B;">Fechar</button>
                        <button type="button" id="sup-cancel-trote-btn" ${state.reviewLoading ? 'disabled' : ''} style="background-color: #DC2626; color: #FFFFFF; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 700;">Confirmar Trote (Arquivar)</button>
                        <button type="button" id="sup-validate-real-btn" ${state.reviewLoading ? 'disabled' : ''} style="background-color: #059669; color: #FFFFFF; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 700;">Validar como Real (Despachar)</button>
                      </div>
                    </div>
                  `
                  : `<button type="button" class="sup-evaluate-btn" data-id="${escapeHtml(sc.id)}" style="background-color: #D97706; color: #FFFFFF; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 700;">Avaliar Chamado</button>`;

                return `
                  <div style="background-color: #FFFBEB; border: 1px solid #FDE68A; border-radius: 8px; padding: 12px 14px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                      <strong style="color: #0F172A;">${escapeHtml(sc.protocolo_codigo)}</strong>
                      <span style="font-size: 11.5px; color: #B45309; font-weight: 600;">${escapeHtml(sc.solicitante_telefone)}</span>
                    </div>
                    <div style="font-size: 12.5px; color: #334155; margin-bottom: 6px;">Motivo apontado: <em>"${escapeHtml(sc.motivo_suspeita)}"</em></div>
                    <div style="font-size: 11.5px; color: #64748B; margin-bottom: 8px;">Zona: ${escapeHtml(sc.bairro)} (${escapeHtml(sc.ponto_referencia)})</div>
                    ${actionArea}
                  </div>
                `;
              })
              .join('')}
          </div>`;

    // Escalas dos operadores por turno
    const shiftsHtml = state.shifts
      .map(
        (s) => `
        <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; padding: 8px 12px; border-radius: 6px; font-size: 12px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <strong style="color: #0F172A;">${escapeHtml(s.operador_nome)}</strong>
            <div style="font-size: 11px; color: #64748B;">${escapeHtml(s.turno)}</div>
          </div>
          <div style="text-align: right;">
            <span style="padding: 2px 6px; border-radius: 3px; font-size: 10.5px; font-weight: 700; background-color: ${s.status_operador === 'Disponível' ? '#ECFDF5' : '#FFFBEB'}; color: ${s.status_operador === 'Disponível' ? '#059669' : '#D97706'};">
              ${escapeHtml(s.status_operador)}
            </span>
            <div class="tabular-nums" style="font-size: 10.5px; color: #64748B; margin-top: 2px;">${escapeHtml(s.total_atendimentos_turno)} atendimentos</div>
          </div>
        </div>
      `
      )
      .join('');

    container.innerHTML = `
      <div style="max-width: 1600px; margin: 0 auto; padding: 24px 28px;">
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 18px 24px; margin-bottom: 24px; gap: 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div>
            <span style="font-size: 11px; color: #D97706; font-weight: 800; letter-spacing: 0.04em;">SUPERVISÃO OBSTÉTRICA &amp; ALERTAS AUTOMÁTICOS — CLÍNICA SAGRADA ESPERANÇA</span>
            <h2 style="font-size: 20px; font-weight: 800; color: #0F172A; margin-top: 2px;">Dr. Rui Kapapelo — Obstetra Chefe &amp; Regulação (Zango 2)</h2>
            <p style="font-size: 13px; color: #64748B; margin-top: 2px;">Supervisão de casos Vermelho/Laranja, alertas multi-equipa, vias de Viana/Zango e escalas do Call Center</p>
          </div>
          <div style="display: flex; gap: 10px;">
            <button type="button" id="sup-sync-btn" style="padding: 9px 16px; border-radius: 8px; background-color: #F0F9FF; color: #0284C7; font-size: 13px; font-weight: 700; border: 1px solid #BAE6FD; cursor: pointer;">↻ Sincronizar Indicadores</button>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px;">
          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="font-size: 12px; color: #64748B; font-weight: 700;">VERMELHO / LARANJA ATIVOS</div>
            <div class="tabular-nums" style="font-size: 28px; font-weight: 800; color: #DC2626; margin-top: 4px;">${activeL1.length}</div>
            <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Atendimento imediato / 10 min</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="font-size: 12px; color: #64748B; font-weight: 700;">SEM EQUIPA ATRIBUÍDA</div>
            <div class="tabular-nums" style="font-size: 28px; font-weight: 800; color: ${unassigned.length > 0 ? '#D97706' : '#059669'}; margin-top: 4px;">${unassigned.length}</div>
            <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Aguardando despacho</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="font-size: 12px; color: #64748B; font-weight: 700;">VIAS COM ACESSO IMPOSSÍVEL</div>
            <div class="tabular-nums" style="font-size: 28px; font-weight: 800; color: ${difficultAccessCases.length > 0 ? '#DC2626' : '#059669'}; margin-top: 4px;">${difficultAccessCases.length}</div>
            <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Exigem ponto de encontro</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="font-size: 12px; color: #64748B; font-weight: 700;">REVISÃO HUMANA (TROTES)</div>
            <div class="tabular-nums" style="font-size: 28px; font-weight: 800; color: ${suspiciousCases.length > 0 ? '#D97706' : '#0284C7'}; margin-top: 4px;">${suspiciousCases.length}</div>
            <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Pendentes de parecer</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="font-size: 12px; color: #64748B; font-weight: 700;">TEMPO MÉDIO RESPOSTA</div>
            <div class="tabular-nums" style="font-size: 28px; font-weight: 800; color: #0284C7; margin-top: 4px;">${escapeHtml(
              state.kpis?.tempos_medios_minutos?.media_minutos_primeira_resposta || '4.2'
            )} min</div>
            <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Entre pedido e triagem</div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: minmax(420px, 1.25fr) minmax(360px, 1fr); gap: 22px; margin-bottom: 26px;">
          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
              <h3 style="font-size: 15px; font-weight: 800; color: #0F172A;">Mapa de Cobertura — Viana / Zango 2 (Clínica Sagrada Esperança)</h3>
              <span style="font-size: 12.5px; color: #64748B;">Maternidades: ${state.maternities.length} | Ambulâncias: ${state.ambulances.length}</span>
            </div>

            ${renderLuandaMap({
              height: '360px',
              ambulances: state.ambulances,
              maternities: state.maternities,
              roadAccessStatus: difficultAccessCases.length > 0 ? 'Acesso impossível para ambulância convencional' : 'Acesso normal',
            })}

            <div style="margin-top: 16px;">
              <div style="font-size: 13px; font-weight: 700; color: #0284C7; margin-bottom: 8px;">Zonas Vulneráveis com Limitação Viária Registada:</div>
              <div style="display: flex; flex-direction: column; gap: 8px; max-height: 180px; overflow-y: auto;">
                ${vulnerableZonesHtml}
              </div>
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 22px;">
            <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                <h3 style="font-size: 15px; font-weight: 800; color: #0F172A;">Fila de Revisão Humana de Chamados Suspeitos (${suspiciousCases.length})</h3>
                <span style="font-size: 11px; color: #DC2626; font-weight: 800; background-color: #FEF2F2; padding: 3px 8px; border-radius: 4px;">SEM BLOQUEIO AUTOMÁTICO</span>
              </div>
              ${suspiciousHtml}
            </div>

            <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
              <h3 style="font-size: 14.5px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Escala de 3 Turnos dos Operadores da Central</h3>
              <div style="display: flex; flex-direction: column; gap: 6px;">${shiftsHtml}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    bindEvents();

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

  // Liga cliques do botão sincronizar e das ações de revisão de trotes
  const bindEvents = () => {
    container.querySelector('#sup-sync-btn')?.addEventListener('click', loadData);

    container.querySelectorAll('.sup-evaluate-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = state.occurrences.find((o) => String(o.id) === String(btn.dataset.id));
        if (sc) {
          state.selectedSuspicious = sc;
          state.supervisorParecer = '';
          render();
        }
      });
    });

    container.querySelector('#sup-parecer-textarea')?.addEventListener('input', (e) => {
      state.supervisorParecer = e.target.value;
    });
    container.querySelector('#sup-close-review-btn')?.addEventListener('click', () => {
      state.selectedSuspicious = null;
      render();
    });
    container.querySelector('#sup-cancel-trote-btn')?.addEventListener('click', () => handleReviewSuspicious('CANCELAR_TROTE'));
    container.querySelector('#sup-validate-real-btn')?.addEventListener('click', () => handleReviewSuspicious('MANTER_VALIDA'));
  };

  render();
  loadData();

  // Escuta alertas de supervisão e atualizações de ocorrências em tempo real
  const unsubs = [
    subscribeSocket('supervisor:alert', loadData),
    subscribeSocket('occurrence:updated', loadData),
    subscribeSocket('occurrence:created', loadData),
  ];

  return () => {
    unmounted = true;
    unsubs.forEach((u) => u());
  };
};
