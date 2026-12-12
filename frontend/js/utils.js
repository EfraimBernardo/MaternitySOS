/**
 * ============================================================================
 * FUNÇÕES UTILITÁRIAS DO FRONTEND (frontend/js/utils.js)
 * ============================================================================
 * Pequenas funções puras reutilizadas em vários ecrãs:
 * - escapeHtml: previne ataques XSS ao inserir textos do utilizador no innerHTML.
 * - calculateWaitMinutes: calcula há quantos minutos uma ocorrência começou.
 * - formatTimePt / formatDateTimeAo: formata datas e horas em português.
 * ============================================================================
 */

// Converte caracteres especiais HTML (<, >, &, ", ') em entidades seguras.
// MUITO IMPORTANTE: sempre use escapeHtml(texto) antes de injetar dados vindos do utilizador dentro de innerHTML!
export const escapeHtml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Calcula quantos minutos inteiros se passaram desde a data/hora de início até agora
export const calculateWaitMinutes = (inicio) => {
  if (!inicio) return 0;
  // Subtrai as datas (resultado em milissegundos) e divide por 60.000 ms (1 minuto)
  const diff = Math.floor((new Date() - new Date(inicio)) / 60000);
  // Garante que nunca retorna um número negativo caso haja pequena diferença de relógio
  return Math.max(0, diff);
};

// Formata um timestamp apenas para hora:minuto:segundo no formato português (ex: "14:32:05")
export const formatTimePt = (value) => {
  if (!value) return '--:--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleTimeString('pt-PT');
};

// Formata um timestamp completo com data e hora no padrão de Angola ('pt-AO')
export const formatDateTimeAo = (value) => {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleString('pt-AO');
};
