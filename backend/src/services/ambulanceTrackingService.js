/**
 * ============================================================================
 * SERVIÇO DE RASTREAMENTO E SIMULAÇÃO DE AMBULÂNCIAS (ambulanceTrackingService.js)
 * ============================================================================
 * Contém a lógica matemática para calcular distâncias reais no planeta Terra
 * entre duas coordenadas GPS (latitude e longitude) usando a fórmula de Haversine,
 * além de simular o avanço gradual da ambulância no mapa para fins demonstrativos.
 * ============================================================================
 */

// Acesso ao banco de dados para ler e atualizar a posição GPS atual da ambulância
const db = require('../db');
// Funções Socket.IO para avisar o mapa de todos os utilizadores sempre que a ambulância se mover
const { emitToAll, emitToOccurrence, emitToCentral } = require('../realtime/socketHandler');

// Calcula a distância em quilómetros (km) entre dois pontos GPS usando a Fórmula de Haversine
const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  // Raio médio da Terra em quilómetros
  const R = 6371;
  // Converte a diferença de latitudes de graus para radianos
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  // Converte a diferença de longitudes de graus para radianos
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  // Calcula o termo intermédio 'a' da fórmula trigonométrica esférica
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  // Calcula o ângulo central 'c' em radianos
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Multiplica pelo raio da Terra e arredonda para 2 casas decimais
  return Number((R * c).toFixed(2));
};

// Simula 1 passo de movimento da ambulância na direção de um destino (stepFraction = 0.25 significa avançar 25% do trajeto restante)
const simulateMovementStep = async (ambulanceId, targetLat, targetLon, stepFraction = 0.25) => {
  // Busca a posição atual e identificação da ambulância no PostgreSQL
  const ambResult = await db.query(
    'SELECT id, codigo_identificacao, latitude_atual, longitude_atual, estado_operacional FROM ambulancias WHERE id = $1',
    [ambulanceId]
  );

  // Se a ambulância não existir no banco, retorna null
  if (ambResult.rows.length === 0) return null;
  const amb = ambResult.rows[0];

  // Converte coordenadas de texto/decimal da BD para números de ponto flutuante (float)
  const currentLat = parseFloat(amb.latitude_atual);
  const currentLon = parseFloat(amb.longitude_atual);
  const destLat = parseFloat(targetLat);
  const destLon = parseFloat(targetLon);

  // Calcula quantos km ainda faltam até ao destino
  const remainingDist = calculateDistanceKm(currentLat, currentLon, destLat, destLon);

  // Se já estiver a menos de 100 metros (0.1 km), considera que chegou ao destino
  if (remainingDist < 0.1) {
    return {
      ambulanceId,
      latitude: destLat,
      longitude: destLon,
      distanceKm: 0,
      arrived: true,
    };
  }

  // Interpolação linear: move a viatura uma fração (ex: 25%) da distância entre a posição atual e o destino
  const newLat = currentLat + (destLat - currentLat) * stepFraction;
  const newLon = currentLon + (destLon - currentLon) * stepFraction;

  // Grava as novas coordenadas GPS e a hora da última comunicação na tabela 'ambulancias'
  await db.query(
    'UPDATE ambulancias SET latitude_atual = $1, longitude_atual = $2, ultima_comunicacao = CURRENT_TIMESTAMP WHERE id = $3',
    [newLat, newLon, ambulanceId]
  );

  // Recalcula a nova distância restante após o movimento
  const newDist = calculateDistanceKm(newLat, newLon, destLat, destLon);

  // Monta o objeto com os dados atualizados para devolver na API e transmitir por WebSocket
  const payload = {
    ambulanceId,
    codigo_identificacao: amb.codigo_identificacao,
    // Limita a 7 casas decimais (precisão de centímetros no GPS)
    latitude: Number(newLat.toFixed(7)),
    longitude: Number(newLon.toFixed(7)),
    distanceKm: newDist,
    // Considera chegada se ficar a menos de 150 metros (0.15 km)
    arrived: newDist < 0.15,
  };

  // Emite a nova posição para todos os clientes ligados (ex: mapa da grávida) e para a Central 114
  emitToAll('ambulance:position_updated', payload);
  emitToCentral('ambulance:position_updated', payload);

  // Devolve o resumo da movimentação ao controlador que chamou esta função
  return payload;
};

// Exporta as duas funções para serem usadas nos controladores de ambulâncias e ocorrências
module.exports = {
  calculateDistanceKm,
  simulateMovementStep,
};
