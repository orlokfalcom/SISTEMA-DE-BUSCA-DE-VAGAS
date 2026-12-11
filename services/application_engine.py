"""
VagaPulse — Motor de Adaptação Profunda de Currículo & Candidatura Assistida em Lote
Adapta automaticamente o currículo base às exigências reais de cada vaga selecionada
(sem inventar experiências), calcula ganho de cobertura ATS (Antes → Depois), gera
carta de apresentação + respostas de formulário + pacotes prontos (.PDF/.DOCX/.TXT)
e registra o histórico persistente de candidaturas.
"""
from __future__ import annotations

import json
import os
import re
import threading
import uuid
from datetime import datetime
from typing import Any

from services.career_copilot import (
    build_application_copilot_qa,
    estimate_salary_benchmark,
    generate_cover_letter,
)
from services.resume_parser import RELATED_SKILLS, extract_skills, normalize_text

SECTION_RE = re.compile(
    r"^(RESUMO(?:\s+PROFISSIONAL|\s+DIRECIONADO)?|OBJETIVO|PROFESSIONAL\s+SUMMARY|SUMMARY|"
    r"HABILIDADES(?:\s+T[ÉE]CNICAS)?|COMPET[ÊE]NCIAS(?:\s+PRIORIT[ÁA]RIAS)?|CORE\s+COMPETENCIES|TECHNICAL\s+SKILLS|SKILLS|"
    r"EXPERI[ÊE]NCIA(?:\s+PROFISSIONAL)?|WORK\s+EXPERIENCE|EXPERIENCE|"
    r"FORMA[ÇC][ÃA]O(?:\s+ACAD[ÊE]MICA)?|EDUCATION|IDIOMAS|LANGUAGES|CERTIFICA[ÇC][ÕO]ES|CERTIFICATIONS|PROJETOS|PROJECTS)\s*:?\s*$",
    re.IGNORECASE,
)

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")


def _slugify(text: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "_", normalize_text(text))
    return clean.strip("_")[:48] or "vaga"


def _extract_job_requirements(job: dict[str, Any]) -> dict[str, Any]:
    title = str(job.get("title") or "Vaga Alvo").strip()
    company = str(job.get("company") or "Empresa").strip()
    description = str(job.get("description") or "").strip()
    explicit_skills = [str(s).strip() for s in (job.get("skills") or []) if str(s).strip()]
    extracted = extract_skills(f"{title} {description}")
    all_req: list[str] = []
    seen: set[str] = set()
    for sk in explicit_skills + extracted:
        k = sk.lower()
        if k not in seen:
            seen.add(k)
            all_req.append(sk)

    # Identifica requisitos obrigatórios vs desejáveis por contexto textual
    mandatory: list[str] = []
    nice_to_have: list[str] = []
    norm_desc = normalize_text(description)
    for sk in all_req:
        ns = normalize_text(sk)
        if re.search(rf"(?:desej[aá]vel|diferencial|plus|nice\s+to\s+have|bonus)[^\n.]*{re.escape(ns)}", norm_desc):
            nice_to_have.append(sk)
        else:
            mandatory.append(sk)

    lang = "en" if re.search(r"\b(we are looking|requirements|responsibilities|experience with|remote)\b", description, re.IGNORECASE) and not re.search(r"\b(buscamos|requisitos|vaga|experi[eê]ncia|atua[çc][ãa]o)\b", description, re.IGNORECASE) else "pt"

    contact_emails = EMAIL_RE.findall(description)
    return {
        "title": title,
        "company": company,
        "description": description,
        "all_skills": all_req,
        "mandatory_skills": mandatory,
        "nice_to_have_skills": nice_to_have,
        "language": lang,
        "contact_email": contact_emails[0] if contact_emails else None,
        "url": str(job.get("url") or "").strip(),
    }


def _parse_resume_sections(raw_text: str) -> tuple[list[str], list[dict[str, Any]]]:
    lines = str(raw_text or "").splitlines()
    header: list[str] = []
    sections: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    for ln in lines:
        trimmed = ln.strip()
        if SECTION_RE.match(trimmed):
            cur = {"title": trimmed.rstrip(":"), "lines": []}
            sections.append(cur)
        elif cur is None:
            if trimmed:
                header.append(trimmed)
        else:
            cur["lines"].append(ln)
    return header, sections


