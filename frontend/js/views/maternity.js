/**
 * ============================================================================
 * PAINEL CLÍNICO HOSPITALAR — CLÍNICA SAGRADA ESPERANÇA (views/maternity.js)
 * ============================================================================
 * Implementa os módulos hospitalares descritos no Trabalho de Fim de Curso:
 * - Admissão de pacientes (Aviso Prévio do Call Center ou Admissão Direta)
 * - Triagem Obstétrica por 5 Cores e Alertas Automáticos Multi-Equipa
 * - Gestão Clínica da Paciente: Sinais Vitais, Exames, Medicamentos e Alta
 * - Controlo em Tempo Real de Leitos, Farmácia, Banco de Sangue e Bloco
 * ============================================================================
 */

import { api } from '../api.js';
import { subscribeSocket } from '../socket.js';
import { escapeHtml, formatDateTimeAo } from '../utils.js';
import { renderPriorityBadge, renderStatusBadge, renderLifecycleStepTracker } from '../components/badges.js';

export const mountMaternityDashboard = (container, { user }) => {
  const state = {
    maternity: null,
    occurrences: [],
    beds: [],
    inventory: [],
    selectedCase: null,
    activeMainTab: 'pacientes', // 'pacientes' | 'leitos' | 'farmacia'
    activeClinicalTab: 'vitals', // 'vitals' | 'exams' | 'meds' | 'discharge'
    filterStatus: 'ativas', // 'ativas' | 'altas'
    loading: true,
    savingCapacity: false,
    // Modais de Admissão e Admissão Direta
    admissionModalOcc: null,
    responsavelRecepcao: user?.nome || 'Dra. Luísa Faria (Médica Obstetra)',
    observacoesAdmissao: '',
    admissionLeitoId: '',
    showDirectModal: false,
    directForm: {
      solicitante_nome: '',
      solicitante_telefone: '+244 ',
      numero_processo: '',
      bairro: 'Zango 2',
      ponto_referencia: 'Admissão Direta na Urgência — Clínica Sagrada Esperança',
      descricao_sintomas: '',
    },
    // Formulários clínicos
    vitalForm: {
      pressao_sistolica: '',
      pressao_diastolica: '',
      frequencia_cardiaca: '',
      temperatura: '',
      frequencia_respiratoria: '',
      saturacao_spo2: '',
      batimentos_fetais_bcf: '',
      glicemia: '',
      nivel_dor: '',
      observacoes: '',
    },
    examForm: {
      tipo_exame: 'Hemograma Completo + Plaquetas',
      setor_responsavel: 'Laboratório',
      prioridade_exame: 'Emergente',
      observacoes: '',
    },
    examResultInputs: {},
    medForm: {
      nome_medicamento: 'Ocitocina 10 UI',
      dosagem: '10 UI em 500ml SF',
      via_administracao: 'Endovenosa (EV)',
      frequencia: 'Dose única / Imediata',
      observacoes: '',
    },
    dischargeForm: {
      desfecho_clinico: 'Alta Melhorada com Seguimento',
      resumo_alta: '',
    },
    transferLeitoId: '',
    // Capacidade geral
    camasLivres: 9,
    salasParto: 4,
    blocoDisponivel: true,
    neonatologiaAtiva: true,
    estadoFuncionamento: 'Normal',
  };

  let unmounted = false;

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

        const [ocRes, bedsRes, invRes] = await Promise.all([
          api.getOccurrences(),
          api.getMaternityBeds(myMat.id),
          api.getMaternityInventory(myMat.id),
        ]);
        if (unmounted) return;

        if (ocRes.success) {
          state.occurrences = (ocRes.ocorrencias || []).filter(
            (o) => !o.maternidade_destino_id || o.maternidade_destino_id === myMat.id
          );
        }
        if (bedsRes.success) state.beds = bedsRes.leitos || [];
        if (invRes.success) state.inventory = invRes.estoque || [];

        if (state.selectedCase) {
          await refreshSelectedCase(state.selectedCase.id, false);
        } else if (state.occurrences.length > 0) {
          await refreshSelectedCase(state.occurrences[0].id, false);
        }
      }
    } catch (err) {
      console.error('Falha ao carregar painel clínico:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  const refreshSelectedCase = async (id, shouldRender = true) => {
    try {
      const res = await api.getOccurrenceById(id);
      if (unmounted) return;
      if (res.success) {
        state.selectedCase = res.ocorrencia;
        state.transferLeitoId = res.ocorrencia.leito_alocado_id ? String(res.ocorrencia.leito_alocado_id) : '';
      }
    } catch (e) {
      console.error('Erro ao carregar ficha clínica:', e);
    }
    if (shouldRender && !unmounted) render();
  };

  const handleConfirmReception = async (e) => {
    e.preventDefault();
    if (!state.admissionModalOcc) return;
    try {
      const occId = state.admissionModalOcc.id;
      await api.confirmReception(occId, {
        responsavel_recepcao: state.responsavelRecepcao,
        observacoes_admissao: state.observacoesAdmissao,
        leito_id: state.admissionLeitoId ? parseInt(state.admissionLeitoId, 10) : null,
      });
      state.admissionModalOcc = null;
      state.observacoesAdmissao = '';
      state.admissionLeitoId = '';
      await loadData();
      await refreshSelectedCase(occId);
    } catch (err) {
      alert(`Erro na admissão: ${err.message}`);
    }
  };

  const handleDirectAdmission = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createOccurrence({
        canal_entrada: 'Admissão Direta Urgência',
        tipo_solicitante: 'recepcao_clinica',
        municipio: 'Viana',
        ...state.directForm,
      });
      state.showDirectModal = false;
      state.directForm = {
        solicitante_nome: '',
        solicitante_telefone: '+244 ',
        numero_processo: '',
        bairro: 'Zango 2',
        ponto_referencia: 'Admissão Direta na Urgência — Clínica Sagrada Esperança',
        descricao_sintomas: '',
      };
      await loadData();
      if (res.ocorrencia?.id) await refreshSelectedCase(res.ocorrencia.id);
    } catch (err) {
      alert(`Erro no registo de admissão direta: ${err.message}`);
    }
  };

  const handleAddVitals = async (e) => {
    e.preventDefault();
    if (!state.selectedCase) return;
    try {
      const res = await api.addVitalSigns(state.selectedCase.id, state.vitalForm);
      if (res.sinal_vital?.alerta_critico) {
        alert(`⚠️ ${res.message}`);
      }
      state.vitalForm = {
        pressao_sistolica: '',
        pressao_diastolica: '',
        frequencia_cardiaca: '',
        temperatura: '',
        frequencia_respiratoria: '',
        saturacao_spo2: '',
        batimentos_fetais_bcf: '',
        glicemia: '',
        nivel_dor: '',
        observacoes: '',
      };
      await refreshSelectedCase(state.selectedCase.id);
    } catch (err) {
      alert(`Erro ao registar sinais vitais: ${err.message}`);
    }
  };

  const handleRequestExam = async (e) => {
    e.preventDefault();
    if (!state.selectedCase) return;
    try {
      await api.requestExam(state.selectedCase.id, state.examForm);
      state.examForm.observacoes = '';
      await refreshSelectedCase(state.selectedCase.id);
    } catch (err) {
      alert(`Erro ao solicitar exame: ${err.message}`);
    }
  };

  const handleCompleteExam = async (examId) => {
    if (!state.selectedCase) return;
    const resultado = state.examResultInputs[examId] || 'Resultado validado pelo Laboratório — Sem alterações agudas.';
    try {
      await api.updateExam(state.selectedCase.id, examId, { estado: 'Concluído', resultado });
      await refreshSelectedCase(state.selectedCase.id);
    } catch (err) {
      alert(`Erro ao concluir exame: ${err.message}`);
    }
  };

  const handlePrescribeMed = async (e) => {
    e.preventDefault();
    if (!state.selectedCase) return;
    try {
      await api.prescribeMedication(state.selectedCase.id, state.medForm);
      state.medForm.observacoes = '';
      await refreshSelectedCase(state.selectedCase.id);
    } catch (err) {
      alert(`Erro ao prescrever medicamento: ${err.message}`);
    }
  };

  const handleMedStatus = async (medId, estado) => {
    if (!state.selectedCase) return;
    try {
      await api.updateMedicationStatus(state.selectedCase.id, medId, estado);
      await refreshSelectedCase(state.selectedCase.id);
    } catch (err) {
      alert(`Erro: ${err.message}`);
    }
  };

  const handleAssignBed = async () => {
    if (!state.selectedCase || !state.transferLeitoId) return;
    try {
      await api.assignBed(state.selectedCase.id, parseInt(state.transferLeitoId, 10));
      await loadData();
    } catch (err) {
      alert(`Erro ao alocar leito: ${err.message}`);
    }
  };

  const handleDischarge = async (e) => {
    e.preventDefault();
    if (!state.selectedCase) return;
    try {
      await api.dischargePatient(state.selectedCase.id, state.dischargeForm);
      alert(`Alta clínica registada para ${state.selectedCase.protocolo_codigo}. Leito libertado!`);
      state.dischargeForm.resumo_alta = '';
      await loadData();
    } catch (err) {
      alert(`Erro ao registar alta: ${err.message}`);
    }
  };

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
      await loadData();
    } catch (err) {
      alert(`Erro: ${err.message}`);
    } finally {
      state.savingCapacity = false;
      if (!unmounted) render();
    }
  };

  const renderClinicalPanel = (sel) => {
    if (!sel) {
      return `
        <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 48px 24px; text-align: center; color: var(--text-dim);">
          Selecione uma paciente à esquerda para gerir admissão, sinais vitais, exames, medicamentos, leito e alta clínica.
        </div>
      `;
    }

    const freeBeds = state.beds.filter((b) => b.estado === 'Livre');
    const isDischarged = sel.estado_ocorrencia === 'Alta Clínica' || sel.estado_ocorrencia === 'Concluída';

    const clinicalSubTabs = [
      { id: 'vitals', label: `💓 Sinais Vitais (${(sel.sinais_vitais || []).length})` },
      { id: 'exams', label: `🧪 Exames (${(sel.exames_clinicos || []).length})` },
      { id: 'meds', label: `💊 Medicamentos (${(sel.medicamentos_prescricoes || []).length})` },
      { id: 'discharge', label: '🛏️ Leito & Alta Clínica' },
    ]
      .map(
        (t) => `
      <button type="button" class="mat-clin-tab" data-tab="${t.id}" style="padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: ${state.activeClinicalTab === t.id ? '800' : '600'}; background-color: ${state.activeClinicalTab === t.id ? '#0284C7' : 'var(--bg-subtle)'}; color: ${state.activeClinicalTab === t.id ? '#FFFFFF' : 'var(--text-body)'}; border: 1px solid ${state.activeClinicalTab === t.id ? '#0284C7' : 'var(--border-subtle)'};">
        ${t.label}
      </button>
    `
      )
      .join('');

    let tabBodyHtml = '';

    if (state.activeClinicalTab === 'vitals') {
      const vitalsList = (sel.sinais_vitais || [])
        .map(
          (v) => `
        <div style="background-color: ${v.alerta_critico ? 'var(--tint-red-bg)' : 'var(--bg-subtle)'}; border: 1px solid ${v.alerta_critico ? 'var(--tint-red-border)' : 'var(--border-subtle)'}; border-radius: 8px; padding: 12px 14px;">
          <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px;">
            <strong style="color: ${v.alerta_critico ? 'var(--tint-red-text)' : 'var(--text-main)'};">
              ${v.alerta_critico ? '🚨 ALERTA CRÍTICO — ' : ''}${escapeHtml(v.registado_por_nome || 'Equipa Clínica')}
            </strong>
            <span style="color: var(--text-dim);">${escapeHtml(formatDateTimeAo(v.created_at))}</span>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; color: var(--text-main); font-weight: 700;">
            <span>PA: ${escapeHtml(v.pressao_sistolica || '-')}/${escapeHtml(v.pressao_diastolica || '-')} mmHg</span>
            <span>FC: ${escapeHtml(v.frequencia_cardiaca || '-')} bpm</span>
            <span>Temp: ${escapeHtml(v.temperatura || '-')} °C</span>
            <span>SpO2: ${escapeHtml(v.saturacao_spo2 || '-')}%</span>
            <span>BCF (Fetal): ${escapeHtml(v.batimentos_fetais_bcf || '-')} bpm</span>
            <span>Dor: ${escapeHtml(v.nivel_dor ?? '-')}/10</span>
          </div>
          ${v.motivo_alerta ? `<div style="font-size: 12px; color: var(--tint-red-strong); font-weight: 700; margin-top: 6px;">⚠️ ${escapeHtml(v.motivo_alerta)}</div>` : ''}
          ${v.observacoes ? `<div style="font-size: 12px; color: var(--text-dim); margin-top: 4px;">${escapeHtml(v.observacoes)}</div>` : ''}
        </div>
      `
        )
        .join('');

      tabBodyHtml = `
        <form id="mat-vitals-form" style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; margin-bottom: 14px;">
          <div style="font-size: 13px; font-weight: 800; color: var(--text-main); margin-bottom: 10px;">Registar Sinais Vitais Materno-Fetais</div>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-bottom: 10px;">
            <input type="number" id="vt-pas" placeholder="PA Sist. (mmHg)" value="${escapeHtml(state.vitalForm.pressao_sistolica)}" />
            <input type="number" id="vt-pad" placeholder="PA Diast. (mmHg)" value="${escapeHtml(state.vitalForm.pressao_diastolica)}" />
            <input type="number" id="vt-fc" placeholder="FC (bpm)" value="${escapeHtml(state.vitalForm.frequencia_cardiaca)}" />
            <input type="number" step="0.1" id="vt-temp" placeholder="Temp (°C)" value="${escapeHtml(state.vitalForm.temperatura)}" />
            <input type="number" id="vt-spo2" placeholder="SpO2 (%)" value="${escapeHtml(state.vitalForm.saturacao_spo2)}" />
            <input type="number" id="vt-bcf" placeholder="BCF Fetal (bpm)" value="${escapeHtml(state.vitalForm.batimentos_fetais_bcf)}" />
            <input type="number" id="vt-glic" placeholder="Glicemia (mg/dL)" value="${escapeHtml(state.vitalForm.glicemia)}" />
            <input type="number" min="0" max="10" id="vt-dor" placeholder="Dor (0-10)" value="${escapeHtml(state.vitalForm.nivel_dor)}" />
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <input type="text" id="vt-obs" placeholder="Observações clínicas da enfermagem/obstetrícia..." value="${escapeHtml(state.vitalForm.observacoes)}" style="flex: 1; min-width: 220px;" />
            <button type="submit" style="background-color: #DC2626; color: #FFFFFF; padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 700;">Registar Sinais Vitais</button>
          </div>
        </form>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${vitalsList || '<p style="font-size: 13px; color: var(--text-dim);">Nenhum sinal vital registado ainda.</p>'}
        </div>
      `;
    } else if (state.activeClinicalTab === 'exams') {
      const examsList = (sel.exames_clinicos || [])
        .map(
          (ex) => `
        <div style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <div>
              <strong style="color: var(--text-main); font-size: 13.5px;">${escapeHtml(ex.tipo_exame)}</strong>
              <span style="font-size: 12px; color: var(--text-dim); margin-left: 8px;">${escapeHtml(ex.setor_responsavel)} • ${escapeHtml(ex.prioridade_exame)}</span>
            </div>
            <span style="padding: 3px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; background-color: ${ex.estado === 'Concluído' ? 'var(--tint-green-bg)' : 'var(--tint-amber-bg)'}; color: ${ex.estado === 'Concluído' ? 'var(--tint-green-strong)' : 'var(--tint-amber-strong)'};">${escapeHtml(ex.estado)}</span>
          </div>
          ${
            ex.resultado
              ? `<div style="margin-top: 8px; font-size: 13px; color: var(--text-main); background-color: var(--bg-surface); padding: 8px 10px; border-radius: 6px; border: 1px solid var(--border-subtle);"><strong>Resultado:</strong> ${escapeHtml(ex.resultado)}</div>`
              : `<div style="display: flex; gap: 8px; margin-top: 8px;">
                   <input type="text" class="ex-result-input" data-id="${ex.id}" placeholder="Lançar resultado laboratorial / ecográfico..." value="${escapeHtml(state.examResultInputs[ex.id] || '')}" style="flex: 1; font-size: 12.5px;" />
                   <button type="button" class="ex-complete-btn" data-id="${ex.id}" style="background-color: #059669; color: #FFFFFF; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 700;">Concluir Exame</button>
                 </div>`
          }
        </div>
      `
        )
        .join('');

      tabBodyHtml = `
        <form id="mat-exam-form" style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; margin-bottom: 14px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px;">
          <select id="ex-tipo">
            <option value="Hemograma Completo + Plaquetas" ${state.examForm.tipo_exame === 'Hemograma Completo + Plaquetas' ? 'selected' : ''}>Hemograma Completo + Plaquetas</option>
            <option value="Tipagem Sanguínea e Prova Cruzada" ${state.examForm.tipo_exame === 'Tipagem Sanguínea e Prova Cruzada' ? 'selected' : ''}>Tipagem Sanguínea e Prova Cruzada</option>
            <option value="Proteinúria em Fita / Urina II" ${state.examForm.tipo_exame === 'Proteinúria em Fita / Urina II' ? 'selected' : ''}>Proteinúria em Fita / Urina II</option>
            <option value="Ecografia Obstétrica com Perfil Biofísico" ${state.examForm.tipo_exame === 'Ecografia Obstétrica com Perfil Biofísico' ? 'selected' : ''}>Ecografia Obstétrica</option>
            <option value="Cardiotocografia (CTG)" ${state.examForm.tipo_exame === 'Cardiotocografia (CTG)' ? 'selected' : ''}>Cardiotocografia (CTG)</option>
            <option value="Perfil Hepático e Renal (HELLP)" ${state.examForm.tipo_exame === 'Perfil Hepático e Renal (HELLP)' ? 'selected' : ''}>Perfil Hepático / Renal</option>
          </select>
          <select id="ex-setor">
            <option value="Laboratório" ${state.examForm.setor_responsavel === 'Laboratório' ? 'selected' : ''}>Laboratório</option>
            <option value="Imagiologia / Ecografia" ${state.examForm.setor_responsavel === 'Imagiologia / Ecografia' ? 'selected' : ''}>Imagiologia / Ecografia</option>
            <option value="Sala de Triagem" ${state.examForm.setor_responsavel === 'Sala de Triagem' ? 'selected' : ''}>Sala de Triagem</option>
          </select>
          <select id="ex-prio">
            <option value="Emergente" ${state.examForm.prioridade_exame === 'Emergente' ? 'selected' : ''}>Emergente</option>
            <option value="Urgente" ${state.examForm.prioridade_exame === 'Urgente' ? 'selected' : ''}>Urgente</option>
            <option value="Rotina" ${state.examForm.prioridade_exame === 'Rotina' ? 'selected' : ''}>Rotina</option>
          </select>
          <button type="submit" style="background-color: #0284C7; color: #FFFFFF; padding: 8px 14px; border-radius: 6px; font-size: 13px; font-weight: 700;">+ Solicitar Exame</button>
        </form>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${examsList || '<p style="font-size: 13px; color: var(--text-dim);">Nenhum exame solicitado.</p>'}
        </div>
      `;
    } else if (state.activeClinicalTab === 'meds') {
      const medsList = (sel.medicamentos_prescricoes || [])
        .map(
          (md) => `
        <div style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
          <div>
            <div style="font-size: 13.5px; font-weight: 800; color: var(--text-main);">${escapeHtml(md.nome_medicamento)} — ${escapeHtml(md.dosagem)}</div>
            <div style="font-size: 12px; color: var(--text-dim); margin-top: 2px;">${escapeHtml(md.via_administracao)} • ${escapeHtml(md.frequencia)} | Prescrito por: ${escapeHtml(md.prescrito_por_nome || 'Médico')}</div>
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; background-color: ${md.estado === 'Administrado' ? 'var(--tint-green-bg)' : 'var(--tint-blue-bg)'}; color: ${md.estado === 'Administrado' ? 'var(--tint-green-strong)' : 'var(--primary)'};">${escapeHtml(md.estado)}</span>
            ${
              md.estado === 'Prescrito'
                ? `<button type="button" class="med-status-btn" data-id="${md.id}" data-status="Dispensado (Farmácia)" style="padding: 5px 10px; background-color: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 6px; font-size: 11.5px; font-weight: 700;">Dispensar</button>`
                : ''
            }
            ${
              md.estado !== 'Administrado'
                ? `<button type="button" class="med-status-btn" data-id="${md.id}" data-status="Administrado" style="padding: 5px 10px; background-color: #059669; color: #FFFFFF; border-radius: 6px; font-size: 11.5px; font-weight: 700;">Administrar</button>`
                : ''
            }
          </div>
        </div>
      `
        )
        .join('');

      tabBodyHtml = `
        <form id="mat-med-form" style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; margin-bottom: 14px; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 8px;">
          <input type="text" id="md-nome" required placeholder="Medicamento (ex: Ocitocina)" value="${escapeHtml(state.medForm.nome_medicamento)}" />
          <input type="text" id="md-dose" required placeholder="Dosagem (ex: 10 UI)" value="${escapeHtml(state.medForm.dosagem)}" />
          <select id="md-via">
            <option value="Endovenosa (EV)" ${state.medForm.via_administracao === 'Endovenosa (EV)' ? 'selected' : ''}>Endovenosa (EV)</option>
            <option value="Intramuscular (IM)" ${state.medForm.via_administracao === 'Intramuscular (IM)' ? 'selected' : ''}>Intramuscular (IM)</option>
            <option value="Oral (VO)" ${state.medForm.via_administracao === 'Oral (VO)' ? 'selected' : ''}>Oral (VO)</option>
            <option value="Sublingual" ${state.medForm.via_administracao === 'Sublingual' ? 'selected' : ''}>Sublingual</option>
          </select>
          <input type="text" id="md-freq" placeholder="Frequência" value="${escapeHtml(state.medForm.frequencia)}" />
          <button type="submit" style="background-color: #0284C7; color: #FFFFFF; padding: 8px 14px; border-radius: 6px; font-size: 13px; font-weight: 700;">+ Prescrever Fármaco</button>
        </form>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${medsList || '<p style="font-size: 13px; color: var(--text-dim);">Nenhuma prescrição registada.</p>'}
        </div>
      `;
    } else if (state.activeClinicalTab === 'discharge') {
      const bedOptions = state.beds
        .filter((b) => b.estado === 'Livre' || b.id === sel.leito_alocado_id)
        .map(
          (b) => `<option value="${b.id}" ${String(state.transferLeitoId) === String(b.id) ? 'selected' : ''}>${escapeHtml(b.codigo_leito)} — ${escapeHtml(b.ala_setor)} (${escapeHtml(b.estado)})</option>`
        )
        .join('');

      tabBodyHtml = `
        <div style="display: grid; grid-template-columns: 1fr; gap: 14px;">
          <div style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px;">
            <div style="font-size: 13px; font-weight: 800; color: var(--text-main); margin-bottom: 8px;">Alocação / Transferência de Leito Obstétrico</div>
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <select id="mat-assign-bed-select" style="flex: 1; min-width: 220px;">
                <option value="">Selecionar leito disponível...</option>
                ${bedOptions}
              </select>
              <button type="button" id="mat-assign-bed-btn" ${isDischarged ? 'disabled' : ''} style="background-color: #0284C7; color: #FFFFFF; padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 700;">Alocar Leito</button>
            </div>
          </div>

          <form id="mat-discharge-form" style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px;">
            <div style="font-size: 13px; font-weight: 800; color: var(--text-main); margin-bottom: 8px;">Registar Alta Clínica (Encerra Internamento &amp; Liberta Leito)</div>
            <select id="ds-desfecho" style="width: 100%; margin-bottom: 8px;" ${isDischarged ? 'disabled' : ''}>
              <option value="Alta Melhorada com Seguimento" ${state.dischargeForm.desfecho_clinico === 'Alta Melhorada com Seguimento' ? 'selected' : ''}>Alta Melhorada com Seguimento</option>
              <option value="Alta Pós-Parto Normal (Mãe e Recém-Nascido Estáveis)" ${state.dischargeForm.desfecho_clinico === 'Alta Pós-Parto Normal (Mãe e Recém-Nascido Estáveis)' ? 'selected' : ''}>Alta Pós-Parto Normal (Mãe e Recém-Nascido Estáveis)</option>
              <option value="Alta Pós-Cesariana" ${state.dischargeForm.desfecho_clinico === 'Alta Pós-Cesariana' ? 'selected' : ''}>Alta Pós-Cesariana</option>
              <option value="Transferência Inter-Hospitalar Assistida" ${state.dischargeForm.desfecho_clinico === 'Transferência Inter-Hospitalar Assistida' ? 'selected' : ''}>Transferência Inter-Hospitalar Assistida</option>
            </select>
            <textarea id="ds-resumo" rows="3" required placeholder="Resumo clínico de alta, recomendações e seguimento pós-parto/pré-natal..." ${isDischarged ? 'disabled' : ''} style="width: 100%; margin-bottom: 8px;">${escapeHtml(sel.resumo_alta || state.dischargeForm.resumo_alta)}</textarea>
            <button type="submit" ${isDischarged ? 'disabled' : ''} style="background-color: #059669; color: #FFFFFF; padding: 9px 18px; border-radius: 6px; font-size: 13px; font-weight: 800;">
              ${isDischarged ? '✓ Alta Clínica já Registada' : 'Concluir Atendimento & Dar Alta Clínica'}
            </button>
          </form>
        </div>
      `;
    }

    return `
      <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 22px; display: flex; flex-direction: column; gap: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 14px;">
          <div>
            <span style="font-size: 11px; color: #059669; font-weight: 800;">PRONTUÁRIO OBSTÉTRICO • CLÍNICA SAGRADA ESPERANÇA</span>
            <h3 style="font-size: 20px; font-weight: 800; color: var(--text-main); margin-top: 2px;">${escapeHtml(sel.gravida_nome || sel.solicitante_nome)} <span style="font-size: 14px; color: var(--primary);">(${escapeHtml(sel.protocolo_codigo)})</span></h3>
            <div style="font-size: 13px; color: var(--text-dim); margin-top: 3px;">
              ${sel.gravida_semanas ? `Gestação: <strong>${escapeHtml(sel.gravida_semanas)} sem.</strong> | ` : ''}
              Grupo Sanguíneo: <strong>${escapeHtml(sel.grupo_sanguineo || 'A confirmar')}</strong> |
              Alergias: <strong style="color: var(--tint-red-strong);">${escapeHtml(sel.alergias || 'Não registadas')}</strong> |
              Leito: <strong>${escapeHtml(sel.leito_codigo ? `${sel.leito_codigo} (${sel.leito_ala})` : 'Sem leito alocado')}</strong>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
            ${renderPriorityBadge(sel.prioridade)}
            ${renderStatusBadge(sel.estado_ocorrencia)}
          </div>
        </div>

        ${renderLifecycleStepTracker(sel.etapa_atual, sel.estado_ocorrencia)}

        <div style="background-color: var(--bg-subtle); padding: 12px 14px; border-radius: 8px; border: 1px solid var(--border-subtle); font-size: 13px;">
          <div><strong>Urgência:</strong> ${escapeHtml(sel.tipo_urgencia_obstetrica || 'Em avaliação')} — ${escapeHtml(sel.descricao_sintomas)}</div>
          ${sel.equipas_alertadas?.length ? `<div style="color: var(--tint-red-strong); font-weight: 700; margin-top: 4px;">🔔 Equipas Alertadas Automaticamente: ${escapeHtml(sel.equipas_alertadas.join(' • '))}</div>` : ''}
          ${
            !sel.maternidade_confirmou_recepcao
              ? `<div style="margin-top: 10px;"><button type="button" id="mat-open-admit-btn" style="background-color: #059669; color: #FFFFFF; padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 800;">✓ CONFIRMAR ADMISSÃO &amp; ALOCAR LEITO (${freeBeds.length} livres)</button></div>`
              : ''
          }
        </div>

        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          ${clinicalSubTabs}
        </div>

        <div>${tabBodyHtml}</div>
      </div>
    `;
  };

  const renderBedsTab = () => {
    const bedCards = state.beds
      .map((b) => {
        const isFree = b.estado === 'Livre';
        const isBusy = b.estado === 'Ocupado';
        return `
          <div style="background-color: var(--bg-surface); border: 1.5px solid ${isFree ? 'var(--tint-green-border)' : isBusy ? 'var(--tint-red-border)' : 'var(--tint-amber-border)'}; border-radius: 10px; padding: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <strong style="font-size: 16px; color: var(--text-main);">${escapeHtml(b.codigo_leito)}</strong>
              <span style="padding: 3px 10px; border-radius: 6px; font-size: 12px; font-weight: 800; background-color: ${isFree ? 'var(--tint-green-bg)' : isBusy ? 'var(--tint-red-bg)' : 'var(--tint-amber-bg)'}; color: ${isFree ? 'var(--tint-green-strong)' : isBusy ? 'var(--tint-red-text)' : 'var(--tint-amber-strong)'};">${escapeHtml(b.estado)}</span>
            </div>
            <div style="font-size: 12.5px; color: var(--primary); font-weight: 700; margin-bottom: 6px;">${escapeHtml(b.ala_setor)}</div>
            <div style="font-size: 12px; color: var(--text-dim); margin-bottom: 10px;">
              ${isBusy && b.protocolo_codigo ? `Paciente: <strong>${escapeHtml(b.gravida_nome || b.solicitante_nome)}</strong> (${escapeHtml(b.protocolo_codigo)})` : escapeHtml(b.observacoes || 'Pronto para uso')}
            </div>
            ${
              !isBusy
                ? `<div style="display: flex; gap: 6px;">
                     <button type="button" class="bed-status-btn" data-id="${b.id}" data-status="Livre" style="padding: 4px 10px; font-size: 11.5px; border-radius: 6px; background-color: var(--tint-green-bg); color: var(--tint-green-strong); font-weight: 700;">Livre</button>
                     <button type="button" class="bed-status-btn" data-id="${b.id}" data-status="Higienização" style="padding: 4px 10px; font-size: 11.5px; border-radius: 6px; background-color: var(--tint-amber-bg); color: var(--tint-amber-strong); font-weight: 700;">Higienização</button>
                   </div>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    return `
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px;">
        ${bedCards}
      </div>
    `;
  };

  const renderPharmacyTab = () => {
    const itemsHtml = state.inventory
      .map(
        (it) => `
      <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
        <div>
          <span style="font-size: 11px; color: var(--primary); font-weight: 800; text-transform: uppercase;">${escapeHtml(it.categoria)}</span>
          <div style="font-size: 15px; font-weight: 800; color: var(--text-main);">${escapeHtml(it.nome_item)}</div>
          <div style="font-size: 12px; color: var(--text-dim);">Mínimo recomendado: ${escapeHtml(it.estoque_minimo)} ${escapeHtml(it.unidade)}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 800; background-color: ${it.estado_estoque === 'Normal' ? 'var(--tint-green-bg)' : 'var(--tint-red-bg)'}; color: ${it.estado_estoque === 'Normal' ? 'var(--tint-green-strong)' : 'var(--tint-red-text)'};">${escapeHtml(it.estado_estoque)}</span>
          <button type="button" class="inv-adj-btn" data-id="${it.id}" data-qty="${Math.max(0, it.quantidade_atual - 1)}" style="width: 30px; height: 30px; border-radius: 6px; background-color: var(--bg-panel); border: 1px solid var(--border-strong); font-weight: 800;">-</button>
          <strong class="tabular-nums" style="font-size: 16px; min-width: 70px; text-align: center;">${escapeHtml(it.quantidade_atual)} ${escapeHtml(it.unidade.split(' ')[0])}</strong>
          <button type="button" class="inv-adj-btn" data-id="${it.id}" data-qty="${it.quantidade_atual + 1}" style="width: 30px; height: 30px; border-radius: 6px; background-color: var(--bg-panel); border: 1px solid var(--border-strong); font-weight: 800;">+</button>
        </div>
      </div>
    `
      )
      .join('');

    return `<div style="display: flex; flex-direction: column; gap: 10px;">${itemsHtml}</div>`;
  };

  const render = () => {
    if (!state.maternity) {
      container.innerHTML = `<div style="padding: 32px; text-align: center; color: var(--text-dim);">A carregar dados da Clínica Sagrada Esperança...</div>`;
      return;
    }

    const mat = state.maternity;
    const freeBeds = state.beds.filter((b) => b.estado === 'Livre');
    const filteredOccurrences = state.occurrences.filter((o) =>
      state.filterStatus === 'ativas'
        ? o.estado_ocorrencia !== 'Alta Clínica' && o.estado_ocorrencia !== 'Concluída' && o.estado_ocorrencia !== 'Cancelada'
        : o.estado_ocorrencia === 'Alta Clínica' || o.estado_ocorrencia === 'Concluída'
    );

    const listHtml =
      filteredOccurrences.length === 0
        ? `<p style="font-size: 13px; color: var(--text-dim); text-align: center; padding: 28px 0;">Sem pacientes neste filtro.</p>`
        : filteredOccurrences
            .map((oc) => {
              const isSel = state.selectedCase?.id === oc.id;
              return `
                <div class="mat-case-item" data-id="${oc.id}" style="background-color: ${isSel ? 'var(--tint-blue-bg)' : 'var(--bg-subtle)'}; border: ${isSel ? '2px solid #0284C7' : '1px solid var(--border-subtle)'}; border-radius: 8px; padding: 12px 14px; cursor: pointer;">
                  <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px;">
                    <strong class="tabular-nums" style="font-size: 13.5px; color: var(--text-main);">${escapeHtml(oc.protocolo_codigo)}</strong>
                    ${renderPriorityBadge(oc.prioridade)}
                  </div>
                  <div style="font-size: 13.5px; font-weight: 700; color: var(--text-main);">${escapeHtml(oc.gravida_nome || oc.solicitante_nome)}</div>
                  <div style="font-size: 12px; color: var(--text-dim); margin-top: 2px;">${escapeHtml(oc.tipo_urgencia_obstetrica || oc.bairro)} • ${oc.leito_codigo ? `Leito ${escapeHtml(oc.leito_codigo)}` : 'Aguarda leito'}</div>
                  <div style="margin-top: 6px;">${renderStatusBadge(oc.estado_ocorrencia)}</div>
                </div>
              `;
            })
            .join('');

    const admissionModalHtml = state.admissionModalOcc
      ? `
        <div style="position: fixed; inset: 0; background-color: rgba(15, 23, 42, 0.5); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 20px;">
          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 24px; max-width: 520px; width: 100%;">
            <h3 style="font-size: 17px; font-weight: 800; color: var(--text-main); margin-bottom: 4px;">Confirmar Admissão na Clínica Sagrada Esperança</h3>
            <p style="font-size: 12.5px; color: var(--text-dim); margin-bottom: 14px;">Protocolo: <strong>${escapeHtml(state.admissionModalOcc.protocolo_codigo)}</strong></p>
            <form id="mat-reception-form" style="display: flex; flex-direction: column; gap: 12px;">
              <div>
                <label style="display: block; font-size: 12px; font-weight: 700; margin-bottom: 4px;">Profissional Responsável *</label>
                <input type="text" id="mat-resp-input" required value="${escapeHtml(state.responsavelRecepcao)}" style="width: 100%;" />
              </div>
              <div>
                <label style="display: block; font-size: 12px; font-weight: 700; margin-bottom: 4px;">Alocar Leito na Admissão</label>
                <select id="mat-admit-bed" style="width: 100%;">
                  <option value="">Receber sem alocar leito fixo</option>
                  ${freeBeds.map((b) => `<option value="${b.id}">${escapeHtml(b.codigo_leito)} — ${escapeHtml(b.ala_setor)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label style="display: block; font-size: 12px; font-weight: 700; margin-bottom: 4px;">Observações de Admissão</label>
                <textarea id="mat-obs-input" rows="2" placeholder="Ex: Admitida consciente na Urgência Obstétrica..." style="width: 100%;">${escapeHtml(state.observacoesAdmissao)}</textarea>
              </div>
              <div style="display: flex; justify-content: flex-end; gap: 8px;">
                <button type="button" id="mat-modal-cancel" style="padding: 8px 14px; background-color: var(--bg-panel); border-radius: 6px;">Cancelar</button>
                <button type="submit" style="background-color: #059669; color: #FFFFFF; padding: 8px 18px; border-radius: 6px; font-weight: 700;">Confirmar Admissão</button>
              </div>
            </form>
          </div>
        </div>
      `
      : '';

    const directModalHtml = state.showDirectModal
      ? `
        <div style="position: fixed; inset: 0; background-color: rgba(15, 23, 42, 0.5); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 20px;">
          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 24px; max-width: 540px; width: 100%;">
            <h3 style="font-size: 17px; font-weight: 800; color: var(--text-main); margin-bottom: 12px;">Nova Admissão Direta na Urgência Obstétrica</h3>
            <form id="mat-direct-form" style="display: flex; flex-direction: column; gap: 10px;">
              <input type="text" id="dr-nome" required placeholder="Nome completo da gestante *" value="${escapeHtml(state.directForm.solicitante_nome)}" />
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <input type="text" id="dr-tel" required placeholder="Telefone *" value="${escapeHtml(state.directForm.solicitante_telefone)}" />
                <input type="text" id="dr-proc" placeholder="Nº Processo (opcional, ex: CSE-2026-0814)" value="${escapeHtml(state.directForm.numero_processo)}" />
              </div>
              <input type="text" id="dr-bairro" required placeholder="Bairro / Zona (ex: Zango 2)" value="${escapeHtml(state.directForm.bairro)}" />
              <textarea id="dr-sint" required rows="3" placeholder="Queixa principal e sinais observados na entrada...">${escapeHtml(state.directForm.descricao_sintomas)}</textarea>
              <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
                <button type="button" id="dr-cancel" style="padding: 8px 14px; background-color: var(--bg-panel); border-radius: 6px;">Cancelar</button>
                <button type="submit" style="background-color: #DC2626; color: #FFFFFF; padding: 8px 18px; border-radius: 6px; font-weight: 700;">Registar &amp; Classificar Risco</button>
              </div>
            </form>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div style="max-width: 1520px; margin: 0 auto; padding: 24px 28px;">
        <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 18px 24px; margin-bottom: 20px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px;">
          <div>
            <span style="font-size: 11px; color: #059669; font-weight: 800; letter-spacing: 0.04em;">ESTUDO DE CASO • GESTÃO HOSPITALAR DE URGÊNCIAS OBSTÉTRICAS</span>
            <h2 style="font-size: 20px; font-weight: 800; color: var(--text-main); margin-top: 2px;">${escapeHtml(mat.nome)} (${escapeHtml(mat.sigla)})</h2>
            <div style="font-size: 13px; color: var(--text-dim); margin-top: 3px;">${escapeHtml(mat.endereco)} • Leitos Livres: <strong style="color: #059669;">${freeBeds.length}</strong>/${state.beds.length}</div>
          </div>

          <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
            <button type="button" id="mat-open-direct-btn" style="background-color: #DC2626; color: #FFFFFF; padding: 9px 16px; border-radius: 8px; font-size: 13px; font-weight: 700;">+ Admissão Direta Urgência</button>
            <button type="button" class="mat-main-tab" data-tab="pacientes" style="padding: 9px 15px; border-radius: 8px; font-size: 13px; font-weight: 700; background-color: ${state.activeMainTab === 'pacientes' ? '#0284C7' : 'var(--bg-panel)'}; color: ${state.activeMainTab === 'pacientes' ? '#FFFFFF' : 'var(--text-body)'};">🩺 Pacientes &amp; Prontuário</button>
            <button type="button" class="mat-main-tab" data-tab="leitos" style="padding: 9px 15px; border-radius: 8px; font-size: 13px; font-weight: 700; background-color: ${state.activeMainTab === 'leitos' ? '#0284C7' : 'var(--bg-panel)'}; color: ${state.activeMainTab === 'leitos' ? '#FFFFFF' : 'var(--text-body)'};">🛏️ Mapa de Leitos (${freeBeds.length} livres)</button>
            <button type="button" class="mat-main-tab" data-tab="farmacia" style="padding: 9px 15px; border-radius: 8px; font-size: 13px; font-weight: 700; background-color: ${state.activeMainTab === 'farmacia' ? '#0284C7' : 'var(--bg-panel)'}; color: ${state.activeMainTab === 'farmacia' ? '#FFFFFF' : 'var(--text-body)'};">💊 Farmácia &amp; Sangue</button>
          </div>
        </div>

        ${
          state.activeMainTab === 'pacientes'
            ? `
          <div style="display: grid; grid-template-columns: minmax(320px, 0.9fr) minmax(460px, 1.7fr); gap: 20px;">
            <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 18px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                <h3 style="font-size: 14.5px; font-weight: 800; color: var(--text-main);">Gestantes (${filteredOccurrences.length})</h3>
                <div style="display: flex; gap: 6px;">
                  <button type="button" id="mat-filter-ativas" style="padding: 4px 10px; border-radius: 6px; font-size: 11.5px; font-weight: 700; background-color: ${state.filterStatus === 'ativas' ? '#0284C7' : 'var(--bg-panel)'}; color: ${state.filterStatus === 'ativas' ? '#FFFFFF' : 'var(--text-dim)'};">Ativas</button>
                  <button type="button" id="mat-filter-altas" style="padding: 4px 10px; border-radius: 6px; font-size: 11.5px; font-weight: 700; background-color: ${state.filterStatus === 'altas' ? '#059669' : 'var(--bg-panel)'}; color: ${state.filterStatus === 'altas' ? '#FFFFFF' : 'var(--text-dim)'};">Altas</button>
                </div>
              </div>
              <div style="display: flex; flex-direction: column; gap: 10px; max-height: 700px; overflow-y: auto;">
                ${listHtml}
              </div>
            </div>
            <div>
              ${renderClinicalPanel(state.selectedCase)}
            </div>
          </div>
        `
            : state.activeMainTab === 'leitos'
            ? renderBedsTab()
            : renderPharmacyTab()
        }

        ${admissionModalHtml}
        ${directModalHtml}
      </div>
    `;

    bindEvents();
  };

  const bindEvents = () => {
    container.querySelectorAll('.mat-main-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeMainTab = btn.dataset.tab;
        render();
      });
    });

    container.querySelector('#mat-filter-ativas')?.addEventListener('click', () => {
      state.filterStatus = 'ativas';
      render();
    });
    container.querySelector('#mat-filter-altas')?.addEventListener('click', () => {
      state.filterStatus = 'altas';
      render();
    });

    container.querySelectorAll('.mat-case-item').forEach((el) => {
      el.addEventListener('click', () => refreshSelectedCase(el.dataset.id));
    });

    container.querySelectorAll('.mat-clin-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeClinicalTab = btn.dataset.tab;
        render();
      });
    });

    container.querySelector('#mat-open-admit-btn')?.addEventListener('click', () => {
      state.admissionModalOcc = state.selectedCase;
      render();
    });

    container.querySelector('#mat-resp-input')?.addEventListener('input', (e) => {
      state.responsavelRecepcao = e.target.value;
    });
    container.querySelector('#mat-admit-bed')?.addEventListener('change', (e) => {
      state.admissionLeitoId = e.target.value;
    });
    container.querySelector('#mat-obs-input')?.addEventListener('input', (e) => {
      state.observacoesAdmissao = e.target.value;
    });
    container.querySelector('#mat-modal-cancel')?.addEventListener('click', () => {
      state.admissionModalOcc = null;
      render();
    });
    container.querySelector('#mat-reception-form')?.addEventListener('submit', handleConfirmReception);

    // Admissão direta
    container.querySelector('#mat-open-direct-btn')?.addEventListener('click', () => {
      state.showDirectModal = true;
      render();
    });
    container.querySelector('#dr-cancel')?.addEventListener('click', () => {
      state.showDirectModal = false;
      render();
    });
    container.querySelector('#dr-nome')?.addEventListener('input', (e) => { state.directForm.solicitante_nome = e.target.value; });
    container.querySelector('#dr-tel')?.addEventListener('input', (e) => { state.directForm.solicitante_telefone = e.target.value; });
    container.querySelector('#dr-proc')?.addEventListener('input', (e) => { state.directForm.numero_processo = e.target.value; });
    container.querySelector('#dr-bairro')?.addEventListener('input', (e) => { state.directForm.bairro = e.target.value; });
    container.querySelector('#dr-sint')?.addEventListener('input', (e) => { state.directForm.descricao_sintomas = e.target.value; });
    container.querySelector('#mat-direct-form')?.addEventListener('submit', handleDirectAdmission);

    // Sinais vitais
    container.querySelector('#vt-pas')?.addEventListener('input', (e) => { state.vitalForm.pressao_sistolica = e.target.value; });
    container.querySelector('#vt-pad')?.addEventListener('input', (e) => { state.vitalForm.pressao_diastolica = e.target.value; });
    container.querySelector('#vt-fc')?.addEventListener('input', (e) => { state.vitalForm.frequencia_cardiaca = e.target.value; });
    container.querySelector('#vt-temp')?.addEventListener('input', (e) => { state.vitalForm.temperatura = e.target.value; });
    container.querySelector('#vt-spo2')?.addEventListener('input', (e) => { state.vitalForm.saturacao_spo2 = e.target.value; });
    container.querySelector('#vt-bcf')?.addEventListener('input', (e) => { state.vitalForm.batimentos_fetais_bcf = e.target.value; });
    container.querySelector('#vt-glic')?.addEventListener('input', (e) => { state.vitalForm.glicemia = e.target.value; });
    container.querySelector('#vt-dor')?.addEventListener('input', (e) => { state.vitalForm.nivel_dor = e.target.value; });
    container.querySelector('#vt-obs')?.addEventListener('input', (e) => { state.vitalForm.observacoes = e.target.value; });
    container.querySelector('#mat-vitals-form')?.addEventListener('submit', handleAddVitals);

    // Exames
    container.querySelector('#ex-tipo')?.addEventListener('change', (e) => { state.examForm.tipo_exame = e.target.value; });
    container.querySelector('#ex-setor')?.addEventListener('change', (e) => { state.examForm.setor_responsavel = e.target.value; });
    container.querySelector('#ex-prio')?.addEventListener('change', (e) => { state.examForm.prioridade_exame = e.target.value; });
    container.querySelector('#mat-exam-form')?.addEventListener('submit', handleRequestExam);
    container.querySelectorAll('.ex-result-input').forEach((inp) => {
      inp.addEventListener('input', (e) => { state.examResultInputs[inp.dataset.id] = e.target.value; });
    });
    container.querySelectorAll('.ex-complete-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleCompleteExam(btn.dataset.id));
    });

    // Medicamentos
    container.querySelector('#md-nome')?.addEventListener('input', (e) => { state.medForm.nome_medicamento = e.target.value; });
    container.querySelector('#md-dose')?.addEventListener('input', (e) => { state.medForm.dosagem = e.target.value; });
    container.querySelector('#md-via')?.addEventListener('change', (e) => { state.medForm.via_administracao = e.target.value; });
    container.querySelector('#md-freq')?.addEventListener('input', (e) => { state.medForm.frequencia = e.target.value; });
    container.querySelector('#mat-med-form')?.addEventListener('submit', handlePrescribeMed);
    container.querySelectorAll('.med-status-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleMedStatus(btn.dataset.id, btn.dataset.status));
    });

    // Leito & Alta
    container.querySelector('#mat-assign-bed-select')?.addEventListener('change', (e) => { state.transferLeitoId = e.target.value; });
    container.querySelector('#mat-assign-bed-btn')?.addEventListener('click', handleAssignBed);
    container.querySelector('#ds-desfecho')?.addEventListener('change', (e) => { state.dischargeForm.desfecho_clinico = e.target.value; });
    container.querySelector('#ds-resumo')?.addEventListener('input', (e) => { state.dischargeForm.resumo_alta = e.target.value; });
    container.querySelector('#mat-discharge-form')?.addEventListener('submit', handleDischarge);

    // Mapa de Leitos & Farmácia
    container.querySelectorAll('.bed-status-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api.updateBedStatus(btn.dataset.id, { estado: btn.dataset.status });
        await loadData();
      });
    });
    container.querySelectorAll('.inv-adj-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api.updateInventoryItem(btn.dataset.id, parseInt(btn.dataset.qty, 10));
        await loadData();
      });
    });
  };

  render();
  loadData();

  const unsubs = [
    subscribeSocket('occurrence:created', loadData),
    subscribeSocket('occurrence:maternity_notified', loadData),
    subscribeSocket('occurrence:updated', loadData),
    subscribeSocket('occurrence:reception_confirmed', loadData),
    subscribeSocket('clinical:vitals_recorded', loadData),
    subscribeSocket('clinical:exam_updated', loadData),
    subscribeSocket('clinical:medication_updated', loadData),
    subscribeSocket('maternity:capacity_updated', loadData),
  ];

  return () => {
    unmounted = true;
    unsubs.forEach((u) => u());
  };
};
