/**
 * ============================================================================
 * PAINEL DA MATERNIDADE HOSPITALAR (frontend/js/views/maternity.js)
 * ============================================================================
 * Vista da equipa médica/coordenação da Maternidade (ex: Lucrécia Paim):
 * - À esquerda: Notificações de chegada iminente enviadas pela Central 114,
 *   mostrando dados clínicos pré-natais, grupo sanguíneo e o botão
 *   "CONFIRMAR RECEPÇÃO DA GRÁVIDA" (Etapa 6 - conclui o ciclo).
 * - À direita: Gestão de capacidade em tempo real (camas livres, salas de parto,
 *   bloco operatório, neonatologia e estado Normal/Sobrecarga).
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Subscrição Socket.IO em tempo real
import { subscribeSocket } from '../socket.js';
// Proteção XSS
import { escapeHtml } from '../utils.js';
// Badges e rastreador de 6 etapas
import { renderPriorityBadge, renderStatusBadge, renderLifecycleStepTracker } from '../components/badges.js';

// Monta o painel da maternidade e retorna função cleanup
export const mountMaternityDashboard = (container, { user }) => {
  const state = {
    maternity: null,
    incomingOccurrences: [],
    loading: true,
    savingCapacity: false,
    selectedOccurrence: null,
    responsavelRecepcao: 'Dra. Luísa Faria (Médica Obstetra)',
    observacoesAdmissao: '',
    camasLivres: 14,
    salasParto: 6,
    blocoDisponivel: true,
    neonatologiaAtiva: true,
    estadoFuncionamento: 'Normal',
  };

  let unmounted = false;

  // Carrega a maternidade associada ao utilizador logado e as ocorrências encaminhadas para ela
  const loadData = async () => {
    try {
      const matRes = await api.getMaternities();
      if (unmounted) return;
      if (matRes.success && matRes.maternidades.length > 0) {
        const myMat = matRes.maternidades.find((m) => m.user_id === user.id) || matRes.maternidades[0];
        state.maternity = myMat;
        state.camasLivres = myMat.camas_obstetricas_livres;
        state.salasParto = myMat.salas_parto_ativas;
        state.blocoDisponivel = myMat.bloco_operatorio_disponivel;
        state.neonatologiaAtiva = myMat.neonatologia_ativa;
        state.estadoFuncionamento = myMat.estado_funcionamento;

        const ocRes = await api.getOccurrences();
        if (unmounted) return;
        if (ocRes.success) {
          state.incomingOccurrences = (ocRes.ocorrencias || []).filter((o) => o.maternidade_destino_id === myMat.id);
        }
      }
    } catch (err) {
      console.error('Falha ao carregar maternidade:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  // Envia os novos números de vagas e estado de prontidão da maternidade para o backend
  const handleUpdateCapacity = async () => {
    if (!state.maternity) return;
    state.savingCapacity = true;
    render();
    try {
      await api.updateMaternityCapacity(state.maternity.id, {
        camas_obstetricas_livres: state.camasLivres,
        salas_parto_ativas: state.salasParto,
        bloco_operatorio_disponivel: state.blocoDisponivel,
        neonatologia_ativa: state.neonatologiaAtiva,
        estado_funcionamento: state.estadoFuncionamento,
      });
      alert('Capacidade e prontidão hospitalar atualizadas e transmitidas à Central 114!');
      await loadData();
    } catch (err) {
      alert(`Erro: ${err.message}`);
    } finally {
      state.savingCapacity = false;
      if (!unmounted) render();
    }
  };

  // Etapa 6: Confirma formalmente que a gestante deu entrada no hospital e liberta a ambulância
  const handleConfirmReception = async (e) => {
    e.preventDefault();
    if (!state.selectedOccurrence) return;

    try {
      await api.confirmReception(state.selectedOccurrence.id, {
        responsavel_recepcao: state.responsavelRecepcao,
        observacoes_admissao: state.observacoesAdmissao,
      });
      alert(`Recepção da utente ${state.selectedOccurrence.protocolo_codigo} confirmada com sucesso!`);
      state.selectedOccurrence = null;
      state.observacoesAdmissao = '';
      await loadData();
    } catch (err) {
      alert(`Erro: ${err.message}`);
    }
  };

  // Desenha o ecrã completo da maternidade (chegadas iminentes + painel de recursos + modal de recepção)
  const render = () => {
    if (!state.maternity) {
      container.innerHTML = `<div style="padding: 32px; text-align: center; color: #64748B;">A carregar dados da maternidade...</div>`;
      return;
    }

    const mat = state.maternity;
    // Filtra apenas pacientes ainda em trânsito / aguardando recepção (exclui concluídas ou canceladas)
    const arrivingCases = state.incomingOccurrences.filter(
      (o) => o.estado_ocorrencia !== 'Concluída' && o.estado_ocorrencia !== 'Cancelada'
    );
    const isNormal = state.estadoFuncionamento === 'Normal';

    // Lista de cartões de transferências/chegadas iminentes
    const arrivingHtml =
      arrivingCases.length === 0
        ? `<p style="font-size: 13px; color: #64748B; text-align: center; padding: 32px 0;">Nenhuma paciente a caminho desta maternidade no momento.</p>`
        : `<div style="display: flex; flex-direction: column; gap: 14px;">
            ${arrivingCases
              .map(
                (oc) => `
              <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 16px;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                  <div>
                    <span class="tabular-nums" style="font-size: 14px; font-weight: 800; color: #0F172A;">${escapeHtml(oc.protocolo_codigo)}</span>
                    <span style="font-size: 12px; color: #64748B; margin-left: 8px;">Origem: ${escapeHtml(oc.bairro)}</span>
                  </div>
                  <div style="display: flex; gap: 6px;">
                    ${renderPriorityBadge(oc.prioridade)}
                    ${renderStatusBadge(oc.estado_ocorrencia)}
                  </div>
                </div>

                ${renderLifecycleStepTracker(oc.etapa_atual, oc.estado_ocorrencia)}

                <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; padding: 10px 12px; border-radius: 8px; margin: 10px 0; font-size: 12.5px;">
                  <div style="font-weight: 700; color: #0284C7; margin-bottom: 4px;">Identificação & Dados Clínicos Obstétricos:</div>
                  <div style="color: #0F172A; font-weight: 600;">
                    Paciente: ${escapeHtml(oc.gravida_nome || oc.solicitante_nome)}${oc.gravida_semanas ? ` | Gestação: ${escapeHtml(oc.gravida_semanas)} semanas` : ''}${oc.grupo_sanguineo ? ` | Sangue: ${escapeHtml(oc.grupo_sanguineo)}` : ''}
                  </div>
                  <div style="color: #334155; margin-top: 4px;">Sintomas: ${escapeHtml(oc.descricao_sintomas)}</div>
                </div>

                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
                  <span style="font-size: 12px; color: #64748B;">Viatura: <strong>${escapeHtml(oc.ambulancia_codigo || 'Em trânsito')}</strong> (${escapeHtml(oc.ambulancia_instituicao || 'INEMA')})</span>
                  <button type="button" class="mat-confirm-btn" data-id="${escapeHtml(oc.id)}" style="background-color: #059669; color: #FFFFFF; padding: 8px 16px; border-radius: 6px; font-size: 12px; font-weight: 700;">CONFIRMAR RECEPÇÃO DA GRÁVIDA</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>`;

    // Modal inline aberto quando o profissional clica em "CONFIRMAR RECEPÇÃO DA GRÁVIDA"
    const receptionModalHtml = state.selectedOccurrence
      ? `
        <div style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background-color: rgba(15, 23, 42, 0.45); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 20px;">
          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 24px; max-width: 520px; width: 100%; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);">
            <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 4px;">Confirmar Recepção e Admissão Hospitalar</h3>
            <p style="font-size: 12.5px; color: #64748B; margin-bottom: 16px;">
              Protocolo: <strong style="color: #0F172A;">${escapeHtml(state.selectedOccurrence.protocolo_codigo)}</strong> | Paciente:
              <strong style="color: #0284C7;">${escapeHtml(state.selectedOccurrence.gravida_nome || state.selectedOccurrence.solicitante_nome)}</strong>
            </p>

            <form id="mat-reception-form" style="display: flex; flex-direction: column; gap: 12px;">
              <div>
                <label style="display: block; font-size: 12px; color: #334155; font-weight: 600; margin-bottom: 4px;">Profissional de Saúde Responsável pela Recepção *</label>
                <input type="text" id="mat-resp-input" required value="${escapeHtml(state.responsavelRecepcao)}" style="width: 100%;" />
              </div>

              <div>
                <label style="display: block; font-size: 12px; color: #334155; font-weight: 600; margin-bottom: 4px;">Observações de Entrada na Admissão / Triagem</label>
                <textarea id="mat-obs-input" rows="3" placeholder="Ex: Gestante admitida estável no Bloco de Partos 2, sem intercorrências no trajeto..." style="width: 100%;">${escapeHtml(state.observacoesAdmissao)}</textarea>
              </div>

              <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px;">
                <button type="button" id="mat-modal-cancel" style="padding: 8px 14px; font-size: 12.5px; color: #64748B; background-color: #F1F5F9; border-radius: 6px;">Cancelar</button>
                <button type="submit" style="background-color: #059669; color: #FFFFFF; padding: 8px 18px; border-radius: 6px; font-size: 12.5px; font-weight: 700;">Confirmar Recepção &amp; Concluir</button>
              </div>
            </form>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div style="max-width: 1440px; margin: 0 auto; padding: 24px 28px;">
        <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 18px 24px; margin-bottom: 24px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div>
            <span style="font-size: 11px; color: #059669; font-weight: 800; letter-spacing: 0.04em;">REDE HOSPITALAR MATERNA DE LUANDA</span>
            <h2 style="font-size: 20px; font-weight: 800; color: #0F172A; margin-top: 2px;">${escapeHtml(mat.nome)} (${escapeHtml(mat.sigla)})</h2>
            <div style="font-size: 13px; color: #64748B; margin-top: 3px;">Município: ${escapeHtml(mat.municipio)} • Bairro: ${escapeHtml(mat.bairro)} | Nível: ${escapeHtml(mat.nivel_atencao)}</div>
          </div>

          <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
            <span style="font-size: 12px; color: #64748B;">Prontidão da Unidade:</span>
            <span style="padding: 6px 14px; border-radius: 6px; font-size: 13.5px; font-weight: 700; background-color: ${isNormal ? '#ECFDF5' : '#FEF2F2'}; color: ${isNormal ? '#047857' : '#DC2626'}; border: ${isNormal ? '1px solid #A7F3D0' : '1px solid #FECACA'};">${escapeHtml(state.estadoFuncionamento)}</span>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 22px;">
          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
              <h3 style="font-size: 15px; font-weight: 800; color: #0F172A;">Notificações de Chegada Iminente / Transferências (${arrivingCases.length})</h3>
              <span style="font-size: 12px; color: #0284C7; font-weight: 600;">Aviso prévio via Central 114</span>
            </div>
            ${arrivingHtml}
          </div>

          <div style="background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; display: flex; flex-direction: column; gap: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;">
              <h3 style="font-size: 15px; font-weight: 800; color: #0F172A;">Gestão de Capacidade em Tempo Real</h3>
              <p style="font-size: 12px; color: #64748B;">Valores sincronizados instantaneamente com a Central 114</p>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 12px; border-radius: 8px; border: 1px solid #E2E8F0;">
              <div>
                <div style="font-size: 13px; font-weight: 700; color: #0F172A;">Camas Obstétricas Livres</div>
                <div style="font-size: 11.5px; color: #64748B;">Total: ${escapeHtml(mat.camas_totais)}</div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <button type="button" id="mat-beds-dec" style="background-color: #FFFFFF; border: 1px solid #CBD5E1; color: #0F172A; width: 28px; height: 28px; border-radius: 4px; font-size: 14px; font-weight: 700;">-</button>
                <span class="tabular-nums" style="font-size: 17px; font-weight: 800; color: #059669; min-width: 30px; text-align: center;">${state.camasLivres}</span>
                <button type="button" id="mat-beds-inc" style="background-color: #FFFFFF; border: 1px solid #CBD5E1; color: #0F172A; width: 28px; height: 28px; border-radius: 4px; font-size: 14px; font-weight: 700;">+</button>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 12px; border-radius: 8px; border: 1px solid #E2E8F0;">
              <div>
                <div style="font-size: 13px; font-weight: 700; color: #0F172A;">Salas de Parto Operacionais</div>
                <div style="font-size: 11.5px; color: #64748B;">Disponíveis para partos normais</div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <button type="button" id="mat-rooms-dec" style="background-color: #FFFFFF; border: 1px solid #CBD5E1; color: #0F172A; width: 28px; height: 28px; border-radius: 4px; font-size: 14px; font-weight: 700;">-</button>
                <span class="tabular-nums" style="font-size: 17px; font-weight: 800; color: #0284C7; min-width: 30px; text-align: center;">${state.salasParto}</span>
                <button type="button" id="mat-rooms-inc" style="background-color: #FFFFFF; border: 1px solid #CBD5E1; color: #0F172A; width: 28px; height: 28px; border-radius: 4px; font-size: 14px; font-weight: 700;">+</button>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 12px; border-radius: 8px; border: 1px solid #E2E8F0;">
              <div>
                <div style="font-size: 13px; font-weight: 700; color: #0F172A;">Bloco Operatório (Cesarianas)</div>
                <div style="font-size: 11.5px; color: #64748B;">Cirurgia obstétrica de urgência</div>
              </div>
              <button type="button" id="mat-bloco-toggle" style="padding: 5px 12px; border-radius: 6px; font-size: 12px; font-weight: 700; background-color: ${state.blocoDisponivel ? '#ECFDF5' : '#FEF2F2'}; color: ${state.blocoDisponivel ? '#047857' : '#DC2626'}; border: ${state.blocoDisponivel ? '1px solid #A7F3D0' : '1px solid #FECACA'};">
                ${state.blocoDisponivel ? '✓ Disponível' : '✕ Ocupado'}
              </button>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 12px; border-radius: 8px; border: 1px solid #E2E8F0;">
              <div>
                <div style="font-size: 13px; font-weight: 700; color: #0F172A;">Unidade Neonatal (Incubadoras)</div>
                <div style="font-size: 11.5px; color: #64748B;">Prematuridade e cuidados especiais</div>
              </div>
              <button type="button" id="mat-neo-toggle" style="padding: 5px 12px; border-radius: 6px; font-size: 12px; font-weight: 700; background-color: ${state.neonatologiaAtiva ? '#ECFDF5' : '#FEF2F2'}; color: ${state.neonatologiaAtiva ? '#047857' : '#DC2626'}; border: ${state.neonatologiaAtiva ? '1px solid #A7F3D0' : '1px solid #FECACA'};">
                ${state.neonatologiaAtiva ? '✓ Ativa' : '✕ Restrita'}
              </button>
            </div>

            <div>
              <label style="display: block; font-size: 12.5px; color: #334155; font-weight: 600; margin-bottom: 4px;">Estado Geral de Funcionamento:</label>
              <select id="mat-estado-select" style="width: 100%;">
                <option value="Normal" ${state.estadoFuncionamento === 'Normal' ? 'selected' : ''}>Normal (Capacidade Regular)</option>
                <option value="Sobrecarga" ${state.estadoFuncionamento === 'Sobrecarga' ? 'selected' : ''}>Sobrecarga (Avisar Central)</option>
                <option value="Restrito" ${state.estadoFuncionamento === 'Restrito' ? 'selected' : ''}>Restrito (Apenas emergências cirúrgicas)</option>
                <option value="Inoperante" ${state.estadoFuncionamento === 'Inoperante' ? 'selected' : ''}>Inoperante temporário</option>
              </select>
            </div>

            <button type="button" id="mat-save-cap-btn" ${state.savingCapacity ? 'disabled' : ''} style="background-color: #0284C7; color: #FFFFFF; padding: 11px; border-radius: 8px; font-size: 13.5px; font-weight: 700; margin-top: 4px;">
              ${state.savingCapacity ? 'A gravar...' : 'Atualizar Capacidade Hospitalar'}
            </button>
          </div>
        </div>

        ${receptionModalHtml}
      </div>
    `;

    bindEvents();
  };

  // Liga cliques nos botões de + / - camas, alternância de bloco/neonatologia e modal de recepção
  const bindEvents = () => {
    container.querySelectorAll('.mat-confirm-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const oc = state.incomingOccurrences.find((o) => String(o.id) === String(btn.dataset.id));
        if (oc) {
          state.selectedOccurrence = oc;
          render();
        }
      });
    });

    container.querySelector('#mat-beds-dec')?.addEventListener('click', () => {
      state.camasLivres = Math.max(0, state.camasLivres - 1);
      render();
    });
    container.querySelector('#mat-beds-inc')?.addEventListener('click', () => {
      state.camasLivres += 1;
      render();
    });
    container.querySelector('#mat-rooms-dec')?.addEventListener('click', () => {
      state.salasParto = Math.max(0, state.salasParto - 1);
      render();
    });
    container.querySelector('#mat-rooms-inc')?.addEventListener('click', () => {
      state.salasParto += 1;
      render();
    });
    container.querySelector('#mat-bloco-toggle')?.addEventListener('click', () => {
      state.blocoDisponivel = !state.blocoDisponivel;
      render();
    });
    container.querySelector('#mat-neo-toggle')?.addEventListener('click', () => {
      state.neonatologiaAtiva = !state.neonatologiaAtiva;
      render();
    });
    container.querySelector('#mat-estado-select')?.addEventListener('change', (e) => {
      state.estadoFuncionamento = e.target.value;
      render();
    });
    container.querySelector('#mat-save-cap-btn')?.addEventListener('click', handleUpdateCapacity);

    // Eventos do modal de confirmação de recepção
    container.querySelector('#mat-resp-input')?.addEventListener('input', (e) => {
      state.responsavelRecepcao = e.target.value;
    });
    container.querySelector('#mat-obs-input')?.addEventListener('input', (e) => {
      state.observacoesAdmissao = e.target.value;
    });
    container.querySelector('#mat-modal-cancel')?.addEventListener('click', () => {
      state.selectedOccurrence = null;
      render();
    });
    container.querySelector('#mat-reception-form')?.addEventListener('submit', handleConfirmReception);
  };

  render();
  loadData();

  // Escuta notificações de encaminhamento para esta maternidade
  const unsubs = [
    subscribeSocket('occurrence:maternity_notified', loadData),
    subscribeSocket('occurrence:updated', loadData),
    subscribeSocket('occurrence:reception_confirmed', loadData),
  ];

  return () => {
    unmounted = true;
    unsubs.forEach((u) => u());
  };
};
