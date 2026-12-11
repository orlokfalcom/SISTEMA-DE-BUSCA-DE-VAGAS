"""
VagaPulse AI 4.0 — Global Career Copilot Engine (Backend Python)
Benchmarked against Teal, Rezi, Kickresume, Enhancv, Jobscan, Hiring.cafe, Simplify & Huntr:
- Google XYZ / STAR Bullet Quantizer (zero hallucination, smart metric placeholders)
- Named Corporate ATS Simulator (Workday, Greenhouse, Gupy, Lever, Taleo)
- Cohesive Multi-Tone / Multi-Language Cover Letter Generator
- Market Salary Benchmark (P25 / Mediana / P75) & Negotiation Script
- Application Copilot Q&A Generator & Warm Referral Path Builder
"""
from __future__ import annotations

import re
from typing import Any
from urllib.parse import quote_plus

from services.resume_parser import extract_skills, normalize_text

WEAK_STARTERS_PT = [
    (r"^(?:respons[áa]vel\s+por|atuava\s+(?:com|na|no|em)|ajudava\s+(?:a|na|no|com)|trabalhava\s+(?:com|em)|participava\s+(?:de|da|do)|auxiliava\s+(?:na|no|em)|realizava|fazia)\s+", "Desenvolveu e otimizou "),
    (r"^(?:manuten[çc][ãa]o\s+de|suporte\s+(?:a|ao|de)|apoio\s+(?:a|ao|em))\s+", "Assegurou estabilidade e evolução de "),
    (r"^(?:cria[çc][ãa]o\s+de|desenvolvimento\s+de)\s+", "Projetou e entregou "),
]

WEAK_STARTERS_EN = [
    (r"^(?:responsible\s+for|helped\s+(?:with|to)|worked\s+(?:on|with)|assisted\s+(?:with|in)|duties\s+included|tasked\s+with)\s+", "Engineered and delivered "),
    (r"^(?:maintained|supported|handled)\s+", "Scaled and streamlined "),
]

HAS_METRIC_RE = re.compile(r"(\d+\s*%|r\$\s*\d|\$\s*\d|\b\d+x\b|\b\d+\s*(?:mil|k|m|usu[áa]rios|users|clientes|clients|ms|s|dias|horas|projetos|equipes)\b)", re.IGNORECASE)


def quantize_bullet_xyz(bullet: str, target_role: str = "", lang: str = "pt") -> dict[str, Any]:
    """Reescreve um tópico fraco aplicando a fórmula Google XYZ (Alcançou X, medido por Y, fazendo Z) sem inventar dados."""
    raw = re.sub(r"^[•\-\*\u2022]+\s*", "", str(bullet or "").strip())
    if not raw:
        return {"original": "", "xyz_version": "", "star_version": "", "issues": ["Texto vazio."], "impact_score": 0}

    is_en = str(lang).lower().startswith("en")
    issues: list[str] = []
    rewritten = raw

    starters = WEAK_STARTERS_EN if is_en else WEAK_STARTERS_PT
    replaced_starter = False
    for pat, repl in starters:
        if re.search(pat, rewritten, flags=re.IGNORECASE):
            rewritten = re.sub(pat, repl, rewritten, count=1, flags=re.IGNORECASE)
            replaced_starter = True
            issues.append("Verbo passivo/genérico substituído por verbo de ação de alto impacto.")
            break

    if not replaced_starter and not re.match(r"^(?:desenvolv|lider|otimiz|reduz|aument|implement|arquitet|automatiz|entreg|criou|projet|built|led|engineered|delivered|optimized|reduced|scaled|automated)", normalize_text(rewritten)):
        rewritten = ("Spearheaded " if is_en else "Implementou ") + rewritten[0].lower() + rewritten[1:]
        issues.append("Adicionado verbo de ação forte no início do tópico.")

    has_metric = bool(HAS_METRIC_RE.search(raw))
    detected_skills = extract_skills(raw)
    skill_clause = f" ({', '.join(detected_skills[:3])})" if detected_skills else ""

    if not has_metric:
        issues.append("Ausência de métrica quantitativa — inserido marcador seguro [X%] para você preencher com seu dado real.")
        if is_en:
            xyz = f"{rewritten.rstrip('.')}, improving efficiency by [X%] and impacting [N] users/processes{skill_clause}."
        else:
            xyz = f"{rewritten.rstrip('.')}, elevando a eficiência em [X%] e reduzindo tempo operacional em [Y horas/semana]{skill_clause}."
    else:
        xyz = f"{rewritten.rstrip('.')}{'' if not skill_clause or detected_skills[0].lower() in rewritten.lower() else skill_clause}."

    if is_en:
        star = f"Situation/Action: {rewritten.rstrip('.')} → Measurable Result: {'quantified in bullet' if has_metric else 'delivered [X%] gain aligned with ' + (target_role or 'business KPIs')}."
    else:
        star = f"Ação & Contexto: {rewritten.rstrip('.')} → Resultado Mensurável: {'já quantificado' if has_metric else 'gerou ganho de [X%] alinhado a ' + (target_role or 'metas de negócio')}."

    score = 55 + (25 if has_metric else 0) + (10 if not replaced_starter else 0) + (10 if detected_skills else 0)
    return {
        "original": raw,
        "xyz_version": f"• {xyz}",
        "star_version": star,
        "has_metric": has_metric,
        "detected_skills": detected_skills,
        "issues": issues or ["Tópico já apresenta boa estrutura de ação e resultado."],
        "impact_score": min(100, score),
    }


