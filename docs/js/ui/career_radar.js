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

/**
 * Gera gráfico SVG de evolução temporal real do Score ATS & Match (0..100).
 * Exibe apenas medições efetivamente registradas no dispositivo do usuário.
 */
export function buildTemporalSparklineSvg(history = []) {
  const pts = (Array.isArray(history) ? history : []).slice(-10);
  if (!pts.length) {
    return `<div class="hint" style="padding:12px 0;text-align:center;">Analise ou edite seu currículo para registrar o primeiro marco de evolução real.</div>`;
  }
  const w = 360;
  const h = 112;
  const padX = 24;
  const padY = 16;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2 - 14;
  const xFor = (i) => (pts.length === 1 ? w / 2 : padX + (i / (pts.length - 1)) * plotW);
  const yFor = (val) => padY + plotH - (Math.max(0, Math.min(100, Number(val) || 0)) / 100) * plotH;

  const gridLines = [25, 50, 75, 100]
    .map((v) => {
      const y = yFor(v).toFixed(1);
      return `<line x1="${padX}" y1="${y}" x2="${w - padX}" y2="${y}" stroke="rgba(130,160,220,0.14)" stroke-width="1" stroke-dasharray="3 3"/>`;
    })
    .join("");

  const atsCoords = pts.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.ats).toFixed(1)}`).join(" ");
  const areaPath =
    pts.length > 1
      ? `M ${xFor(0).toFixed(1)},${(padY + plotH).toFixed(1)} L ${pts.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.ats).toFixed(1)}`).join(" L ")} L ${xFor(pts.length - 1).toFixed(1)},${(padY + plotH).toFixed(1)} Z`
      : "";

  const dots = pts
    .map((p, i) => {
      const cx = xFor(i).toFixed(1);
      const cy = yFor(p.ats).toFixed(1);
      const lbl = escapeHtml(p.label || `v${i + 1}`);
      return `
        <circle cx="${cx}" cy="${cy}" r="3.6" fill="#10d6a0" stroke="#050b19" stroke-width="1.5">
          <title>${lbl}: ATS ${Math.round(p.ats)}/100</title>
        </circle>
        <text x="${cx}" y="${(h - 4).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="8.5" font-family="Inter, sans-serif">${lbl}</text>`;
    })
    .join("");

  const first = pts[0];
  const last = pts[pts.length - 1];
  const delta = Math.round((Number(last.ats) || 0) - (Number(first.ats) || 0));
  const deltaTag = pts.length > 1 ? `${delta >= 0 ? "+" : ""}${delta} pts desde ${escapeHtml(first.label || "v1")}` : `Marco inicial: ${Math.round(last.ats)}/100`;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
      <span class="hint" style="font-size:0.74rem;">${pts.length} registro(s) reais de currículo</span>
      <span class="prio-badge ${delta >= 0 ? "prio-low" : "prio-mid"}">${deltaTag}</span>
    </div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução temporal do Score ATS" style="width:100%;height:auto;display:block;">
      <defs>
        <linearGradient id="eliteSparkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10d6a0" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#10d6a0" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${areaPath ? `<path d="${areaPath}" fill="url(#eliteSparkGrad)"/>` : ""}
      ${pts.length > 1 ? `<polyline points="${atsCoords}" fill="none" stroke="#10d6a0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
      ${dots}
    </svg>`;
}

/**
 * Gera relatório executivo em Markdown baseado exclusivamente em dados reais do perfil e pipeline.
 */
export function buildCareerReportMarkdown({
  profile,
  skills = [],
  skillGaps = [],
  jobs = [],
  tracker = {},
  goals = [],
  atsHistory = [],
} = {}) {
  const now = new Date().toLocaleString("pt-BR");
  const atsScore = profile?.ats_audit?.score ?? "N/A";
  const atsLevel = profile?.ats_audit?.level || "Não analisado";
  const top15 = jobs.slice(0, 15);
  const avgMatch = top15.length
    ? Math.round(top15.reduce((s, j) => s + Number(j.match_score || 0), 0) / top15.length)
    : 0;

  const stageMap = {};
  for (const st of Object.values(tracker || {})) {
    const key = st === "Proposta" ? "Aprovado" : st || "Sem status";
    stageMap[key] = (stageMap[key] || 0) + 1;
  }

  const lines = [
    `# Relatório de Inteligência de Carreira — VagaPulse Elite Edition`,
    `Gerado em: ${now}`,
    ``,
    `## 1. Resumo Executivo (Dados Reais)`,
    `- **Currículo analisado**: ${profile?.filename || "Nenhum arquivo enviado"}`,
    `- **Score ATS**: ${atsScore}/100 (${atsLevel})`,
    `- **Competências mapeadas**: ${skills.length} (${skills.slice(0, 18).join(", ") || "nenhuma"})`,
    `- **Oportunidades analisadas**: ${jobs.length}`,
    `- **Match médio (Top 15)**: ${top15.length ? `${avgMatch}%` : "N/A"}`,
    ``,
    `## 2. Pipeline Kanban de Candidaturas`,
    ...(Object.keys(stageMap).length
      ? Object.entries(stageMap).map(([k, v]) => `- **${k}**: ${v} vaga(s)`)
      : [`- Nenhuma candidatura registrada no Kanban até o momento.`]),
    ``,
    `## 3. Lacunas Prioritárias do Mercado`,
    ...(skillGaps.length
      ? skillGaps.slice(0, 10).map((g) => `- **${g.skill}** — presente em ${g.demand_pct}% das vagas compatíveis`)
      : [`- Nenhuma lacuna crítica detectada nas top vagas atuais.`]),
    ``,
    `## 4. Evolução Histórica ATS`,
    ...(atsHistory.length
      ? atsHistory.slice(-10).map((h) => `- ${h.label}: ATS **${Math.round(h.ats)}/100** (${h.skillsCount ?? 0} skills · ${h.words ?? 0} palavras)`)
      : [`- Sem registros anteriores.`]),
    ``,
    `## 5. Metas Profissionais`,
    ...(goals.length
      ? goals.map((g) => `- [${g.done ? "x" : " "}] ${g.text}`)
      : [`- Nenhuma meta registrada.`]),
    ``,
    `---`,
    `_Relatório gerado localmente no VagaPulse Elite Edition sem envio de dados pessoais a terceiros._`,
  ];
  return lines.join("\n");
}

