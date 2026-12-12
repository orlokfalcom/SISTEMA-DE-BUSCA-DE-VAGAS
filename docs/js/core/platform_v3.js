/**
 * VagaPulse 3.0 — Intelligence Cores (Browser-Native Parity for GitHub Pages)
 * Radar 360° Watchlist, ATS Intelligence 2.0, Career Copilot STAR e Evidências Explicáveis.
 * Zero invenção de dados: métricas não informadas permanecem como campos editáveis ([...]).
 */

import { extractCanonicalJob } from "../nlp.js";

const METRIC_RE = /(\d+(?:[.,]\d+)?\s*%|r\$\s*\d|us\$\s*\d|\b\d+x\b|\b\d+\s*(?:mil|k|usuarios|usuários|clientes|projetos|meses|anos)\b)/gi;
const VAGUE_RE = /\b(respons[áa]vel\s+por|ajudou\s+a|auxiliou\s+em|participou\s+de|trabalhou\s+com|worked\s+on|helped\s+with|responsible\s+for)\b/gi;
const ACTION_RE = /\b(desenvolveu|implementou|otimizou|arquitetou|liderou|automatizou|reduziu|aumentou|entregou|construiu|designed|built|optimized|led|automated|reduced|improved)\b/gi;

const SECTION_CHECKS = [
  ["Resumo", /\b(resumo|objetivo|perfil|summary|about)\b/i],
  ["Experiência", /\b(experi[êe]ncia|atua[çc][ãa]o|experience|employment)\b/i],
  ["Competências", /\b(compet[êe]ncias|habilidades|skills|tecnologias)\b/i],
  ["Formação", /\b(forma[çc][ãa]o|educa[çc][ãa]o|gradua[çc][ãa]o|education)\b/i],
];

