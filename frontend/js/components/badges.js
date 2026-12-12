/**
 * ============================================================================
 * COMPONENTES DE ETIQUETAS E RASTREADOR DE ETAPAS (frontend/js/components/badges.js)
 * ============================================================================
 * Funções puras que devolvem strings HTML para mostrar visualmente:
 * - renderPriorityBadge: etiqueta colorida de gravidade (Vermelho, Amarelo, Verde).
 * - renderStatusBadge: etiqueta com o estado operacional atual da ocorrência.
 * - renderRoadAccessibilityBadge: alerta de estrada livre, condicionada ou bloqueada.
 * - renderLifecycleStepTracker: barra de progresso visual das 6 etapas do socorro.
 * ============================================================================
 */

// Importa escapeHtml para garantir que nenhum texto vindo do banco quebre o HTML
import { escapeHtml } from '../utils.js';

// Desenha a etiqueta visual de prioridade clínica (L1 Crítico / L2 Urgente / L3 Estável)
export const renderPriorityBadge = (prioridade) => {
  let bg = 'var(--bg-panel)';
  let color = 'var(--text-body)';
  let border = 'var(--border-strong)';
  let dot = 'var(--text-dim)';
  let label = prioridade || 'Pendente';

  if (prioridade === 'Nível 1 - Vermelho') {
    bg = 'var(--tint-red-bg)';
    color = 'var(--tint-red-text)';
    border = 'var(--tint-red-border)';
    dot = '#DC2626';
    label = 'VERMELHO — EMERGENTE (IMEDIATO)';
  } else if (prioridade === 'Nível 2 - Laranja') {
    bg = '#FFF7ED';
    color = '#C2410C';
    border = '#FB923C';
    dot = '#EA580C';
    label = 'LARANJA — MUITO URGENTE (10 MIN)';
  } else if (prioridade === 'Nível 3 - Amarelo' || prioridade === 'Nível 2 - Amarelo') {
    bg = 'var(--tint-amber-bg)';
    color = 'var(--tint-amber-text)';
    border = 'var(--tint-amber-border)';
    dot = '#D97706';
    label = 'AMARELO — URGENTE (60 MIN)';
  } else if (prioridade === 'Nível 4 - Verde' || prioridade === 'Nível 3 - Verde') {
    bg = 'var(--tint-green-bg)';
    color = 'var(--tint-green-text)';
    border = 'var(--tint-green-border)';
    dot = '#059669';
    label = 'VERDE — POUCO URGENTE (120 MIN)';
  } else if (prioridade === 'Nível 5 - Azul') {
    bg = 'var(--tint-blue-bg)';
    color = 'var(--primary)';
    border = 'var(--tint-blue-border)';
    dot = '#0284C7';
    label = 'AZUL — NÃO URGENTE (PROGRAMADO)';
  }

  // Retorna o HTML da pílula com um ponto colorido à esquerda e o texto em maiúsculas
  return `
    <span style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 8px; font-size: 13.5px; font-weight: 800; letter-spacing: 0.03em; background-color: ${bg}; color: ${color}; border: 1.5px solid ${border}; white-space: nowrap;">
      <span style="width: 10px; height: 10px; border-radius: 50%; background-color: ${dot}; flex-shrink: 0;"></span>
      ${escapeHtml(label)}
    </span>
  `;
};

// Desenha a etiqueta de estado atual da ocorrência (ex: 'Nova', 'Ambulância a Caminho', 'Recepção Confirmada')
export const renderStatusBadge = (estado) => {
  // Cores padrão caso não corresponda a nenhum dos estados especiais abaixo
  let bg = 'var(--bg-panel)';
  let color = 'var(--text-muted)';
  let border = 'var(--border-strong)';

  // Cada grupo de estados recebe uma cor semântica diferente para leitura rápida na fila
  if (estado === 'Nova' || estado === 'Em Triagem') {
    bg = 'var(--tint-blue-soft)';
    color = 'var(--tint-blue-link)';
    border = 'var(--tint-blue-border-soft)';
  } else if (estado === 'Aguardando Despacho') {
    bg = 'var(--tint-amber-bg)';
    color = 'var(--tint-amber-strong)';
    border = 'var(--tint-amber-border)';
  } else if (estado === 'Ambulância a Caminho' || estado === 'Equipa no Local') {
    bg = 'var(--tint-blue-bg)';
    color = 'var(--primary)';
    border = 'var(--tint-blue-border)';
  } else if (estado === 'Em Transporte para Maternidade' || estado === 'Chegada à Maternidade') {
    bg = 'var(--tint-purple-bg)';
    color = 'var(--tint-purple-text)';
    border = 'var(--tint-purple-border)';
  } else if (estado === 'Recepção Confirmada' || estado === 'Em Atendimento / Internada') {
    bg = 'var(--tint-blue-pill)';
    color = 'var(--primary)';
    border = 'var(--tint-blue-border)';
  } else if (estado === 'Alta Clínica' || estado === 'Concluída') {
    bg = 'var(--tint-green-bg)';
    color = 'var(--tint-green-strong)';
    border = 'var(--tint-green-border)';
  } else if (estado === 'Sob Revisão de Suspeita') {
    bg = 'var(--tint-red-bg)';
    color = 'var(--tint-red-strong)';
    border = 'var(--tint-red-border-soft)';
  }

  return `
    <span style="display: inline-block; padding: 4px 12px; border-radius: 8px; font-size: 13.5px; font-weight: 700; background-color: ${bg}; color: ${color}; border: 1.5px solid ${border}; white-space: nowrap;">
      ${escapeHtml(estado)}
    </span>
  `;
};

