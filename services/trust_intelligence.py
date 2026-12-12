"""
VagaPulse 3.0 — Trust Intelligence Engine (Core 5)
Análise antifraude explicável em 5 níveis com evidências objetivas,
verificação de domínio, detecção de ghost jobs e aprovação humana para alto risco.
Nunca afirma que uma empresa é fraudulenta sem evidências registradas.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

TRUSTED_ATS_DOMAINS = (
    "greenhouse.io",
    "lever.co",
    "ashbyhq.com",
    "gupy.io",
    "workday.com",
    "myworkdayjobs.com",
    "smartrecruiters.com",
    "linkedin.com",
    "remotive.com",
    "arbeitnow.com",
    "jobicy.com",
    "remoteok.com",
    "github.com",
)

SHORTENER_DOMAINS = ("bit.ly", "tinyurl.com", "cutt.ly", "shorturl.at", "t.co", "wa.me", "t.me")

_RULES: list[dict[str, Any]] = [
    {
        "rule_id": "UPFRONT_PAYMENT",
        "category": "payment_request",
        "severity": "CRÍTICA",
        "weight": 45,
        "pattern": re.compile(
            r"(taxa\s+de\s+(?:inscri[çc][ãa]o|cadastro|treinamento|exame)|pague\s+via\s+pix|"
            r"transfer[êe]ncia\s+antecipada|dep[óo]sito\s+pr[ée]vio|pagar\s+para\s+trabalhar|"
            r"upfront\s+fee|registration\s+fee|wire\s+transfer\s+fee)",
            re.IGNORECASE,
        ),
        "description": "Solicitação indevida de pagamento ou taxa antecipada para participação no processo seletivo.",
    },
    {
        "rule_id": "EARLY_SENSITIVE_PII",
        "category": "phishing_data",
        "severity": "CRÍTICA",
        "weight": 38,
        "pattern": re.compile(
            r"(envie\s+(?:foto\s+do\s+)?(?:cpf|rg|cnh|cart[ãa]o|senha)|dados\s+banc[áa]rios\s+para\s+entrevista|"
            r"foto\s+frente\s+e\s+verso|bank\s+login|credit\s+card\s+number|ssn\s+required\s+to\s+apply)",
            re.IGNORECASE,
        ),
        "description": "Pedido precoce de documentos sensíveis ou dados bancários antes de proposta formal.",
    },
    {
        "rule_id": "UNREALISTIC_PROMISE",
        "category": "financial_promises",
        "severity": "ALTA",
        "weight": 28,
        "pattern": re.compile(
            r"(ganhe\s+r\$\s*\d{3,4}\s*por\s+dia|renda\s+extra\s+garantida|sem\s+experi[êe]ncia\s+ganhando|"
            r"trabalhe\s+1\s+hora\s+por\s+dia|guaranteed\s+daily\s+income|easy\s+money\s+from\s+home)",
            re.IGNORECASE,
        ),
        "description": "Promessa de remuneração incompatível ou padrão típico de engenharia social.",
    },
    {
        "rule_id": "UNOFFICIAL_CHANNEL",
        "category": "company_inconsistency",
        "severity": "ALTA",
        "weight": 22,
        "pattern": re.compile(
            r"(chame\s+no\s+whatsapp|fale\s+no\s+telegram|@gmail\.com|@hotmail\.com|@outlook\.com|wa\.me/|t\.me/)",
            re.IGNORECASE,
        ),
        "description": "Canal de triagem não corporativo (mensageiro pessoal ou e-mail gratuito).",
    },
    {
        "rule_id": "ARTIFICIAL_URGENCY",
        "category": "social_engineering",
        "severity": "MÉDIA",
        "weight": 15,
        "pattern": re.compile(
            r"(vaga\s+expira\s+em\s+\d+\s+min|urgente\s+pague\s+hoje|[úu]ltimas\s+vagas\s+garanta\s+agora|"
            r"act\s+within\s+\d+\s+minutes)",
            re.IGNORECASE,
        ),
        "description": "Pressão psicológica ou senso de urgência artificial.",
    },
]


def extract_domain(url: str) -> tuple[str, str]:
    raw = str(url or "").strip()
    if not raw:
        return "Não informado", ""
    try:
        parsed = urlparse(raw)
        if parsed.scheme in ("http", "https") and parsed.hostname:
            return parsed.hostname.lower().removeprefix("www."), parsed.scheme.lower()
    except Exception:
        pass
    return "Inválido", ""


def _evaluate_ghost_job(posted_at: str) -> dict[str, Any]:
    raw = str(posted_at or "").strip()[:10]
    if not raw or not re.match(r"^\d{4}-\d{2}-\d{2}$", raw):
        return {"is_ghost_risk": False, "status": "Data não informada", "age_days": None}
    try:
        dt = datetime.strptime(raw, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        age = max(0, (datetime.now(timezone.utc) - dt).days)
        if age >= 60:
            return {"is_ghost_risk": True, "status": f"Possível vaga inativa ({age} dias)", "age_days": age}
        if age >= 35:
            return {"is_ghost_risk": False, "status": f"Publicação antiga ({age} dias)", "age_days": age}
        return {"is_ghost_risk": False, "status": f"Vaga ativa ({age} dias)", "age_days": age}
    except Exception:
        return {"is_ghost_risk": False, "status": "Data não informada", "age_days": None}


def audit_job_trust(
    *,
    url: str = "",
    company: str = "",
    title: str = "",
    description: str = "",
    posted_at: str = "",
) -> dict[str, Any]:
    """Executa auditoria explicável em 5 níveis sobre qualquer vaga."""
    clean_url = str(url or "").strip()
    clean_desc = str(description or "").strip()
    clean_company = str(company or "").strip()
    clean_title = str(title or "").strip()
    domain, scheme = extract_domain(clean_url)
    ghost = _evaluate_ghost_job(posted_at)

    if len(clean_desc) < 35 and not clean_url:
        return {
            "tier": "Informação insuficiente",
            "risk_score": 0,
            "trust_score": 50,
            "confidence": 20,
            "requires_human_approval": False,
            "domain": domain,
            "domain_trusted_ats": False,
            "ghost_job": ghost,
            "signals": [],
            "recommendations": [
                "Dados insuficientes para classificação conclusiva. Valide o canal oficial de carreiras da empresa antes de enviar documentos."
            ],
            "limitations": "Descrição curta ou URL ausente impede validação completa de domínio e texto.",
        }

    signals: list[dict[str, str]] = []
    risk_score = 0
    combined = f"{clean_title} {clean_company} {clean_desc} {clean_url}"

    for rule in _RULES:
        m = rule["pattern"].search(combined)
        if m:
            risk_score += rule["weight"]
            signals.append(
                {
                    "rule_id": rule["rule_id"],
                    "category": rule["category"],
                    "severity": rule["severity"],
                    "description": rule["description"],
                    "evidence": m.group(0),
                }
            )

    domain_trusted = any(domain == d or domain.endswith("." + d) for d in TRUSTED_ATS_DOMAINS)
    if clean_url:
        if scheme == "http":
            risk_score += 14
            signals.append(
                {
                    "rule_id": "INSECURE_HTTP",
                    "category": "domain_url",
                    "severity": "MÉDIA",
                    "description": "URL sem criptografia HTTPS.",
                    "evidence": clean_url[:80],
                }
            )
        if any(domain == s or domain.endswith("." + s) for s in SHORTENER_DOMAINS):
            risk_score += 18
            signals.append(
                {
                    "rule_id": "URL_SHORTENER",
                    "category": "domain_url",
                    "severity": "ALTA",
                    "description": "Uso de encurtador de link ou redirecionador oculto.",
                    "evidence": domain,
                }
            )
        if domain.startswith("xn--") or ".xn--" in domain:
            risk_score += 22
            signals.append(
                {
                    "rule_id": "PUNYCODE_HOMOGRAPH",
                    "category": "domain_url",
                    "severity": "ALTA",
                    "description": "Domínio em Punycode (possível imitação visual de domínio corporativo).",
                    "evidence": domain,
                }
            )

    if domain_trusted and risk_score > 0:
        risk_score = max(0, risk_score - 8)

    risk_score = min(100, risk_score)
    confidence = min(95, 45 + min(35, len(clean_desc) // 12) + (15 if clean_url else 0))

    if risk_score >= 70:
        tier = "Risco crítico"
    elif risk_score >= 45:
        tier = "Alto risco"
    elif risk_score >= 20:
        tier = "Risco moderado"
    else:
        tier = "Baixo risco"

    recs: list[str] = []
    if risk_score >= 45:
        recs.append("Aprovação humana recomendada antes de prosseguir: não efetue pagamentos nem envie documentos pessoais.")
        recs.append("Confirme a existência da vaga diretamente no portal oficial de carreiras da empresa.")
    elif risk_score >= 20:
        recs.append("Verifique o perfil oficial do recrutador no LinkedIn e confirme o domínio corporativo.")
    else:
        recs.append("Nenhum indício crítico detectado nos dados analisados; mantenha boas práticas ao compartilhar dados.")
    if ghost.get("is_ghost_risk"):
        recs.append("A vaga aparenta estar aberta há bastante tempo; valide se o processo segue ativo.")

    return {
        "tier": tier,
        "risk_score": risk_score,
        "trust_score": max(0, 100 - risk_score),
        "confidence": confidence,
        "requires_human_approval": risk_score >= 45,
        "domain": domain,
        "domain_trusted_ats": domain_trusted,
        "ghost_job": ghost,
        "signals": signals,
        "recommendations": recs,
        "limitations": (
            "Análise baseada exclusivamente nos dados públicos informados (texto, URL e data). "
            "Não consulta bases privadas de CNPJ nem acusa empresas sem evidências registradas."
        ),
    }
