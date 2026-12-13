"""
VagaPulse 3.0 — Intelligence Cores (Radar 360° Watchlist, ATS Intelligence 2.0,
Career Copilot STAR & Explainable Matching Evidence).
Regra rigorosa anti-alucinação: nunca inventa experiências, empresas, certificações ou métricas.
"""
from __future__ import annotations

import re
from typing import Any

from services.resume_parser import extract_skills, normalize_text

_METRIC_RE = re.compile(r"(\d+(?:[.,]\d+)?\s*%|r\$\s*\d|us\$\s*\d|\b\d+x\b|\b\d+\s*(?:mil|k|usuarios|usuários|clientes|projetos|meses|anos)\b)", re.IGNORECASE)
_VAGUE_VERB_RE = re.compile(r"\b(respons[áa]vel\s+por|ajudou\s+a|auxiliou\s+em|participou\s+de|trabalhou\s+com|worked\s+on|helped\s+with|responsible\s+for)\b", re.IGNORECASE)
_ACTION_VERB_RE = re.compile(r"\b(desenvolveu|implementou|otimizou|arquitetou|liderou|automatizou|reduziu|aumentou|entregou|construiu|designed|built|optimized|led|automated|reduced|improved)\b", re.IGNORECASE)
_SECTION_PATTERNS = {
    "Resumo": re.compile(r"\b(resumo|objetivo|perfil|summary|about)\b", re.IGNORECASE),
    "Experiência": re.compile(r"\b(experi[êe]ncia|atua[çc][ãa]o|experience|employment)\b", re.IGNORECASE),
    "Competências": re.compile(r"\b(compet[êe]ncias|habilidades|skills|tecnologias)\b", re.IGNORECASE),
    "Formação": re.compile(r"\b(forma[çc][ãa]o|educa[çc][ãa]o|gradua[çc][ãa]o|education)\b", re.IGNORECASE),
}


def _safe_int(val: Any, default: int = 0) -> int:
    try:
        return int(val)
    except (TypeError, ValueError):
        return default