/**
 * Auditoria Antifraude autônoma para qualquer vaga externa (URL + descrição colada).
 * Usa exclusivamente evidências objetivas e nunca acusa empresas sem sinais concretos.
 */
export function auditExternalJobAntifraud({ url = "", company = "", text = "" } = {}) {
  const cleanUrl = String(url || "").trim();
  const cleanText = String(text || "").trim();
  const domain = extractDomainFromUrl(cleanUrl);
  const combined = `${company} ${cleanText} ${cleanUrl}`;

  if (cleanText.length < 35 && !cleanUrl) {
    const tier = classifyAntifraudTier(null, { description: cleanText });
    return { domain, riskScore: 0, confidence: 20, tier, signals: [], recommendations: [tier.summary] };
  }

  const rules = [
    {
      severity: "CRÍTICA",
      weight: 45,
      re: /(taxa\s+de\s+(?:inscri[çc][ãa]o|cadastro|treinamento|exame)|pague\s+via\s+pix|transfer[êe]ncia\s+antecipada|dep[óo]sito\s+pr[ée]vio|pagar\s+para\s+trabalhar|upfront\s+fee|registration\s+fee)/i,
      desc: "Solicitação indevida de pagamento ou taxa antecipada para participação em processo seletivo.",
    },
    {
      severity: "CRÍTICA",
      weight: 38,
      re: /(envie\s+(?:foto\s+do\s+)?(?:cpf|rg|cnh|cart[ãa]o|senha)|dados\s+banc[áa]rios\s+para\s+entrevista|bank\s+login|credit\s+card\s+number)/i,
      desc: "Pedido precoce de documentos sensíveis ou dados bancários antes da etapa contratual oficial.",
    },
    {
      severity: "ALTA",
      weight: 28,
      re: /(ganhe\s+r\$\s*\d{3,4}\s*por\s+dia|renda\s+extra\s+garantida|sem\s+experi[êe]ncia\s+ganhando|trabalhe\s+1\s+hora\s+por\s+dia|guaranteed\s+daily\s+income)/i,
      desc: "Promessa salarial incompatível ou padrão típico de engenharia social.",
    },
    {
      severity: "ALTA",
      weight: 22,
      re: /(chame\s+no\s+whatsapp|fale\s+no\s+telegram|@gmail\.com|@hotmail\.com|@outlook\.com|wa\.me\/|t\.me\/)/i,
      desc: "Canal de triagem não corporativo (mensageiro pessoal ou e-mail gratuito).",
    },
    {
      severity: "MÉDIA",
      weight: 18,
      re: /(bit\.ly\/|tinyurl\.com\/|cutt\.ly\/|shorturl\.at\/|^http:\/\/)/i,
      desc: "Link encurtado ou protocolo HTTP sem criptografia TLS.",
    },
    {
      severity: "MÉDIA",
      weight: 15,
      re: /(vaga\s+expira\s+em\s+\d+\s+min|urgente\s+pague\s+hoje|[úu]ltimas\s+vagas\s+garanta\s+agora)/i,
      desc: "Sinal de urgência artificial / pressão psicológica.",
    },
  ];

  const signals = [];
  let riskScore = 0;
  for (const r of rules) {
    const m = combined.match(r.re);
    if (m) {
      riskScore += r.weight;
      signals.push({ severity: r.severity, description: r.desc, evidence: m[0] });
    }
  }
  riskScore = Math.min(100, riskScore);
  const confidence = Math.min(95, 45 + Math.min(35, Math.round(cleanText.length / 12)) + (cleanUrl ? 15 : 0));
  const tier = classifyAntifraudTier({ riskScore, confidence }, { description: cleanText });

  const recommendations = [];
  if (riskScore >= 45) {
    recommendations.push("Não efetue nenhum pagamento nem compartilhe documentos pessoais (CPF/RG/CNH) por mensageiros.");
    recommendations.push("Confirme se a vaga existe no portal oficial de carreiras da empresa antes de prosseguir.");
  } else if (riskScore >= 20) {
    recommendations.push("Valide o domínio corporativo do recrutador no LinkedIn oficial da empresa.");
  } else {
    recommendations.push("Nenhum sinal crítico encontrado; mantenha boas práticas de segurança ao compartilhar documentos.");
  }

  return { domain, riskScore, confidence, tier, signals, recommendations };
}