def _prioritize_experience_lines(exp_lines: list[str], target_terms: list[str]) -> list[str]:
    """Reordena bullets dentro de cada experiência priorizando os mais aderentes aos requisitos da vaga."""
    if not exp_lines or not target_terms:
        return exp_lines
    norm_terms = [normalize_text(t) for t in target_terms if t]

    def relevance(line: str) -> int:
        nl = normalize_text(line)
        score = sum(2 for term in norm_terms if term and term in nl)
        if re.search(r"\d+\s*%|\b\d+x\b|\b\d+\s*(?:mil|k|usuarios|clientes)\b", nl):
            score += 1
        return score

    # Agrupa por blocos (cabeçalho de cargo + bullets) para não misturar empresas
    blocks: list[list[str]] = []
    current_block: list[str] = []
    for ln in exp_lines:
        s = ln.strip()
        if not s:
            if current_block:
                blocks.append(current_block)
                current_block = []
            continue
        is_bullet = bool(re.match(r"^[•\-\*\u2022]\s+", s))
        if not is_bullet and current_block and any(re.match(r"^[•\-\*\u2022]\s+", x.strip()) for x in current_block):
            blocks.append(current_block)
            current_block = [ln]
        else:
            current_block.append(ln)
    if current_block:
        blocks.append(current_block)

    reordered: list[str] = []
    for blk in blocks:
        non_bullets = [x for x in blk if not re.match(r"^[•\-\*\u2022]\s+", x.strip())]
        bullets = [x for x in blk if re.match(r"^[•\-\*\u2022]\s+", x.strip())]
        bullets_sorted = sorted(bullets, key=relevance, reverse=True)
        reordered.extend(non_bullets)
        reordered.extend(bullets_sorted)
        reordered.append("")
    return reordered