// Desenha o indicador de acessibilidade da estrada e, se inacessível, exibe o ponto de encontro alternativo
export const renderRoadAccessibilityBadge = (classificacao, pontoEncontro = '') => {
  // Padrão verde (Acesso normal)
  let bg = 'var(--tint-green-bg)';
  let color = 'var(--tint-green-strong)';
  let border = 'var(--tint-green-border)';
  let icon = '✓';

  // Se a via for impossível para ambulância comum -> vermelho de alerta
  if (classificacao === 'Acesso impossível para ambulância convencional') {
    bg = 'var(--tint-red-bg)';
    color = 'var(--tint-red-strong)';
    border = 'var(--tint-red-border-soft)';
    icon = '⚠️';
  // Se a via for degradada/lenta -> amarelo/âmbar
  } else if (classificacao === 'Acesso condicionado') {
    bg = 'var(--tint-amber-bg)';
    color = 'var(--tint-amber-strong)';
    border = 'var(--tint-amber-border)';
    icon = '▲';
  }

  // Só mostra a linha extra com o ponto de encontro quando o acesso for impossível e houver ponto definido
  const rendezvousHtml =
    classificacao === 'Acesso impossível para ambulância convencional' && pontoEncontro
      ? `<span style="font-size: 13.5px; color: var(--text-dim); padding-left: 4px; line-height: 1.45;">
           Ponto de Encontro: <strong style="color: var(--text-main);">${escapeHtml(pontoEncontro)}</strong>
         </span>`
      : '';

  return `
    <div style="display: inline-flex; flex-direction: column; gap: 5px;">
      <span style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 8px; font-size: 14px; font-weight: 700; background-color: ${bg}; color: ${color}; border: 1.5px solid ${border};">
        <span style="font-size: 15px;">${icon}</span>
        ${escapeHtml(classificacao)}
      </span>
      ${rendezvousHtml}
    </div>
  `;
};

// Desenha a linha do tempo horizontal com as 6 etapas do ciclo completo de emergência
export const renderLifecycleStepTracker = (etapaAtual = 1, estado = '') => {
  // Garante que a etapa atual tem no mínimo valor 1
  const currentStep = etapaAtual || 1;
  // Lista ordenada das 6 fases oficiais do protocolo MATERNITY SOS
  const etapas = [
    { num: 1, label: 'Call Center / Web' },
    { num: 2, label: 'Registo' },
    { num: 3, label: 'Triagem 5 Cores' },
    { num: 4, label: 'Socorro / Rota' },
    { num: 5, label: 'Aviso Prévio' },
    { num: 6, label: 'Admissão & Alta' },
  ];

  // Calcula a largura percentual da linha azul de progresso (0% na etapa 1 até 90% na etapa 6)
  const progressWidth = ((Math.min(currentStep, 6) - 1) / 5) * 90;

  // Gera o HTML de cada círculo numerado (passado = visto ✓ azul claro, atual = azul sólido brilhante, futuro = cinza)
  const stepsHtml = etapas
    .map((step) => {
      const isPassed = step.num < currentStep;
      const isCurrent = step.num === currentStep;
      // Na etapa 6 concluída, todos os círculos ficam marcados como concluídos
      const isCompleted = currentStep === 6 && (estado === 'Alta Clínica' || estado === 'Concluída');

      let circleBg = 'var(--bg-surface)';
      let circleBorder = 'var(--border-strong)';
      let textColor = 'var(--text-dim)';

      if (isPassed || isCompleted) {
        circleBg = 'var(--tint-blue-pill)';
        circleBorder = '#0284C7';
        textColor = 'var(--primary)';
      } else if (isCurrent) {
        circleBg = '#0284C7';
        circleBorder = '#0284C7';
        textColor = '#FFFFFF';
      }

      return `
        <div style="display: flex; flex-direction: column; align-items: center; z-index: 3; min-width: 58px;">
          <div style="width: 36px; height: 36px; border-radius: 50%; background-color: ${circleBg}; border: 2.5px solid ${circleBorder}; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 800; color: ${textColor}; box-shadow: ${isCurrent ? '0 0 0 5px rgba(2, 132, 199, 0.2)' : 'none'};">
            ${isPassed || isCompleted ? '✓' : step.num}
          </div>
          <span style="font-size: 13px; font-weight: ${isCurrent ? '800' : '600'}; color: ${isCurrent ? 'var(--primary)' : 'var(--text-dim)'}; margin-top: 8px; white-space: nowrap;">
            ${escapeHtml(step.label)}
          </span>
        </div>
      `;
    })
    .join('');

  // Retorna o contentor relativo com a linha cinzenta de fundo (z-index 1), a linha azul de progresso (z-index 2) e os círculos por cima (z-index 3)
  return `
    <div style="padding: 12px 0; width: 100%;">
      <div style="display: flex; align-items: center; justify-content: space-between; position: relative;">
        <div style="position: absolute; top: 18px; left: 5%; right: 5%; height: 4px; background-color: var(--border-subtle); z-index: 1;"></div>
        <div style="position: absolute; top: 18px; left: 5%; width: ${progressWidth}%; height: 4px; background-color: #0284C7; z-index: 2; transition: width 0.4s ease;"></div>
        ${stepsHtml}
      </div>
    </div>
  `;
};
