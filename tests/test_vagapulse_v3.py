import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from app import app
from services.master_profile import (
    MasterProfileStore,
    decrypt_sensitive_json,
    encrypt_sensitive_json,
    evaluate_master_profile_completeness,
)
from services.trust_intelligence import audit_job_trust
from services.v3_intelligence import build_star_interview_coach, diagnose_ats_v2, evaluate_watchlist_rules


class VagaPulseV3PlatformTestCase(unittest.TestCase):
    def test_master_profile_encryption_tamper_detection_and_isolation(self):
        seed = b"unit-test-secret-seed-v3"
        token = encrypt_sensitive_json({"email": "ana@empresa.com", "phone": "11999990000"}, seed)
        self.assertTrue(token.startswith("vp3:"))
        self.assertNotIn("ana@empresa.com", token)
        decoded = decrypt_sensitive_json(token, seed)
        self.assertEqual(decoded["email"], "ana@empresa.com")

        # Adulteração do ciphertext deve falhar na verificação MAC
        tampered = token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")
        with self.assertRaises(ValueError):
            decrypt_sensitive_json(tampered, seed)

        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "v3.db"
            store = MasterProfileStore(db_path=db, secret_seed="secret-a")
            p1 = store.upsert_profile(
                "sess-user-1",
                {
                    "full_name": "Ana Lima",
                    "email": "ana@corp.com",
                    "skills": ["Python", "SQL", "Docker", "AWS", "FastAPI"],
                    "provenance_source": "resume",
                    "target_roles": ["Backend Engineer"],
                    "experiences": ["Desenvolvedora Backend - Empresa X (2023-2026)"],
                },
            )
            self.assertEqual(p1["full_name"], "Ana Lima")
            self.assertEqual(p1["skills_provenance"]["Python"], "resume")

            # Verifica que o e-mail NÃO está em texto puro na tabela SQLite
            with closing(sqlite3.connect(db)) as conn:
                raw_row = conn.execute("SELECT public_json, sensitive_enc FROM master_profiles_v3 WHERE session_id = 'sess-user-1'").fetchone()
            self.assertNotIn("ana@corp.com", raw_row[0])
            self.assertNotIn("ana@corp.com", raw_row[1])

            # Isolamento total entre sessões
            p2 = store.get_profile("sess-user-2")
            self.assertEqual(p2["full_name"], "")
            self.assertEqual(p2["email"], "")

            # Completude
            comp = evaluate_master_profile_completeness(p1)
            self.assertGreaterEqual(comp["completeness_score"], 80)

            # Consentimento LGPD desativado bloqueia persistência
            with self.assertRaises(PermissionError):
                store.upsert_profile("sess-user-1", {"lgpd_consent": {"storage": False}})

            # Exclusão LGPD exige aprovação humana explícita
            with self.assertRaises(PermissionError):
                store.erase_profile("sess-user-1", human_approved=False)

            erased = store.erase_profile("sess-user-1", human_approved=True)
            self.assertTrue(erased["ok"])
            self.assertEqual(erased["deleted_records"], 1)
            self.assertEqual(store.get_profile("sess-user-1")["full_name"], "")

    def test_trust_intelligence_five_tiers_and_human_approval(self):
        insufficient = audit_job_trust(description="oi")
        self.assertEqual(insufficient["tier"], "Informação insuficiente")

        safe = audit_job_trust(
            url="https://boards.greenhouse.io/nubank/jobs/12345",
            company="Nubank",
            title="Senior Software Engineer",
            description="Atuação em sistemas distribuídos com Clojure, Python, AWS e arquitetura de alta disponibilidade.",
            posted_at="2026-12-01",
        )
        self.assertEqual(safe["tier"], "Baixo risco")
        self.assertTrue(safe["domain_trusted_ats"])
        self.assertFalse(safe["requires_human_approval"])

        critical = audit_job_trust(
            url="http://bit.ly/vaga-urgente",
            company="Empresa Desconhecida",
            title="Home Office Urgente",
            description="Ganhe R$ 500 por dia! Pague via pix a taxa de inscrição e envie foto do CPF no WhatsApp agora.",
            posted_at="2025-01-01",
        )
        self.assertEqual(critical["tier"], "Risco crítico")
        self.assertTrue(critical["requires_human_approval"])
        self.assertTrue(critical["ghost_job"]["is_ghost_risk"])
        self.assertGreaterEqual(len(critical["signals"]), 4)

    def test_ats_v2_star_coach_and_watchlist_intelligence(self):
        cv = (
            "MARIANA SILVA\nEmail: mariana@dev.com | linkedin.com/in/mariana\n"
            "RESUMO\nEngenheira de Software.\n"
            "EXPERIENCIA\n2022 - 2026: Desenvolveu APIs em Python, FastAPI e PostgreSQL, reduzindo latencia em 42%.\n"
            "COMPETENCIAS\nPython, FastAPI, PostgreSQL, Docker, AWS\n"
            "FORMACAO\nCiencia da Computacao (2021)\n"
        )
        diag = diagnose_ats_v2(cv, "Procuramos dev Python com FastAPI, Docker, AWS e Kubernetes.")
        self.assertGreaterEqual(diag["overall_score"], 75)
        self.assertIn("Python", diag["matched_keywords"])
        self.assertIn("Kubernetes", diag["missing_keywords"])

        coach = build_star_interview_coach(
            {"skills": ["Python", "Docker"], "seniority": "Pleno", "experiences": ["TechCorp (2023-2026)"]},
            job_title="Backend Engineer",
            company="Nubank",
            job_description="Requisitos: Python, Docker, Kubernetes",
        )
        self.assertIn("Python", coach["aligned_skills"])
        self.assertIn("Kubernetes", coach["transparent_gaps"])
        self.assertTrue(any("[informe" in s["star_template"]["R_resultado"] for s in coach["star_stories"]))

        alerts = evaluate_watchlist_rules(
            [
                {"id": "1", "title": "Python Engineer", "company": "Stone", "modality": "Remoto", "match_score": 88, "salary": "R$ 14.000", "skills": ["Python"]},
                {"id": "2", "title": "Java Dev", "company": "Corp", "modality": "Presencial", "match_score": 40, "salary": "A combinar", "skills": ["Java"]},
            ],
            [{"id": "r1", "keyword": "Python", "modality": "Remoto", "min_score": 70, "only_salary": True}],
        )
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["matches_count"], 1)

    def test_flask_v3_api_contracts_integration(self):
        c1 = app.test_client()
        c2 = app.test_client()

        r_post = c1.post(
            "/api/v3/master-profile",
            json={
                "full_name": "Carlos Mendes",
                "email": "carlos@sec.io",
                "skills": ["Python", "AWS", "Terraform", "Docker", "SQL"],
                "target_roles": ["Cloud Engineer"],
                "experiences": ["Cloud Engineer na FinTech BR"],
            },
            environ_base={"REMOTE_ADDR": "127.0.0.1"},
        )
        self.assertEqual(r_post.status_code, 200)
        self.assertEqual(r_post.get_json()["profile"]["full_name"], "Carlos Mendes")

        # Sessão diferente não enxerga dados do usuário 1
        r_other = c2.get("/api/v3/master-profile", environ_base={"REMOTE_ADDR": "127.0.0.1"})
        self.assertEqual(r_other.status_code, 200)
        self.assertEqual(r_other.get_json()["profile"]["full_name"], "")

        # DELETE sem human_approved=true deve ser bloqueado (400)
        r_del_no = c1.delete("/api/v3/master-profile", json={"human_approved": False}, environ_base={"REMOTE_ADDR": "127.0.0.1"})
        self.assertEqual(r_del_no.status_code, 400)

        # Endpoints V3 de Trust, ATS 2.0, STAR Coach e Watchlist
        r_trust = c1.post(
            "/api/v3/trust/audit-job",
            json={"url": "https://boards.greenhouse.io/vtex/jobs/9", "description": "Engenheiro de Software Pleno com React, TypeScript e AWS em time remoto."},
            environ_base={"REMOTE_ADDR": "127.0.0.1"},
        )
        self.assertEqual(r_trust.status_code, 200)
        self.assertEqual(r_trust.get_json()["audit"]["tier"], "Baixo risco")

        r_ats = c1.post(
            "/api/v3/ats/diagnose",
            json={"resume_text": "Carlos Mendes\ncarlos@sec.io\nRESUMO\nEXPERIENCIA 2022-2026 Python AWS reduziu custos em 30%\nCOMPETENCIAS Python AWS\nFORMACAO SI"},
            environ_base={"REMOTE_ADDR": "127.0.0.1"},
        )
        self.assertEqual(r_ats.status_code, 200)
        self.assertGreaterEqual(r_ats.get_json()["diagnosis"]["overall_score"], 60)

        r_star = c1.post(
            "/api/v3/copilot/star-coach",
            json={"job_title": "Cloud Engineer", "company": "VTEX", "job_description": "Python, AWS, Kubernetes"},
            environ_base={"REMOTE_ADDR": "127.0.0.1"},
        )
        self.assertEqual(r_star.status_code, 200)
        self.assertIn("Python", r_star.get_json()["star_coach"]["aligned_skills"])

        r_wl = c1.post(
            "/api/v3/watchlist/evaluate",
            json={
                "jobs": ["invalid-item", {"id": "j1", "title": "Cloud Python", "company": "VTEX", "modality": "Remoto", "match_score": 90, "skills": ["Python", "AWS"]}],
                "rules": ["invalid-rule", {"keyword": "Python", "modality": "Remoto", "min_score": "80"}, {"keyword": "AWS", "min_score": "nao-numerico"}],
            },
            environ_base={"REMOTE_ADDR": "127.0.0.1"},
        )
        self.assertEqual(r_wl.status_code, 200)
        self.assertEqual(len(r_wl.get_json()["alerts"]), 2)

        # DELETE com aprovação humana limpa o registro
        r_del_ok = c1.delete("/api/v3/master-profile", json={"human_approved": True}, environ_base={"REMOTE_ADDR": "127.0.0.1"})
        self.assertEqual(r_del_ok.status_code, 200)
        self.assertTrue(r_del_ok.get_json()["ok"])


if __name__ == "__main__":
    unittest.main()