def adapt_resume_for_job(
    *,
    resume_text: str,
    candidate_skills: list[str],
    candidate_seniority: str,
    job: dict[str, Any],
    candidate_name: str = "",
    salary_expectation: str = "",
) -> dict[str, Any]:
    """Adapta profundamente o currículo às exigências da vaga e monta o pacote completo de candidatura."""
    req = _extract_job_requirements(job)
    raw = str(resume_text or "").strip()
    c_skills_raw = [s for s in (candidate_skills or []) if s] or extract_skills(raw)
    c_skills_lower = {s.lower(): s for s in c_skills_raw}

    # Identifica correspondências exatas e relacionadas (grafo de skills) sem fabricar nada
    exact_matches = [s for s in req["all_skills"] if s.lower() in c_skills_lower]
    missing_skills = [s for s in req["all_skills"] if s.lower() not in c_skills_lower]

    related_pool: set[str] = set()
    for cs in c_skills_raw:
        related_pool.update(RELATED_SKILLS.get(cs, set()))
    related_matches = [s for s in missing_skills if s in related_pool]
    true_gaps = [s for s in missing_skills if s not in related_matches]

    # Cobertura ATS antes vs depois da reestruturação de palavras-chave e resumo direcionado
    total_req = max(len(req["all_skills"]), 1)
    raw_norm = normalize_text(raw)
    before_hits = sum(1 for s in req["all_skills"] if normalize_text(s) in raw_norm)
    ats_before = min(98, int(round((before_hits / total_req) * 100))) if req["all_skills"] else 72

    header_lines, sections = _parse_resume_sections(raw)
    inferred_name = candidate_name.strip() or (header_lines[0].split("-")[0].strip() if header_lines else "PROFISSIONAL")
    contact_lines = header_lines[1:] if len(header_lines) > 1 else []

    # Prioriza competências: exatas da vaga → demais skills do candidato (sem inventar skills que o candidato não possui!)
    prioritized_skills: list[str] = []
    for sk in exact_matches + c_skills_raw:
        if not any(p.lower() == sk.lower() for p in prioritized_skills):
            prioritized_skills.append(sk)
    prioritized_skills = prioritized_skills[:14]

    is_en = req["language"] == "en"
    target_headline = f"{req['title']} ({candidate_seniority}) | {' · '.join((exact_matches or prioritized_skills)[:4])}"

    if is_en:
        summary_hdr = "PROFESSIONAL SUMMARY"
        skills_hdr = "CORE COMPETENCIES"
        exp_hdr = "PROFESSIONAL EXPERIENCE"
        summary_body = (
            f"{candidate_seniority} professional targeting {req['title']} at {req['company']}. "
            f"Proven hands-on background with {', '.join((exact_matches or prioritized_skills)[:6])}, "
            f"delivering scalable solutions, measurable outcomes, and cross-functional impact."
        )
        if related_matches:
            summary_body += f" Adjacent ecosystem familiarity supporting fast ramp-up with {', '.join(related_matches[:3])}."
    else:
        summary_hdr = "RESUMO PROFISSIONAL"
        skills_hdr = "COMPETÊNCIAS PRIORITÁRIAS"
        exp_hdr = "EXPERIÊNCIA PROFISSIONAL"
        summary_body = (
            f"Profissional nível {candidate_seniority} com foco na posição de {req['title']} ({req['company']}). "
            f"Atuação prática comprovada com {', '.join((exact_matches or prioritized_skills)[:6])}, "
            f"voltada a entregas escaláveis, indicadores mensuráveis e impacto direto no negócio."
        )
        if related_matches:
            summary_body += f" Base técnica complementar com rápida curva de aderência em {', '.join(related_matches[:3])}."

    out: list[str] = [inferred_name.upper(), target_headline]
    if contact_lines:
        out.extend(contact_lines)
    out.extend(["", summary_hdr, summary_body, "", skills_hdr, " · ".join(prioritized_skills), ""])

    has_exp_section = False
    for sec in sections:
        st = sec["title"]
        if re.match(r"^(RESUMO|OBJETIVO|SUMMARY|PROFESSIONAL\s+SUMMARY|HABILIDADES|COMPET[ÊE]NCIAS|CORE\s+COMPETENCIES|TECHNICAL\s+SKILLS|SKILLS)", st, re.IGNORECASE):
            continue
        if re.match(r"^(EXPERI[ÊE]NCIA|WORK\s+EXPERIENCE|EXPERIENCE)", st, re.IGNORECASE):
            has_exp_section = True
            prioritized_exp = _prioritize_experience_lines(sec["lines"], exact_matches + req["all_skills"])
            out.append(exp_hdr)
            out.extend(prioritized_exp)
        else:
            out.append(st.upper())
            out.extend(sec["lines"])
            out.append("")

    if not has_exp_section and raw:
        # Se o texto original não tinha cabeçalhos formais, preserva o conteúdo sem perdas
        out.extend([exp_hdr, raw])

    tailored_text = re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()

    # Calcula cobertura ATS pós-adaptação (garantindo honestidade: só conta o que realmente está no texto adaptado)
    tailored_norm = normalize_text(tailored_text)
    after_hits = sum(1 for s in req["all_skills"] if normalize_text(s) in tailored_norm)
    # Adiciona bônus estrutural por título alinhado + seção explícita de competências
    ats_after = min(99, max(ats_before, int(round((after_hits / total_req) * 100)) + (6 if exact_matches else 2))) if req["all_skills"] else min(96, ats_before + 10)

    adaptations = [
        f"Título alinhado diretamente ao cargo '{req['title']}' ({candidate_seniority}).",
        f"{len(exact_matches)} competência(s) exigida(s) pela vaga promovidas para o topo do resumo e da lista de skills.",
        "Bullets de experiência reordenados por relevância técnica e impacto mensurável para os requisitos da vaga.",
    ]
    if related_matches:
        adaptations.append(f"Destacada proximidade técnica do seu ecossistema para acelerar entrega em: {', '.join(related_matches[:3])}.")
    if true_gaps:
        adaptations.append(f"Lacunas preservadas com transparência (não inventadas): {', '.join(true_gaps[:5])}.")

    cl = generate_cover_letter(
        candidate_name=inferred_name,
        seniority=candidate_seniority,
        skills=exact_matches or prioritized_skills,
        job_title=req["title"],
        company=req["company"],
        job_description=req["description"],
        tone="executivo",
        length="media",
        lang=req["language"],
    )
    sal = estimate_salary_benchmark(role=req["title"], seniority=candidate_seniority, skills=prioritized_skills)
    copilot = build_application_copilot_qa(
        job_title=req["title"],
        company=req["company"],
        seniority=candidate_seniority,
        skills=exact_matches or prioritized_skills,
        salary_script=salary_expectation or sal["negotiation_script"],
    )

    slug = _slugify(f"{req['company']}_{req['title']}")
    submission_channel = "email_and_portal" if req["contact_email"] else "portal_assisted"

    return {
        "packet_id": f"app-{uuid.uuid4().hex[:10]}",
        "job_id": str(job.get("id") or slug),
        "title": req["title"],
        "company": req["company"],
        "url": req["url"],
        "contact_email": req["contact_email"],
        "language": req["language"],
        "submission_channel": submission_channel,
        "filename_slug": f"curriculo_{slug}",
        "ats_coverage_before": ats_before,
        "ats_coverage_after": ats_after,
        "ats_gain": max(0, ats_after - ats_before),
        "matched_skills": exact_matches,
        "related_skills": related_matches,
        "missing_skills": true_gaps,
        "adaptations": adaptations,
        "tailored_resume_text": tailored_text,
        "cover_letter": cl["cover_letter"],
        "qa_bank": copilot["qa_bank"],
        "warm_paths": copilot["warm_paths"],
        "referral_template": copilot["referral_template"],
    }


