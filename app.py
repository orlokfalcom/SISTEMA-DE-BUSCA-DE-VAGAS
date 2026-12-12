from __future__ import annotations

import io
import os
import re
import secrets
from datetime import datetime

from flask import Flask, g, jsonify, render_template, request, send_file
from werkzeug.middleware.proxy_fix import ProxyFix

from services.job_matcher import (
    compare_custom_job_description,
    compute_skill_gap_analytics,
    match_jobs,
    recommend_courses,
)
from services.job_sources import build_external_search_links, collect_jobs
from services.resume_parser import (
    SKILL_CATALOG,
    build_ats_improvement_plan,
    extract_skills,
    generate_sample_resume_pdf,
    parse_resume_docx,
    parse_resume_pdf,
    parse_resume_text,
    suggest_roles,
)
from services.security_ai import AutonomousSecurityAI
from services.career_copilot import (
    analyze_resume_bullets,
    build_application_copilot_qa,
    estimate_salary_benchmark,
    generate_cover_letter,
    generate_interview_simulator,
    quantize_bullet_xyz,
    simulate_named_ats_engines,
)
from services.application_engine import ApplicationHistoryStore, prepare_batch_applications
from services.master_profile import MasterProfileStore, evaluate_master_profile_completeness
from services.trust_intelligence import audit_job_trust
from services.v3_intelligence import build_star_interview_coach, diagnose_ats_v2, evaluate_watchlist_rules
from services.rate_limiter import SlidingWindowRateLimiter
from services.linkedin_cv.profile_and_cv import CvBuilderService
from services.linkedin_cv.routes import linkedin_cv_bp
from services.employability.routes import employability_bp

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1)
app.register_blueprint(linkedin_cv_bp)
app.register_blueprint(employability_bp)
security_ai = AutonomousSecurityAI(log_dir=os.path.join(os.path.dirname(__file__), "security_logs"))
app_history_store = ApplicationHistoryStore(log_dir=os.path.join(os.path.dirname(__file__), "security_logs"))
master_profile_store = MasterProfileStore(db_path=os.path.join(os.path.dirname(__file__), "security_logs", "vagapulse_v3.db"))
rate_limiter = SlidingWindowRateLimiter()
_batch_cv_exporter = CvBuilderService()
_SID_RE = re.compile(r"^[a-f0-9]{16,64}$")


def _get_or_create_session_id() -> str:
    existing = getattr(g, "_vp_sid", None)
    if existing:
        return existing
    cookie_sid = (request.cookies.get("vp_sid") or "").strip()
    if _SID_RE.match(cookie_sid):
        g._vp_sid = cookie_sid
        return cookie_sid
    new_sid = secrets.token_hex(16)
    g._vp_sid = new_sid
    g._set_vp_sid_cookie = new_sid
    return new_sid


@app.before_request
def autonomous_intrusion_guard():
    if (not app.config.get("TESTING")) or app.config.get("ENABLE_RATE_LIMIT_IN_TESTS"):
        allowed, retry_after = rate_limiter.check(request.remote_addr or "unknown", request.path)
        if not allowed:
            resp = jsonify({"error": "Muitas requisições em sequência. Aguarde alguns segundos e tente novamente.", "retry_after": retry_after})
            resp.status_code = 429
            resp.headers["Retry-After"] = str(retry_after)
            return resp
    verdict = security_ai.inspect_flask_request(request)
    if verdict["blocked"]:
        g._already_blocked_by_guard = True
        return (
            jsonify(
                {
                    "error": "Acesso bloqueado pelo motor autônomo de segurança.",
                    "risk_score": verdict["risk_score"],
                    "categories": verdict["categories"],
                }
            ),
            403,
        )


@app.after_request
def add_security_headers(response):
    new_sid = getattr(g, "_set_vp_sid_cookie", None)
    if new_sid:
        response.set_cookie(
            "vp_sid",
            new_sid,
            httponly=True,
            samesite="Lax",
            secure=request.is_secure,
            max_age=60 * 60 * 24 * 30,
        )
    if not getattr(g, "_already_blocked_by_guard", False):
        security_ai.observe_flask_response(request, response.status_code)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self' https:; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:;",
    )
    return response