function normText(v) {
  return String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function evaluateWatchlistRules(jobs = [], rules = []) {
  const alerts = [];
  for (const rule of rules || []) {
    const kw = normText(rule?.keyword);
    if (!kw) continue;
    const mod = normText(rule?.modality);
    const minScore = Number(rule?.min_score || 0);
    const onlySalary = Boolean(rule?.only_salary);

    const matched = [];
    for (const j of jobs || []) {
      const hay = normText(`${j.title || ""} ${j.company || ""} ${(j.skills || []).join(" ")} ${j.description || ""}`);
      if (!hay.includes(kw)) continue;
      if (mod && !normText(j.modality || "").includes(mod)) continue;
      if (minScore > 0 && Number(j.match_score || 0) < minScore) continue;
      if (onlySalary) {
        const sal = String(j.salary || "").trim().toLowerCase();
        if (!sal || sal === "a combinar" || sal === "não informado" || sal === "nao informado") continue;
      }
      matched.push({ id: j.id, title: j.title, company: j.company, match_score: j.match_score, url: j.url });
    }
    if (matched.length) {
      alerts.push({
        rule_id: rule.id || kw,
        keyword: rule.keyword,
        matches_count: matched.length,
        top_matches: matched.slice(0, 4),
      });
    }
  }
  return alerts;
}

export function diagnoseAtsV2(resumeText = "", jobDescription = "") {
  const text = String(resumeText || "").trim();
  if (text.length < 20) {
    return {
      overall_score: 0,
      structural_score: 0,
      semantic_score: 0,
      evidence_score: 0,
      word_count: 0,
      sections_found: [],
      sections_missing: SECTION_CHECKS.map(([n]) => n),
      matched_keywords: [],
      missing_keywords: [],
      metrics_found: 0,
      vague_phrases_found: 0,
      recommendations: ["Envie ou cole um currículo com ao menos 20 caracteres para diagnóstico completo."],
      limitations: "Texto insuficiente para análise estrutural e semântica.",
    };
  }

  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const sectionsFound = SECTION_CHECKS.filter(([, re]) => re.test(text)).map(([n]) => n);
  const sectionsMissing = SECTION_CHECKS.filter(([n]) => !sectionsFound.includes(n)).map(([n]) => n);
  const hasEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text);
  const hasDates = /\b(?:19|20)\d{2}\b/.test(text);
  const hasLinks = /(linkedin\.com|github\.com)/i.test(text);
  const idealLength = wordCount >= 160 && wordCount <= 950;

  const structuralScore = Math.min(
    100,
    Math.round((sectionsFound.length / SECTION_CHECKS.length) * 45) +
      (hasEmail ? 20 : 0) +
      (hasDates ? 15 : 0) +
      (hasLinks ? 10 : 0) +
      (idealLength ? 10 : 4)
  );

  const metricsFound = (text.match(METRIC_RE) || []).length;
  const actionVerbs = (text.match(ACTION_RE) || []).length;
  const vaguePhrases = (text.match(VAGUE_RE) || []).length;
  const evidenceScore = Math.max(
    10,
    Math.min(100, 30 + Math.min(45, metricsFound * 12) + Math.min(25, actionVerbs * 5) - Math.min(20, vaguePhrases * 6))
  );

  const cvParsed = extractCanonicalJob({ title: "", description: text });
  const cvSkills = cvParsed.skills || [];
  let matchedKw = cvSkills.slice(0, 15);
  let missingKw = [];
  let semanticScore = Math.min(100, 35 + cvSkills.length * 6);
  let limitations = "Nenhuma vaga-alvo informada; o índice semântico reflete apenas densidade técnica geral do currículo.";

  if (jobDescription && String(jobDescription).trim().length >= 20) {
    const jobSkills = extractCanonicalJob({ title: "", description: jobDescription }).skills || [];
    const cvSet = new Set(cvSkills.map((s) => s.toLowerCase()));
    matchedKw = jobSkills.filter((s) => cvSet.has(s.toLowerCase()));
    missingKw = jobSkills.filter((s) => !cvSet.has(s.toLowerCase()));
    semanticScore = jobSkills.length ? Math.round((matchedKw.length / jobSkills.length) * 100) : 65;
    limitations = "Cobertura semântica calculada sobre as competências extraídas da descrição da vaga informada.";
  }

  const overallScore = Math.round(structuralScore * 0.4 + semanticScore * 0.35 + evidenceScore * 0.25);
  const recs = [];
  if (sectionsMissing.length) recs.push(`Inclua seções padrão ausentes: ${sectionsMissing.join(", ")}.`);
  if (metricsFound < 3) recs.push("Adicione resultados reais mensuráveis (ex: 'reduziu latência em [X%]' — preencha apenas valores reais).");
  if (vaguePhrases > 0) recs.push(`Substitua ${vaguePhrases} expressão(ões) genérica(s) por verbos de ação concretos.`);
  if (missingKw.length) recs.push(`Se você realmente domina estas competências da vaga, explicite-as no texto: ${missingKw.slice(0, 6).join(", ")}.`);
  if (!recs.length) recs.push("Estrutura, clareza de evidências e densidade técnica estão bem alinhadas aos leitores ATS.");

  return {
    overall_score: overallScore,
    structural_score: structuralScore,
    semantic_score: semanticScore,
    evidence_score: evidenceScore,
    word_count: wordCount,
    sections_found: sectionsFound,
    sections_missing: sectionsMissing,
    matched_keywords: matchedKw,
    missing_keywords: missingKw,
    metrics_found: metricsFound,
    vague_phrases_found: vaguePhrases,
    recommendations: recs,
    limitations,
  };
}

