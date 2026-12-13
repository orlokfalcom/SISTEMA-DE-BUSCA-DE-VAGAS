"""
VagaPulse 3.0 — Unified Master Profile Store (Single Source of Truth)
- Isolamento rigoroso por sessão (vp_sid) em SQLite WAL com fechamento determinístico.
- Criptografia autenticada em repouso (Encrypt-then-MAC com HMAC-SHA256) para campos PII.
- Proveniência explícita (resume | user_declared) — zero alucinação de dados.
- Conformidade LGPD: consentimento explícito e aprovação humana obrigatória para exclusão total.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "security_logs" / "vagapulse_v3.db"
SENSITIVE_FIELDS = ("email", "phone", "linkedin", "github", "salary_expectation", "resume_text")


def _derive_keys(secret_seed: bytes) -> tuple[bytes, bytes]:
    enc_key = hashlib.sha256(b"vp3-enc:" + secret_seed).digest()
    mac_key = hashlib.sha256(b"vp3-mac:" + secret_seed).digest()
    return enc_key, mac_key


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(4, "big")).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def encrypt_sensitive_json(data: dict[str, Any], secret_seed: bytes) -> str:
    """Encrypt-then-MAC autenticado sem dependências externas."""
    plaintext = json.dumps(data, ensure_ascii=False).encode("utf-8")
    enc_key, mac_key = _derive_keys(secret_seed)
    nonce = secrets.token_bytes(16)
    ks = _keystream(enc_key, nonce, len(plaintext))
    ciphertext = bytes(a ^ b for a, b in zip(plaintext, ks))
    tag = hmac.new(mac_key, b"vp3v1" + nonce + ciphertext, hashlib.sha256).digest()
    return "vp3:" + base64.urlsafe_b64encode(nonce + tag + ciphertext).decode("ascii")


def decrypt_sensitive_json(token: str, secret_seed: bytes) -> dict[str, Any]:
    if not token or not token.startswith("vp3:"):
        return {}
    raw = base64.urlsafe_b64decode(token[4:].encode("ascii"))
    if len(raw) < 48:
        raise ValueError("Payload criptografado inválido.")
    nonce, tag, ciphertext = raw[:16], raw[16:48], raw[48:]
    enc_key, mac_key = _derive_keys(secret_seed)
    expected = hmac.new(mac_key, b"vp3v1" + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(tag, expected):
        raise ValueError("Falha de integridade criptográfica (MAC inválido).")
    ks = _keystream(enc_key, nonce, len(ciphertext))
    plaintext = bytes(a ^ b for a, b in zip(ciphertext, ks))
    parsed = json.loads(plaintext.decode("utf-8"))
    return parsed if isinstance(parsed, dict) else {}


def _clean_str(val: Any, max_len: int = 300) -> str:
    return str(val or "").strip()[:max_len]


def _clean_str_list(vals: Any, limit: int = 80, max_item_len: int = 180) -> list[str]:
    if not isinstance(vals, list):
        return []
    seen: set[str] = set()
    out: list[str] = []
    for v in vals:
        s = _clean_str(v, max_item_len)
        if not s:
            continue
        k = s.lower()
        if k in seen:
            continue
        seen.add(k)
        out.append(s)
        if len(out) >= limit:
            break
    return out


class MasterProfileStore:
    """Persistência SQLite WAL do Perfil Mestre Unificado VagaPulse 3.0."""

    def __init__(self, db_path: Path | str | None = None, secret_seed: str | None = None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        seed_raw = (
            secret_seed
            or os.environ.get("LINKEDIN_TOKEN_ENC_KEY")
            or os.environ.get("FLASK_SECRET_KEY")
            or "vagapulse-v3-local-dev-key"
        )
        self._secret_seed = seed_raw.encode("utf-8")
        self._init_db()

    def _init_db(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.db_path, timeout=2.0)) as conn:
            with conn:
                conn.execute("PRAGMA journal_mode=WAL;")
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS master_profiles_v3 (
                        session_id TEXT PRIMARY KEY,
                        public_json TEXT NOT NULL,
                        sensitive_enc TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    )
                    """
                )

    def _default_profile(self) -> dict[str, Any]:
        return {
            "schema": "vagapulse_master_profile_v3",
            "full_name": "",
            "headline": "",
            "seniority": "Pleno",
            "country": "Brasil",
            "target_roles": [],
            "skills": [],
            "skills_provenance": {},
            "experiences": [],
            "education": [],
            "languages": [],
            "certifications": [],
            "career_goals": [],
            "watchlist_rules": [],
            "crm_schedules": {},
            "ats_score": 0,
            "ats_level": "—",
            "lgpd_consent": {
                "storage": True,
                "matching": True,
                "copilot": True,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            # Campos PII (criptografados em repouso no banco)
            "email": "",
            "phone": "",
            "linkedin": "",
            "github": "",
            "salary_expectation": "",
            "resume_text": "",
            "updated_at": None,
        }

    def get_profile(self, session_id: str) -> dict[str, Any]:
        sid = _clean_str(session_id, 128)
        base = self._default_profile()
        if not sid:
            return base
        with closing(sqlite3.connect(self.db_path, timeout=2.0)) as conn:
            row = conn.execute(
                "SELECT public_json, sensitive_enc, updated_at FROM master_profiles_v3 WHERE session_id = ?",
                (sid,),
            ).fetchone()
        if not row:
            return base
        try:
            pub = json.loads(row[0])
            if isinstance(pub, dict):
                base.update(pub)
        except Exception:
            pass
        try:
            sens = decrypt_sensitive_json(row[1], self._secret_seed)
            for k in SENSITIVE_FIELDS:
                if k in sens:
                    base[k] = sens[k]
        except Exception:
            base["integrity_warning"] = "Não foi possível decifrar campos sensíveis com a chave atual."
        base["updated_at"] = row[2]
        return base

    def upsert_profile(self, session_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        sid = _clean_str(session_id, 128)
        if not sid:
            raise ValueError("Sessão inválida para salvar o Perfil Mestre.")
        current = self.get_profile(sid)
        data = payload if isinstance(payload, dict) else {}

        # Consentimento LGPD
        if isinstance(data.get("lgpd_consent"), dict):
            c = data["lgpd_consent"]
            current["lgpd_consent"] = {
                "storage": bool(c.get("storage", True)),
                "matching": bool(c.get("matching", True)),
                "copilot": bool(c.get("copilot", True)),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }

        if not current["lgpd_consent"].get("storage", True):
            raise PermissionError("Armazenamento bloqueado pela preferência de consentimento LGPD do usuário.")

        if "full_name" in data:
            current["full_name"] = _clean_str(data["full_name"], 120)
        if "headline" in data:
            current["headline"] = _clean_str(data["headline"], 160)
        if "seniority" in data:
            current["seniority"] = _clean_str(data["seniority"], 40) or "Pleno"
        if "country" in data:
            current["country"] = _clean_str(data["country"], 60) or "Brasil"
        if "target_roles" in data:
            current["target_roles"] = _clean_str_list(data["target_roles"], limit=12, max_item_len=90)

        source_tag = _clean_str(data.get("provenance_source") or "user_declared", 30)
        if source_tag not in ("resume", "user_declared", "imported"):
            source_tag = "user_declared"

        if "skills" in data:
            new_skills = _clean_str_list(data["skills"], limit=80, max_item_len=60)
            prov = dict(current.get("skills_provenance") or {})
            for sk in new_skills:
                prov.setdefault(sk, source_tag)
            current["skills"] = new_skills
            current["skills_provenance"] = {sk: prov.get(sk, source_tag) for sk in new_skills}

        for list_field, limit, item_len in (
            ("experiences", 25, 320),
            ("education", 12, 200),
            ("languages", 10, 80),
            ("certifications", 20, 140),
        ):
            if list_field in data:
                current[list_field] = _clean_str_list(data[list_field], limit=limit, max_item_len=item_len)

        if isinstance(data.get("career_goals"), list):
            clean_goals = []
            for g in data["career_goals"][:20]:
                if isinstance(g, dict) and _clean_str(g.get("text"), 160):
                    clean_goals.append({"text": _clean_str(g["text"], 160), "done": bool(g.get("done"))})
            current["career_goals"] = clean_goals

        if isinstance(data.get("watchlist_rules"), list):
            clean_rules = []
            for r in data["watchlist_rules"][:12]:
                if isinstance(r, dict) and _clean_str(r.get("keyword"), 80):
                    try:
                        ms = int(r.get("min_score") or 0)
                    except (TypeError, ValueError):
                        ms = 0
                    clean_rules.append(
                        {
                            "id": _clean_str(r.get("id") or f"wl-{len(clean_rules)+1}", 40),
                            "keyword": _clean_str(r.get("keyword"), 80),
                            "modality": _clean_str(r.get("modality"), 30),
                            "min_score": max(0, min(100, ms)),
                            "only_salary": bool(r.get("only_salary")),
                        }
                    )
            current["watchlist_rules"] = clean_rules

        if isinstance(data.get("crm_schedules"), dict):
            clean_sched = {}
            for jid, entry in list(data["crm_schedules"].items())[:80]:
                k = _clean_str(jid, 120)
                if not k or not isinstance(entry, dict):
                    continue
                clean_sched[k] = {
                    "follow_up_date": _clean_str(entry.get("follow_up_date"), 20),
                    "interview_date": _clean_str(entry.get("interview_date"), 25),
                    "reminder_note": _clean_str(entry.get("reminder_note"), 180),
                }
            current["crm_schedules"] = clean_sched

        if "ats_score" in data:
            try:
                current["ats_score"] = max(0, min(100, int(data["ats_score"])))
            except (TypeError, ValueError):
                pass
        if "ats_level" in data:
            current["ats_level"] = _clean_str(data["ats_level"], 40)

        # Campos sensíveis PII
        for sf in SENSITIVE_FIELDS:
            if sf in data:
                max_l = 16000 if sf == "resume_text" else 220
                current[sf] = _clean_str(data[sf], max_l)

        now_iso = datetime.now(timezone.utc).isoformat()
        current["updated_at"] = now_iso

        sensitive_payload = {k: current.get(k, "") for k in SENSITIVE_FIELDS}
        public_payload = {k: v for k, v in current.items() if k not in SENSITIVE_FIELDS and k != "integrity_warning"}
        enc_blob = encrypt_sensitive_json(sensitive_payload, self._secret_seed)

        with closing(sqlite3.connect(self.db_path, timeout=2.0)) as conn:
            with conn:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO master_profiles_v3 (session_id, public_json, sensitive_enc, updated_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (sid, json.dumps(public_payload, ensure_ascii=False), enc_blob, now_iso),
                )
        return self.get_profile(sid)

    def erase_profile(self, session_id: str, *, human_approved: bool = False) -> dict[str, Any]:
        """Exclusão LGPD completa — exige aprovação humana explícita."""
        if not human_approved:
            raise PermissionError("A exclusão completa dos dados LGPD exige aprovação humana explícita.")
        sid = _clean_str(session_id, 128)
        deleted = 0
        if sid:
            with closing(sqlite3.connect(self.db_path, timeout=2.0)) as conn:
                with conn:
                    cur = conn.execute("DELETE FROM master_profiles_v3 WHERE session_id = ?", (sid,))
                    deleted = cur.rowcount
        return {"ok": True, "deleted_records": deleted, "erased_at": datetime.now(timezone.utc).isoformat()}


def evaluate_master_profile_completeness(profile: dict[str, Any]) -> dict[str, Any]:
    """Avalia prontidão real do Perfil Mestre e lista limitações transparentes."""
    checks = [
        ("Identificação profissional", bool(profile.get("full_name") or profile.get("headline"))),
        ("Contato profissional (e-mail ou LinkedIn)", bool(profile.get("email") or profile.get("linkedin"))),
        ("Competências verificadas (≥ 5)", len(profile.get("skills") or []) >= 5),
        ("Experiência ou texto-base de currículo", bool((profile.get("experiences") or []) or len(str(profile.get("resume_text") or "")) >= 120)),
        ("Cargos-alvo definidos", bool(profile.get("target_roles"))),
        ("Metas ou regras de alerta 360°", bool((profile.get("career_goals") or []) or (profile.get("watchlist_rules") or []))),
    ]
    passed = sum(1 for _, ok in checks if ok)
    missing = [label for label, ok in checks if not ok]
    score = round((passed / len(checks)) * 100)
    return {
        "completeness_score": score,
        "passed_count": passed,
        "total_checks": len(checks),
        "missing_items": missing,
        "provenance_counts": {
            "resume": sum(1 for v in (profile.get("skills_provenance") or {}).values() if v == "resume"),
            "user_declared": sum(1 for v in (profile.get("skills_provenance") or {}).values() if v == "user_declared"),
        },
    }