@app.errorhandler(413)
def file_too_large(_error):
    return jsonify({"error": "O arquivo PDF excede o limite máximo de 10 MB."}), 413


@app.errorhandler(500)
def internal_error(_error):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Erro interno no servidor. Tente novamente."}), 500
    return "Erro interno no servidor.", 500


@app.get("/")
def index():
    return render_template("index.html", available_skills=sorted(SKILL_CATALOG.keys()))


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.get("/api/system/capabilities")
def system_capabilities():
    """Expõe capacidades ativas do ecossistema VagaPulse AI para telemetria do frontend."""
    return jsonify(
        {
            "version": "4.0-world-class",
            "modules": {
                "ats_editor": True,
                "visual_a4_resume_studio": True,
                "xyz_bullet_quantizer": True,
                "named_ats_simulator_5_engines": True,
                "ai_cover_letter_generator": True,
                "salary_benchmark_negotiation": True,
                "application_copilot_vault": True,
                "negative_keyword_exclusion": True,
                "batch_tailored_applications": True,
                "interview_simulator": True,
                "clt_pj_salary_calculator": True,
                "workspace_json_backup": True,
                "paste_resume_text": True,
                "linkedin_cv_builder": True,
                "employability_ai": True,
                "cyber_defense_guard": True,
                "kanban_pipeline": True,
                "job_comparison_matrix": True,
                "command_palette": True,
            },
            "skills_catalog_size": len(SKILL_CATALOG),
            "timestamp": datetime.now().isoformat(timespec="seconds"),
        }
    )


@app.post("/api/copilot/quantize-bullet")
def api_quantize_bullet():
    payload = request.get_json(silent=True) or {}
    bullet = str(payload.get("bullet") or "").strip()
    resume_text = str(payload.get("resume_text") or "").strip()
    lang = str(payload.get("lang") or "pt").strip()
    target_role = str(payload.get("target_role") or "").strip()
    if bullet:
        return jsonify({"result": quantize_bullet_xyz(bullet, target_role=target_role, lang=lang)})
    if resume_text:
        return jsonify({"bullets": analyze_resume_bullets(resume_text, lang=lang)})
    return jsonify({"error": "Informe 'bullet' ou 'resume_text'."}), 400


@app.post("/api/copilot/ats-matrix")
def api_named_ats_matrix():
    payload = request.get_json(silent=True) or {}
    resume_text = str(payload.get("resume_text") or "").strip()
    job_desc = str(payload.get("job_description") or "").strip()
    if len(resume_text) < 20:
        return jsonify({"error": "Informe o texto do currículo com pelo menos 20 caracteres."}), 400
    return jsonify({"matrix": simulate_named_ats_engines(resume_text, job_desc)})


@app.post("/api/copilot/cover-letter")
def api_cover_letter():
    payload = request.get_json(silent=True) or {}
    result = generate_cover_letter(
        candidate_name=str(payload.get("candidate_name") or "Profissional"),
        seniority=str(payload.get("seniority") or "Pleno"),
        skills=payload.get("skills") if isinstance(payload.get("skills"), list) else [],
        job_title=str(payload.get("job_title") or "Vaga Alvo"),
        company=str(payload.get("company") or "Empresa"),
        job_description=str(payload.get("job_description") or ""),
        tone=str(payload.get("tone") or "executivo"),
        length=str(payload.get("length") or "media"),
        lang=str(payload.get("lang") or "pt"),
    )
    return jsonify(result)


@app.post("/api/copilot/salary-benchmark")
def api_salary_benchmark():
    payload = request.get_json(silent=True) or {}
    result = estimate_salary_benchmark(
        role=str(payload.get("role") or "Engenheiro de Software"),
        seniority=str(payload.get("seniority") or "Pleno"),
        skills=payload.get("skills") if isinstance(payload.get("skills"), list) else [],
        country=str(payload.get("country") or "Brasil"),
        market_salaries=payload.get("market_salaries") if isinstance(payload.get("market_salaries"), list) else [],
    )
    return jsonify(result)


