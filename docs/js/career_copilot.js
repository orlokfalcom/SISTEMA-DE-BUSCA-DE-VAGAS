/**
 * VagaPulse AI 4.0 — Global Career Copilot & Visual A4 Resume Studio (ES Module)
 * Inspirado nos líderes mundiais: Teal, Rezi, Kickresume, Enhancv, Jobscan, Hiring.cafe, Simplify & Huntr.
 * - Live Visual A4 Paper Resume Studio (4 templates ATS-safe + cores + densidade + impressão A4 perfeita)
 * - Google XYZ / STAR Bullet Quantizer (sem alucinação, placeholders seguros)
 * - Named Corporate ATS Engine Simulator (Workday, Greenhouse, Gupy, Lever, Taleo)
 * - Cohesive Multi-Tone / Multi-Language AI Cover Letter Generator
 * - Market Salary Benchmark (P25 / Mediana / P75) & Negotiation Script
 * - Application Copilot Q&A Vault & Warm Referral Path Builder
 */

import { extractSkillsCanonical, normalizeText } from "./nlp.js";

const HAS_METRIC_RE = /(\d+\s*%|r\$\s*\d|\$\s*\d|\b\d+x\b|\b\d+\s*(?:mil|k|m|usu[áa]rios|users|clientes|clients|ms|s|dias|horas|projetos|equipes)\b)/i;

const WEAK_PT = [
  [/^(?:respons[áa]vel\s+por|atuava\s+(?:com|na|no|em)|ajudava\s+(?:a|na|no|com)|trabalhava\s+(?:com|em)|participava\s+(?:de|da|do)|auxiliava\s+(?:na|no|em)|realizava|fazia)\s+/i, "Desenvolveu e otimizou "],
  [/^(?:manuten[çc][ãa]o\s+de|suporte\s+(?:a|ao|de)|apoio\s+(?:a|ao|em))\s+/i, "Assegurou estabilidade e evolução de "],
  [/^(?:cria[çc][ãa]o\s+de|desenvolvimento\s+de)\s+/i, "Projetou e entregou "],
];

const WEAK_EN = [
  [/^(?:responsible\s+for|helped\s+(?:with|to)|worked\s+(?:on|with)|assisted\s+(?:with|in)|duties\s+included|tasked\s+with)\s+/i, "Engineered and delivered "],
  [/^(?:maintained|supported|handled)\s+/i, "Scaled and streamlined "],
];

