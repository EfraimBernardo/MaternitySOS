/**
 * ============================================================================
 * PAINEL DA EQUIPA DE EMERGÊNCIA / AMBULÂNCIA (frontend/js/views/emergencyTeam.js)
 * ============================================================================
 * Painel de bordo usado pelos socorristas dentro da ambulância (INEMA/Bombeiros):
 * - Mostra o estado operacional da viatura e botões para o alterar (Livre, A caminho,
 *   No local, Em transporte, Indisponível).
 * - Mostra a ocorrência ativa atribuída à sua ambulância (sintomas, acesso viário,
 *   maternidade de destino e mapa de Luanda).
 * - Permite simular o deslocamento GPS passo a passo e reportar bloqueios de via.
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Subscrição Socket.IO em tempo real
import { subscribeSocket } from '../socket.js';
// Proteção XSS
import { escapeHtml } from '../utils.js';
// Componentes visuais e mapa SVG
import {
  renderPriorityBadge,
  renderStatusBadge,
  renderRoadAccessibilityBadge,
  renderLifecycleStepTracker,
} from '../components/badges.js';
import { renderLuandaMap } from '../components/luandaMap.js';
import { openModal } from '../components/modal.js';

// Monta o painel da equipa de bordo e devolve função cleanup
export const mountEmergencyTeamDashboard = (container, { user }) => {
  const state = {
    ambulance: null,
    assignedOccurrence: null,
    loading: true,
    simulating: false,
  };

  // Lista fixa dos 5 estados operacionais permitidos para uma ambulância
  const operationalStates = [
    'Livre',
    'A caminho da ocorrência',
    'No local',
    'Em transporte',
    'Indisponível',
  ];

  let unmounted = false;

  // Carrega a ambulância associada a este utilizador e, se tiver missão ativa, busca os detalhes da ocorrência
  const loadData = async () => {
    try {
      const ambRes = await api.getAmbulances();
      if (unmounted) return;
      if (ambRes.success && ambRes.ambulancias.length > 0) {
        // Encontra a viatura vinculada ao user.id ou usa a primeira como fallback demonstrativo
        const myAmb = ambRes.ambulancias.find((a) => a.user_id === user.id) || ambRes.ambulancias[0];
        state.ambulance = myAmb;

        if (myAmb.ocorrencia_ativa_id) {
          const ocRes = await api.getOccurrenceById(myAmb.ocorrencia_ativa_id);
          if (unmounted) return;
          if (ocRes.success) {
            state.assignedOccurrence = ocRes.ocorrencia;
          }
        } else {
          state.assignedOccurrence = null;
        }
      }
    } catch (err) {
      console.error('Falha ao carregar dados da equipa:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  // Altera o estado operacional da ambulância no servidor
  const handleUpdateStatus = async (novoEstado) => {
    if (!state.ambulance) return;
    try {
      await api.updateAmbulanceStatus(state.ambulance.id, {
        estado_operacional: novoEstado,
      });
      await loadData();
    } catch (err) {
      alert(`Erro: ${err.message}`);
    }
  };

  // Simula o avanço da viatura em direção às coordenadas da ocorrência (para demonstração em tempo real)
  const handleSimulateStep = async () => {
    if (!state.ambulance || !state.assignedOccurrence) return;
    state.simulating = true;
    render();

    const targetLat = state.assignedOccurrence.latitude || -8.9650;
    const targetLon = state.assignedOccurrence.longitude || 13.3850;

    try {
      const res = await api.simulateAmbulanceStep(state.ambulance.id, {
        target_lat: targetLat,
        target_lon: targetLon,
        step_fraction: 0.35, // Avança 35% da distância restante a cada clique
      });

      if (res.success && res.data?.arrived) {
        alert('Viatura de resgate chegou às imediações do local da grávida / ponto de encontro!');
      }
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      state.simulating = false;
      if (!unmounted) render();
    }
  };

  // Abre o modal para a equipa no terreno reportar um bloqueio ou inundação na estrada à Central 114
  const openReportRoadModal = () => {
    let roadSuggestedClass = 'Acesso condicionado';
    let roadObsReason = '';

    const bodyHtml = `
      <form id="et-road-form" style="display: flex; flex-direction: column; gap: 12px;">
        <div>
          <label style="display: block; font-size: 12px; color: #334155; font-weight: 600; margin-bottom: 4px;">Classificação Observada pela Equipa</label>
          <select id="et-road-class" style="width: 100%;">
            <option value="Acesso impossível para ambulância convencional">Acesso impossível para ambulância convencional</option>
            <option value="Acesso condicionado" selected>Acesso condicionado (Buracos / Tráfego lento)</option>
            <option value="Acesso normal">Acesso normal desimpedido</option>
          </select>
        </div>

        <div>
          <label style="display: block; font-size: 12px; color: #334155; font-weight: 600; margin-bottom: 4px;">Descrição do Obstáculo no Terreno *</label>
          <textarea id="et-road-reason" required rows="3" placeholder="Ex: Vala de drenagem aberta após chuva, beco estreito sem passagem de viatura..." style="width: 100%;"></textarea>
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px;">
          <button type="button" id="et-road-cancel" style="padding: 8px 14px; font-size: 12.5px; color: #64748B; background-color: #F1F5F9; border-radius: 6px;">Cancelar</button>
          <button type="submit" style="background-color: #DC2626; color: #FFFFFF; padding: 8px 18px; border-radius: 6px; font-size: 12.5px; font-weight: 700;">Transmitir Alerta de Via</button>
        </div>
      </form>
    `;

    openModal({
      title: 'Reporte de Condições Viárias pela Equipa',
      subtitle: 'Comunique bloqueios, inundações ou vias intransitáveis encontradas no terreno',
      maxWidth: '500px',
      bodyHtml,
      onMount: (modalContainer, handleClose) => {
        modalContainer.querySelector('#et-road-class').addEventListener('change', (e) => {
          roadSuggestedClass = e.target.value;
        });
        modalContainer.querySelector('#et-road-reason').addEventListener('input', (e) => {
          roadObsReason = e.target.value;
        });
        modalContainer.querySelector('#et-road-cancel').addEventListener('click', handleClose);
        modalContainer.querySelector('#et-road-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!roadObsReason.trim() || !state.assignedOccurrence?.zona_vulneravel_id) {
            alert('Preencha o motivo do bloqueio da via.');
            return;
          }
          try {
            await api.reportRoadCondition(state.assignedOccurrence.zona_vulneravel_id, {
              motivo_bloqueio: roadObsReason,
              classificacao_sugerida: roadSuggestedClass,
              descricao: `Reportado em tempo real pela equipa da viatura ${state.ambulance.codigo_identificacao}`,
            });
            alert('Condição da via comunicada à Central 114 de Regulação.');
            handleClose();
            loadData();
          } catch (err) {
            alert(`Erro: ${err.message}`);
          }
        });
      },
    });
  };

  // Desenha o painel de bordo completo da ambulância
  const render = () => {
    if (!state.ambulance) {
      container.innerHTML = `<div style="padding: 32px; text-align: center; color: #64748B;">A carregar dados da viatura...</div>`;
      return;
    }

    const amb = state.ambulance;
    const occ = state.assignedOccurrence;
    const isFree = amb.estado_operacional === 'Livre';

    // Botões de estado operacional da viatura
    const stateButtonsHtml = operationalStates
      .map((st) => {
        const isCurrent = amb.estado_operacional === st;
        return `<button type="button" class="et-status-btn" data-status="${escapeHtml(st)}" style="padding: 9px 16px; border-radius: 8px; font-size: 13px; font-weight: 700; min-height: 38px; background-color: ${isCurrent ? '#0284C7' : '#F8FAFC'}; color: ${isCurrent ? '#FFFFFF' : '#334155'}; border: ${isCurrent ? '1px solid #0284C7' : '1px solid #CBD5E1'};">${escapeHtml(st)}</button>`;
      })
      .join('');

    // Se houver uma missão atribuída, mostra ficha clínica + botões de ação + mapa; senão mostra mensagem de prontidão
    const missionHtml = occ
      ? `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap: 22px;">
          <div style="background-color: #FFFFFF; border: 2px solid #0284C7; border-radius: 12px; padding: 20px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
              <div>
                <span style="font-size: 11px; color: #0284C7; font-weight: 800;">MISSÃO DE RESGATE ATRIBUÍDA</span>
                <h3 style="font-size: 18px; font-weight: 800; color: #0F172A;">Protocolo: ${escapeHtml(occ.protocolo_codigo)}</h3>
                <div style="font-size: 12.5px; color: #64748B;">Utente: <strong>${escapeHtml(occ.gravida_nome || occ.solicitante_nome)}</strong> (${escapeHtml(occ.solicitante_telefone)})</div>
              </div>
              <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
                ${renderPriorityBadge(occ.prioridade)}
                ${renderStatusBadge(occ.estado_ocorrencia)}
              </div>
            </div>

            ${renderLifecycleStepTracker(occ.etapa_atual, occ.estado_ocorrencia)}

            <div style="background-color: #F8FAFC; padding: 12px; border-radius: 8px; border: 1px solid #E2E8F0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-size: 12px; font-weight: 700; color: #0284C7;">Condições de Acesso Viário (Luanda):</span>
                ${renderRoadAccessibilityBadge(occ.classificacao_acesso_local, occ.ponto_encontro_coordenadas)}
              </div>
              <div style="font-size: 12.5px; color: #334155;">Local: <strong>${escapeHtml(occ.bairro)}</strong> (${escapeHtml(occ.ponto_referencia)})</div>
              ${occ.rua ? `<div style="font-size: 12px; color: #64748B;">Rua: ${escapeHtml(occ.rua)}</div>` : ''}
            </div>

            <div style="background-color: #FEF2F2; padding: 12px; border-radius: 8px; border: 1px solid #FECACA;">
              <span style="font-size: 12px; font-weight: 800; color: #DC2626;">Sintomas Reportados / Triagem:</span>
              <p style="font-size: 13px; color: #991B1B; margin-top: 4px; line-height: 1.4;">${escapeHtml(occ.descricao_sintomas)}</p>
            </div>

            <div style="background-color: #ECFDF5; padding: 12px; border-radius: 8px; border: 1px solid #A7F3D0;">
              <span style="font-size: 12px; font-weight: 800; color: #047857;">Maternidade de Destino Designada:</span>
              <div style="font-size: 13.5px; font-weight: 700; color: #065F46; margin-top: 2px;">${escapeHtml(occ.maternidade_nome || 'A definir pela regulação central')}</div>
            </div>

            <div style="display: flex; gap: 10px; margin-top: 8px; flex-wrap: wrap;">
              <button type="button" id="et-simulate-btn" ${state.simulating ? 'disabled' : ''} style="flex: 1; background-color: #0284C7; color: #FFFFFF; padding: 10px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 700; min-height: 38px;">
                ${state.simulating ? 'A deslocar...' : 'Simular Deslocamento na Rota (Avançar)'}
              </button>
              <button type="button" id="et-report-road-btn" style="background-color: #FFFBEB; color: #B45309; padding: 10px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 700; border: 1px solid #FDE68A; min-height: 38px;">
                Reportar Bloqueio de Via
              </button>
            </div>
          </div>

          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <h3 style="font-size: 14.5px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Navegação e Trajeto em Luanda:</h3>
            ${renderLuandaMap({
              height: '400px',
              patientCoords: { lat: occ.latitude, lon: occ.longitude },
              patientLabel: 'Local da Grávida',
              ambulanceCoords: { lat: amb.latitude_atual, lon: amb.longitude_atual },
              ambulanceLabel: amb.codigo_identificacao,
              roadAccessStatus: occ.classificacao_acesso_local,
              rendezvousCoords: occ.ponto_encontro_coordenadas ? { lat: -8.9715, lon: 13.3900 } : null,
            })}
          </div>
        </div>
      `
      : `
        <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; padding: 40px; text-align: center; color: #64748B; border-radius: 12px;">
          Nenhuma ocorrência atribuída a esta viatura no momento. A viatura encontra-se em prontidão operacional.
        </div>
      `;

    container.innerHTML = `
      <div style="max-width: 1440px; margin: 0 auto; padding: 24px 28px;">
        <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 18px 24px; margin-bottom: 24px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div>
            <span style="font-size: 11px; color: #0284C7; font-weight: 800; letter-spacing: 0.04em;">PAINEL DE BORDO DA EQUIPA DE RESGATE</span>
            <h2 style="font-size: 20px; font-weight: 800; color: #0F172A; margin-top: 2px;">${escapeHtml(amb.codigo_identificacao)} — ${escapeHtml(amb.instituicao)}</h2>
            <div style="font-size: 13px; color: #64748B; margin-top: 3px;">Equipa: <strong>${escapeHtml(amb.equipa_responsavel)}</strong> | Base: ${escapeHtml(amb.base_operacional)}</div>
          </div>

          <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
            <span style="font-size: 12px; color: #64748B;">Estado Operacional:</span>
            <span style="padding: 6px 14px; border-radius: 6px; font-size: 13.5px; font-weight: 700; background-color: ${isFree ? '#ECFDF5' : '#E0F2FE'}; color: ${isFree ? '#047857' : '#0284C7'}; border: ${isFree ? '1px solid #A7F3D0' : '1px solid #BAE6FD'};">
              ${escapeHtml(amb.estado_operacional)}
            </span>
          </div>
        </div>

        <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <span style="font-size: 12.5px; font-weight: 700; color: #64748B; display: block; margin-bottom: 10px;">ATUALIZAR ESTADO OPERACIONAL DA VIATURA:</span>
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">${stateButtonsHtml}</div>
        </div>

        ${missionHtml}
      </div>
    `;

    bindEvents();
  };

  // Liga cliques nos botões de estado, simulação de deslocamento e reporte de via
  const bindEvents = () => {
    container.querySelectorAll('.et-status-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleUpdateStatus(btn.dataset.status));
    });
    container.querySelector('#et-simulate-btn')?.addEventListener('click', handleSimulateStep);
    container.querySelector('#et-report-road-btn')?.addEventListener('click', openReportRoadModal);
  };

  render();
  loadData();

  // Atualiza em tempo real caso a Central atribua nova missão ou a Maternidade confirme recepção
  const unsubs = [
    subscribeSocket('occurrence:ambulance_assigned', loadData),
    subscribeSocket('occurrence:updated', loadData),
    subscribeSocket('occurrence:reception_confirmed', loadData),
  ];

  return () => {
    unmounted = true;
    unsubs.forEach((u) => u());
  };
};