@app.post("/api/copilot/application-qa")
def api_application_qa():
    payload = request.get_json(silent=True) or {}
    result = build_application_copilot_qa(
        job_title=str(payload.get("job_title") or "Vaga Alvo"),
        company=str(payload.get("company") or "Empresa"),
        seniority=str(payload.get("seniority") or "Pleno"),
        skills=payload.get("skills") if isinstance(payload.get("skills"), list) else [],
        salary_script=str(payload.get("salary_script") or ""),
    )
    return jsonify(result)


@app.post("/api/copilot/interview-prep")
def api_interview_prep():
    payload = request.get_json(silent=True) or {}
    result = generate_interview_simulator(
        job_title=str(payload.get("job_title") or "Vaga Alvo"),
        company=str(payload.get("company") or "Empresa"),
        seniority=str(payload.get("seniority") or "Pleno"),
        matched_skills=payload.get("matched_skills") if isinstance(payload.get("matched_skills"), list) else [],
        missing_skills=payload.get("missing_skills") if isinstance(payload.get("missing_skills"), list) else [],
    )
    return jsonify(result)


@app.post("/api/applications/prepare-batch")
def api_prepare_batch_applications():
    """Adapta o currículo e gera pacotes completos de candidatura para as vagas selecionadas."""
    payload = request.get_json(silent=True) or {}
    resume_text = str(payload.get("resume_text") or "").strip()
    jobs = payload.get("jobs")
    valid_jobs = [j for j in jobs if isinstance(j, dict)] if isinstance(jobs, list) else []
    if not valid_jobs:
        return jsonify({"error": "Selecione pelo menos 1 vaga válida para preparar candidaturas."}), 400
    if len(resume_text) < 20:
        return jsonify({"error": "Analise ou cole um currículo antes de adaptar candidaturas."}), 400

    raw_skills = payload.get("skills")
    skills = [str(s).strip() for s in raw_skills if str(s).strip()] if isinstance(raw_skills, list) else []
    seniority = str(payload.get("seniority") or "Pleno").strip()
    candidate_name = str(payload.get("candidate_name") or "").strip()
    salary_expectation = str(payload.get("salary_expectation") or "").strip()

    batch = prepare_batch_applications(
        resume_text=resume_text,
        candidate_skills=skills,
        candidate_seniority=seniority,
        jobs=valid_jobs,
        candidate_name=candidate_name,
        salary_expectation=salary_expectation,
    )
    return jsonify(batch)


@app.post("/api/applications/submit")
def api_submit_application():
    """Registra o envio/confirmação de candidatura adaptada no histórico isolado por sessão."""
    payload = request.get_json(silent=True) or {}
    if not payload.get("job_id") and not payload.get("title"):
        return jsonify({"error": "Dados da candidatura incompletos."}), 400
    sid = _get_or_create_session_id()
    saved = app_history_store.record_submission(payload, session_id=sid)
    return jsonify({"submitted": True, "record": saved})


@app.get("/api/applications/history")
def api_applications_history():
    sid = _get_or_create_session_id()
    return jsonify({"history": app_history_store.list_submissions(limit=60, session_id=sid)})


@app.post("/api/applications/export-pdf")
def api_export_tailored_application_pdf():
    """Exporta o currículo adaptado de uma vaga específica em PDF pronto para anexar."""
    payload = request.get_json(silent=True) or {}
    content_text = str(payload.get("content_text") or "").strip()
    filename = str(payload.get("filename") or "curriculo_adaptado").strip()
    fmt = str(payload.get("format") or "pdf").strip().lower()
    if len(content_text) < 20:
        return jsonify({"error": "Conteúdo do currículo insuficiente para exportação."}), 400
    safe_name = "".join(ch if ch.isalnum() or ch in ("_", "-") else "_" for ch in filename)[:60] or "curriculo_adaptado"
    if fmt == "docx":
        raw = _batch_cv_exporter.export_docx_bytes(content_text)
        return send_file(
            io.BytesIO(raw),
            mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            as_attachment=True,
            download_name=f"{safe_name}.docx",
        )
    raw = _batch_cv_exporter.export_pdf_bytes(content_text)
    return send_file(
        io.BytesIO(raw),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"{safe_name}.pdf",
    )


