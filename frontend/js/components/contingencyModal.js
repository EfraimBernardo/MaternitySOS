/**
 * ============================================================================
 * MODAL DE PROTOCOLOS DE CONTINGÊNCIA (frontend/js/components/contingencyModal.js)
 * ============================================================================
 * Abre uma janela informativa com os 5 procedimentos obrigatórios de contingência
 * (falta de internet, falha de GPS, falta de ambulâncias, maternidade lotada e
 * proibição de bloqueio automático de trotes).
 * ============================================================================
 */

// Importa a função genérica para abrir janelas modais
import { openModal } from './modal.js';

// Monta o conteúdo HTML explicativo e chama openModal()
export const openContingencyModal = () => {
  // HTML com os 5 cartões coloridos explicando cada plano de contingência operacional
  const bodyHtml = `
    <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13.5px; line-height: 1.55;">
      <div style="background-color: var(--tint-blue-bg); padding: 14px 16px; border-radius: 8px; border: 1px solid var(--tint-blue-border); border-left: 4px solid #0284C7;">
        <strong style="color: var(--tint-blue-text);">1. Falta de Ligação à Internet / Rede de Dados:</strong>
        <p style="color: var(--text-body); margin-top: 4px;">
          Se a ligação móvel de dados ou Wi-Fi falhar, o cidadão ou profissional deve recorrer imediatamente ao menu interativo <strong>USSD (*114#)</strong> ou à <strong>Linha Telefónica Direta 114</strong>. Caso haja corte total de sinal de telecomunicações, orientar envio de aviso pessoal ao Centro de Saúde ou posto policial mais próximo.
        </p>
      </div>

      <div style="background-color: var(--tint-amber-bg); padding: 14px 16px; border-radius: 8px; border: 1px solid var(--tint-amber-border); border-left: 4px solid #D97706;">
        <strong style="color: var(--tint-amber-strong);">2. Falha de Geolocalização por GPS:</strong>
        <p style="color: var(--text-body); margin-top: 4px;">
          O sistema nunca impede a solicitação por ausência de sinal GPS. É ativado o modo de <em>Entrada Manual</em> com obrigatoriedade de: Bairro, Rua/Beco, Ponto de Referência conhecido (escola, igreja, posto Sonangol, paragem de candongueiros) e localização próxima identificável.
        </p>
      </div>

      <div style="background-color: var(--tint-red-bg); padding: 14px 16px; border-radius: 8px; border: 1px solid var(--tint-red-border-soft); border-left: 4px solid #DC2626;">
        <strong style="color: var(--tint-red-strong);">3. Todas as Ambulâncias da Zona Ocupadas / Indisponíveis:</strong>
        <p style="color: var(--text-body); margin-top: 4px;">
          A ocorrência mantém a prioridade máxima na fila. A Central 114 aciona o protocolo de cooperação interinstitucional (solicitação de viaturas aos Bombeiros, Cruz Vermelha de Angola ou apoio intermunicipal) com acompanhamento direto pelo Supervisor de Turno.
        </p>
      </div>

      <div style="background-color: var(--tint-purple-bg); padding: 14px 16px; border-radius: 8px; border: 1px solid var(--tint-purple-border); border-left: 4px solid #9333EA;">
        <strong style="color: var(--tint-purple-text);">4. Sobrecarga na Urgência da Clínica Sagrada Esperança:</strong>
        <p style="color: var(--text-body); margin-top: 4px;">
          A equipa consulta em tempo real os leitos livres por ala (Urgência, Sala de Partos, Internamento) e, em caso de superlotação ou necessidade terciária, coordena transferência segura para unidades de retaguarda (Hospital Municipal de Viana ou Maternidade Lucrécia Paim) com aviso prévio.
        </p>
      </div>

      <div style="background-color: var(--tint-green-bg); padding: 14px 16px; border-radius: 8px; border: 1px solid var(--tint-green-border); border-left: 4px solid #059669;">
        <strong style="color: var(--tint-green-strong);">5. Pedidos Suspeitos ou Múltiplos Chamados (Trotes):</strong>
        <p style="color: var(--text-body); margin-top: 4px;">
          <strong>É expressamente proibido o bloqueio automático de números telefónicos de emergência.</strong> Quando houver suspeita de trote ou duplicidade, o registo é marcado como <em>Sob Revisão de Suspeita</em> e encaminhado à fila de validação humana do Supervisor da Central, garantindo que nenhum caso real seja desassistido.
        </p>
      </div>
    </div>
  `;

  // Abre o modal no #modal-root com largura máxima de 720px
  openModal({
    title: 'Protocolos de Contingência e Salvaguardas Humanas',
    subtitle: 'Procedimentos operacionais obrigatórios para situações de falha técnica, sobrecarga ou pedidos suspeitos em Luanda',
    maxWidth: '720px',
    bodyHtml,
  });
};