export function buildStarInterviewCoach(masterProfile = {}, { jobTitle = "", company = "", jobDescription = "" } = {}) {
  const skills = Array.isArray(masterProfile?.skills) ? masterProfile.skills : [];
  const seniority = String(masterProfile?.seniority || "Pleno");
  const experiences = Array.isArray(masterProfile?.experiences) ? masterProfile.experiences : [];
  const targetRole = String(jobTitle || masterProfile?.target_roles?.[0] || "Cargo alvo").trim();
  const targetCompany = String(company || "empresa alvo").trim();

  const jobSkills = jobDescription ? extractCanonicalJob({ title: jobTitle, description: jobDescription }).skills || [] : [];
  const skLower = new Set(skills.map((s) => s.toLowerCase()));
  const aligned = jobSkills.length ? jobSkills.filter((s) => skLower.has(s.toLowerCase())) : skills.slice(0, 4);
  const gaps = jobSkills.filter((s) => !skLower.has(s.toLowerCase())).slice(0, 4);

  const anchors = (aligned.length ? aligned : skills).slice(0, 3);
  const storySkills = anchors.length ? anchors : ["sua principal competência técnica"];
  const expCtx = experiences[0] || "[descreva aqui um projeto real da sua experiência]";

  const starStories = storySkills.map((sk) => ({
    competency: sk,
    prompt: `Conte um desafio técnico ou de negócio em que você aplicou ${sk} visando ${targetRole}.`,
    star_template: {
      S_situacao: `Em ${expCtx}, havia um gargalo relacionado a ${sk} que impactava [informe área/usuários reais].`,
      T_tarefa: `Como profissional ${seniority}, meu papel era [informe responsabilidade real] mantendo qualidade e prazo.`,
      A_acao: `Apliquei ${sk} para [descreva a solução real implementada por você].`,
      R_resultado: "Resultado medido: [informe métrica real, ex: redução de X% em tempo/erros ou economia de R$ Y].",
    },
    provenance: skills.includes(sk) ? "master_profile_skill" : "editable_placeholder",
  }));

  const limitations = [];
  if (!skills.length) limitations.push("Nenhuma competência cadastrada no Perfil Mestre — adicione suas skills reais para personalizar o roteiro.");
  if (!experiences.length) limitations.push("Experiências estruturadas não preenchidas no Perfil Mestre — campos de Situação/Ação/Resultado estão em modo editável.");
  if (!jobDescription) limitations.push("Descrição da vaga não informada — perguntas geradas sobre o perfil geral sem comparação de lacunas.");

  return {
    target_role: targetRole,
    target_company: targetCompany,
    aligned_skills: aligned.slice(0, 8),
    transparent_gaps: gaps,
    star_stories: starStories,
    gap_defense_strategy: gaps.length
      ? `Para lacunas detectadas (${gaps.join(", ")}), seja transparente: destaque sua base comprovada em ${(aligned.slice(0, 3).join(", ") || "projetos anteriores")} e seu plano concreto de ramp-up.`
      : "Você cobre as competências identificadas; foque em detalhar decisões técnicas e trade-offs reais.",
    limitations,
    zero_hallucination_notice: "Todos os campos entre colchetes [...] devem ser preenchidos exclusivamente com dados reais da sua trajetória.",
  };
}

export function buildMatchExplanation(job = {}, masterProfile = {}) {
  const matched = job.matched_skills || [];
  const missing = job.missing_skills || [];
  const prov = masterProfile?.skills_provenance || {};
  const evidence = matched.slice(0, 6).map((sk) => ({
    skill: sk,
    source: prov[sk] === "resume" ? "Extraída do currículo" : "Declarada pelo usuário",
  }));
  const limitations = [];
  if (!job.salary || /^a combinar$/i.test(String(job.salary).trim())) {
    limitations.push("Faixa salarial não divulgada na fonte original.");
  }
  if (!matched.length && !missing.length) {
    limitations.push("A vaga não listou competências técnicas explícitas; o score usa similaridade textual e senioridade.");
  }
  if (job.score_breakdown && (job.score_breakdown.embedding === null || job.score_breakdown.embedding === undefined)) {
    limitations.push("Similaridade calculada via BM25 léxico (embeddings semânticos ainda não aplicados a esta vaga).");
  }
  return { evidence, missing_skills: missing.slice(0, 6), limitations };
}