@app.get("/api/security/report")
def security_report():
    if not security_ai.is_authorized_for_security_api(request):
        return jsonify({"error": "Acesso não autorizado ao relatório de segurança."}), 403
    return jsonify(security_ai.get_summary())


@app.get("/api/security/dashboard")
def security_dashboard():
    if not security_ai.is_authorized_for_security_api(request):
        return jsonify({"error": "Acesso não autorizado ao painel de defesa cibernética."}), 403
    return jsonify(security_ai.get_summary())


@app.get("/api/security/sca")
def security_sca():
    if not security_ai.is_authorized_for_security_api(request):
        return jsonify({"error": "Acesso não autorizado ao scanner SCA/SBOM."}), 403
    return jsonify(security_ai.run_sca_scan())


@app.post("/api/security/soar/rollback")
def security_soar_rollback():
    if not security_ai.is_authorized_for_security_api(request):
        return jsonify({"error": "Acesso não autorizado ao SOAR."}), 403
    data = request.get_json(silent=True) or {}
    action_id = str(data.get("action_id") or "").strip()
    if not action_id:
        return jsonify({"error": "Informe 'action_id'."}), 400
    res = security_ai.soar.rollback(action_id)
    return jsonify(res), (200 if res.get("ok") else 404)


@app.post("/api/security/scan-file")
def security_scan_file():
    if not security_ai.is_authorized_for_security_api(request):
        return jsonify({"error": "Acesso não autorizado ao scanner de arquivos."}), 403
    if "file" not in request.files:
        return jsonify({"error": "Envie o arquivo no campo 'file'."}), 400
    up = request.files["file"]
    raw = up.read()
    return jsonify(security_ai.scan_and_quarantine_file(raw, up.filename or "upload.bin"))


PREFS_FILE = os.path.join(os.path.dirname(__file__), "security_logs", "user_preferences.json")


def _load_user_prefs() -> dict:
    try:
        if os.path.exists(PREFS_FILE):
            import json as _json
            with open(PREFS_FILE, "r", encoding="utf-8") as fh:
                data = _json.load(fh)
                if isinstance(data, dict):
                    data.setdefault("sessions", {})
                    return data
    except Exception:
        pass
    return {"preferred_language": "pt", "sessions": {}}


@app.get("/api/preferences/language")
def get_language_preference():
    sid = _get_or_create_session_id()
    prefs = _load_user_prefs()
    sess_lang = (prefs.get("sessions") or {}).get(sid)
    return jsonify({"preferred_language": sess_lang or "pt"})


@app.post("/api/preferences/language")
def set_language_preference():
    import json as _json
    data = request.get_json(silent=True) or {}
    lang = str(data.get("preferred_language") or "").strip()
    if not lang or len(lang) > 12 or not re.match(r"^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,4})?$", lang):
        return jsonify({"error": "Código de idioma inválido."}), 400
    sid = _get_or_create_session_id()
    os.makedirs(os.path.dirname(PREFS_FILE), exist_ok=True)
    prefs = _load_user_prefs()
    sessions = prefs.setdefault("sessions", {})
    sessions[sid] = lang
    if len(sessions) > 500:
        for old_k in list(sessions.keys())[:-500]:
            sessions.pop(old_k, None)
    with open(PREFS_FILE, "w", encoding="utf-8") as fh:
        _json.dump(prefs, fh, ensure_ascii=False, indent=2)
    return jsonify({"preferred_language": lang, "saved": True})


