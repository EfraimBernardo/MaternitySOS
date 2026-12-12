/**
 * ============================================================================
 * PORTAL DA GRÁVIDA E DO CIDADÃO (frontend/js/views/gravidaPortal.js)
 * ============================================================================
 * Interface simples, acessível e acolhedora para quem está em situação de
 * emergência obstétrica:
 * - Aba 1 ("Pedir Ajuda" / "Seguir Socorro"): botão gigante "ESTOU A PASSAR MAL",
 *   seleção tátil de sintomas, captura de GPS com fallback manual e rastreamento
 *   em tempo real da ambulância no mapa de Luanda.
 * - Aba 2 ("Minha Gravidez"): caderneta pré-natal (visível apenas à própria grávida;
 *   escondida do perfil 'cidadao' por privacidade!).
 * - Aba 3 ("Ajudar Vizinha"): formulário solidário para chamar socorro por terceiras.
 * ============================================================================
 */

// Cliente HTTP da API
import { api } from '../api.js';
// Subscrição Socket.IO em tempo real
import { subscribeSocket } from '../socket.js';
// Proteção XSS
import { escapeHtml } from '../utils.js';
// Badge de estado e barra de 6 etapas
import { renderStatusBadge, renderLifecycleStepTracker } from '../components/badges.js';
// Mapa SVG de Luanda
import { renderLuandaMap } from '../components/luandaMap.js';

