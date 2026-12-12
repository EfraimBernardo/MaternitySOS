/**
 * ============================================================================
 * PAINEL DO ADMINISTRADOR (frontend/js/views/admin.js)
 * ============================================================================
 * Vista completa do Administrador Geral dividida em 5 separadores (tabs):
 * 1. Indicadores Globais (KPIs de tempo médio, distribuição por canal/município e mapa).
 * 2. Utilizadores & Perfis (tabela de contas RBAC e formulário de criação).
 * 3. Vias & Zonas de Luanda (gestão e validação de acessibilidade viária).
 * 4. Frota & Maternidades (estado em tempo real das ambulâncias e hospitais).
 * 5. Auditoria Operacional (registo histórico completo de ações audit_logs).
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Proteção XSS e formatação de data/hora para Angola
import { escapeHtml, formatDateTimeAo } from '../utils.js';
// Badge de condição viária e mapa SVG de Luanda
import { renderRoadAccessibilityBadge } from '../components/badges.js';
import { renderLuandaMap } from '../components/luandaMap.js';

// Monta o painel administrativo dentro de container e retorna função cleanup
export const mountAdminDashboard = (container) => {
  // Estado central do painel administrativo
  const state = {
    activeTab: 'kpis',
    kpis: null,
    users: [],
    zones: [],
    auditLogs: [],
    ambulances: [],
    maternities: [],
    loading: true,
    // Dados do formulário "Cadastrar Novo Utilizador"
    newUser: {
      nome: '',
      email: '',
      telefone: '',
      password: '',
      perfil: 'operador',
      municipio_base: 'Luanda',
      bairro_base: '',
    },
    creatingUser: false,
    createSuccess: '',
    createError: '',
    // Estado do modal de edição de acessibilidade viária de uma zona
    selectedZone: null,
    verifyClass: 'Acesso normal',
    verifyPontoEncontro: '',
  };

  // Bandeira para evitar atualizar o DOM caso o utilizador faça logout enquanto pedidos ainda decorrem
  let unmounted = false;
  let successTimer = null;

  // Carrega todos os dados necessários em paralelo usando Promise.all (muito mais rápido que um de cada vez)
  const loadData = async () => {
    try {
      const [kpiRes, usrRes, zonRes, audRes, ambRes, matRes] = await Promise.all([
        api.getDashboardKPIs(),
        api.getUsers(),
        api.getZones(),
        api.getAuditLogs(),
        api.getAmbulances(),
        api.getMaternities(),
      ]);

      if (unmounted) return;

      if (kpiRes.success) state.kpis = kpiRes.kpis;
      if (usrRes.success) state.users = usrRes.users || [];
      if (zonRes.success) state.zones = zonRes.zonas || [];
      if (audRes.success) state.auditLogs = audRes.logs || [];
      if (ambRes.success) state.ambulances = ambRes.ambulancias || [];
      if (matRes.success) state.maternities = matRes.maternidades || [];
    } catch (err) {
      console.error('Falha ao carregar dados do admin:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  // Cria um novo utilizador no backend e recarrega a lista
  const handleCreateUser = async (e) => {
    e.preventDefault();
    state.creatingUser = true;
    state.createSuccess = '';
    state.createError = '';
    render();

    try {
      await api.createUser(state.newUser);
      state.createSuccess = `Utilizador ${state.newUser.nome} (${state.newUser.perfil}) registado com sucesso!`;
      // Limpa o formulário após gravar com sucesso
      state.newUser = {
        nome: '',
        email: '',
        telefone: '',
        password: '',
        perfil: 'operador',
        municipio_base: 'Luanda',
        bairro_base: '',
      };
      await loadData();
      // Esconde automaticamente o banner verde de sucesso passados 5 segundos
      clearTimeout(successTimer);
      successTimer = setTimeout(() => {
        state.createSuccess = '';
        if (!unmounted) render();
      }, 5000);
    } catch (err) {
      state.createError = err.message || 'Falha ao criar utilizador.';
    } finally {
      state.creatingUser = false;
      if (!unmounted) render();
    }
  };

  // Grava a nova classificação viária e ponto de encontro para uma zona de Luanda
  const handleVerifyZone = async (zoneId) => {
    try {
      await api.verifyRoadCondition(zoneId, {
        classificacao_acesso: state.verifyClass,
        ponto_encontro_alternativo: state.verifyPontoEncontro,
        bloqueio_ativo: state.verifyClass === 'Acesso impossível para ambulância convencional',
      });
      state.selectedZone = null;
      await loadData();
    } catch (err) {
      alert(`Erro: ${err.message}`);
    }
  };

  // Aba 1: Desenha os cartões de KPIs, distribuição por canal/município e mapa global
  const renderKpisTab = () => {
    if (!state.kpis) return '';
    const kpis = state.kpis;

    // Lista de canais de entrada (App, USSD, Chamada 114, etc.)
    const channelsHtml = (kpis.distribuicao_canais || [])
      .map(
        (c) => `
        <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 12px 18px; border-radius: 10px; border: 1.5px solid #E2E8F0; font-size: 15px;">
          <span style="color: #1E293B; font-weight: 700;">${escapeHtml(c.canal_entrada)}</span>
          <strong class="tabular-nums" style="color: #0284C7; font-size: 16px;">${escapeHtml(c.total)} pedidos</strong>
        </div>
      `
      )
      .join('');

    // Distribuição pelas 5 cores da Triagem Obstétrica (TCC)
    const coresHtml = (kpis.distribuicao_cores || [])
      .map(
        (c) => `
        <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 10px 16px; border-radius: 10px; border: 1.5px solid #E2E8F0; font-size: 14px;">
          <span style="color: #1E293B; font-weight: 700;">${escapeHtml(c.prioridade)}</span>
          <strong class="tabular-nums" style="color: #0284C7; font-size: 15px;">${escapeHtml(c.total)} casos</strong>
        </div>
      `
      )
      .join('');

    // Distribuição por tipo de urgência obstétrica (TCC Secção 1.2.3)
    const urgenciasHtml = (kpis.distribuicao_urgencias || [])
      .map(
        (u) => `
        <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 10px 16px; border-radius: 10px; border: 1.5px solid #E2E8F0; font-size: 14px;">
          <span style="color: #1E293B; font-weight: 700;">${escapeHtml(u.tipo_urgencia)}</span>
          <strong class="tabular-nums" style="color: #DC2626; font-size: 15px;">${escapeHtml(u.total)}</strong>
        </div>
      `
      )
      .join('');

    // Lista de ocorrências por bairro/zona de Viana e Luanda
    const municipiosHtml = (kpis.distribuicao_municipios || [])
      .map(
        (m) => `
        <div style="display: flex; justify-content: space-between; align-items: center; background-color: #F8FAFC; padding: 12px 18px; border-radius: 10px; border: 1.5px solid #E2E8F0; font-size: 15px;">
          <span style="color: #1E293B; font-weight: 700;">${escapeHtml(m.municipio)}</span>
          <strong class="tabular-nums" style="color: #059669; font-size: 16px;">${escapeHtml(m.total)} atendimentos</strong>
        </div>
      `
      )
      .join('');

    return `
      <div style="display: flex; flex-direction: column; gap: 26px;">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px;">
          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 20px;">
            <div style="font-size: 13.5px; color: #64748B; font-weight: 700;">Total de Urgências Obstétricas</div>
            <div class="tabular-nums" style="font-size: 32px; font-weight: 800; color: #0F172A; margin-top: 6px;">${escapeHtml(kpis.ocorrencias.total_ocorrencias)}</div>
            <div style="font-size: 12.5px; color: #DC2626; font-weight: 700; margin-top: 4px;">${escapeHtml(kpis.ocorrencias.ativas)} ativas • ${escapeHtml(kpis.ocorrencias.altas_clinicas || 0)} altas clínicas</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 20px;">
            <div style="font-size: 13.5px; color: #64748B; font-weight: 700;">Leitos Clínica Sagrada Esperança</div>
            <div class="tabular-nums" style="font-size: 32px; font-weight: 800; color: #059669; margin-top: 6px;">${escapeHtml(kpis.leitos?.leitos_livres || 0)} / ${escapeHtml(kpis.leitos?.total_leitos || 0)}</div>
            <div style="font-size: 12.5px; color: #64748B; margin-top: 4px;">Livres (${escapeHtml(kpis.leitos?.leitos_ocupados || 0)} ocupados)</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 20px;">
            <div style="font-size: 13.5px; color: #64748B; font-weight: 700;">Média de Resposta (Call Center)</div>
            <div class="tabular-nums" style="font-size: 32px; font-weight: 800; color: #0284C7; margin-top: 6px;">${escapeHtml(kpis.tempos_medios_minutos.media_minutos_primeira_resposta || '4.0')} min</div>
            <div style="font-size: 12.5px; color: #64748B; margin-top: 4px;">Do registo à triagem por 5 cores</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 20px;">
            <div style="font-size: 13.5px; color: #64748B; font-weight: 700;">Alertas Vitais &amp; Exames</div>
            <div class="tabular-nums" style="font-size: 32px; font-weight: 800; color: #D97706; margin-top: 6px;">${escapeHtml(kpis.clinico?.sinais_vitais_criticos || 0)} alertas</div>
            <div style="font-size: 12.5px; color: #64748B; margin-top: 4px;">${escapeHtml(kpis.clinico?.exames_concluidos || 0)} exames concluídos • ${escapeHtml(kpis.clinico?.medicacoes_administradas || 0)} medicações</div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 20px;">
          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 22px;">
            <h3 style="font-size: 16px; font-weight: 800; color: #0F172A; margin-bottom: 14px;">Triagem Obstétrica por 5 Cores (TCC):</h3>
            <div style="display: flex; flex-direction: column; gap: 10px;">${coresHtml}</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 22px;">
            <h3 style="font-size: 16px; font-weight: 800; color: #0F172A; margin-bottom: 14px;">Principais Tipos de Urgências Obstétricas:</h3>
            <div style="display: flex; flex-direction: column; gap: 10px;">${urgenciasHtml}</div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 20px;">
          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 22px;">
            <h3 style="font-size: 16px; font-weight: 800; color: #0F172A; margin-bottom: 14px;">Canais de Entrada (Call Center &amp; Web):</h3>
            <div style="display: flex; flex-direction: column; gap: 10px;">${channelsHtml}</div>
          </div>

          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 22px;">
            <h3 style="font-size: 16px; font-weight: 800; color: #0F172A; margin-bottom: 14px;">Atendimentos por Bairro / Zona (Viana / Zango):</h3>
            <div style="display: flex; flex-direction: column; gap: 10px;">${municipiosHtml}</div>
          </div>
        </div>

        <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px;">
          <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 16px;">Mapa Operacional — Viana / Zango 2 (Clínica Sagrada Esperança):</h3>
          ${renderLuandaMap({
            height: '400px',
            ambulances: state.ambulances,
            maternities: state.maternities,
          })}
        </div>
      </div>
    `;
  };

  // Aba 2: Tabela de utilizadores registados e formulário para criar novas contas
  const renderUsersTab = () => {
    const rowsHtml = state.users
      .map(
        (u) => `
        <tr style="border-bottom: 1px solid #F1F5F9;">
          <td style="padding: 12px 10px; font-weight: 800; color: #0F172A;">${escapeHtml(u.nome)}</td>
          <td style="padding: 12px 10px; color: #475569;">${escapeHtml(u.email)}<br /><span style="font-size: 13px; color: #64748B;">${escapeHtml(u.telefone)}</span></td>
          <td style="padding: 12px 10px;">
            <span style="padding: 4px 10px; border-radius: 6px; background-color: #E0F2FE; color: #0284C7; font-size: 12.5px; font-weight: 800;">${escapeHtml(u.perfil)}</span>
          </td>
          <td style="padding: 12px 10px; color: #64748B;">${escapeHtml(u.municipio_base)}</td>
          <td style="padding: 12px 10px;">
            <span style="color: ${u.ativo ? '#059669' : '#DC2626'}; font-weight: 800; font-size: 13px;">${u.ativo ? '● Ativo' : '● Inativo'}</span>
          </td>
        </tr>
      `
      )
      .join('');

    return `
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 26px;">
        <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px; box-shadow: 0 2px 5px rgba(0,0,0,0.04);">
          <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 16px;">Utilizadores do Sistema Registados (${state.users.length})</h3>
          <div style="max-height: 620px; overflow-y: auto;">
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; text-align: left;">
              <thead>
                <tr style="border-bottom: 2px solid #CBD5E1; color: #64748B;">
                  <th style="padding: 12px 10px;">Nome</th>
                  <th style="padding: 12px 10px;">Email / Contacto</th>
                  <th style="padding: 12px 10px;">Perfil RBAC</th>
                  <th style="padding: 12px 10px;">Zona</th>
                  <th style="padding: 12px 10px;">Estado</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>

        <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px; box-shadow: 0 2px 5px rgba(0,0,0,0.04);">
          <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 6px;">Cadastrar Novo Utilizador Oficial</h3>
          <p style="font-size: 14px; color: #64748B; margin-bottom: 18px;">Atribua credenciais e perfil RBAC para profissionais da saúde e operadores</p>

          ${
            state.createSuccess
              ? `<div style="background-color: #ECFDF5; border: 1.5px solid #A7F3D0; color: #065F46; padding: 12px 16px; border-radius: 8px; font-size: 14px; margin-bottom: 14px; font-weight: 700;">✓ ${escapeHtml(state.createSuccess)}</div>`
              : ''
          }
          ${
            state.createError
              ? `<div style="background-color: #FEF2F2; border: 1.5px solid #FCA5A5; color: #991B1B; padding: 12px 16px; border-radius: 8px; font-size: 14px; margin-bottom: 14px;">⚠️ ${escapeHtml(state.createError)}</div>`
              : ''
          }

          <form id="admin-create-user-form" style="display: flex; flex-direction: column; gap: 14px;">
            <div>
              <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 4px;">Nome Completo *</label>
              <input type="text" id="au-nome" required placeholder="Ex: Dra. Ana Luísa dos Santos" value="${escapeHtml(state.newUser.nome)}" style="width: 100%;" />
            </div>
            <div>
              <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 4px;">Email Institucional *</label>
              <input type="email" id="au-email" required placeholder="nome@maternitysos.ao" value="${escapeHtml(state.newUser.email)}" style="width: 100%;" />
            </div>
            <div>
              <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 4px;">Telefone de Contacto (+244) *</label>
              <input type="text" id="au-telefone" required placeholder="+244 9..." value="${escapeHtml(state.newUser.telefone)}" style="width: 100%;" />
            </div>
            <div>
              <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 4px;">Palavra-Passe Provisória *</label>
              <input type="password" id="au-password" required placeholder="••••••••" value="${escapeHtml(state.newUser.password)}" style="width: 100%;" />
            </div>
            <div>
              <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 4px;">Perfil de Acesso (RBAC) *</label>
              <select id="au-perfil" style="width: 100%;">
                <option value="operador" ${state.newUser.perfil === 'operador' ? 'selected' : ''}>Operador Call Center 114</option>
                <option value="supervisor" ${state.newUser.perfil === 'supervisor' ? 'selected' : ''}>Supervisor Central de Regulação</option>
                <option value="equipa_emergencia" ${state.newUser.perfil === 'equipa_emergencia' ? 'selected' : ''}>Equipa de Emergência / Ambulância INEMA</option>
                <option value="maternidade" ${state.newUser.perfil === 'maternidade' ? 'selected' : ''}>Maternidade Hospitalar</option>
                <option value="administrador" ${state.newUser.perfil === 'administrador' ? 'selected' : ''}>Administrador de Sistema</option>
                <option value="cidadao" ${state.newUser.perfil === 'cidadao' ? 'selected' : ''}>Cidadão / Acompanhante</option>
                <option value="gravida" ${state.newUser.perfil === 'gravida' ? 'selected' : ''}>Grávida / Gestante</option>
              </select>
            </div>

            <button type="submit" ${state.creatingUser ? 'disabled' : ''} style="background-color: #0284C7; color: #FFFFFF; padding: 13px 20px; border-radius: 10px; font-size: 15px; font-weight: 800; margin-top: 8px;">
              ${state.creatingUser ? 'A registar...' : 'Criar Utilizador'}
            </button>
          </form>
        </div>
      </div>
    `;
  };

  // Aba 3: Lista de zonas vulneráveis de Luanda e modal inline para atualizar estado da via
  const renderZonesTab = () => {
    const zonesHtml = state.zones
      .map(
        (z) => `
        <div style="background-color: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 12px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px;">
          <div>
            <div style="display: flex; align-items: center; gap: 10px;">
              <strong style="font-size: 16px; color: #0F172A;">${escapeHtml(z.nome_zona)}</strong>
              <span style="font-size: 13px; color: #64748B;">(${escapeHtml(z.municipio)})</span>
            </div>
            <div style="font-size: 14px; color: #334155; margin-top: 4px;">${escapeHtml(z.descricao_condicoes)}</div>
            ${
              z.ponto_encontro_alternativo
                ? `<div style="font-size: 13.5px; color: #D97706; margin-top: 4px; font-weight: 700;">📍 Ponto de Encontro: ${escapeHtml(z.ponto_encontro_alternativo)}</div>`
                : ''
            }
          </div>

          <div style="display: flex; align-items: center; gap: 12px;">
            ${renderRoadAccessibilityBadge(z.classificacao_acesso)}
            <button type="button" class="admin-edit-zone-btn" data-id="${escapeHtml(z.id)}" style="padding: 8px 16px; background-color: #FFFFFF; border: 1.5px solid #CBD5E1; color: #0284C7; border-radius: 8px; font-size: 13.5px; font-weight: 800;">Editar / Verificar</button>
          </div>
        </div>
      `
      )
      .join('');

    // Se o administrador clicou em "Editar / Verificar", desenha o modal de edição sobreposto
    const zoneModalHtml = state.selectedZone
      ? `
        <div style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background-color: rgba(15, 23, 42, 0.45); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 24px;">
          <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 16px; padding: 28px; max-width: 540px; width: 100%; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.12);">
            <h4 style="font-size: 18px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Atualizar Acessibilidade: ${escapeHtml(state.selectedZone.nome_zona)}</h4>
            <div style="display: flex; flex-direction: column; gap: 16px; margin-top: 16px;">
              <div>
                <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 5px;">Classificação Oficial de Acesso:</label>
                <select id="az-class-select" style="width: 100%;">
                  <option value="Acesso normal" ${state.verifyClass === 'Acesso normal' ? 'selected' : ''}>Acesso normal</option>
                  <option value="Acesso condicionado" ${state.verifyClass === 'Acesso condicionado' ? 'selected' : ''}>Acesso condicionado</option>
                  <option value="Acesso impossível para ambulância convencional" ${state.verifyClass === 'Acesso impossível para ambulância convencional' ? 'selected' : ''}>Acesso impossível para ambulância convencional</option>
                </select>
              </div>
              <div>
                <label style="display: block; font-size: 13.5px; color: #334155; font-weight: 700; margin-bottom: 5px;">Ponto de Encontro Alternativo Recomendado:</label>
                <input type="text" id="az-ponto-input" placeholder="Ex: Largo da BCA, Esquadra da 5ª Avenida..." value="${escapeHtml(state.verifyPontoEncontro)}" style="width: 100%;" />
              </div>
              <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 12px;">
                <button type="button" id="az-cancel-btn" style="padding: 9px 16px; font-size: 14px; color: #64748B; background-color: #F1F5F9; border-radius: 8px;">Cancelar</button>
                <button type="button" id="az-save-btn" style="background-color: #0284C7; color: #FFFFFF; padding: 9px 20px; border-radius: 8px; font-size: 14px; font-weight: 800;">Gravar Alteração</button>
              </div>
            </div>
          </div>
        </div>
      `
      : '';

    return `
      <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px; box-shadow: 0 2px 5px rgba(0,0,0,0.04);">
        <div style="margin-bottom: 18px;">
          <h3 style="font-size: 18px; font-weight: 800; color: #0F172A;">Zonas de Luanda e Monitorização de Acessibilidade Viária</h3>
          <p style="font-size: 14px; color: #64748B; margin-top: 2px;">Classificação das vias para ambulâncias e definição de pontos de encontro seguros</p>
        </div>
        <div style="display: flex; flex-direction: column; gap: 12px;">${zonesHtml}</div>
        ${zoneModalHtml}
      </div>
    `;
  };

  // Aba 4: Cartões resumo de todas as maternidades e ambulâncias de Luanda
  const renderOperationsTab = () => {
    const matsHtml = state.maternities
      .map(
        (mat) => `
        <div style="background-color: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 12px; padding: 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="font-size: 15px; color: #0F172A;">${escapeHtml(mat.nome)} (${escapeHtml(mat.sigla)})</strong>
            <span style="font-size: 12px; padding: 3px 9px; border-radius: 5px; background-color: #ECFDF5; color: #059669; font-weight: 800;">${escapeHtml(mat.estado_funcionamento)}</span>
          </div>
          <div style="font-size: 13.5px; color: #64748B; margin-top: 4px;">Município: ${escapeHtml(mat.municipio)} • Bairro: ${escapeHtml(mat.bairro)}</div>
          <div style="display: flex; gap: 16px; margin-top: 12px; font-size: 13px;">
            <div>Camas Livres: <strong style="color: #059669;">${escapeHtml(mat.camas_obstetricas_livres)}</strong></div>
            <div>Salas Parto: <strong style="color: #0284C7;">${escapeHtml(mat.salas_parto_ativas)}</strong></div>
            <div>Bloco: <strong style="color: ${mat.bloco_operatorio_disponivel ? '#059669' : '#DC2626'};">${mat.bloco_operatorio_disponivel ? 'Disponível' : 'Ocupado'}</strong></div>
          </div>
        </div>
      `
      )
      .join('');

    const ambsHtml = state.ambulances
      .map(
        (amb) => `
        <div style="background-color: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 12px; padding: 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="font-size: 15px; color: #0F172A;">${escapeHtml(amb.codigo_identificacao)}</strong>
            <span style="font-size: 12px; padding: 3px 9px; border-radius: 5px; background-color: ${amb.estado_operacional === 'Livre' ? '#ECFDF5' : '#E0F2FE'}; color: ${amb.estado_operacional === 'Livre' ? '#059669' : '#0284C7'}; font-weight: 800;">${escapeHtml(amb.estado_operacional)}</span>
          </div>
          <div style="font-size: 13.5px; color: #64748B; margin-top: 4px;">Instituição: ${escapeHtml(amb.instituicao)} • Base: ${escapeHtml(amb.municipio_base || amb.base_operacional || '')}</div>
          <div style="font-size: 13px; color: #334155; margin-top: 8px;">Equipa: ${escapeHtml(amb.equipa_designada || amb.equipa_responsavel || 'Equipa de Turno')}</div>
        </div>
      `
      )
      .join('');

    return `
      <div style="display: flex; flex-direction: column; gap: 26px;">
        <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px; box-shadow: 0 2px 5px rgba(0,0,0,0.04);">
          <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 16px;">Rede de Maternidades da Província de Luanda (${state.maternities.length})</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px;">${matsHtml}</div>
        </div>

        <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px; box-shadow: 0 2px 5px rgba(0,0,0,0.04);">
          <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 16px;">Frota de Ambulâncias em Luanda (${state.ambulances.length})</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px;">${ambsHtml}</div>
        </div>
      </div>
    `;
  };

  // Aba 5: Tabela cronológica dos registos de auditoria (audit_logs)
  const renderAuditTab = () => {
    const rowsHtml = state.auditLogs
      .map(
        (log) => `
        <tr style="border-bottom: 1px solid #F1F5F9;">
          <td class="tabular-nums" style="padding: 10px; color: #64748B; white-space: nowrap;">${escapeHtml(formatDateTimeAo(log.created_at))}</td>
          <td style="padding: 10px; font-weight: 800; color: #0F172A;">${escapeHtml(log.usuario_nome)}</td>
          <td style="padding: 10px; color: #0284C7; font-weight: 700;">${escapeHtml(log.perfil)}</td>
          <td style="padding: 10px; font-weight: 800; color: #1E293B;">${escapeHtml(log.acao)}</td>
          <td style="padding: 10px; color: #64748B;">${escapeHtml(log.entidade)} #${escapeHtml(log.entidade_id)}</td>
          <td style="padding: 10px; color: #334155;">${escapeHtml(log.detalhes)}</td>
        </tr>
      `
      )
      .join('');

    return `
      <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 24px; box-shadow: 0 2px 5px rgba(0,0,0,0.04);">
        <h3 style="font-size: 17px; font-weight: 800; color: #0F172A; margin-bottom: 16px;">Registos de Auditoria e Conformidade Legal (${state.auditLogs.length})</h3>
        <div style="max-height: 620px; overflow-y: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13.5px; text-align: left;">
            <thead>
              <tr style="border-bottom: 2px solid #CBD5E1; color: #64748B;">
                <th style="padding: 10px;">Data / Hora</th>
                <th style="padding: 10px;">Utilizador</th>
                <th style="padding: 10px;">Perfil</th>
                <th style="padding: 10px;">Ação Realizada</th>
                <th style="padding: 10px;">Entidade</th>
                <th style="padding: 10px;">Detalhes Operacionais</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  };

  // Renderiza o painel completo preservando o foco/posição do cursor se um input estava focado
  const render = () => {
    const activeElId = document.activeElement?.id || null;
    const selStart = document.activeElement?.selectionStart ?? null;
    const selEnd = document.activeElement?.selectionEnd ?? null;

    // Definição dos 5 separadores de navegação do painel
    const tabs = [
      { key: 'kpis', label: '📊 Indicadores Globais' },
      { key: 'users', label: '👥 Utilizadores & Perfis' },
      { key: 'zones', label: '🛣️ Vias & Zonas de Luanda' },
      { key: 'operations', label: '🏥 Frota & Maternidades' },
      { key: 'audit', label: '🔒 Auditoria Operacional' },
    ];

    const tabsHtml = tabs
      .map((tab) => {
        const isActive = state.activeTab === tab.key;
        return `<button type="button" class="admin-tab-btn" data-tab="${tab.key}" style="padding: 10px 18px; border-radius: 10px; font-size: 14.5px; font-weight: ${isActive ? '800' : '600'}; background-color: ${isActive ? '#0284C7' : '#F1F5F9'}; color: ${isActive ? '#FFFFFF' : '#334155'}; border: ${isActive ? '1px solid #0284C7' : '1.5px solid #E2E8F0'}; cursor: pointer;">${tab.label}</button>`;
      })
      .join('');

    // Seleciona o HTML correspondente ao separador ativo
    let tabContentHtml = '';
    if (state.activeTab === 'kpis') tabContentHtml = renderKpisTab();
    else if (state.activeTab === 'users') tabContentHtml = renderUsersTab();
    else if (state.activeTab === 'zones') tabContentHtml = renderZonesTab();
    else if (state.activeTab === 'operations') tabContentHtml = renderOperationsTab();
    else if (state.activeTab === 'audit') tabContentHtml = renderAuditTab();

    container.innerHTML = `
      <div style="max-width: 1560px; margin: 0 auto; padding: 28px 32px 70px;">
        <div style="background-color: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 16px; padding: 24px 28px; margin-bottom: 28px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 18px; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.04);">
          <div>
            <span style="font-size: 13px; color: #0284C7; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;">PAINEL DE ADMINISTRAÇÃO E AUDITORIA GERAL</span>
            <h2 style="font-size: 24px; font-weight: 800; color: #0F172A; margin-top: 3px;">Coordenação Central MATERNITY SOS Luanda</h2>
            <p style="font-size: 15px; color: #64748B; margin-top: 2px;">Gestão de equipas, infraestrutura viária de Luanda, auditoria operacional e indicadores globais</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">${tabsHtml}</div>
        </div>

        ${tabContentHtml}
      </div>
    `;

    bindEvents();

    // Restaura o foco e seleção do texto após re-renderizar o innerHTML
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

  // Liga os eventos de navegação, formulário de utilizador e modal de zonas
  const bindEvents = () => {
    container.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        render();
      });
    });

    // Campos do formulário de novo utilizador
    container.querySelector('#au-nome')?.addEventListener('input', (e) => {
      state.newUser.nome = e.target.value;
    });
    container.querySelector('#au-email')?.addEventListener('input', (e) => {
      state.newUser.email = e.target.value;
    });
    container.querySelector('#au-telefone')?.addEventListener('input', (e) => {
      state.newUser.telefone = e.target.value;
    });
    container.querySelector('#au-password')?.addEventListener('input', (e) => {
      state.newUser.password = e.target.value;
    });
    container.querySelector('#au-perfil')?.addEventListener('change', (e) => {
      state.newUser.perfil = e.target.value;
    });
    container.querySelector('#admin-create-user-form')?.addEventListener('submit', handleCreateUser);

    // Botões "Editar / Verificar" de cada zona vulnerável
    container.querySelectorAll('.admin-edit-zone-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const z = state.zones.find((item) => String(item.id) === String(btn.dataset.id));
        if (z) {
          state.selectedZone = z;
          state.verifyClass = z.classificacao_acesso;
          state.verifyPontoEncontro = z.ponto_encontro_alternativo || '';
          render();
        }
      });
    });

    // Controlos do modal de edição de zona
    container.querySelector('#az-class-select')?.addEventListener('change', (e) => {
      state.verifyClass = e.target.value;
    });
    container.querySelector('#az-ponto-input')?.addEventListener('input', (e) => {
      state.verifyPontoEncontro = e.target.value;
    });
    container.querySelector('#az-cancel-btn')?.addEventListener('click', () => {
      state.selectedZone = null;
      render();
    });
    container.querySelector('#az-save-btn')?.addEventListener('click', () => {
      if (state.selectedZone) handleVerifyZone(state.selectedZone.id);
    });
  };

  // Renderização inicial e carregamento assíncrono dos dados
  render();
  loadData();

  // Função de desmontagem (cleanup) chamada pelo app.js ao sair deste ecrã
  return () => {
    unmounted = true;
    clearTimeout(successTimer);
  };
};