@app.get("/api/live-jobs")
def live_jobs_feed():
    """Carrega automaticamente vagas recentes (empresas + portais) para exibição inicial e pré-aquecimento."""
    force_refresh = request.args.get("force_refresh", "false").lower() == "true"
    deep_search = request.args.get("deep_search", "false").lower() == "true"
    raw_jobs, sources_status = collect_jobs(
        source_filter="all",
        primary_skill="",
        include_live=True,
        deep_search=deep_search,
        user_country="Brasil",
        force_refresh=force_refresh,
    )
    ranked_jobs = match_jobs(
        jobs=raw_jobs,
        candidate_skills=[],
        candidate_text="",
        candidate_seniority="Pleno",
        sort_by="recent",
        user_country="Brasil",
    )
    return jsonify(
        {
            "jobs": ranked_jobs[:24],
            "total_jobs": len(ranked_jobs),
            "sources": sources_status,
            "updated_at": datetime.now().strftime("%H:%M:%S"),
        }
    )


@app.get("/api/sample-resume")
def sample_resume():
    """Disponibiliza um currículo PDF de exemplo para download ou teste rápido."""
    pdf_bytes = generate_sample_resume_pdf()
    return send_file(
        io.BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name="curriculo_exemplo_mariana_silva.pdf",
    )


@app.post("/api/analyze")
def analyze_resume():
    """Recebe um currículo PDF ou DOCX, extrai o perfil + auditoria ATS e retorna vagas ranqueadas."""
    use_sample = request.form.get("use_sample", "false").lower() == "true"
    source_filter = request.form.get("source", "all").strip().lower()
    modality_filter = request.form.get("modality", "").strip()
    include_live = request.form.get("include_live", "true").lower() != "false"
    deep_search = request.form.get("deep_search", "true").lower() != "false"

    is_docx = False
    if use_sample:
        file_stream = io.BytesIO(generate_sample_resume_pdf())
        filename = "curriculo_exemplo_mariana_silva.pdf"
    else:
        if "file" not in request.files:
            return jsonify({"error": "Envie um arquivo PDF ou DOCX no campo 'file'."}), 400
        uploaded = request.files["file"]
        if not uploaded or not uploaded.filename:
            return jsonify({"error": "Nenhum arquivo selecionado."}), 400
        lower_name = uploaded.filename.lower()
        if not lower_name.endswith((".pdf", ".docx")):
            return jsonify({"error": "Formato inválido. Envie apenas arquivos .pdf ou .docx."}), 400
        is_docx = lower_name.endswith(".docx")
        file_stream = uploaded.stream
        filename = uploaded.filename

    try:
        profile = parse_resume_docx(file_stream, filename=filename) if is_docx else parse_resume_pdf(file_stream, filename=filename)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 422
    except Exception:
        return jsonify({"error": "Não foi possível ler o arquivo enviado. Verifique se está íntegro."}), 400

    primary_skill = profile.skills[0] if profile.skills else ""
    raw_jobs, sources_status = collect_jobs(
        source_filter=source_filter,
        primary_skill=primary_skill,
        include_live=include_live,
        deep_search=deep_search,
        skills=profile.skills,
        suggested_roles=profile.suggested_roles,
        user_country=profile.country,
    )

    ranked_jobs = match_jobs(
        jobs=raw_jobs,
        candidate_skills=profile.skills,
        candidate_text=profile.raw_text,
        candidate_seniority=profile.seniority,
        suggested_roles=profile.suggested_roles,
        modality_filter=modality_filter,
        user_country=profile.country,
    )

    skill_gaps = compute_skill_gap_analytics(ranked_jobs)
    recommended_courses = recommend_courses(skill_gaps, profile.skills, profile.suggested_roles)
    external_links = build_external_search_links(profile.skills, profile.suggested_roles, user_country=profile.country)

    return jsonify(
        {
            "profile": profile.to_dict(include_raw_text=False),
            "resume_text_snippet": profile.raw_text[:15000],
            "jobs": ranked_jobs,
            "total_jobs": len(ranked_jobs),
            "skill_gaps": skill_gaps,
            "recommended_courses": recommended_courses,
            "sources": sources_status,
            "external_links": external_links,
            "updated_at": datetime.now().strftime("%H:%M:%S"),
        }
    )


