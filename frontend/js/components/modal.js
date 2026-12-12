/**
 * ============================================================================
 * COMPONENTE GENÉRICO DE JANELA MODAL (frontend/js/components/modal.js)
 * ============================================================================
 * Gere a abertura e fecho de qualquer janela sobreposta dentro do #modal-root.
 * Inclui fecho automático ao clicar fora da caixa (backdrop), clicar no botão ✕
 * ou pressionar a tecla Escape (ESC) do teclado.
 * ============================================================================
 */

// Proteção XSS
import { escapeHtml } from '../utils.js';

// Guarda a referência do ouvinte da tecla Escape ativo para o poder remover ao fechar
let activeKeydownHandler = null;

// Fecha o modal atual limpando o #modal-root e removendo o evento de teclado
export const closeModal = () => {
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot) {
    modalRoot.innerHTML = '';
  }
  if (activeKeydownHandler) {
    window.removeEventListener('keydown', activeKeydownHandler);
    activeKeydownHandler = null;
  }
};

// Abre um novo modal com título, subtítulo, conteúdo HTML e callback onMount(bodyEl, handleClose)
export const openModal = ({
  title = '',
  subtitle = '',
  bodyHtml = '',
  maxWidth = '640px',
  onClose = null,
  onMount = null,
}) => {
  // Fecha qualquer outro modal que estivesse aberto antes
  closeModal();

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  // Função auxiliar que fecha o modal e executa o callback onClose opcional
  const handleClose = () => {
    closeModal();
    if (onClose) onClose();
  };

  // Injeta a estrutura HTML do fundo escuro (backdrop) + caixa do diálogo no #modal-root
  modalRoot.innerHTML = `
    <div id="app-modal-backdrop" style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background-color: var(--bg-modal-backdrop); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 20px;">
      <div id="app-modal-dialog" style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; width: 100%; max-width: ${escapeHtml(maxWidth)}; max-height: 90vh; display: flex; flex-direction: column; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.08); overflow: hidden;">
        <div style="padding: 18px 24px; border-bottom: 1px solid var(--border-subtle); background-color: var(--bg-subtle); display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;">
          <div>
            <h3 style="font-size: 17px; font-weight: 800; color: var(--text-main);">${escapeHtml(title)}</h3>
            ${
              subtitle
                ? `<p style="font-size: 13px; color: var(--text-dim); margin-top: 2px; line-height: 1.4;">${escapeHtml(subtitle)}</p>`
                : ''
            }
          </div>
          <button type="button" id="app-modal-close-btn" style="padding: 6px; border-radius: 6px; color: var(--text-dim); background-color: var(--bg-panel); border: 1px solid var(--border-subtle); cursor: pointer; line-height: 1;" aria-label="Fechar">✕</button>
        </div>
        <div id="app-modal-body" style="padding: 24px; overflow-y: auto; color: var(--text-strong);">
          ${bodyHtml}
        </div>
      </div>
    </div>
  `;

  // Captura referências aos elementos recém-criados
  const backdrop = document.getElementById('app-modal-backdrop');
  const dialog = document.getElementById('app-modal-dialog');
  const closeBtn = document.getElementById('app-modal-close-btn');

  // Clicar fora da caixa (no fundo escurecido) fecha o modal
  if (backdrop) {
    backdrop.addEventListener('click', handleClose);
  }
  // Clicar dentro da caixa NÃO deve propagar para o backdrop (senão fecharia sem querer)
  if (dialog) {
    dialog.addEventListener('click', (e) => e.stopPropagation());
  }
  // Clicar no botão '✕' fecha o modal
  if (closeBtn) {
    closeBtn.addEventListener('click', handleClose);
  }

  // Pressionar a tecla ESC fecha o modal
  activeKeydownHandler = (e) => {
    if (e.key === 'Escape') {
      handleClose();
    }
  };
  window.addEventListener('keydown', activeKeydownHandler);

  // Se o chamador forneceu onMount, chama-o passando o corpo do modal para ligar eventos internos
  if (onMount) {
    onMount(document.getElementById('app-modal-body'), handleClose);
  }
};