def analyze_resume_bullets(resume_text: str, lang: str = "pt") -> list[dict[str, Any]]:
    """Extrai os bullets de experiência de um currículo e retorna sugestões XYZ priorizando os mais fracos."""
    lines = [ln.strip() for ln in str(resume_text or "").splitlines() if ln.strip()]
    bullets = [ln for ln in lines if re.match(r"^[•\-\*\u2022]\s+\S{15,}", ln)]
    if not bullets:
        bullets = [ln for ln in lines if 35 <= len(ln) <= 220 and not ln.isupper()][:5]
    results = [quantize_bullet_xyz(b, lang=lang) for b in bullets[:8]]
    results.sort(key=lambda x: x["impact_score"])
    return results


def simulate_named_ats_engines(resume_text: str, job_description: str = "") -> dict[str, Any]:
    """Simula a leitura e pontuação nos 5 principais motores ATS corporativos do mundo (Jobscan-style)."""
    text = str(resume_text or "").strip()
    norm = normalize_text(text)
    skills = extract_skills(text)
    job_skills = extract_skills(job_description) if job_description else []
    matched_job = [s for s in job_skills if s in skills]
    kw_ratio = (len(matched_job) / len(job_skills)) if job_skills else min(1.0, len(skills) / 8.0)

    has_email = bool(re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text))
    has_linkedin = "linkedin.com" in norm
    has_github = "github.com" in norm
    has_dates = bool(re.search(r"\b(?:19|20)\d{2}\b", text))
    has_metrics = bool(HAS_METRIC_RE.search(text))
    has_sections = sum(1 for k in ("resumo", "summary", "experiencia", "experience", "formacao", "education", "habilidades", "skills") if k in norm)
    has_placeholders = bool(re.search(r"\[(?:inserir|confirmar|preencher|seu\s+)\b", norm))
    has_tables_pipe = text.count("|") > 18
    word_count = len(text.split())

    def clamp(v: float) -> int:
        return max(15, min(100, int(round(v))))

    engines = [
        {
            "engine": "Workday",
            "market": "Enterprise Global (Fortune 500)",
            "score": clamp(40 + (22 if has_sections >= 3 else 8) + (18 if has_dates else 0) + (12 if has_email else 0) + (8 if not has_tables_pipe else -12) + kw_ratio * 10 - (12 if has_placeholders else 0)),
            "verdict": "",
            "checks": [
                "Datas cronológicas detectadas" if has_dates else "Adicione anos/meses (ex: 2022 - 2026) em cada experiência",
                "Layout linear sem tabelas complexas" if not has_tables_pipe else "Excesso de separadores '|' pode quebrar o parser do Workday",
            ],
        },
        {
            "engine": "Greenhouse",
            "market": "Tech & Startups Globais",
            "score": clamp(30 + kw_ratio * 38 + (18 if has_metrics else 4) + (14 if (has_linkedin or has_github) else 4)),
            "verdict": "",
            "checks": [
                f"{len(skills)} competências técnicas extraídas" if skills else "Adicione seção explícita de Habilidades Técnicas",
                "Métricas de impacto detectadas" if has_metrics else "Inclua resultados mensuráveis (%, volume, latência) nos bullets",
            ],
        },
        {
            "engine": "Gupy",
            "market": "Líder no Brasil & LATAM",
            "score": clamp(34 + kw_ratio * 36 + (14 if has_email and has_dates else 5) + (16 if has_sections >= 3 else 6) - (10 if has_placeholders else 0)),
            "verdict": "",
            "checks": [
                "Estrutura padrão compatível com triagem Gupy" if has_sections >= 3 else "Use títulos exatos: RESUMO, EXPERIÊNCIA, FORMAÇÃO, HABILIDADES",
                "Zero placeholders pendentes" if not has_placeholders else "Remova textos entre colchetes [Inserir...] antes de subir na Gupy",
            ],
        },
        {
            "engine": "Lever",
            "market": "Scale-ups & Produto",
            "score": clamp(38 + kw_ratio * 30 + (16 if (has_linkedin or has_github) else 0) + (16 if 180 <= word_count <= 1100 else 6)),
            "verdict": "",
            "checks": [
                "Links profissionais (LinkedIn/GitHub) presentes" if (has_linkedin or has_github) else "Inclua URL do LinkedIn e/ou GitHub no cabeçalho",
                f"Extensão adequada ({word_count} palavras)" if 180 <= word_count <= 1100 else f"Ajuste extensão ({word_count} palavras; ideal: 250–900)",
            ],
        },
        {
            "engine": "Taleo",
            "market": "Corporações Tradicionais & Bancos",
            "score": clamp(36 + kw_ratio * 32 + (16 if has_sections >= 3 else 4) + (16 if not has_placeholders and not has_tables_pipe else 2)),
            "verdict": "",
            "checks": [
                "Texto plano 100% legível por parsers legados" if not has_tables_pipe else "Simplifique colunas e divisores para leitura segura no Taleo",
                f"Cobertura de palavras-chave: {int(kw_ratio * 100)}%",
            ],
        },
    ]

    for e in engines:
        s = e["score"]
        e["status"] = "Aprovado" if s >= 80 else ("Atenção" if s >= 62 else "Risco de Rejeição")

    avg = int(round(sum(e["score"] for e in engines) / len(engines)))
    return {
        "average_score": avg,
        "matched_job_skills": matched_job,
        "missing_job_skills": [s for s in job_skills if s not in skills],
        "engines": engines,
    }