@app.post("/api/analyze-text")
def analyze_resume_text():
    """Analisa currículo colado em texto puro, executa auditoria ATS e ranqueia vagas."""
    payload = request.get_json(silent=True) or {}
    resume_text = str(payload.get("resume_text") or "").strip()
    filename = str(payload.get("filename") or "curriculo_colado.txt").strip() or "curriculo_colado.txt"
    source_filter = str(payload.get("source") or "all").strip().lower()
    modality_filter = str(payload.get("modality") or "").strip()
    include_live = bool(payload.get("include_live", True))
    deep_search = bool(payload.get("deep_search", True))

    try:
        profile = parse_resume_text(resume_text, filename=filename)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 422

    primary_skill = profile.skills[0] if profile.skills else ""
    raw_jobs, sources_status = collect_jobs(
        source_filter=source_filter,
        primary_skill=primary_skill,
        include_live=include_live,
        deep_search=deep_search,
        skills=profile.skills,
        suggested_roles=profile.suggested_roles,
        user_country=profile.country,
    )

    ranked_jobs = match_jobs(
        jobs=raw_jobs,
        candidate_skills=profile.skills,
        candidate_text=profile.raw_text,
        candidate_seniority=profile.seniority,
        suggested_roles=profile.suggested_roles,
        modality_filter=modality_filter,
        user_country=profile.country,
    )

    skill_gaps = compute_skill_gap_analytics(ranked_jobs)
    recommended_courses = recommend_courses(skill_gaps, profile.skills, profile.suggested_roles)
    external_links = build_external_search_links(profile.skills, profile.suggested_roles, user_country=profile.country)

    return jsonify(
        {
            "profile": profile.to_dict(include_raw_text=False),
            "resume_text_snippet": profile.raw_text[:15000],
            "jobs": ranked_jobs,
            "total_jobs": len(ranked_jobs),
            "skill_gaps": skill_gaps,
            "recommended_courses": recommended_courses,
            "sources": sources_status,
            "external_links": external_links,
            "updated_at": datetime.now().strftime("%H:%M:%S"),
        }
    )


@app.post("/api/search")
def search_jobs_by_profile():
    """Refaz a busca e o ranqueamento quando o usuário edita skills ou filtros."""
    payload = request.get_json(silent=True) or {}
    raw_skills = payload.get("skills", [])
    if not isinstance(raw_skills, list):
        return jsonify({"error": "O campo 'skills' deve ser uma lista de habilidades."}), 400
    skills = [str(s).strip() for s in raw_skills if str(s).strip()]
    seniority = str(payload.get("seniority") or "Pleno").strip()
    resume_text = str(payload.get("resume_text") or "")
    source_filter = str(payload.get("source") or "all").strip().lower()
    modality_filter = str(payload.get("modality") or "").strip()
    seniority_filter = str(payload.get("job_seniority") or "").strip()
    search_query = str(payload.get("query") or "").strip()
    sort_by = str(payload.get("sort_by") or "match").strip().lower()
    include_live = bool(payload.get("include_live", True))
    deep_search = bool(payload.get("deep_search", True))
    force_refresh = bool(payload.get("force_refresh", False))
    user_country = str(payload.get("country") or "Brasil").strip()
    try:
        min_score = max(0, min(100, int(payload.get("min_score") or 0)))
    except (ValueError, TypeError):
        return jsonify({"error": "O campo 'min_score' deve ser um número inteiro entre 0 e 100."}), 400

    roles = suggest_roles(skills, resume_text)
    primary_skill = skills[0] if skills else ""

    raw_jobs, sources_status = collect_jobs(
        source_filter=source_filter,
        primary_skill=primary_skill,
        include_live=include_live,
        deep_search=deep_search,
        skills=skills,
        suggested_roles=roles,
        user_country=user_country,
        force_refresh=force_refresh,
    )

    ranked_jobs = match_jobs(
        jobs=raw_jobs,
        candidate_skills=skills,
        candidate_text=resume_text,
        candidate_seniority=seniority,
        suggested_roles=roles,
        modality_filter=modality_filter,
        seniority_filter=seniority_filter,
        search_query=search_query,
        min_score=min_score,
        sort_by=sort_by,
        user_country=user_country,
    )

    skill_gaps = compute_skill_gap_analytics(ranked_jobs)
    recommended_courses = recommend_courses(skill_gaps, skills, roles)
    external_links = build_external_search_links(skills, roles, user_country=user_country)

    return jsonify(
        {
            "suggested_roles": roles,
            "jobs": ranked_jobs,
            "total_jobs": len(ranked_jobs),
            "skill_gaps": skill_gaps,
            "recommended_courses": recommended_courses,
            "sources": sources_status,
            "external_links": external_links,
            "updated_at": datetime.now().strftime("%H:%M:%S"),
        }
    )