def evaluate_watchlist_rules(jobs: list[dict[str, Any]], rules: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Avalia regras de monitoramento 360° contra vagas reais coletadas."""
    alerts: list[dict[str, Any]] = []
    for rule in rules or []:
        if not isinstance(rule, dict):
            continue
        kw = normalize_text(str(rule.get("keyword") or ""))
        if not kw:
            continue
        mod = normalize_text(str(rule.get("modality") or ""))
        min_score = _safe_int(rule.get("min_score"), 0)
        only_salary = bool(rule.get("only_salary"))

        matched_jobs = []
        for j in jobs or []:
            if not isinstance(j, dict):
                continue
            hay = normalize_text(
                f"{j.get('title', '')} {j.get('company', '')} {' '.join(j.get('skills') or [])} {j.get('description', '')}"
            )
            if kw not in hay:
                continue
            if mod and mod not in normalize_text(str(j.get("modality") or "")):
                continue
            if min_score > 0 and _safe_int(j.get("match_score"), 0) < min_score:
                continue
            if only_salary:
                sal = str(j.get("salary") or "").strip().lower()
                if not sal or sal in ("a combinar", "não informado", "nao informado"):
                    continue
            matched_jobs.append(
                {
                    "id": j.get("id"),
                    "title": j.get("title"),
                    "company": j.get("company"),
                    "match_score": j.get("match_score"),
                    "url": j.get("url"),
                }
            )
        if matched_jobs:
            alerts.append(
                {
                    "rule_id": rule.get("id") or kw,
                    "keyword": rule.get("keyword"),
                    "matches_count": len(matched_jobs),
                    "top_matches": matched_jobs[:4],
                }
            )
    return alerts


def diagnose_ats_v2(resume_text: str, job_description: str = "") -> dict[str, Any]:
    """ATS Intelligence 2.0: diagnóstico estrutural, semântico e de evidências verificáveis."""
    text = str(resume_text or "").strip()
    if len(text) < 20:
        return {
            "overall_score": 0,
            "structural_score": 0,
            "semantic_score": 0,
            "evidence_score": 0,
            "sections_found": [],
            "sections_missing": list(_SECTION_PATTERNS.keys()),
            "matched_keywords": [],
            "missing_keywords": [],
            "metrics_found": 0,
            "vague_phrases_found": 0,
            "recommendations": ["Envie ou cole um currículo com ao menos 20 caracteres para diagnóstico completo."],
            "limitations": "Texto insuficiente para análise estrutural e semântica.",
        }

    words = text.split()
    word_count = len(words)
    sections_found = [name for name, pat in _SECTION_PATTERNS.items() if pat.search(text)]
    sections_missing = [name for name in _SECTION_PATTERNS if name not in sections_found]

    has_email = bool(re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text))
    has_dates = bool(re.search(r"\b(?:19|20)\d{2}\b", text))
    has_links = bool(re.search(r"(linkedin\.com|github\.com)", text, re.IGNORECASE))
    ideal_length = 160 <= word_count <= 950

    structural_score = (
        round((len(sections_found) / len(_SECTION_PATTERNS)) * 45)
        + (20 if has_email else 0)
        + (15 if has_dates else 0)
        + (10 if has_links else 0)
        + (10 if ideal_length else 4)
    )
    structural_score = min(100, structural_score)

    metrics_found = len(_METRIC_RE.findall(text))
    action_verbs = len(_ACTION_VERB_RE.findall(text))
    vague_phrases = len(_VAGUE_VERB_RE.findall(text))
    evidence_score = min(100, 30 + min(45, metrics_found * 12) + min(25, action_verbs * 5) - min(20, vague_phrases * 6))
    evidence_score = max(10, evidence_score)

    cv_skills = extract_skills(text)
    if job_description and len(job_description.strip()) >= 20:
        job_skills = extract_skills(job_description)
        cv_set = {s.lower() for s in cv_skills}
        matched_kw = [s for s in job_skills if s.lower() in cv_set]
        missing_kw = [s for s in job_skills if s.lower() not in cv_set]
        semantic_score = round((len(matched_kw) / max(1, len(job_skills))) * 100) if job_skills else 65
        limitations = "Cobertura semântica calculada sobre as competências extraídas da descrição da vaga informada."
    else:
        matched_kw = cv_skills[:15]
        missing_kw = []
        semantic_score = min(100, 35 + len(cv_skills) * 6)
        limitations = "Nenhuma vaga-alvo informada; o índice semântico reflete apenas densidade técnica geral do currículo."

    overall_score = round(structural_score * 0.40 + semantic_score * 0.35 + evidence_score * 0.25)

    recs: list[str] = []
    if sections_missing:
        recs.append(f"Inclua seções padrão ausentes: {', '.join(sections_missing)}.")
    if metrics_found < 3:
        recs.append("Adicione resultados reais mensuráveis (ex: 'reduziu latência em [X%]' — preencha apenas valores reais).")
    if vague_phrases > 0:
        recs.append(f"Substitua {vague_phrases} expressão(ões) genérica(s) ('responsável por', 'ajudou a') por verbos de ação concretos.")
    if missing_kw:
        recs.append(f"Se você realmente domina estas competências da vaga, explicite-as no texto: {', '.join(missing_kw[:6])}.")
    if not recs:
        recs.append("Estrutura, clareza de evidências e densidade técnica estão bem alinhadas aos leitores ATS.")

    return {
        "overall_score": overall_score,
        "structural_score": structural_score,
        "semantic_score": semantic_score,
        "evidence_score": evidence_score,
        "word_count": word_count,
        "sections_found": sections_found,
        "sections_missing": sections_missing,
        "matched_keywords": matched_kw,
        "missing_keywords": missing_kw,
        "metrics_found": metrics_found,
        "vague_phrases_found": vague_phrases,
        "recommendations": recs,
        "limitations": limitations,
    }


def build_star_interview_coach(
    master_profile: dict[str, Any],
    *,
    job_title: str = "",
    company: str = "",
    job_description: str = "",
) -> dict[str, Any]:
    """
    Career Copilot STAR Coach — estritamente ancorado no Perfil Mestre.
    Nunca inventa empresas, certificações ou números; métricas ausentes permanecem editáveis ([X%]).
    """
    skills = list(master_profile.get("skills") or [])
    seniority = str(master_profile.get("seniority") or "Pleno")
    experiences = list(master_profile.get("experiences") or [])
    target_role = str(job_title or (master_profile.get("target_roles") or ["Cargo alvo"])[0]).strip()
    target_company = str(company or "empresa alvo").strip()

    job_skills = extract_skills(job_description) if job_description else []
    skill_set_lower = {s.lower() for s in skills}
    aligned = [s for s in job_skills if s.lower() in skill_set_lower] or skills[:4]
    gaps = [s for s in job_skills if s.lower() not in skill_set_lower][:4]

    anchor_skills = aligned[:3] if aligned else ["sua principal competência técnica"]
    exp_context = experiences[0] if experiences else "[descreva aqui um projeto real da sua experiência]"

    stories = []
    for sk in anchor_skills:
        stories.append(
            {
                "competency": sk,
                "prompt": f"Conte um desafio técnico ou de negócio em que você aplicou {sk} visando {target_role}.",
                "star_template": {
                    "S_situacao": f"Em {exp_context}, havia um gargalo relacionado a {sk} que impactava [informe área/usuários reais].",
                    "T_tarefa": f"Como profissional {seniority}, meu papel era [informe responsabilidade real] mantendo qualidade e prazo.",
                    "A_acao": f"Apliquei {sk} para [descreva a solução real implementada por você].",
                    "R_resultado": "Resultado medido: [informe métrica real, ex: redução de X% em tempo/erros ou economia de R$ Y].",
                },
                "provenance": "master_profile_skill" if sk in skills else "editable_placeholder",
            }
        )

    limitations: list[str] = []
    if not skills:
        limitations.append("Nenhuma competência cadastrada no Perfil Mestre — adicione suas skills reais para personalizar o roteiro.")
    if not experiences:
        limitations.append("Experiências estruturadas não preenchidas no Perfil Mestre — os campos de Situação/Ação/Resultado estão em modo editável.")
    if not job_description:
        limitations.append("Descrição da vaga não informada — perguntas geradas sobre o perfil geral sem comparação de lacunas específicas.")

    return {
        "target_role": target_role,
        "target_company": target_company,
        "aligned_skills": aligned[:8],
        "transparent_gaps": gaps,
        "star_stories": stories,
        "gap_defense_strategy": (
            f"Para lacunas detectadas ({', '.join(gaps)}), seja transparente: destaque sua base comprovada em {', '.join(aligned[:3] or ['projetos anteriores'])} e seu plano concreto de ramp-up."
            if gaps
            else "Você cobre as competências identificadas; foque em detalhar decisões técnicas e trade-offs reais."
        ),
        "limitations": limitations,
        "zero_hallucination_notice": "Todos os campos entre colchetes [...] devem ser preenchidos exclusivamente com dados reais da sua trajetória.",
    }