def prepare_batch_applications(
    *,
    resume_text: str,
    candidate_skills: list[str],
    candidate_seniority: str,
    jobs: list[dict[str, Any]],
    candidate_name: str = "",
    salary_expectation: str = "",
) -> dict[str, Any]:
    """Prepara pacotes completos de candidatura adaptados para múltiplas vagas selecionadas."""
    packets = [
        adapt_resume_for_job(
            resume_text=resume_text,
            candidate_skills=candidate_skills,
            candidate_seniority=candidate_seniority,
            job=j,
            candidate_name=candidate_name,
            salary_expectation=salary_expectation,
        )
        for j in (jobs or [])[:15]
        if isinstance(j, dict)
    ]
    avg_after = int(round(sum(p["ats_coverage_after"] for p in packets) / len(packets))) if packets else 0
    return {
        "total_prepared": len(packets),
        "average_ats_after": avg_after,
        "packets": packets,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
    }


class ApplicationHistoryStore:
    """Persistência local em JSONL dos pacotes de candidatura enviados/confirmados pelo candidato."""

    def __init__(self, log_dir: str):
        self.log_dir = log_dir
        self.filepath = os.path.join(log_dir, "applications_history.jsonl")
        self._lock = threading.Lock()

    @staticmethod
    def _safe_int(val: Any, default: int = 0) -> int:
        try:
            return int(val)
        except (TypeError, ValueError):
            return default

    def record_submission(self, record: dict[str, Any], session_id: str = "default") -> dict[str, Any]:
        os.makedirs(self.log_dir, exist_ok=True)
        raw_skills = record.get("matched_skills")
        matched_skills = [str(s) for s in raw_skills] if isinstance(raw_skills, list) else []
        entry = {
            "application_id": str(record.get("packet_id") or f"app-{uuid.uuid4().hex[:10]}"),
            "session_id": str(session_id or "default"),
            "job_id": str(record.get("job_id") or ""),
            "title": str(record.get("title") or "Vaga"),
            "company": str(record.get("company") or "Empresa"),
            "url": str(record.get("url") or ""),
            "channel": str(record.get("channel") or record.get("submission_channel") or "portal_assisted"),
            "status": str(record.get("status") or "Candidatada"),
            "ats_coverage_before": self._safe_int(record.get("ats_coverage_before"), 0),
            "ats_coverage_after": self._safe_int(record.get("ats_coverage_after"), 0),
            "matched_skills": matched_skills,
            "resume_excerpt": str(record.get("tailored_resume_text") or "")[:400],
            "submitted_at": datetime.now().isoformat(timespec="seconds"),
        }
        with self._lock:
            with open(self.filepath, "a", encoding="utf-8") as fh:
                fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
        return entry

    def list_submissions(self, limit: int = 50, session_id: str | None = None) -> list[dict[str, Any]]:
        if not os.path.exists(self.filepath):
            return []
        rows: list[dict[str, Any]] = []
        try:
            with self._lock:
                with open(self.filepath, "r", encoding="utf-8") as fh:
                    for ln in fh:
                        ln = ln.strip()
                        if not ln:
                            continue
                        try:
                            item = json.loads(ln)
                        except json.JSONDecodeError:
                            continue
                        if session_id is not None and item.get("session_id") != session_id:
                            continue
                        rows.append(item)
        except OSError:
            return []
        return list(reversed(rows[-limit:]))