@app.post("/api/compare-job")
def compare_custom_job():
    """Compara o perfil atual do candidato com uma descrição de vaga colada manualmente."""
    payload = request.get_json(silent=True) or {}
    job_description = str(payload.get("job_description") or "").strip()
    job_title = str(payload.get("job_title") or "Vaga Personalizada").strip()
    if len(job_description) < 20:
        return jsonify({"error": "Cole uma descrição de vaga com pelo menos 20 caracteres."}), 400

    raw_skills = payload.get("skills", [])
    if not isinstance(raw_skills, list):
        return jsonify({"error": "O campo 'skills' deve ser uma lista de habilidades."}), 400
    skills = [str(s).strip() for s in raw_skills if str(s).strip()]
    seniority = str(payload.get("seniority") or "Pleno").strip()
    resume_text = str(payload.get("resume_text") or "")
    roles = suggest_roles(skills, resume_text)

    comparison = compare_custom_job_description(
        job_description=job_description,
        job_title=job_title,
        candidate_skills=skills,
        candidate_text=resume_text,
        candidate_seniority=seniority,
        suggested_roles=roles,
    )
    return jsonify({"comparison": comparison})


@app.post("/api/improve-resume")
def improve_resume():
    """Gera o plano detalhado de modificações ATS para aprimorar o currículo atual (inclusive ao vivo no editor)."""
    import re

    payload = request.get_json(silent=True) or {}
    resume_text = str(payload.get("resume_text") or "").strip()
    if not resume_text:
        return jsonify({"error": "Analise um currículo em PDF antes de gerar o plano de aprimoramento ATS."}), 400

    reparse = bool(payload.get("reparse", False))
    raw_skills = payload.get("skills", [])
    if not isinstance(raw_skills, list):
        return jsonify({"error": "O campo 'skills' deve ser uma lista de habilidades."}), 400

    skills = extract_skills(resume_text) if reparse else [str(s).strip() for s in raw_skills if str(s).strip()]
    seniority = str(payload.get("seniority") or "Pleno").strip()
    try:
        default_pages = max(1, min(3, round(len(resume_text.split()) / 420) or 1))
        pages = max(1, int(payload.get("pages") or default_pages))
        word_count = len(resume_text.split()) if reparse else max(0, int(payload.get("word_count") or len(resume_text.split())))
    except (ValueError, TypeError):
        return jsonify({"error": "Os campos 'pages' e 'word_count' devem ser números inteiros."}), 400
    suggested_roles = suggest_roles(skills, resume_text) if reparse else (payload.get("suggested_roles") or suggest_roles(skills, resume_text))
    skill_gaps = payload.get("skill_gaps") if isinstance(payload.get("skill_gaps"), list) else []

    if reparse:
        email_m = re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", resume_text)
        phone_m = re.search(r"(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?(?:9\d{4}|\d{4})[-.\s]?\d{4}", resume_text)
        linkedin_m = re.search(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[a-zA-Z0-9\-_%]+", resume_text, flags=re.IGNORECASE)
        github_m = re.search(r"(?:https?://)?(?:www\.)?github\.com/[a-zA-Z0-9\-_]+", resume_text, flags=re.IGNORECASE)
        email = email_m.group(0) if email_m else None
        phone = phone_m.group(0).strip() if phone_m else None
        linkedin = linkedin_m.group(0) if linkedin_m else None
        github = github_m.group(0) if github_m else None
    else:
        email = payload.get("email")
        phone = payload.get("phone")
        linkedin = payload.get("linkedin")
        github = payload.get("github")

    plan = build_ats_improvement_plan(
        raw_text=resume_text,
        pages=pages,
        word_count=word_count,
        skills=skills,
        suggested_roles=suggested_roles,
        seniority=seniority,
        email=email,
        phone=phone,
        linkedin=linkedin,
        github=github,
        skill_gaps=skill_gaps,
    )
    plan["detected_skills"] = skills
    plan["word_count"] = word_count
    return jsonify({"improvement_plan": plan})


# =========================================================================
# VagaPulse 3.0 — Contratos REST dos 8 Núcleos Integrados (/api/v3/*)
# =========================================================================
@app.get("/api/v3/master-profile")
def api_v3_get_master_profile():
    sid = _get_or_create_session_id()
    profile = master_profile_store.get_profile(sid)
    return jsonify({
        "profile": profile,
        "completeness": evaluate_master_profile_completeness(profile),
    })


@app.post("/api/v3/master-profile")
def api_v3_upsert_master_profile():
    sid = _get_or_create_session_id()
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return jsonify({"error": "Payload JSON inválido."}), 400
    try:
        updated = master_profile_store.upsert_profile(sid, payload)
    except PermissionError as exc:
        return jsonify({"error": str(exc)}), 403
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({
        "profile": updated,
        "completeness": evaluate_master_profile_completeness(updated),
    })


@app.delete("/api/v3/master-profile")
def api_v3_erase_master_profile():
    sid = _get_or_create_session_id()
    payload = request.get_json(silent=True) or {}
    approved = bool(payload.get("human_approved")) if isinstance(payload, dict) else False
    if not approved:
        return jsonify({
            "error": "A exclusão total de dados LGPD é uma ação de alto impacto e requer aprovação humana explícita (human_approved=true)."
        }), 400
    res = master_profile_store.erase_profile(sid, human_approved=True)
    return jsonify(res)


@app.post("/api/v3/trust/audit-job")
def api_v3_trust_audit_job():
    payload = request.get_json(silent=True) or {}
    result = audit_job_trust(
        url=str(payload.get("url") or ""),
        company=str(payload.get("company") or ""),
        title=str(payload.get("title") or ""),
        description=str(payload.get("description") or payload.get("text") or ""),
        posted_at=str(payload.get("posted_at") or ""),
    )
    return jsonify({"audit": result})


@app.post("/api/v3/ats/diagnose")
def api_v3_ats_diagnose():
    payload = request.get_json(silent=True) or {}
    resume_text = str(payload.get("resume_text") or "")
    job_desc = str(payload.get("job_description") or "")
    return jsonify({"diagnosis": diagnose_ats_v2(resume_text, job_desc)})


@app.post("/api/v3/copilot/star-coach")
def api_v3_copilot_star_coach():
    sid = _get_or_create_session_id()
    payload = request.get_json(silent=True) or {}
    stored = master_profile_store.get_profile(sid)
    if isinstance(payload.get("master_profile"), dict):
        merged = {**stored, **payload["master_profile"]}
    else:
        merged = stored
    result = build_star_interview_coach(
        merged,
        job_title=str(payload.get("job_title") or ""),
        company=str(payload.get("company") or ""),
        job_description=str(payload.get("job_description") or ""),
    )
    return jsonify({"star_coach": result})


@app.post("/api/v3/watchlist/evaluate")
def api_v3_watchlist_evaluate():
    sid = _get_or_create_session_id()
    payload = request.get_json(silent=True) or {}
    jobs = payload.get("jobs") if isinstance(payload.get("jobs"), list) else []
    rules = payload.get("rules") if isinstance(payload.get("rules"), list) else (master_profile_store.get_profile(sid).get("watchlist_rules") or [])
    return jsonify({"alerts": evaluate_watchlist_rules(jobs, rules)})


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"

    if debug:
        app.run(host=host, port=port, debug=True)
    else:
        from waitress import serve

        print(f"VagaPulse AI rodando em produção em http://{host}:{port}")
        serve(app, host=host, port=port, threads=8)