def generate_cover_letter(
    *,
    candidate_name: str = "Profissional",
    seniority: str = "Pleno",
    skills: list[str] | None = None,
    job_title: str = "Vaga Alvo",
    company: str = "Empresa",
    job_description: str = "",
    tone: str = "executivo",
    length: str = "media",
    lang: str = "pt",
) -> dict[str, Any]:
    """Gera Carta de Apresentação coesa e personalizável por tom, extensão e idioma (Kickresume/Teal-style)."""
    c_skills = [s for s in (skills or []) if s]
    job_skills = extract_skills(job_description) if job_description else []
    overlap = [s for s in job_skills if any(cs.lower() == s.lower() for cs in c_skills)]
    highlight = overlap[:5] or c_skills[:5] or ["resolução de problemas", "entrega orientada a resultados"]
    hl_str = ", ".join(highlight)
    name = candidate_name.strip() or "Candidato(a)"
    tone_key = str(tone or "executivo").lower()
    lang_key = str(lang or "pt").lower()
    len_key = str(length or "media").lower()

    if lang_key.startswith("en"):
        openings = {
            "executivo": f"Dear {company} Hiring Team,\n\nI am writing to express strong interest in the {job_title} position at {company}. As a {seniority} professional with proven expertise in {hl_str}, I focus on delivering measurable business outcomes and scalable execution.",
            "tecnico": f"Hello {company} Engineering & Talent Team,\n\nI am applying for the {job_title} role. My hands-on technical stack directly aligns with your requirements — notably {hl_str} — with a track record of building reliable, production-grade systems.",
            "entusiasmado": f"Hi {company} Team!\n\nI have been following {company}'s work closely and was thrilled to see the {job_title} opening! Bringing {seniority} experience across {hl_str}, I would love to help accelerate your upcoming roadmap.",
            "formal": f"Dear Hiring Manager at {company},\n\nPlease accept this letter as my formal application for the {job_title} role. My background as a {seniority} specialist in {hl_str} equips me to contribute immediately to your organization.",
        }
        mid = f"\n\nAcross my recent initiatives, I have applied {hl_str} to solve high-impact bottlenecks, improve delivery velocity, and collaborate seamlessly across product and engineering teams. I am particularly drawn to {company}'s focus on quality and innovation."
        extra = f"\n\nBeyond technical execution, I value transparent communication, ownership, and continuous improvement — ensuring solutions translate into real customer and revenue impact." if len_key == "completa" else ""
        closing = f"\n\nI would welcome the opportunity to discuss how my background aligns with {company}'s goals for this role.\n\nBest regards,\n{name}"
        text = openings.get(tone_key, openings["executivo"]) + ("" if len_key == "curta" else mid) + extra + closing
    elif lang_key.startswith("es"):
        text = (
            f"Estimado equipo de {company},\n\n"
            f"Me pongo en contacto para postularme al puesto de {job_title}. Como profesional nivel {seniority} con experiencia práctica en {hl_str}, me enfoco en generar resultados medibles, calidad técnica e impacto directo en el negocio."
            + ("" if len_key == "curta" else f"\n\nEn mis proyectos más recientes apliqué {hl_str} para optimizar procesos, escalar entregas y colaborar con equipos multidisciplinarios.")
            + f"\n\nQuedo a disposición para conversar sobre cómo puedo aportar valor a {company}.\n\nSaludos cordiales,\n{name}"
        )
    else:
        openings = {
            "executivo": f"Prezado time de recrutamento da {company},\n\nVenho manifestar meu forte interesse na posição de {job_title}. Como profissional nível {seniority} com atuação consolidada em {hl_str}, direciono minhas entregas para resultados mensuráveis, escalabilidade e impacto real no negócio.",
            "tecnico": f"Olá, time técnico e de recrutamento da {company},\n\nEstou me candidatando à vaga de {job_title}. Minha experiência prática cobre diretamente pilares essenciais do escopo — incluindo {hl_str} — com foco em confiabilidade, performance e boas práticas em produção.",
            "entusiasmado": f"Olá, time da {company}!\n\nAcompanho com grande admiração a evolução da {company} e fiquei muito animado(a) com a abertura para {job_title}. Com bagagem {seniority} em {hl_str}, adoraria contribuir para acelerar as próximas entregas da equipe.",
            "formal": f"À equipe de Seleção da {company},\n\nApresento minha candidatura para a vaga de {job_title}. Minha trajetória como profissional {seniority}, aliada ao domínio de {hl_str}, credencia-me a contribuir de forma consistente para os objetivos estratégicos da organização.",
        }
        mid = f"\n\nEm minhas experiências recentes, utilizei {hl_str} para destravar gargalos críticos, elevar a qualidade das entregas e colaborar de forma próxima com áreas de negócio e tecnologia. Identifico forte sinergia entre meu histórico e os desafios propostos pela {company}."
        extra = "\n\nAlém da execução técnica, priorizo comunicação clara, senso de dono e melhoria contínua — garantindo que cada projeto gere valor concreto para clientes e stakeholders." if len_key == "completa" else ""
        closing = f"\n\nFico totalmente à disposição para uma conversa sobre como minha experiência pode somar ao time da {company}.\n\nAtenciosamente,\n{name}"
        text = openings.get(tone_key, openings["executivo"]) + ("" if len_key == "curta" else mid) + extra + closing

    return {
        "cover_letter": text,
        "highlighted_skills": highlight,
        "tone": tone_key,
        "length": len_key,
        "language": lang_key,
        "word_count": len(text.split()),
    }


