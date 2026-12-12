/**
 * VagaPulse Elite Edition — Career Intelligence Radar SVG & Antifraud 5-Tier Classifier
 * Zero bibliotecas externas pesadas; renderização vetorial pura e transparente.
 */

import { escapeHtml } from "./dom_utils.js";

export function extractDomainFromUrl(url) {
  try {
    const u = new URL(String(url || ""));
    if (u.protocol === "http:" || u.protocol === "https:") return u.hostname.replace(/^www\./, "");
  } catch {}
  return "Não informado";
}

/**
 * Classificação antifraude padronizada em 5 níveis sem acusar empresas sem evidências.
 */
export function classifyAntifraudTier(auth, job = {}) {
  const descLen = String(job?.description || "").trim().length;
  if (!auth || (Number(auth.confidence || 0) < 30 && descLen < 40)) {
    return {
      label: "Informação insuficiente",
      css: "verdict-warn",
      gaugeCss: "score-mid",
      summary: "Dados públicos insuficientes na descrição para uma classificação conclusiva. Valide o canal oficial da empresa antes de compartilhar documentos.",
    };
  }
  const risk = Math.max(0, Math.min(100, Number(auth.riskScore || 0)));
  if (risk >= 70) {
    return {
      label: "Risco crítico",
      css: "verdict-danger",
      gaugeCss: "score-low",
      summary: "Múltiplos sinais críticos de alerta detectados. Não realize pagamentos, transferências nem envie documentos sensíveis antes de confirmação oficial.",
    };
  }
  if (risk >= 45) {
    return {
      label: "Alto risco",
      css: "verdict-danger",
      gaugeCss: "score-low",
      summary: "Inconsistências relevantes encontradas na estrutura ou domínio da vaga. Verifique diretamente a página oficial de carreiras da empresa.",
    };
  }
  if (risk >= 20) {
    return {
      label: "Risco moderado",
      css: "verdict-warn",
      gaugeCss: "score-mid",
      summary: "Alguns pontos merecem atenção (ex: informações incompletas ou padrão atípico). Recomenda-se confirmar o recrutador no LinkedIn oficial.",
    };
  }
  return {
    label: "Baixo risco",
    css: "verdict-safe",
    gaugeCss: "score-high",
    summary: "Nenhum indício relevante de engenharia social, solicitação de pagamento ou fraude identificado nos dados analisados.",
  };
}

/**
 * Gera um gráfico Radar SVG responsivo de 6 eixos (valores 0..100).
 */
export function buildCareerRadarSvg(axes = []) {
  const safeAxes = axes.length
    ? axes
    : [
        { label: "Skills", value: 0 },
        { label: "ATS", value: 0 },
        { label: "Match", value: 0 },
        { label: "Senioridade", value: 0 },
        { label: "Perfil", value: 0 },
        { label: "Funil", value: 0 },
      ];
  const n = safeAxes.length;
  const cx = 140;
  const cy = 135;
  const maxR = 88;
  const angleFor = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i, pct) => {
    const r = (Math.max(0, Math.min(100, Number(pct) || 0)) / 100) * maxR;
    const a = angleFor(i);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  const rings = [25, 50, 75, 100]
    .map((lv) => {
      const coords = Array.from({ length: n }, (_, i) => pt(i, lv).map((v) => v.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${coords}" fill="none" stroke="rgba(130,160,220,0.22)" stroke-width="1"/>`;
    })
    .join("");

  const spokes = safeAxes
    .map((ax, i) => {
      const [x, y] = pt(i, 100);
      const [lx, ly] = pt(i, 124);
      const anchor = lx < cx - 10 ? "end" : lx > cx + 10 ? "start" : "middle";
      return `
        <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(130,160,220,0.20)" stroke-width="1"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" fill="var(--text-secondary)" font-size="9.5" font-weight="600" font-family="Inter, sans-serif">${escapeHtml(ax.label)} (${Math.round(ax.value)}%)</text>`;
    })
    .join("");

  const polyPoints = safeAxes.map((ax, i) => pt(i, ax.value).map((v) => v.toFixed(1)).join(",")).join(" ");
  const dots = safeAxes
    .map((ax, i) => {
      const [x, y] = pt(i, ax.value);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="#00cfff" stroke="#050b19" stroke-width="1.5"/>`;
    })
    .join("");

  return `
    <svg viewBox="0 0 280 270" role="img" aria-label="Radar de Empregabilidade">
      <defs>
        <linearGradient id="eliteRadarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#635bff" stop-opacity="0.46"/>
          <stop offset="100%" stop-color="#00cfff" stop-opacity="0.28"/>
        </linearGradient>
      </defs>
      ${rings}
      ${spokes}
      <polygon points="${polyPoints}" fill="url(#eliteRadarGrad)" stroke="#635bff" stroke-width="2" stroke-linejoin="round"/>
      ${dots}
    </svg>`;
}