// Monta o portal da gestante / cidadão e retorna função cleanup
export const mountGravidaPortal = (container, { user }) => {
  // Se for 'cidadao', oculta a aba pessoal "Minha Gravidez" (privacidade clínica)
  const isCitizen = user?.perfil === 'cidadao';

  // Estado local do portal
  const state = {
    currentTab: 'socorro',
    activeOccurrence: null,
    loading: true,
    requesting: false,
    successMsg: '',
    errorMsg: '',
    showForm: false,
    sintomasSelecionados: [],
    outrosSintomas: '',
    bairro: user?.bairro_base || 'Zango 2',
    rua: 'Rua 14, Quadra G',
    pontoReferencia: 'Próximo ao Mercado do Zango 2',
    telefoneContato: user?.telefone || '+244 923 456 789',
    usarGps: true,
    coords: { lat: -8.9675, lon: 13.3880 },
    nomeOutra: '',
    relacaoOutra: 'Vizinho',
  };

  // Cartões grandes com ícones e linguagem simples para facilitar o toque mesmo em pânico
  const sintomasAmigaveis = [
    { id: 'hemorragia', icon: '🩸', label: 'Sangramento / Sangue', desc: 'Perda de sangue pela vagina' },
    { id: 'dores', icon: '⚡', label: 'Dores Fortes na Barriga', desc: 'Contrações ou cólicas muito intensas' },
    { id: 'bolsa', icon: '💧', label: 'Bolsa Rota / Água a Sair', desc: 'Líquido a escorrer pelas pernas' },
    { id: 'eclampsia', icon: '🧠', label: 'Dor de Cabeça / Tonturas', desc: 'Visão com pontos brilhantes ou pressão alta' },
    { id: 'parto', icon: '👶', label: 'Bebé a Querer Nascer', desc: 'Sensação de cabeça a querer sair' },
    { id: 'febre', icon: '🌡️', label: 'Febre Alta e Tremores', desc: 'Corpo muito quente ou calafrios fortes' },
  ];

  let unmounted = false;
  let successTimer = null;
  let errorTimer = null;

  // Verifica se já existe alguma ocorrência ativa (não concluída/cancelada) associada a este utilizador
  const fetchActiveOccurrences = async () => {
    try {
      const res = await api.getOccurrences();
      if (unmounted) return;
      if (res.success && res.ocorrencias.length > 0) {
        const active = res.ocorrencias.find(
          (o) => o.estado_ocorrencia !== 'Concluída' && o.estado_ocorrencia !== 'Cancelada'
        );
        state.activeOccurrence = active || null;
      } else {
        state.activeOccurrence = null;
      }
    } catch (err) {
      console.error('Falha ao carregar ocorrências:', err);
    } finally {
      state.loading = false;
      if (!unmounted) render();
    }
  };

  // Adiciona ou remove um sintoma da lista selecionada ao tocar no cartão
  const handleToggleSintoma = (label) => {
    if (state.sintomasSelecionados.includes(label)) {
      state.sintomasSelecionados = state.sintomasSelecionados.filter((item) => item !== label);
    } else {
      state.sintomasSelecionados = [...state.sintomasSelecionados, label];
    }
    render();
  };

  // Tenta obter a localização real pelo GPS do navegador/telemóvel; se falhar, ativa fallback manual sem bloquear
  const handleCaptureGps = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          state.usarGps = true;
          state.successMsg = 'Localização GPS capturada com sucesso!';
          render();
          clearTimeout(successTimer);
          successTimer = setTimeout(() => {
            state.successMsg = '';
            if (!unmounted) render();
          }, 4000);
        },
        () => {
          state.errorMsg = 'Sinal de GPS fraco. Por favor, confirme o Bairro e o Ponto de Referência.';
          state.usarGps = false;
          render();
          clearTimeout(errorTimer);
          errorTimer = setTimeout(() => {
            state.errorMsg = '';
            if (!unmounted) render();
          }, 5000);
        }
      );
    } else {
      state.usarGps = false;
    }
  };

  // Envia o pedido de emergência (da própria grávida OU de um vizinho/cidadão ajudando outra pessoa)
  const handleSubmitSocorro = async (isAjudaOutra = false) => {
    state.errorMsg = '';
    state.successMsg = '';

    // Exige pelo menos 1 sintoma selecionado ou texto descritivo
    if (state.sintomasSelecionados.length === 0 && !state.outrosSintomas.trim()) {
      state.errorMsg = 'Por favor, toque em pelo menos um sintoma que esteja a sentir.';
      render();
      return;
    }

    // Exige sempre Bairro e Ponto de Referência (mesmo se o GPS funcionar, ajuda muito em Luanda)
    if (!state.bairro.trim() || !state.pontoReferencia.trim()) {
      state.errorMsg = 'Por favor, informe o Bairro e um Ponto de Referência para a equipa saber onde ir.';
      render();
      return;
    }

    state.requesting = true;
    render();
    try {
      const payload = {
        canal_entrada: isAjudaOutra ? 'Cidadão Auxílio' : 'Portal Web Gestante',
        solicitante_nome: isAjudaOutra
          ? `${user?.nome || 'Acompanhante'} (Ajudando)`
          : user?.nome || 'Esperança Manuel',
        solicitante_telefone: state.telefoneContato,
        tipo_solicitante: isAjudaOutra ? 'cidadao_conhecido' : 'propria_gravida',
        relacao_gravida: isAjudaOutra ? state.relacaoOutra : 'Própria',
        descricao_sintomas: `${state.sintomasSelecionados.join('; ')}${
          state.outrosSintomas ? ` - Outro: ${state.outrosSintomas}` : ''
        }`,
        sinais_alerta: state.sintomasSelecionados,
        municipio: 'Viana',
        bairro: state.bairro,
        rua: state.rua,
        ponto_referencia: state.pontoReferencia,
        latitude: state.coords.lat,
        longitude: state.coords.lon,
        origem_coordenadas: state.usarGps ? 'GPS Automático' : 'Entrada Manual',
      };

      // Se for ajuda comunitária a terceiros, marca como não cadastrada e identifica o nome informado
      if (isAjudaOutra) {
        payload.gravida_cadastrada = false;
        payload.tipo_solicitante = 'cidadao_desconhecido';
        payload.solicitante_nome = state.nomeOutra
          ? `${state.nomeOutra} (Pedido Comunitário)`
          : 'Grávida na Comunidade';
      }

      const res = await api.createOccurrence(payload);
      if (res.success) {
        state.activeOccurrence = res.ocorrencia;
        state.successMsg = `Pedido de socorro ${res.ocorrencia.protocolo_codigo} enviado! A equipa 114 já foi alertada.`;
        state.showForm = false;
        if (isAjudaOutra) {
          state.currentTab = 'socorro';
        }
        await fetchActiveOccurrences();
      }
    } catch (err) {
      state.errorMsg = err.message || 'Falha ao enviar pedido de socorro. Tente ligar 114.';
    } finally {
      state.requesting = false;
      if (!unmounted) render();
    }
  };

  // Cartão de acompanhamento em tempo real quando existe uma ocorrência ativa em andamento
  const renderActiveTracking = (oc) => {
    const ambulanceText = oc.ambulancia_codigo
      ? `${oc.ambulancia_codigo} — ${oc.ambulancia_instituicao || 'INEMA'}`
      : 'A Central 114 está a enviar a viatura mais próxima';

    return `
      <div style="background-color: var(--bg-surface); border: 2.5px solid #0284C7; border-radius: 20px; padding: 26px 24px; box-shadow: 0 12px 25px -4px rgba(2, 132, 199, 0.14);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
          <div>
            <span style="font-size: 12.5px; font-weight: 800; background-color: var(--tint-blue-pill); color: var(--primary); padding: 4px 10px; border-radius: 8px; letter-spacing: 0.04em;">SOCORRO EM ANDAMENTO</span>
            <h3 style="font-size: 22px; font-weight: 800; color: var(--text-main); margin-top: 6px;">Protocolo: ${escapeHtml(oc.protocolo_codigo)}</h3>
          </div>
          ${renderStatusBadge(oc.estado_ocorrencia)}
        </div>

        <div style="margin: 18px 0;">
          ${renderLifecycleStepTracker(oc.etapa_atual, oc.estado_ocorrencia)}
        </div>

        <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
          <div style="background-color: var(--tint-blue-bg); border: 1.5px solid var(--tint-blue-border); padding: 16px 18px; border-radius: 12px;">
            <div style="font-size: 13px; color: var(--tint-blue-text); font-weight: 800;">🚑 Ambulância a Caminho:</div>
            <div style="font-size: 16.5px; font-weight: 800; color: var(--text-main); margin-top: 3px;">${escapeHtml(ambulanceText)}</div>
            ${
              oc.ambulancia_equipa
                ? `<div style="font-size: 14px; color: var(--text-muted); margin-top: 3px;">Socorristas: ${escapeHtml(oc.ambulancia_equipa)}</div>`
                : ''
            }
          </div>

          <div style="background-color: var(--tint-green-bg); border: 1.5px solid var(--tint-green-border); padding: 16px 18px; border-radius: 12px;">
            <div style="font-size: 13px; color: var(--tint-green-strong); font-weight: 800;">🏥 Maternidade de Destino:</div>
            <div style="font-size: 16.5px; font-weight: 800; color: var(--text-main); margin-top: 3px;">${escapeHtml(
              oc.maternidade_nome || 'Clínica Sagrada Esperança (Zango 2, Viana)'
            )}</div>
            <div style="font-size: 14px; color: var(--tint-green-strong); margin-top: 3px; font-weight: 600;">✓ Equipa médica hospitalar já foi avisada da sua chegada</div>
          </div>

          ${
            oc.classificacao_acesso_local === 'Acesso impossível para ambulância convencional'
              ? `
            <div style="background-color: var(--tint-red-bg); border: 1.5px solid var(--tint-red-border); padding: 16px 18px; border-radius: 12px;">
              <div style="font-size: 14px; font-weight: 800; color: var(--tint-red-strong);">⚠️ Ponto de Encontro da Ambulância:</div>
              <p style="font-size: 15px; color: var(--tint-red-text); margin-top: 4px; line-height: 1.45; font-weight: 600;">
                Como a sua rua é de difícil acesso para o carro, a ambulância vai aguardar em: <strong>${escapeHtml(
                  oc.ponto_encontro_coordenadas || oc.ponto_referencia
                )}</strong>.
              </p>
            </div>
          `
              : ''
          }
        </div>

        <div style="margin-top: 20px;">
          <span style="font-size: 14px; font-weight: 800; color: var(--text-dim); display: block; margin-bottom: 8px;">Acompanhe a viatura no mapa:</span>
          <div id="gravida-map-container">
            ${renderLuandaMap({
              height: '280px',
              patientCoords: { lat: oc.latitude, lon: oc.longitude },
              patientLabel: 'Você Está Aqui',
              ambulanceCoords: oc.ambulancia_lat ? { lat: oc.ambulancia_lat, lon: oc.ambulancia_lon } : null,
              ambulanceLabel: oc.ambulancia_codigo || 'Viatura',
              roadAccessStatus: oc.classificacao_acesso_local,
              rendezvousCoords: oc.ponto_encontro_coordenadas ? { lat: -8.9715, lon: 13.3900 } : null,
            })}
          </div>
        </div>

        <div style="margin-top: 20px; background-color: var(--tint-amber-bg); border: 1.5px solid var(--tint-amber-border); border-radius: 14px; padding: 18px 20px;">
          <div style="font-size: 14.5px; font-weight: 800; color: var(--tint-amber-strong); margin-bottom: 10px;">💡 O QUE FAZER ENQUANTO ESPERA A EQUIPA:</div>
          <ul style="padding-left: 22px; font-size: 14.5px; color: var(--tint-amber-body); line-height: 1.6; display: flex; flex-direction: column; gap: 6px;">
            <li><strong>Deite-se do lado esquerdo</strong> para oxigenar melhor o bebé.</li>
            <li><strong>Respire fundo</strong> pelo nariz e deite o ar pela boca calmamente.</li>
            <li><strong>Mantenha o telefone livre</strong> para atender a chamada dos socorristas.</li>
            <li>Não coma alimentos pesados e não tome medicamentos por conta própria.</li>
          </ul>
        </div>

        <div style="margin-top: 20px;">
          <a href="tel:114" style="display: flex; align-items: center; justify-content: center; gap: 10px; background-color: #DC2626; color: #FFFFFF; padding: 16px; border-radius: 12px; font-size: 16px; font-weight: 800; text-decoration: none; text-align: center;">
            <span style="font-size: 18px;">📞</span>
            <span>Falar com o Operador da Central 114</span>
          </a>
        </div>
      </div>
    `;
  };

  // Ecrã inicial de boas-vindas com o botão pulsante "ESTOU A PASSAR MAL"
  const renderWelcomeCard = () => {
    const firstName = user?.linkedData?.nome_completo?.split(' ')[0] || user?.nome || 'Mamã';
    const gestationBadge = user?.linkedData
      ? `<div style="display: inline-block; margin: 14px auto 0; padding: 6px 16px; border-radius: 24px; background-color: var(--tint-blue-pill); color: var(--primary); font-size: 14.5px; font-weight: 800;">${escapeHtml(
          user.linkedData.semanas_gestacao
        )} semanas de gestação • Luanda</div>`
      : '';

    return `
      <div style="background-color: var(--bg-surface); border-radius: 20px; border: 1.5px solid var(--border-subtle); padding: 32px 24px; text-align: center; box-shadow: var(--shadow-card-md);">
        <div style="width: 80px; height: 80px; border-radius: 50%; background-color: var(--tint-red-bg); border: 2.5px solid var(--tint-red-border); color: #DC2626; font-size: 36px; display: flex; align-items: center; justify-content: center; margin: 0 auto 16px;">♥</div>
        <h2 style="font-size: 26px; font-weight: 800; color: var(--text-main);">Olá, ${escapeHtml(firstName)}!</h2>
        <p style="font-size: 16px; color: var(--text-dim); margin-top: 6px;">Estamos consigo a cada minuto da sua gravidez. Como se está a sentir?</p>
        ${gestationBadge}

        <div style="margin-top: 30px;">
          <button type="button" id="gp-open-sos-btn" class="sos-pulse" style="width: 100%; background-color: #DC2626; color: #FFFFFF; padding: 24px 28px; border-radius: 20px; font-size: 20px; font-weight: 800; letter-spacing: 0.02em; display: flex; flex-direction: column; align-items: center; gap: 6px; border: none; cursor: pointer;">
            <span style="font-size: 32px;">🚨</span>
            <span>ESTOU A PASSAR MAL</span>
            <span style="font-size: 15px; font-weight: 600; opacity: 0.95;">Toque aqui para chamar socorro imediato</span>
          </button>
        </div>

        <div style="margin-top: 16px;">
          <a href="tel:114" style="display: flex; align-items: center; justify-content: center; gap: 10px; background-color: var(--bg-subtle); border: 1.5px solid var(--border-strong); color: var(--text-main); padding: 15px 20px; border-radius: 14px; font-size: 16px; font-weight: 800; text-decoration: none;">
            <span style="font-size: 18px;">📞</span>
            <span>Ligar Grátis para a Central 114</span>
          </a>
        </div>
      </div>
    `;
  };

  // Formulário de pedido de socorro da própria gestante (sintomas + localização + confirmar)
  const renderSosForm = () => {
    const symptomsHtml = sintomasAmigaveis
      .map((item) => {
        const isChecked = state.sintomasSelecionados.includes(item.label);
        return `
          <div class="gp-symptom-card" data-label="${escapeHtml(item.label)}" style="padding: 15px 18px; border-radius: 12px; background-color: ${isChecked ? 'var(--tint-red-bg)' : 'var(--bg-subtle)'}; border: ${isChecked ? '2.5px solid #DC2626' : '1.5px solid var(--border-subtle)'}; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 14px; transition: all 0.15s ease;">
            <div style="display: flex; align-items: center; gap: 12px;">
              <span style="font-size: 28px;">${item.icon}</span>
              <div>
                <div style="font-size: 16px; font-weight: 800; color: ${isChecked ? 'var(--tint-red-text)' : 'var(--text-main)'};">${escapeHtml(item.label)}</div>
                <div style="font-size: 13.5px; color: var(--text-dim); margin-top: 1px;">${escapeHtml(item.desc)}</div>
              </div>
            </div>
            <div style="width: 26px; height: 26px; border-radius: 50%; background-color: ${isChecked ? '#DC2626' : 'var(--bg-surface)'}; border: ${isChecked ? '2.5px solid #DC2626' : '2px solid var(--border-strong)'}; display: flex; align-items: center; justify-content: center; color: #FFFFFF; font-size: 15px; font-weight: 800; flex-shrink: 0;">${isChecked ? '✓' : ''}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div style="background-color: var(--bg-surface); border-radius: 20px; border: 1.5px solid var(--border-subtle); padding: 26px 22px; box-shadow: var(--shadow-card-md);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
          <div>
            <h3 style="font-size: 21px; font-weight: 800; color: var(--text-main);">Pedir Socorro Obstétrico</h3>
            <p style="font-size: 14.5px; color: var(--text-dim); margin-top: 2px;">Selecione o que está a sentir com um toque</p>
          </div>
          <button type="button" id="gp-close-form-btn" style="background-color: var(--bg-panel); border: 1.5px solid var(--border-strong); padding: 8px 14px; border-radius: 8px; font-size: 14px; font-weight: 700; color: var(--text-dim);">✕ Voltar</button>
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 22px;">
          ${symptomsHtml}
        </div>

        <div style="background-color: var(--bg-subtle); border: 1.5px solid var(--border-subtle); border-radius: 14px; padding: 20px; margin-bottom: 22px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <span style="font-size: 15.5px; font-weight: 800; color: var(--text-main);">Onde Você Está em Luanda?</span>
            <button type="button" id="gp-gps-btn" style="background-color: var(--tint-blue-pill); color: var(--primary); border: 1.5px solid var(--tint-blue-border); padding: 6px 14px; border-radius: 8px; font-size: 13px; font-weight: 800;">📍 Usar GPS</button>
          </div>

          <div style="display: flex; flex-direction: column; gap: 12px;">
            <div>
              <label style="display: block; font-size: 13.5px; color: var(--text-dim); font-weight: 600; margin-bottom: 4px;">Bairro em Viana / Luanda *</label>
              <input type="text" id="gp-bairro-input" required placeholder="Ex: Zango 2, Zango 3, Viana..." value="${escapeHtml(state.bairro)}" style="width: 100%;" />
            </div>
            <div>
              <label style="display: block; font-size: 13.5px; color: var(--text-dim); font-weight: 600; margin-bottom: 4px;">Ponto de Referência Conhecido * (Para o socorro achar rápido)</label>
              <input type="text" id="gp-ref-input" required placeholder="Ex: Perto do Centro de Saúde, perto da Escola ou da Bomba..." value="${escapeHtml(state.pontoReferencia)}" style="width: 100%;" />
            </div>
          </div>
        </div>

        <button type="button" id="gp-submit-sos-btn" ${state.requesting ? 'disabled' : ''} style="width: 100%; background-color: #DC2626; color: #FFFFFF; padding: 19px; border-radius: 14px; font-size: 18px; font-weight: 800; box-shadow: 0 5px 14px rgba(220, 38, 38, 0.3); border: none;">
          ${state.requesting ? 'A Enviar Pedido à Central 114...' : 'CONFIRMAR E CHAMAR SOCORRO AGORA'}
        </button>
      </div>
    `;
  };

  // Aba 2: Caderneta pré-natal da própria gestante (semanas, grupo sanguíneo, dicas)
  const renderCadernetaTab = () => `
    <div style="display: flex; flex-direction: column; gap: 20px;">
      <div style="background-color: var(--bg-surface); border-radius: 20px; border: 1.5px solid var(--border-subtle); padding: 26px 22px; box-shadow: var(--shadow-card-md);">
        <div style="display: flex; align-items: center; gap: 16px; border-bottom: 1.5px solid var(--border-panel); padding-bottom: 20px;">
          <div style="width: 64px; height: 64px; border-radius: 50%; background-color: var(--tint-red-bg); color: #DC2626; display: flex; align-items: center; justify-content: center; font-size: 30px; font-weight: 800; flex-shrink: 0;">🤰</div>
          <div>
            <h3 style="font-size: 21px; font-weight: 800; color: var(--text-main);">${escapeHtml(user?.linkedData?.nome_completo || user?.nome || 'Esperança Manuel')}</h3>
            <span style="font-size: 15px; color: var(--text-dim);">Processo Pré-Natal: <strong style="color: var(--text-main);">${escapeHtml(user?.linkedData?.numero_processo || 'CSE-2026-0814')}</strong></span>
          </div>
        </div>

        <div style="margin-top: 20px; background-color: var(--tint-blue-bg); border: 1.5px solid var(--tint-blue-border); border-radius: 14px; padding: 20px; text-align: center;">
          <span style="font-size: 13.5px; font-weight: 800; color: var(--tint-blue-text);">TEMPO DE GESTAÇÃO</span>
          <div style="font-size: 36px; font-weight: 800; color: var(--primary); margin-top: 2px;">${escapeHtml(user?.linkedData?.semanas_gestacao || 36)} Semanas</div>
          <span style="font-size: 15px; color: var(--text-muted); font-weight: 600;">9º Mês • Últimas semanas antes do parto</span>
          <div style="width: 100%; height: 10px; background-color: var(--border-subtle); border-radius: 5px; margin-top: 14px; overflow: hidden;">
            <div style="width: 90%; height: 100%; background-color: #0284C7; border-radius: 5px;"></div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 16px;">
          <div style="background-color: var(--bg-subtle); padding: 14px; border-radius: 10px; border: 1.5px solid var(--border-subtle);">
            <span style="font-size: 13px; color: var(--text-dim); font-weight: 600;">Grupo Sanguíneo:</span>
            <div style="font-size: 20px; font-weight: 800; color: #DC2626; margin-top: 2px;">${escapeHtml(user?.linkedData?.grupo_sanguineo || 'O+')}</div>
          </div>
          <div style="background-color: var(--bg-subtle); padding: 14px; border-radius: 10px; border: 1.5px solid var(--border-subtle);">
            <span style="font-size: 13px; color: var(--text-dim); font-weight: 600;">Idade:</span>
            <div style="font-size: 20px; font-weight: 800; color: var(--text-main); margin-top: 2px;">${escapeHtml(user?.linkedData?.idade || 26)} Anos</div>
          </div>
          <div style="background-color: var(--bg-subtle); padding: 14px; border-radius: 10px; border: 1.5px solid var(--border-subtle); grid-column: span 2;">
            <span style="font-size: 13px; color: var(--text-dim); font-weight: 600;">Alergias Registadas:</span>
            <div style="font-size: 15px; font-weight: 800; color: var(--tint-red-strong); margin-top: 2px;">${escapeHtml(user?.linkedData?.alergias || 'Sem alergias medicamentosas conhecidas')}</div>
          </div>
          <div style="background-color: var(--bg-subtle); padding: 14px; border-radius: 10px; border: 1.5px solid var(--border-subtle); grid-column: span 2;">
            <span style="font-size: 13px; color: var(--text-dim); font-weight: 600;">Unidade Hospitalar de Acompanhamento:</span>
            <div style="font-size: 16px; font-weight: 800; color: var(--tint-green-strong); margin-top: 2px;">Clínica Sagrada Esperança (Zango 2, Município de Viana, Luanda)</div>
          </div>
        </div>
      </div>

      <div style="background-color: var(--bg-surface); border-radius: 20px; border: 1.5px solid var(--border-subtle); padding: 22px;">
        <h4 style="font-size: 16px; font-weight: 800; color: var(--text-main); margin-bottom: 12px;">Dicas de Saúde para Esta Semana:</h4>
        <div style="display: flex; flex-direction: column; gap: 10px; font-size: 15px; color: var(--text-muted); line-height: 1.5;">
          <div style="display: flex; gap: 10px;"><span style="font-size: 18px;">💧</span><span>Beba bastante água tratada ou fervida ao longo do dia.</span></div>
          <div style="display: flex; gap: 10px;"><span style="font-size: 18px;">🛌</span><span>Descanse sempre virada para o lado esquerdo para melhorar o fluxo do bebé.</span></div>
          <div style="display: flex; gap: 10px;"><span style="font-size: 18px;">👜</span><span>Mantenha a malinha da maternidade pronta com os documentos e roupinhas.</span></div>
        </div>
      </div>
    </div>
  `;

  // Aba 3: Formulário solidário para pedir socorro para outra mulher na comunidade
  const renderAjudarTab = () => {
    const symptomsHtml = sintomasAmigaveis
      .map((item) => {
        const isChecked = state.sintomasSelecionados.includes(item.label);
        return `
          <div class="gp-symptom-card" data-label="${escapeHtml(item.label)}" style="padding: 12px 16px; border-radius: 10px; background-color: ${isChecked ? 'var(--tint-red-bg)' : 'var(--bg-subtle)'}; border: ${isChecked ? '2.5px solid #DC2626' : '1.5px solid var(--border-subtle)'}; cursor: pointer; display: flex; align-items: center; justify-content: space-between;">
            <span style="font-size: 15px; font-weight: ${isChecked ? '800' : '600'}; color: ${isChecked ? 'var(--tint-red-text)' : 'var(--text-main)'};">${item.icon} ${escapeHtml(item.label)}</span>
            <span style="color: ${isChecked ? '#DC2626' : 'var(--text-faint)'}; font-weight: 800; font-size: 16px;">${isChecked ? '✓' : '+'}</span>
          </div>
        `;
      })
      .join('');

    return `
      <div style="background-color: var(--bg-surface); border-radius: 20px; border: 1.5px solid var(--border-subtle); padding: 26px 22px; box-shadow: var(--shadow-card-md);">
        <div style="margin-bottom: 20px;">
          <span style="font-size: 12.5px; font-weight: 800; background-color: var(--tint-green-bg); color: var(--tint-green-strong); padding: 4px 10px; border-radius: 8px;">SOLIDARIEDADE COMUNITÁRIA</span>
          <h3 style="font-size: 22px; font-weight: 800; color: var(--text-main); margin-top: 6px;">Ajudar Uma Grávida em Luanda</h3>
          <p style="font-size: 15px; color: var(--text-dim); margin-top: 4px;">Encontrou uma vizinha ou mulher em trabalho de parto na via pública? Chame socorro rápido por aqui.</p>
        </div>

        <div style="display: flex; flex-direction: column; gap: 14px; margin-bottom: 20px;">
          <div>
            <label style="display: block; font-size: 13.5px; color: var(--text-body); font-weight: 700; margin-bottom: 4px;">Nome da Grávida (se souber, ou escreva 'Desconhecida')</label>
            <input type="text" id="gp-nome-outra" placeholder="Ex: Vizinha Maria ou Desconhecida" value="${escapeHtml(state.nomeOutra)}" style="width: 100%;" />
          </div>

          <div>
            <label style="display: block; font-size: 13.5px; color: var(--text-body); font-weight: 700; margin-bottom: 4px;">A sua Relação com Ela</label>
            <select id="gp-relacao-outra" style="width: 100%;">
              <option value="Vizinho" ${state.relacaoOutra === 'Vizinho' ? 'selected' : ''}>Vizinho / Morador da Área</option>
              <option value="Familiar" ${state.relacaoOutra === 'Familiar' ? 'selected' : ''}>Esposo / Familiar</option>
              <option value="Transeunte" ${state.relacaoOutra === 'Transeunte' ? 'selected' : ''}>Pessoa que a encontrou na rua</option>
              <option value="Agente Comunitário" ${state.relacaoOutra === 'Agente Comunitário' ? 'selected' : ''}>Agente de Saúde Comunitário</option>
            </select>
          </div>

          <div>
            <label style="display: block; font-size: 13.5px; color: var(--text-body); font-weight: 700; margin-bottom: 8px;">O que ela está a sentir?</label>
            <div style="display: flex; flex-direction: column; gap: 8px;">${symptomsHtml}</div>
          </div>

          <div style="background-color: var(--bg-subtle); padding: 16px; border-radius: 12px; border: 1.5px solid var(--border-subtle);">
            <span style="font-size: 14px; font-weight: 800; color: var(--text-main); display: block; margin-bottom: 10px;">Onde ela está agora? (Luanda)</span>
            <div style="display: flex; flex-direction: column; gap: 10px;">
              <input type="text" id="gp-bairro-outra" placeholder="Bairro (ex: Zango 2, Zango 3, Estalagem...)" value="${escapeHtml(state.bairro)}" style="width: 100%;" />
              <input type="text" id="gp-ref-outra" placeholder="Ponto de Referência (ex: perto da padaria, da paragem...)" value="${escapeHtml(state.pontoReferencia)}" style="width: 100%;" />
            </div>
          </div>
        </div>

        <button type="button" id="gp-submit-ajudar-btn" ${state.requesting ? 'disabled' : ''} style="width: 100%; background-color: #059669; color: #FFFFFF; padding: 18px; border-radius: 14px; font-size: 17px; font-weight: 800; border: none;">
          ${state.requesting ? 'A Enviar Pedido...' : 'ENVIAR SOCORRO PARA ESTA PESSOA'}
        </button>
      </div>
    `;
  };

  // Renderiza o ecrã inteiro preservando o foco do teclado
  const render = () => {
    const activeElId = document.activeElement?.id || null;
    const selStart = document.activeElement?.selectionStart ?? null;
    const selEnd = document.activeElement?.selectionEnd ?? null;

    const successHtml = state.successMsg
      ? `<div style="background-color: var(--tint-green-bg); border: 1.5px solid var(--tint-green-border); color: var(--tint-green-text); padding: 16px 20px; border-radius: 12px; margin-bottom: 20px; font-weight: 700; font-size: 16px; display: flex; align-items: center; gap: 10px;"><span style="font-size: 20px;">✓</span><span>${escapeHtml(state.successMsg)}</span></div>`
      : '';

    const errorHtml = state.errorMsg
      ? `<div style="background-color: var(--tint-red-bg); border: 1.5px solid var(--tint-red-border); color: var(--tint-red-text); padding: 16px 20px; border-radius: 12px; margin-bottom: 20px; font-size: 16px; font-weight: 600; display: flex; align-items: center; gap: 10px;"><span style="font-size: 20px;">⚠️</span><span>${escapeHtml(state.errorMsg)}</span></div>`
      : '';

    let tabBodyHtml = '';
    if (state.currentTab === 'socorro') {
      const hasActive = state.activeOccurrence && state.activeOccurrence.estado_ocorrencia !== 'Concluída';
      tabBodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 22px;">
          ${hasActive ? renderActiveTracking(state.activeOccurrence) : ''}
          ${!hasActive && !state.showForm ? renderWelcomeCard() : ''}
          ${state.showForm ? renderSosForm() : ''}
        </div>
      `;
    } else if (state.currentTab === 'caderneta' && !isCitizen) {
      tabBodyHtml = renderCadernetaTab();
    } else if (state.currentTab === 'ajudar') {
      tabBodyHtml = renderAjudarTab();
    }

    container.innerHTML = `
      <div style="max-width: 680px; margin: 0 auto; padding: 20px 18px 50px;">
        ${successHtml}
        ${errorHtml}

        <div style="display: grid; grid-template-columns: ${isCitizen ? '1fr 1fr' : '1fr 1fr 1fr'}; gap: 8px; background-color: var(--bg-segment); padding: 6px; border-radius: 14px; margin-bottom: 24px;">
          <button type="button" id="gp-tab-socorro" style="padding: 12px 10px; border-radius: 10px; font-size: 15px; font-weight: ${state.currentTab === 'socorro' ? '800' : '600'}; background-color: ${state.currentTab === 'socorro' ? 'var(--bg-surface)' : 'transparent'}; color: ${state.currentTab === 'socorro' ? '#DC2626' : 'var(--text-dim)'}; box-shadow: ${state.currentTab === 'socorro' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'}; display: flex; align-items: center; justify-content: center; gap: 8px;">
            <span style="font-size: 18px;">🚨</span>
            <span>${state.activeOccurrence ? 'Seguir Socorro' : 'Pedir Ajuda'}</span>
          </button>

          ${
            !isCitizen
              ? `<button type="button" id="gp-tab-caderneta" style="padding: 12px 10px; border-radius: 10px; font-size: 15px; font-weight: ${state.currentTab === 'caderneta' ? '800' : '600'}; background-color: ${state.currentTab === 'caderneta' ? 'var(--bg-surface)' : 'transparent'}; color: ${state.currentTab === 'caderneta' ? 'var(--primary)' : 'var(--text-dim)'}; box-shadow: ${state.currentTab === 'caderneta' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'}; display: flex; align-items: center; justify-content: center; gap: 8px;">
                  <span style="font-size: 18px;">🤰</span>
                  <span>Minha Gravidez</span>
                </button>`
              : ''
          }

          <button type="button" id="gp-tab-ajudar" style="padding: 12px 10px; border-radius: 10px; font-size: 15px; font-weight: ${state.currentTab === 'ajudar' ? '800' : '600'}; background-color: ${state.currentTab === 'ajudar' ? 'var(--bg-surface)' : 'transparent'}; color: ${state.currentTab === 'ajudar' ? 'var(--tint-green-strong)' : 'var(--text-dim)'}; box-shadow: ${state.currentTab === 'ajudar' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'}; display: flex; align-items: center; justify-content: center; gap: 8px;">
            <span style="font-size: 18px;">🤝</span>
            <span>Ajudar Vizinha</span>
          </button>
        </div>

        ${tabBodyHtml}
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

  // Liga todos os botões, abas, cartões de sintomas e campos de morada
  const bindEvents = () => {
    container.querySelector('#gp-tab-socorro')?.addEventListener('click', () => {
      state.currentTab = 'socorro';
      render();
    });
    container.querySelector('#gp-tab-caderneta')?.addEventListener('click', () => {
      state.currentTab = 'caderneta';
      render();
    });
    container.querySelector('#gp-tab-ajudar')?.addEventListener('click', () => {
      state.currentTab = 'ajudar';
      render();
    });

    container.querySelector('#gp-open-sos-btn')?.addEventListener('click', () => {
      state.showForm = true;
      render();
    });
    container.querySelector('#gp-close-form-btn')?.addEventListener('click', () => {
      state.showForm = false;
      render();
    });
    container.querySelector('#gp-gps-btn')?.addEventListener('click', handleCaptureGps);

    container.querySelectorAll('.gp-symptom-card').forEach((card) => {
      card.addEventListener('click', () => handleToggleSintoma(card.dataset.label));
    });

    container.querySelector('#gp-bairro-input')?.addEventListener('input', (e) => {
      state.bairro = e.target.value;
    });
    container.querySelector('#gp-ref-input')?.addEventListener('input', (e) => {
      state.pontoReferencia = e.target.value;
    });
    container.querySelector('#gp-submit-sos-btn')?.addEventListener('click', () => handleSubmitSocorro(false));

    container.querySelector('#gp-nome-outra')?.addEventListener('input', (e) => {
      state.nomeOutra = e.target.value;
    });
    container.querySelector('#gp-relacao-outra')?.addEventListener('change', (e) => {
      state.relacaoOutra = e.target.value;
    });
    container.querySelector('#gp-bairro-outra')?.addEventListener('input', (e) => {
      state.bairro = e.target.value;
    });
    container.querySelector('#gp-ref-outra')?.addEventListener('input', (e) => {
      state.pontoReferencia = e.target.value;
    });
    container.querySelector('#gp-submit-ajudar-btn')?.addEventListener('click', () => handleSubmitSocorro(true));
  };

  render();
  fetchActiveOccurrences();

  // Escuta eventos em tempo real: se a ambulância andar no mapa, atualiza apenas o #gravida-map-container sem piscar a página!
  const unsubUpdated = subscribeSocket('occurrence:updated', fetchActiveOccurrences);
  const unsubCreated = subscribeSocket('occurrence:created', fetchActiveOccurrences);
  const unsubAmbulance = subscribeSocket('ambulance:position_updated', (data) => {
    if (state.activeOccurrence && state.activeOccurrence.ambulancia_id === data.ambulanceId) {
      state.activeOccurrence = {
        ...state.activeOccurrence,
        ambulancia_lat: data.latitude,
        ambulancia_lon: data.longitude,
        ambulancia_distancia_km: data.distanceKm,
      };
      const mapEl = container.querySelector('#gravida-map-container');
      if (mapEl) {
        mapEl.innerHTML = renderLuandaMap({
          height: '280px',
          patientCoords: { lat: state.activeOccurrence.latitude, lon: state.activeOccurrence.longitude },
          patientLabel: 'Você Está Aqui',
          ambulanceCoords: { lat: data.latitude, lon: data.longitude },
          ambulanceLabel: state.activeOccurrence.ambulancia_codigo || 'Viatura',
          roadAccessStatus: state.activeOccurrence.classificacao_acesso_local,
          rendezvousCoords: state.activeOccurrence.ponto_encontro_coordenadas ? { lat: -8.9715, lon: 13.3900 } : null,
        });
      }
    }
  });

  // Limpa timers e listeners WebSocket ao sair da vista
  return () => {
    unmounted = true;
    clearTimeout(successTimer);
    clearTimeout(errorTimer);
    unsubUpdated();
    unsubCreated();
    unsubAmbulance();
  };
};
