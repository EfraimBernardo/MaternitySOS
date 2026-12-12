/**
 * ============================================================================
 * MIDDLEWARE CENTRALIZADO DE TRATAMENTO DE ERROS (backend/src/middlewares/errorHandler.js)
 * ============================================================================
 * No Express, um middleware com 4 parâmetros (err, req, res, next) captura
 * automaticamente erros passados via next(err) ou lançados em rotas síncronas.
 * Isso garante que o servidor devolva sempre uma resposta JSON padronizada.
 * ============================================================================
 */

// Função middleware de erro do Express (os 4 argumentos são obrigatórios para o Express reconhecê-la como tratador de erros)
const errorHandler = (err, req, res, next) => {
  // Imprime o erro completo no console do servidor para ajudar o programador a diagnosticar o problema
  console.error('[API Error]:', err);

  // Define o código HTTP do erro (usa err.status / err.statusCode se existir, senão assume 500 = Erro Interno)
  const statusCode = err.status || err.statusCode || 500;
  // Define a mensagem de erro para o cliente (usa a mensagem do erro ou uma mensagem genérica segura)
  const message = err.message || 'Ocorreu um erro interno no servidor.';

  // Envia a resposta JSON estruturada para o frontend
  res.status(statusCode).json({
    success: false,
    message,
    // Código identificador do erro (útil para depuração)
    code: err.code || 'INTERNAL_SERVER_ERROR',
    // Em ambiente de desenvolvimento ('development'), inclui também o rastreio completo (stack trace) da linha onde falhou
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

// Exporta o middleware para ser registado no final de todas as rotas no server.js
module.exports = {
  errorHandler,
};