def estimate_salary_benchmark(
    *,
    role: str = "Engenheiro de Software",
    seniority: str = "Pleno",
    skills: list[str] | None = None,
    country: str = "Brasil",
    market_salaries: list[int] | None = None,
) -> dict[str, Any]:
    """Calcula faixas salariais de mercado (P25, Mediana, P75) e gera script de negociação (Levels.fyi-inspired)."""
    sen_norm = normalize_text(seniority)
    base_br = {
        "estagio": (2200, 2800, 3600),
        "junior": (4200, 5600, 7200),
        "pleno": (8200, 10800, 13800),
        "senior": (14500, 18500, 23500),
        "lideranca": (20000, 26000, 34000),
    }
    key = "pleno"
    if "estag" in sen_norm or "intern" in sen_norm:
        key = "estagio"
    elif "junior" in sen_norm:
        key = "junior"
    elif "lider" in sen_norm or "especialista" in sen_norm or "staff" in sen_norm:
        key = "lideranca"
    elif "senior" in sen_norm:
        key = "senior"

    p25, p50, p75 = base_br[key]
    high_value_skills = {"aws", "kubernetes", "llm / ia generativa", "machine learning", "seguranca da informacao", "rust", "go", "terraform", "databricks", "spark"}
    premium_hits = sum(1 for s in (skills or []) if normalize_text(s) in high_value_skills)
    mult = 1.0 + min(0.24, premium_hits * 0.05)

    p25 = int(round(p25 * mult / 100) * 100)
    p50 = int(round(p50 * mult / 100) * 100)
    p75 = int(round(p75 * mult / 100) * 100)

    valid_mkt = sorted(v for v in (market_salaries or []) if 1500 <= v <= 60000)
    if len(valid_mkt) >= 3:
        n = len(valid_mkt)
        p25 = int(round((p25 * 0.4 + valid_mkt[n // 4] * 0.6) / 100) * 100)
        p50 = int(round((p50 * 0.4 + valid_mkt[n // 2] * 0.6) / 100) * 100)
        p75 = int(round((p75 * 0.4 + valid_mkt[(3 * n) // 4] * 0.6) / 100) * 100)

    usd_annual_mid = int(round((p50 * 12 / 5.2) * 1.45 / 1000) * 1000)
    clt_net_monthly = int(round((p50 * 0.745) / 50) * 50)
    pj_equiv_monthly = int(round((p50 * 1.38) / 100) * 100)
    script = (
        f"Com base no escopo de {role} ({seniority}), na minha experiência comprovada com {', '.join((skills or ['tecnologias da vaga'])[:4])} "
        f"e nas referências atuais de mercado, minha faixa-alvo está entre R$ {p50:,} e R$ {p75:,}/mês (CLT) ou equivalente PJ (~R$ {pj_equiv_monthly:,}/mês), "
        "considerando também o pacote total de benefícios, bônus e plano de crescimento."
    ).replace(",", ".")

    return {
        "currency": "BRL",
        "country": country,
        "role": role,
        "seniority": seniority,
        "p25_monthly": p25,
        "median_monthly": p50,
        "p75_monthly": p75,
        "clt_net_monthly_est": clt_net_monthly,
        "pj_equivalent_monthly_est": pj_equiv_monthly,
        "intl_remote_usd_annual_est": usd_annual_mid,
        "premium_skills_bonus_pct": int(round((mult - 1.0) * 100)),
        "negotiation_script": script,
    }


def build_application_copilot_qa(
    *,
    job_title: str,
    company: str,
    seniority: str = "Pleno",
    skills: list[str] | None = None,
    salary_script: str = "",
) -> dict[str, Any]:
    """Gera respostas prontas (Simplify-style) + caminhos quentes de indicação (Warm Path) para a vaga."""
    sk = ", ".join((skills or ["minha stack principal"])[:4])
    q_comp = quote_plus(company)
    return {
        "qa_bank": [
            {
                "question": f"Por que você quer trabalhar na {company}?",
                "answer": f"Acompanho a relevância da {company} no mercado e o escopo de {job_title} conecta diretamente minha experiência ({seniority}) em {sk} com desafios de alto impacto e crescimento técnico.",
            },
            {
                "question": "Fale sobre você em 60 segundos (Elevator Pitch)",
                "answer": f"Sou profissional {seniority} focado(a) em {job_title}, com atuação prática em {sk}. Tenho histórico de entregar projetos orientados a métricas, eficiência operacional e colaboração próxima entre negócio e tecnologia.",
            },
            {
                "question": "Qual sua pretensão salarial?",
                "answer": salary_script or f"Busco uma remuneração alinhada ao mercado para {job_title} ({seniority}) e ao pacote total de benefícios da {company}, mantendo total abertura para conversarmos sobre o budget da posição.",
            },
            {
                "question": "Qual foi o projeto de maior impacto que você entregou?",
                "answer": f"Liderei uma iniciativa crítica usando {sk} onde diagnosticamos um gargalo relevante, estruturamos a arquitetura da solução e alcançamos ganhos mensuráveis em performance e confiabilidade para os usuários.",
            },
        ],
        "warm_paths": [
            {
                "label": "🔎 Tech Recruiters & Talent Acquisition",
                "url": f"https://www.linkedin.com/search/results/people/?keywords={quote_plus(f'recruiter OR talent acquisition {company}')}",
            },
            {
                "label": "🧭 Engineering / Hiring Managers",
                "url": f"https://www.linkedin.com/search/results/people/?keywords={quote_plus(f'manager OR head OR lead {company}')}",
            },
            {
                "label": "🤝 Pessoas na Empresa (Indicação / Referral)",
                "url": f"https://www.linkedin.com/search/results/people/?keywords={q_comp}",
            },
        ],
        "referral_template": (
            f"Olá! Tudo bem? Vi a vaga aberta de {job_title} na {company} e notei que você atua aí. "
            f"Tenho experiência como {seniority} com {sk} e fiquei bem interessado(a) no time. "
            "Você teria 2 minutos para compartilhar como é a cultura ou indicar quem lidera essa contratação? Muito obrigado(a)!"
        ),
    }


def generate_interview_simulator(
    *,
    job_title: str = "Vaga Alvo",
    company: str = "Empresa",
    seniority: str = "Pleno",
    matched_skills: list[str] | None = None,
    missing_skills: list[str] | None = None,
) -> dict[str, Any]:
    """Gera roteiro completo de entrevista técnica + STAR + defesa de lacunas + perguntas ao entrevistador."""
    matched = [s for s in (matched_skills or []) if s]
    missing = [s for s in (missing_skills or []) if s]
    core_str = ", ".join(matched[:3]) if matched else "sua stack principal"
    gap_main = missing[0] if missing else "escala e arquitetura distribuída"
    gap_extra = missing[1] if len(missing) > 1 else "observabilidade em produção"

    questions = [
        {
            "category": "Técnica Profunda",
            "question": f"Conte sobre uma arquitetura ou sistema em produção onde você utilizou {core_str}. Qual foi o principal trade-off técnico?",
            "how_to_answer": "Estruture em Contexto → Decisão Técnica → Trade-off assumido → Métrica de ganho (latência, custo ou estabilidade).",
        },
        {
            "category": "Defesa de Lacuna",
            "question": f"Esta posição de {job_title} menciona {gap_main}. Como você abordaria entregas com essa tecnologia nos primeiros 30 dias?",
            "how_to_answer": f"Seja transparente: conecte seu domínio atual em {core_str} aos conceitos equivalentes de {gap_main} e cite um plano objetivo de ramp-up.",
        },
        {
            "category": "Comportamental (STAR)",
            "question": "Descreva um incidente crítico ou desalinhamento de escopo sob pressão que você ajudou a destravar.",
            "how_to_answer": "Evite culpar terceiros. Foque em diagnóstico objetivo, comunicação clara com stakeholders e prevenção estrutural pós-incidente.",
        },
        {
            "category": "Impacto & Negócio",
            "question": f"Por que o momento atual da {company} faz sentido para o seu próximo ciclo como {seniority}?",
            "how_to_answer": f"Conecte 1 desafio real do produto da {company} com um resultado mensurável que você já entregou em projetos anteriores.",
        },
    ]

    smart_questions_to_ask = [
        f"Quais métricas definem sucesso nos primeiros 90 dias para quem entrar como {job_title}?",
        f"Qual é hoje o maior gargalo técnico ou de produto que o time espera resolver com esta contratação?",
        f"Como funciona a rotina de code review, autonomia técnica e colaboração entre engenharia e produto na {company}?",
    ]

    red_flags_to_avoid = [
        "Respostas genéricas sem números reais (sempre quantifique escala, tempo, % ou impacto).",
        f"Fingir domínio avançado em {gap_main} ou {gap_extra} — recrutadores técnicos validam profundidade rapidamente.",
        "Não fazer perguntas ao final (demonstra falta de interesse genuíno pelo contexto do time).",
    ]

    return {
        "job_title": job_title,
        "company": company,
        "seniority": seniority,
        "questions": questions,
        "smart_questions_to_ask": smart_questions_to_ask,
        "red_flags_to_avoid": red_flags_to_avoid,
    }
