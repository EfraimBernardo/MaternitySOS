/**
 * ============================================================================
 * MAPA INTERATIVO SVG DE LUANDA (frontend/js/components/luandaMap.js)
 * ============================================================================
 * Desenha um mapa vetorial (SVG) resiliente da Província de Luanda sem depender
 * de mapas externos pagos ou da internet!
 * Converte coordenadas geográficas reais (latitude/longitude) para posições
 * percentuais (0..100) no plano SVG, marcando:
 * - Bairros de referência (e zonas de acesso impossível a vermelho).
 * - Maternidades (quadrados verdes com número de camas livres).
 * - Ambulâncias (triângulos azuis em movimento).
 * - Local da grávida (círculo vermelho pulsante) e Ponto de Encontro (estrela ★).
 * ============================================================================
 */

// Proteção XSS para rótulos no SVG
import { escapeHtml } from '../utils.js';

// Gera o HTML completo do mapa de Luanda com base nos pontos recebidos
export const renderLuandaMap = ({
  height = '380px',
  patientCoords = null,
  patientLabel = 'Local da Grávida',
  ambulanceCoords = null,
  ambulanceLabel = 'Ambulância INEMA',
  rendezvousCoords = null,
  rendezvousLabel = 'Ponto de Encontro Alternativo',
  roadAccessStatus = 'Acesso normal',
  ambulances = [],
  maternities = [],
} = {}) => {
  // Caixa geográfica (bounding box) aproximada da Província de Luanda para mapear GPS -> SVG
  const minLat = -8.96; // Limite sul (Viana / Kilamba)
  const maxLat = -8.74; // Limite norte (Cacuaco)
  const minLon = 13.18; // Limite oeste (Oceano Atlântico)
  const maxLon = 13.40; // Limite leste (Viana / Cacuaco interior)

  // Converte longitude GPS em coordenada horizontal X (0 a 100 dentro do viewBox do SVG)
  const toSvgX = (lon) => {
    if (!lon) return 50;
    // Garante que o ponto fica preso dentro dos limites do mapa (clamp)
    const clamped = Math.max(minLon, Math.min(maxLon, parseFloat(lon)));
    return ((clamped - minLon) / (maxLon - minLon)) * 100;
  };

  // Converte latitude GPS em coordenada vertical Y (invertida porque no SVG Y=0 é o topo/Norte)
  const toSvgY = (lat) => {
    if (!lat) return 50;
    const clamped = Math.max(minLat, Math.min(maxLat, parseFloat(lat)));
    return ((maxLat - clamped) / (maxLat - minLat)) * 100;
  };

  // Pontos de referência fixos dos municípios/bairros principais de Luanda
  const luandaLandmarks = [
    { name: 'Cazenga (Tala Hady)', lat: -8.8105, lon: 13.2750, access: 'Acesso impossível' },
    { name: 'Sambizanga (Ngola Kiluanje)', lat: -8.8020, lon: 13.2560, access: 'Acesso impossível' },
    { name: 'Maianga (Lucrécia Paim)', lat: -8.8268, lon: 13.2385, access: 'Acesso normal' },
    { name: 'Rangel (Augusto Ngangula)', lat: -8.8152, lon: 13.2498, access: 'Acesso normal' },
    { name: 'Kilamba Kiaxi (Palanca)', lat: -8.8741, lon: 13.2652, access: 'Acesso normal' },
    { name: 'Viana (Estalagem)', lat: -8.8920, lon: 13.3410, access: 'Acesso condicionado' },
    { name: 'Cacuaco (Kicolo)', lat: -8.7690, lon: 13.3320, access: 'Acesso condicionado' },
  ];

  // Gera elementos <g> SVG para cada bairro de referência
  const landmarksSvg = luandaLandmarks
    .map((lm) => {
      const x = toSvgX(lm.lon);
      const y = toSvgY(lm.lat);
      const isDifficult = lm.access === 'Acesso impossível';
      return `
        <g>
          <circle cx="${x}" cy="${y}" r="${isDifficult ? 2.5 : 1.8}" fill="${isDifficult ? 'var(--map-landmark-diff-fill)' : 'var(--map-landmark-fill)'}" stroke="${isDifficult ? '#DC2626' : '#94A3B8'}" stroke-width="0.6" />
          <text x="${x + 3}" y="${y + 1}" fill="${isDifficult ? 'var(--map-landmark-diff-text)' : 'var(--map-landmark-text)'}" font-size="2.8" font-weight="${isDifficult ? '700' : '500'}" font-family="inherit">${escapeHtml(lm.name)}</text>
        </g>
      `;
    })
    .join('');

  // Gera quadrados verdes com "+" para cada maternidade vinda da base de dados
  const maternitiesSvg = maternities
    .map((mat) => {
      const x = toSvgX(mat.longitude);
      const y = toSvgY(mat.latitude);
      return `
        <g class="map-marker-maternity" data-id="${escapeHtml(mat.id)}" style="cursor: pointer;">
          <rect x="${x - 2.8}" y="${y - 2.8}" width="5.6" height="5.6" rx="1.2" fill="#059669" stroke="#FFFFFF" stroke-width="0.8" />
          <text x="${x}" y="${y + 1.2}" text-anchor="middle" fill="#FFFFFF" font-size="3.2" font-weight="800">+</text>
          <text x="${x}" y="${y + 5.8}" text-anchor="middle" fill="var(--map-mat-label)" font-size="2.7" font-weight="700">${escapeHtml(mat.sigla)} (${escapeHtml(mat.camas_obstetricas_livres)}c)</text>
        </g>
      `;
    })
    .join('');

  // Gera triângulos azuis/verde-água para cada ambulância da frota
  const ambulancesSvg = ambulances
    .map((amb) => {
      const x = toSvgX(amb.longitude_atual);
      const y = toSvgY(amb.latitude_atual);
      const isBusy = amb.estado_operacional !== 'Livre';
      return `
        <g class="map-marker-ambulance" data-id="${escapeHtml(amb.id)}" style="cursor: pointer;">
          <polygon points="${x},${y - 3} ${x + 2.8},${y + 2.4} ${x - 2.8},${y + 2.4}" fill="${isBusy ? '#0284C7' : '#0D9488'}" stroke="#FFFFFF" stroke-width="0.8" />
          <text x="${x}" y="${y + 5.4}" text-anchor="middle" fill="var(--map-amb-label)" font-size="2.6" font-weight="700">${escapeHtml(amb.codigo_identificacao)}</text>
        </g>
      `;
    })
    .join('');

  // Se houver coordenadas de uma emergência específica, desenha um ponto vermelho pulsante
  const patientSvg = patientCoords
    ? (() => {
        const px = toSvgX(patientCoords.lon);
        const py = toSvgY(patientCoords.lat);
        return `
          <g>
            <circle cx="${px}" cy="${py}" r="6" fill="rgba(220, 38, 38, 0.25)">
              <animate attributeName="r" values="3;7;3" dur="2s" repeatCount="indefinite" />
            </circle>
            <circle cx="${px}" cy="${py}" r="3" fill="#DC2626" stroke="#FFFFFF" stroke-width="0.8" />
            <text x="${px}" y="${py - 4.5}" text-anchor="middle" fill="var(--map-patient-label)" font-size="3.1" font-weight="800">${escapeHtml(patientLabel)}</text>
          </g>
        `;
      })()
    : '';

  // Desenha o marcador destacado da ambulância atribuída à ocorrência atual (quando passado individualmente)
  const activeAmbulanceSvg = ambulanceCoords
    ? (() => {
        const ax = toSvgX(ambulanceCoords.lon);
        const ay = toSvgY(ambulanceCoords.lat);
        return `
          <g>
            <polygon points="${ax},${ay - 4} ${ax + 3.2},${ay + 3} ${ax - 3.2},${ay + 3}" fill="#0284C7" stroke="#FFFFFF" stroke-width="1" />
            <text x="${ax}" y="${ay + 7}" text-anchor="middle" fill="var(--map-amb-label)" font-size="3.0" font-weight="800">${escapeHtml(ambulanceLabel)}</text>
          </g>
        `;
      })()
    : '';

  // Se a via for intransitável e existir ponto de encontro, desenha uma estrela amarela ★ no local acessível
  const rendezvousSvg =
    rendezvousCoords && roadAccessStatus === 'Acesso impossível para ambulância convencional'
      ? (() => {
          const rx = toSvgX(rendezvousCoords.lon);
          const ry = toSvgY(rendezvousCoords.lat);
          return `
            <g>
              <circle cx="${rx}" cy="${ry}" r="3.5" fill="#D97706" stroke="#FFFFFF" stroke-width="0.8" />
              <text x="${rx}" y="${ry + 1.2}" text-anchor="middle" fill="#FFFFFF" font-size="3.2" font-weight="800">★</text>
              <text x="${rx}" y="${ry - 4.5}" text-anchor="middle" fill="var(--map-rdv-label)" font-size="2.9" font-weight="800">${escapeHtml(rendezvousLabel)}</text>
            </g>
          `;
        })()
      : '';

  // Faixa de alerta na base do mapa quando a rua da ocorrência está bloqueada para ambulâncias normais
  const warningStrip =
    roadAccessStatus === 'Acesso impossível para ambulância convencional'
      ? `
        <div style="position: absolute; bottom: 10px; left: 12px; right: 12px; z-index: 10; background-color: var(--tint-red-bg); border: 1px solid var(--tint-red-border); border-radius: 8px; padding: 9px 14px; color: var(--tint-red-text); font-size: 12.5px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 4px 6px rgba(0,0,0,0.06);">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 16px;">⚠️</span>
            <span><strong>Alerta de Via Intransitável:</strong> Ambulância aguardará no ponto de encontro acessível.</span>
          </div>
          ${
            rendezvousLabel
              ? `<span style="background-color: #DC2626; color: #FFFFFF; padding: 3px 8px; border-radius: 4px; font-size: 11.5px; font-weight: 700;">${escapeHtml(rendezvousLabel)}</span>`
              : ''
          }
        </div>
      `
      : '';

  // Monta o contentor do mapa com legenda no topo, faixa de alerta opcional e o SVG geográfico de Luanda
  return `
    <div style="position: relative; height: ${escapeHtml(height)}; width: 100%; background-color: var(--map-land); border-radius: 10px; border: 1px solid var(--border-subtle); overflow: hidden; display: flex; flex-direction: column; box-shadow: inset 0 1px 3px rgba(0,0,0,0.03);">
      <div style="position: absolute; top: 10px; left: 12px; z-index: 10; background-color: var(--map-legend-bg); backdrop-filter: blur(4px); border: 1px solid var(--border-strong); border-radius: 8px; padding: 7px 12px; display: flex; align-items: center; gap: 12px; font-size: 12.5px; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="width: 8px; height: 8px; border-radius: 50%; background-color: #059669; flex-shrink: 0;"></span>
          <span style="font-weight: 700; color: var(--text-main);">Mapa de Luanda</span>
        </div>
        <div style="display: flex; gap: 10px; color: var(--text-dim); font-size: 11.5px;">
          <span style="color: #DC2626; font-weight: 700;">● Emergência</span>
          <span style="color: var(--primary); font-weight: 700;">▲ Ambulância</span>
          <span style="color: var(--tint-green-strong); font-weight: 700;">■ Maternidade</span>
          <span style="color: var(--tint-amber-strong); font-weight: 700;">★ Ponto Encontro</span>
        </div>
      </div>

      ${warningStrip}

      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width: 100%; height: 100%;">
        <defs>
          <pattern id="light-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="var(--map-grid)" stroke-width="0.4" />
          </pattern>
          <linearGradient id="ocean-light" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="var(--map-ocean-1)" />
            <stop offset="100%" stop-color="var(--map-ocean-2)" />
          </linearGradient>
        </defs>

        <rect width="100" height="100" fill="url(#ocean-light)" />
        <path d="M 22,0 L 100,0 L 100,100 L 52,100 C 45,90 35,78 30,65 C 24,50 18,30 22,0 Z" fill="var(--map-land)" stroke="var(--map-land-stroke)" stroke-width="0.5" />
        <rect width="100" height="100" fill="url(#light-grid)" opacity="0.6" />
        <path d="M 28,35 L 75,75" stroke="var(--map-land-stroke)" stroke-width="1.6" stroke-dasharray="2,1" />
        <path d="M 32,20 L 80,40" stroke="#94A3B8" stroke-width="1.4" />
        <path d="M 35,45 L 85,90" stroke="#64748B" stroke-width="1.8" />

        ${landmarksSvg}
        ${maternitiesSvg}
        ${ambulancesSvg}
        ${patientSvg}
        ${activeAmbulanceSvg}
        ${rendezvousSvg}
      </svg>
    </div>
  `;
};