function esc(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * 1. Google XYZ & STAR Bullet Quantizer (Enhancv / Rezi / Jobscan benchmark)
 */
export function quantizeBulletXYZ(bullet, { targetRole = "", lang = "pt" } = {}) {
  const raw = String(bullet || "").trim().replace(/^[•\-*\u2022]+\s*/, "");
  if (!raw) return { original: "", xyz_version: "", star_version: "", issues: ["Digite um tópico para otimizar."], impact_score: 0, has_metric: false, detected_skills: [] };

  const isEn = String(lang).toLowerCase().startsWith("en");
  const starters = isEn ? WEAK_EN : WEAK_PT;
  const issues = [];
  let rewritten = raw;
  let replaced = false;

  for (const [pat, repl] of starters) {
    if (pat.test(rewritten)) {
      rewritten = rewritten.replace(pat, repl);
      replaced = true;
      issues.push("Verbo passivo substituído por verbo de ação de alto impacto.");
      break;
    }
  }

  const norm = normalizeText(rewritten);
  if (!replaced && !/^(?:desenvolv|lider|otimiz|reduz|aument|implement|arquitet|automatiz|entreg|criou|projet|built|led|engineered|delivered|optimized|reduced|scaled|automated)/.test(norm)) {
    rewritten = (isEn ? "Spearheaded " : "Implementou ") + rewritten.charAt(0).toLowerCase() + rewritten.slice(1);
    issues.push("Adicionado verbo de ação forte no início do tópico.");
  }

  const hasMetric = HAS_METRIC_RE.test(raw);
  const detectedSkills = extractSkillsCanonical(raw);
  const skillClause = detectedSkills.length ? ` (${detectedSkills.slice(0, 3).join(", ")})` : "";
  const cleanBody = rewritten.replace(/\.+$/, "");

  let xyz;
  if (!hasMetric) {
    issues.push("Sem métrica quantitativa — inserido marcador seguro [X%] para você preencher com seu número real.");
    xyz = isEn
      ? `${cleanBody}, improving efficiency by [X%] and serving [N] users/processes${skillClause}.`
      : `${cleanBody}, elevando a eficiência em [X%] e reduzindo tempo operacional em [Y horas/semana]${skillClause}.`;
  } else {
    const alreadyHasSkill = detectedSkills.length && rewritten.toLowerCase().includes(detectedSkills[0].toLowerCase());
    xyz = `${cleanBody}${alreadyHasSkill ? "" : skillClause}.`;
  }

  const star = isEn
    ? `Action: ${cleanBody} → Result: ${hasMetric ? "quantified metric present" : `delivered [X%] measurable gain aligned with ${targetRole || "business KPIs"}`}.`
    : `Ação: ${cleanBody} → Resultado: ${hasMetric ? "métrica quantificada presente" : `gerou ganho mensurável de [X%] alinhado a ${targetRole || "metas do negócio"}`}.`;

  const score = Math.min(100, 55 + (hasMetric ? 25 : 0) + (!replaced ? 10 : 0) + (detectedSkills.length ? 10 : 0));
  return {
    original: raw,
    xyz_version: `• ${xyz}`,
    star_version: star,
    has_metric: hasMetric,
    detected_skills: detectedSkills,
    issues: issues.length ? issues : ["Excelente estrutura de impacto com verbo de ação e métrica!"],
    impact_score: score,
  };
}

export function analyzeResumeBulletsXYZ(resumeText, lang = "pt") {
  const lines = String(resumeText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let bullets = lines.filter((l) => /^[•\-*\u2022]\s+\S{14,}/.test(l));
  if (!bullets.length) {
    bullets = lines.filter((l) => l.length >= 35 && l.length <= 220 && l !== l.toUpperCase()).slice(0, 5);
  }
  return bullets
    .slice(0, 8)
    .map((b) => quantizeBulletXYZ(b, { lang }))
    .sort((a, b) => a.impact_score - b.impact_score);
}

/**
 * 2. Named Corporate ATS Simulator (Workday, Greenhouse, Gupy, Lever, Taleo — Jobscan benchmark)
 */
export function simulateNamedAtsEngines(resumeText, jobDescription = "") {
  const text = String(resumeText || "").trim();
  const norm = normalizeText(text);
  const skills = extractSkillsCanonical(text);
  const jobSkills = jobDescription ? extractSkillsCanonical(jobDescription) : [];
  const matchedJob = jobSkills.filter((s) => skills.some((c) => c.toLowerCase() === s.toLowerCase()));
  const kwRatio = jobSkills.length ? matchedJob.length / jobSkills.length : Math.min(1, skills.length / 8);

  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasLinkedin = norm.includes("linkedin.com");
  const hasGithub = norm.includes("github.com");
  const hasDates = /\b(?:19|20)\d{2}\b/.test(text);
  const hasMetrics = HAS_METRIC_RE.test(text);
  const sectionHits = ["resumo", "summary", "experiencia", "experience", "formacao", "education", "habilidades", "skills"].filter((k) => norm.includes(k)).length;
  const hasPlaceholders = /\[(?:inserir|confirmar|preencher|seu\s+)/.test(norm);
  const hasTablesPipe = (text.match(/\|/g) || []).length > 18;
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  const clamp = (v) => Math.max(15, Math.min(100, Math.round(v)));

  const engines = [
    {
      engine: "Workday",
      market: "Enterprise Global (Fortune 500)",
      score: clamp(40 + (sectionHits >= 3 ? 22 : 8) + (hasDates ? 18 : 0) + (hasEmail ? 12 : 0) + (!hasTablesPipe ? 8 : -12) + kwRatio * 10 - (hasPlaceholders ? 12 : 0)),
      checks: [
        hasDates ? "Datas cronológicas reconhecidas" : "Inclua anos (ex: 2022 - 2026) nas experiências",
        !hasTablesPipe ? "Layout linear sem tabelas complexas" : "Reduza separadores '|' para evitar quebra no parser Workday",
      ],
    },
    {
      engine: "Greenhouse",
      market: "Tech & Startups Globais",
      score: clamp(30 + kwRatio * 38 + (hasMetrics ? 18 : 4) + (hasLinkedin || hasGithub ? 14 : 4)),
      checks: [
        skills.length ? `${skills.length} competências técnicas extraídas` : "Adicione seção explícita de Habilidades Técnicas",
        hasMetrics ? "Métricas de impacto detectadas" : "Quantifique resultados (%, tempo reduzido, escala)",
      ],
    },
    {
      engine: "Gupy",
      market: "Líder Brasil & LATAM",
      score: clamp(34 + kwRatio * 36 + (hasEmail && hasDates ? 14 : 5) + (sectionHits >= 3 ? 16 : 6) - (hasPlaceholders ? 10 : 0)),
      checks: [
        sectionHits >= 3 ? "Estrutura padrão compatível com Gupy" : "Use títulos: RESUMO, EXPERIÊNCIA, FORMAÇÃO, HABILIDADES",
        !hasPlaceholders ? "Zero placeholders pendentes" : "Remova marcações [Inserir...] antes de enviar na Gupy",
      ],
    },
    {
      engine: "Lever",
      market: "Scale-ups & Produto",
      score: clamp(38 + kwRatio * 30 + (hasLinkedin || hasGithub ? 16 : 0) + (wordCount >= 180 && wordCount <= 1100 ? 16 : 6)),
      checks: [
        hasLinkedin || hasGithub ? "Links LinkedIn/GitHub identificados" : "Adicione URL do LinkedIn e/ou GitHub",
        wordCount >= 180 && wordCount <= 1100 ? `Extensão ideal (${wordCount} palavras)` : `Ajuste extensão (${wordCount} palavras; ideal 250–900)`,
      ],
    },
    {
      engine: "Taleo",
      market: "Corporações & Bancos",
      score: clamp(36 + kwRatio * 32 + (sectionHits >= 3 ? 16 : 4) + (!hasPlaceholders && !hasTablesPipe ? 16 : 2)),
      checks: [
        !hasTablesPipe ? "Texto plano 100% legível por parsers legados" : "Simplifique colunas e divisores para o Taleo",
        `Cobertura de palavras-chave: ${Math.round(kwRatio * 100)}%`,
      ],
    },
  ].map((e) => ({
    ...e,
    status: e.score >= 80 ? "Aprovado" : e.score >= 62 ? "Atenção" : "Risco",
  }));

  const average_score = Math.round(engines.reduce((acc, e) => acc + e.score, 0) / engines.length);
  return {
    average_score,
    matched_job_skills: matchedJob,
    missing_job_skills: jobSkills.filter((s) => !skills.some((c) => c.toLowerCase() === s.toLowerCase())),
    engines,
  };
}

/**
 * 3. Cohesive Multi-Tone / Multi-Language Cover Letter Generator (Kickresume / Teal benchmark)
 */
export function generateCoverLetterClient({
  candidateName = "Profissional",
  seniority = "Pleno",
  skills = [],
  jobTitle = "Vaga Alvo",
  company = "Empresa",
  jobDescription = "",
  tone = "executivo",
  length = "media",
  lang = "pt",
} = {}) {
  const cSkills = (skills || []).filter(Boolean);
  const jobSkills = jobDescription ? extractSkillsCanonical(jobDescription) : [];
  const overlap = jobSkills.filter((s) => cSkills.some((c) => c.toLowerCase() === s.toLowerCase()));
  const highlight = overlap.slice(0, 5).length ? overlap.slice(0, 5) : cSkills.slice(0, 5);
  const hlStr = highlight.length ? highlight.join(", ") : "entrega orientada a resultados";
  const name = String(candidateName || "Candidato(a)").trim();
  const isEn = String(lang).toLowerCase().startsWith("en");
  const isEs = String(lang).toLowerCase().startsWith("es");

  let text;
  if (isEn) {
    const openings = {
      executivo: `Dear ${company} Hiring Team,\n\nI am writing to express strong interest in the ${jobTitle} position at ${company}. As a ${seniority} professional with proven expertise in ${hlStr}, I focus on delivering measurable business impact and scalable execution.`,
      tecnico: `Hello ${company} Engineering & Talent Team,\n\nI am applying for the ${jobTitle} role. My hands-on technical stack directly aligns with your requirements — notably ${hlStr} — backed by production delivery and system reliability.`,
      entusiasmado: `Hi ${company} Team!\n\nI have been following ${company}'s journey closely and was excited to see the ${jobTitle} opening! Bringing ${seniority} experience across ${hlStr}, I would love to help accelerate your roadmap.`,
      formal: `Dear Hiring Manager at ${company},\n\nPlease accept this letter as my formal application for the ${jobTitle} position. My background as a ${seniority} specialist in ${hlStr} positions me to contribute immediately to your goals.`,
    };
    const mid = `\n\nIn my recent roles, I leveraged ${hlStr} to solve high-impact bottlenecks, raise engineering quality, and collaborate seamlessly across product and business teams.`;
    const extra = length === "completa" ? `\n\nBeyond technical execution, I value clear communication, ownership, and measurable outcomes that move key business metrics forward.` : "";
    text = (openings[tone] || openings.executivo) + (length === "curta" ? "" : mid) + extra + `\n\nI would welcome the opportunity to discuss how my experience aligns with ${company}.\n\nBest regards,\n${name}`;
  } else if (isEs) {
    text = `Estimado equipo de ${company},\n\nMe postulo para la posición de ${jobTitle}. Como profesional ${seniority} con experiencia en ${hlStr}, me enfoco en resultados medibles y calidad técnica.` +
      (length === "curta" ? "" : `\n\nEn mis proyectos recientes apliqué ${hlStr} para escalar entregas y optimizar indicadores críticos de negocio.`) +
      `\n\nQuedo a disposición para conversar.\n\nSaludos cordiales,\n${name}`;
  } else {
    const openings = {
      executivo: `Prezado time de recrutamento da ${company},\n\nVenho manifestar meu forte interesse na posição de ${jobTitle}. Como profissional nível ${seniority} com atuação consolidada em ${hlStr}, direciono minhas entregas para resultados mensuráveis, escalabilidade e impacto no negócio.`,
      tecnico: `Olá, time técnico e de recrutamento da ${company},\n\nEstou me candidatando à vaga de ${jobTitle}. Minha stack prática cobre diretamente pilares essenciais do escopo — incluindo ${hlStr} — com foco em confiabilidade, performance e produção.`,
      entusiasmado: `Olá, time da ${company}!\n\nAcompanho com admiração o trabalho da ${company} e fiquei muito animado(a) com a oportunidade para ${jobTitle}. Com experiência ${seniority} em ${hlStr}, adoraria acelerar as próximas entregas do time.`,
      formal: `À equipe de Seleção da ${company},\n\nApresento minha candidatura formal para a vaga de ${jobTitle}. Minha trajetória como profissional ${seniority} em ${hlStr} credencia-me a contribuir com consistência para os objetivos da organização.`,
    };
    const mid = `\n\nEm minhas experiências recentes, apliquei ${hlStr} para destravar gargalos críticos, elevar a qualidade das entregas e colaborar de forma próxima com produto e negócio. Vejo forte alinhamento entre meu histórico e os desafios da ${company}.`;
    const extra = length === "completa" ? `\n\nAlém da execução técnica, priorizo comunicação transparente, senso de dono e melhoria contínua — traduzindo entregas em valor concreto para clientes e stakeholders.` : "";
    text = (openings[tone] || openings.executivo) + (length === "curta" ? "" : mid) + extra + `\n\nFico à disposição para uma conversa sobre como posso somar ao time da ${company}.\n\nAtenciosamente,\n${name}`;
  }

  return {
    cover_letter: text,
    highlighted_skills: highlight,
    word_count: text.split(/\s+/).filter(Boolean).length,
  };
}

/**
 * 4. Market Salary Benchmark (P25 / Mediana / P75) & Negotiation Script (Levels.fyi benchmark)
 */
export function estimateSalaryBenchmarkClient({
  role = "Engenheiro de Software",
  seniority = "Pleno",
  skills = [],
  marketSalaries = [],
} = {}) {
  const senNorm = normalizeText(seniority);
  const baseBr = {
    estagio: [2200, 2800, 3600],
    junior: [4200, 5600, 7200],
    pleno: [8200, 10800, 13800],
    senior: [14500, 18500, 23500],
    lideranca: [20000, 26000, 34000],
  };
  let key = "pleno";
  if (senNorm.includes("estag") || senNorm.includes("intern")) key = "estagio";
  else if (senNorm.includes("junior")) key = "junior";
  else if (senNorm.includes("lider") || senNorm.includes("especialista") || senNorm.includes("staff")) key = "lideranca";
  else if (senNorm.includes("senior")) key = "senior";

  let [p25, p50, p75] = baseBr[key];
  const premiumSet = new Set(["aws", "kubernetes", "llm / ia generativa", "machine learning", "seguranca da informacao", "rust", "go", "terraform", "databricks", "spark"]);
  const hits = (skills || []).filter((s) => premiumSet.has(normalizeText(s))).length;
  const mult = 1 + Math.min(0.24, hits * 0.05);
  const round100 = (n) => Math.round((n * mult) / 100) * 100;
  p25 = round100(p25);
  p50 = round100(p50);
  p75 = round100(p75);

  const valid = (marketSalaries || []).filter((v) => v >= 1500 && v <= 60000).sort((a, b) => a - b);
  if (valid.length >= 3) {
    const n = valid.length;
    p25 = Math.round((p25 * 0.4 + valid[Math.floor(n * 0.25)] * 0.6) / 100) * 100;
    p50 = Math.round((p50 * 0.4 + valid[Math.floor(n * 0.5)] * 0.6) / 100) * 100;
    p75 = Math.round((p75 * 0.4 + valid[Math.floor(n * 0.75)] * 0.6) / 100) * 100;
  }

  const fmtBrl = (v) => `R$ ${v.toLocaleString("pt-BR")}`;
  const usdAnnual = Math.round(((p50 * 12) / 5.2) * 1.45 / 1000) * 1000;
  const cltNet = Math.round((p50 * 0.745) / 50) * 50;
  const pjEquiv = Math.round((p50 * 1.38) / 100) * 100;
  const script = `Com base no escopo de ${role} (${seniority}), na minha atuação prática com ${(skills || ["minha stack principal"]).slice(0, 4).join(", ")} e no benchmark atual de mercado, minha faixa-alvo está entre ${fmtBrl(p50)} e ${fmtBrl(p75)}/mês (CLT) ou equivalente PJ (~${fmtBrl(pjEquiv)}/mês), considerando o pacote total de benefícios e plano de crescimento.`;

  return {
    role,
    seniority,
    p25_monthly: p25,
    median_monthly: p50,
    p75_monthly: p75,
    clt_net_monthly_est: cltNet,
    pj_equivalent_monthly_est: pjEquiv,
    intl_remote_usd_annual_est: usdAnnual,
    premium_skills_bonus_pct: Math.round((mult - 1) * 100),
    negotiation_script: script,
  };
}

/**
 * 5. Application Copilot Q&A Bank & Warm Referral Paths (Simplify + Huntr benchmark)
 */
export function buildApplicationCopilotQA({ jobTitle = "Vaga", company = "Empresa", seniority = "Pleno", skills = [], salaryScript = "" } = {}) {
  const sk = (skills || []).slice(0, 4).join(", ") || "minha stack principal";
  const enc = encodeURIComponent;
  return {
    qa_bank: [
      {
        question: `Por que você quer trabalhar na ${company}?`,
        answer: `Acompanho a relevância da ${company} e a posição de ${jobTitle} conecta diretamente minha experiência (${seniority}) em ${sk} com desafios técnicos de alto impacto.`,
      },
      {
        question: "Fale sobre você em 60 segundos (Elevator Pitch)",
        answer: `Sou profissional ${seniority} focado(a) em ${jobTitle}, com experiência prática em ${sk}. Tenho histórico de entregar projetos com métricas claras, qualidade técnica e alinhamento ao negócio.`,
      },
      {
        question: "Qual sua pretensão salarial?",
        answer: salaryScript || `Busco uma faixa alinhada ao mercado para ${jobTitle} (${seniority}) e ao pacote total da ${company}, com total abertura para conversar sobre o budget da posição.`,
      },
      {
        question: "Qual foi o projeto de maior impacto que você liderou?",
        answer: `Liderei uma entrega crítica usando ${sk} em que mapeamos o gargalo raiz, modernizamos a arquitetura e alcançamos ganhos mensuráveis de performance e confiabilidade.`,
      },
    ],
    warm_paths: [
      { label: "🔎 Tech Recruiters", url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`recruiter OR "talent acquisition" "${company}"`)}` },
      { label: "🧭 Hiring / Engineering Managers", url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`manager OR head OR lead "${company}"`)}` },
      { label: "🤝 Conexões / Indicação na Empresa", url: `https://www.linkedin.com/search/results/people/?keywords=${enc(company)}` },
    ],
    referral_template: `Olá! Tudo bem? Vi a vaga aberta de ${jobTitle} na ${company} e notei que você atua aí. Tenho experiência como ${seniority} com ${sk} e gostei muito do escopo. Você teria 2 min para comentar como é o time ou quem lidera essa contratação? Muito obrigado(a)!`,
  };
}

/**
 * 5b. Interactive Interview Simulator (Technical + STAR + Gap Defense + Smart Questions)
 */
export function generateInterviewSimulatorClient({
  jobTitle = "Vaga Alvo",
  company = "Empresa",
  seniority = "Pleno",
  matchedSkills = [],
  missingSkills = [],
} = {}) {
  const matched = (matchedSkills || []).filter(Boolean);
  const missing = (missingSkills || []).filter(Boolean);
  const coreStr = matched.slice(0, 3).join(", ") || "sua stack principal";
  const gapMain = missing[0] || "escala e arquitetura distribuída";
  const gapExtra = missing[1] || "observabilidade em produção";

  return {
    job_title: jobTitle,
    company,
    seniority,
    questions: [
      {
        category: "Técnica Profunda",
        question: `Conte sobre uma arquitetura ou sistema em produção onde você aplicou ${coreStr}. Qual foi o principal trade-off técnico?`,
        how_to_answer: "Estruture em Contexto → Decisão Técnica → Trade-off assumido → Métrica de ganho (latência, custo ou confiabilidade).",
      },
      {
        category: "Defesa de Lacuna",
        question: `Esta vaga de ${jobTitle} menciona ${gapMain}. Como você abordaria entregas nessa tecnologia nos primeiros 30 dias?`,
        how_to_answer: `Seja transparente: conecte seu domínio atual em ${coreStr} aos conceitos equivalentes de ${gapMain} e apresente um plano objetivo de ramp-up.`,
      },
      {
        category: "Comportamental (STAR)",
        question: "Descreva um incidente crítico ou gargalo de prazo sob pressão que você ajudou a destravar.",
        how_to_answer: "Foque em diagnóstico objetivo, comunicação transparente com stakeholders e ação preventiva pós-incidente.",
      },
      {
        category: "Impacto & Negócio",
        question: `Por que o momento da ${company} faz sentido para o seu próximo passo como ${seniority}?`,
        how_to_answer: `Conecte 1 desafio real do produto da ${company} a uma entrega mensurável do seu histórico.`,
      },
    ],
    smart_questions_to_ask: [
      `Quais métricas definem sucesso nos primeiros 90 dias para quem entrar como ${jobTitle}?`,
      "Qual é hoje o maior gargalo técnico ou de produto que o time espera resolver com esta contratação?",
      `Como funciona a rotina de code review, autonomia técnica e colaboração entre engenharia e produto na ${company}?`,
    ],
    red_flags_to_avoid: [
      "Respostas genéricas sem números reais (quantifique escala, tempo, % ou impacto).",
      `Fingir domínio avançado em ${gapMain} ou ${gapExtra} — entrevistas técnicas validam profundidade rapidamente.`,
      "Encerrar sem fazer perguntas ao entrevistador (demonstra baixo interesse no contexto real do time).",
    ],
  };
}

export function quickAtsReadinessScore(resumeText = "") {
  const sim = simulateNamedAtsEngines(resumeText, "");
  return sim.average_score;
}

/**
 * 6. Live Visual A4 Paper Resume Studio Renderer (Kickresume / Enhancv / Rezi benchmark)
 * Converte qualquer texto de currículo estruturado em uma folha A4 visual impecável e 100% ATS-safe.
 */
export function renderVisualA4ResumeHtml(resumeText, { template = "executive_modern", accent = "#4f46e5", density = "balanced" } = {}) {
  const raw = String(resumeText || "").trim();
  if (!raw) {
    return `<div class="a4-empty">Digite ou gere seu currículo à esquerda para ver a folha A4 ganhar vida em tempo real.</div>`;
  }

  const lines = raw.split(/\r?\n/);
  const sectionRe = /^(RESUMO(?:\s+PROFISSIONAL|\s+DIRECIONADO)?|OBJETIVO|PROFESSIONAL\s+SUMMARY|SUMMARY|EXPERI[ÊE]NCIA(?:\s+PROFISSIONAL)?|WORK\s+EXPERIENCE|EXPERIENCE|HABILIDADES(?:\s+T[ÉE]CNICAS)?|COMPET[ÊE]NCIAS(?:\s+PRIORIT[ÁA]RIAS)?|CORE\s+COMPETENCIES|TECHNICAL\s+SKILLS|SKILLS|FORMA[ÇC][ÃA]O(?:\s+ACAD[ÊE]MICA)?|EDUCATION|IDIOMAS|LANGUAGES|CERTIFICA[ÇC][ÕO]ES|CERTIFICATIONS|PROJETOS|PROJECTS|DESTAQUES.*)$/i;

  let name = "";
  const subHeader = [];
  const sections = [];
  let currentSec = null;

  for (const rawLine of lines) {
    const ln = rawLine.trim();
    if (!ln) continue;
    if (!name) {
      name = ln;
      continue;
    }
    const cleanHeading = ln.replace(/:$/, "").trim();
    if (sectionRe.test(cleanHeading) || (cleanHeading.length >= 4 && cleanHeading.length <= 44 && cleanHeading === cleanHeading.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(cleanHeading) && !/[@|•\-*]/.test(cleanHeading))) {
      currentSec = { title: cleanHeading, items: [] };
      sections.push(currentSec);
      continue;
    }
    if (!currentSec) {
      subHeader.push(ln);
    } else {
      currentSec.items.push(ln);
    }
  }

  const renderItems = (items) => {
    const html = [];
    let inList = false;
    for (const it of items) {
      if (/^[•\-*\u2022]\s+/.test(it)) {
        if (!inList) { html.push("<ul>"); inList = true; }
        html.push(`<li>${esc(it.replace(/^[•\-*\u2022]\s+/, ""))}</li>`);
      } else {
        if (inList) { html.push("</ul>"); inList = false; }
        const isRoleLine = /\b(?:19|20)\d{2}\b|\|/.test(it) && it.length < 120;
        html.push(isRoleLine ? `<div class="a4-role-line">${esc(it)}</div>` : `<p>${esc(it)}</p>`);
      }
    }
    if (inList) html.push("</ul>");
    return html.join("");
  };

  return `
    <div class="a4-sheet tpl-${esc(template)} density-${esc(density)}" style="--a4-accent:${esc(accent)};">
      <header class="a4-header">
        <h1 class="a4-name">${esc(name)}</h1>
        ${subHeader.map((l) => `<div class="a4-sub">${esc(l)}</div>`).join("")}
      </header>
      <div class="a4-body">
        ${sections
          .map(
            (s) => `
          <section class="a4-section">
            <h2 class="a4-sec-title">${esc(s.title)}</h2>
            <div class="a4-sec-content">${renderItems(s.items)}</div>
          </section>`
          )
          .join("")}
      </div>
    </div>`;
}

export function printVisualA4Resume(resumeText, options = {}) {
  const sheetHtml = renderVisualA4ResumeHtml(resumeText, options);
  const win = window.open("", "_blank", "width=900,height=1020");
  if (!win) return false;
  try { win.opener = null; } catch {}
  win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Currículo A4 ATS — VagaPulse AI</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { margin: 0; background: #fff; color: #111827; font-family: "Inter", "Segoe UI", Arial, sans-serif; }
    .a4-sheet { --a4-accent: ${esc(options.accent || "#4f46e5")}; color: #111827; line-height: 1.48; font-size: 11pt; }
    .a4-sheet.density-compact { font-size: 9.8pt; line-height: 1.38; }
    .a4-sheet.density-spacious { font-size: 11.6pt; line-height: 1.58; }
    .a4-sheet.tpl-classic_harvard { font-family: Georgia, "Times New Roman", serif; }
    .a4-sheet.tpl-swiss_mono { font-family: "Inter", "Segoe UI", Arial, sans-serif; }
    .a4-sheet.tpl-swiss_mono .a4-header { border-bottom: 1px solid #0f172a; padding-bottom: 12px; }
    .a4-sheet.tpl-swiss_mono .a4-sec-title { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 9pt; letter-spacing: 0.14em; color: #0f172a; border-bottom: 1px dashed #cbd5e1; }
    .a4-header { border-bottom: 2px solid var(--a4-accent); padding-bottom: 10px; margin-bottom: 14px; }
    .a4-sheet.tpl-classic_harvard .a4-header { text-align: center; border-bottom: 1.5px solid #111827; }
    .a4-sheet.tpl-silicon_tech .a4-header { border-left: 4px solid var(--a4-accent); border-bottom: 1px solid #cbd5e1; padding-left: 12px; }
    .a4-name { margin: 0 0 4px; font-size: 19pt; letter-spacing: -0.02em; color: #0f172a; }
    .a4-sub { font-size: 9.5pt; color: #475569; margin-top: 2px; }
    .a4-section { margin-bottom: 12px; }
    .a4-sec-title { font-size: 10.5pt; text-transform: uppercase; letter-spacing: 0.08em; color: var(--a4-accent); border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; margin: 0 0 6px; }
    .a4-sheet.tpl-classic_harvard .a4-sec-title { color: #0f172a; border-bottom-color: #334155; }
    .a4-role-line { font-weight: 700; color: #0f172a; margin-top: 6px; }
    p { margin: 4px 0; }
    ul { margin: 4px 0 6px 18px; padding: 0; }
    li { margin-bottom: 3px; }
  </style></head><body>${sheetHtml}<script>window.onload=function(){window.print();};</script></body></html>`);
  win.document.close();
  return true;
}
