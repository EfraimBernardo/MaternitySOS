/**
 * ============================================================================
 * SERVIÇO DE AUDITORIA OPERACIONAL (backend/src/services/auditService.js)
 * ============================================================================
 * Regista na tabela 'audit_logs' quem fez o quê, quando, de qual IP e quais
 * eram os dados antes e depois. Isto é fundamental em sistemas de saúde para
 * rastreabilidade clínica, transparência e segurança da informação.
 * ============================================================================
 */

// Importa a ligação à base de dados PostgreSQL
const db = require('../db');

// Função assíncrona que recebe um objeto com os detalhes da ação e grava na tabela audit_logs
const logAudit = async ({
  usuarioId,
  usuarioNome,
  perfil,
  acao,
  entidade,
  entidadeId,
  ipOrigem,
  dadosAnteriores = null,
  dadosNovos = null,
  detalhes = '',
}) => {
  try {
    // Insere o registo de auditoria usando parâmetros ($1..$10) para segurança contra SQL Injection
    await db.query(
      `INSERT INTO audit_logs (
        usuario_id, usuario_nome, perfil, acao, entidade, entidade_id, ip_origem, dados_anteriores, dados_novos, detalhes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        // Se a ação for anónima (ex: pedido público sem login), grava null no usuario_id
        usuarioId || null,
        // Usa o nome do utilizador ou um nome padrão do sistema
        usuarioNome || 'Sistema MATERNITY SOS',
        // Perfil de acesso do autor da ação
        perfil || 'sistema',
        // Nome da ação executada (ex: 'DESPACHO_AMBULANCIA', 'LOGIN_SUCESSO')
        acao,
        // Nome da tabela ou recurso afetado (ex: 'ocorrencias', 'maternidades')
        entidade,
        // Identificador do registo afetado convertido em texto
        String(entidadeId || ''),
        // Endereço IP de onde partiu o pedido HTTP
        ipOrigem || '127.0.0.1',
        // Converte os objetos de estado anterior/novo para string JSON (formato compatível com colunas JSONB)
        dadosAnteriores ? JSON.stringify(dadosAnteriores) : null,
        dadosNovos ? JSON.stringify(dadosNovos) : null,
        // Texto descritivo legível para o painel de auditoria do administrador
        detalhes,
      ]
    );
  } catch (err) {
    // Se falhar ao gravar auditoria, apenas regista no console para não bloquear uma emergência médica real!
    console.error('Falha ao gravar audit_log:', err.message);
  }
};

// Exporta a função logAudit para ser usada em todos os controladores
module.exports = {
  logAudit,
};
