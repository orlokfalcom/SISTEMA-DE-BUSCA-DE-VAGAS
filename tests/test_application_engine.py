from __future__ import annotations

import unittest

from app import app
from services.application_engine import adapt_resume_for_job, prepare_batch_applications


SAMPLE_CV = (
    "MARIANA SILVA - DESENVOLVEDORA FULL STACK PLENO\n"
    "Email: mariana.silva@exemplo.com.br | Tel: (11) 98765-4321 | linkedin.com/in/marianasilva\n"
    "Sao Paulo - SP\n\n"
    "RESUMO PROFISSIONAL\n"
    "Desenvolvedora Full Stack com 4 anos de experiencia em Python, Django, React, PostgreSQL e Docker.\n\n"
    "EXPERIENCIA PROFISSIONAL\n"
    "Desenvolvedora Full Stack Pleno - TechBrasil (2022 - 2026)\n"
    "- Organizou reunioes semanais de alinhamento.\n"
    "- Desenvolveu APIs REST em Python e FastAPI atendendo 80 mil usuarios com reducao de 42% na latencia.\n"
    "- Criou interfaces em React e TypeScript integradas ao PostgreSQL e Docker.\n\n"
    "FORMACAO ACADEMICA\n"
    "Bacharelado em Ciencia da Computacao (2018 - 2022)\n"
)


class BatchApplicationEngineTestCase(unittest.TestCase):
    def setUp(self):
        app.config["TESTING"] = True
        self.client = app.test_client()

    def test_adapt_resume_for_job_prioritizes_skills_and_does_not_hallucinate(self):
        job = {
            "id": "job-py-1",
            "title": "Engenheira Backend Python",
            "company": "Nubank",
            "url": "https://boards.greenhouse.io/nubank/jobs/123",
            "description": "Buscamos engenheira com Python, FastAPI, PostgreSQL, Docker e Rust. Envie para jobs@nubank.example.com.",
            "skills": ["Python", "FastAPI", "PostgreSQL", "Docker", "Rust"],
        }
        packet = adapt_resume_for_job(
            resume_text=SAMPLE_CV,
            candidate_skills=["Python", "FastAPI", "React", "PostgreSQL", "Docker"],
            candidate_seniority="Pleno",
            job=job,
        )
        self.assertEqual(packet["company"], "Nubank")
        self.assertEqual(packet["contact_email"], "jobs@nubank.example.com")
        self.assertEqual(packet["submission_channel"], "email_and_portal")
        self.assertIn("Python", packet["matched_skills"])
        self.assertIn("Rust", packet["missing_skills"])
        # Não deve fabricar Rust na lista de competências prioritárias
        comp_section = packet["tailored_resume_text"].split("COMPETÊNCIAS PRIORITÁRIAS")[1].split("EXPERIÊNCIA")[0]
        self.assertNotIn("Rust", comp_section)
        # Deve promover o bullet mais aderente (Python/FastAPI) antes do bullet genérico de reuniões
        exp_section = packet["tailored_resume_text"].split("EXPERIÊNCIA PROFISSIONAL")[1]
        self.assertLess(exp_section.find("FastAPI"), exp_section.find("reunioes"))
        self.assertGreaterEqual(packet["ats_coverage_after"], packet["ats_coverage_before"])
        self.assertIn("Nubank", packet["cover_letter"])
        self.assertGreaterEqual(len(packet["qa_bank"]), 4)

    def test_prepare_batch_submit_history_and_pdf_docx_export_endpoints(self):
        jobs = [
            {
                "id": "v1",
                "title": "Desenvolvedora Python Sênior",
                "company": "Stone",
                "url": "https://stone.example/v1",
                "description": "Requisitos: Python, PostgreSQL, Docker, AWS.",
                "skills": ["Python", "PostgreSQL", "Docker", "AWS"],
            },
            {
                "id": "v2",
                "title": "Frontend React Engineer",
                "company": "Cloudflare",
                "url": "https://cloudflare.example/v2",
                "description": "We are looking for a Frontend Engineer with React, TypeScript and Docker experience.",
                "skills": ["React", "TypeScript", "Docker"],
            },
        ]
        prep = self.client.post(
            "/api/applications/prepare-batch",
            json={
                "resume_text": SAMPLE_CV,
                "skills": ["Python", "React", "TypeScript", "PostgreSQL", "Docker"],
                "seniority": "Pleno",
                "jobs": jobs,
            },
        )
        self.assertEqual(prep.status_code, 200)
        data = prep.get_json()
        self.assertEqual(data["total_prepared"], 2)
        self.assertEqual(data["packets"][0]["language"], "pt")
        self.assertEqual(data["packets"][1]["language"], "en")

        first_packet = data["packets"][0]

        # Exporta PDF adaptado pronto para anexar
        pdf_resp = self.client.post(
            "/api/applications/export-pdf",
            json={
                "content_text": first_packet["tailored_resume_text"],
                "filename": first_packet["filename_slug"],
                "format": "pdf",
            },
        )
        self.assertEqual(pdf_resp.status_code, 200)
        self.assertTrue(pdf_resp.data.startswith(b"%PDF"))

        # Exporta DOCX adaptado
        docx_resp = self.client.post(
            "/api/applications/export-pdf",
            json={
                "content_text": first_packet["tailored_resume_text"],
                "filename": first_packet["filename_slug"],
                "format": "docx",
            },
        )
        self.assertEqual(docx_resp.status_code, 200)
        self.assertTrue(docx_resp.data.startswith(b"PK"))

        # Registra submissão e valida histórico
        sub_resp = self.client.post("/api/applications/submit", json=first_packet)
        self.assertEqual(sub_resp.status_code, 200)
        self.assertTrue(sub_resp.get_json()["submitted"])

        hist_resp = self.client.get("/api/applications/history")
        self.assertEqual(hist_resp.status_code, 200)
        history = hist_resp.get_json()["history"]
        self.assertTrue(any(h["company"] == "Stone" for h in history))

    def test_edge_cases_malformed_jobs_and_submission_channel_preserved(self):
        bad_resp = self.client.post(
            "/api/applications/prepare-batch",
            json={"resume_text": SAMPLE_CV, "jobs": ["invalid-not-a-dict", 123]},
        )
        self.assertEqual(bad_resp.status_code, 400)

        sub = self.client.post(
            "/api/applications/submit",
            json={
                "job_id": "email-job-1",
                "title": "Dev Python",
                "company": "Acme",
                "submission_channel": "email_and_portal",
                "ats_coverage_before": "not-an-int",
                "matched_skills": "Python",
            },
        )
        self.assertEqual(sub.status_code, 200)
        rec = sub.get_json()["record"]
        self.assertEqual(rec["channel"], "email_and_portal")
        self.assertEqual(rec["ats_coverage_before"], 0)
        self.assertEqual(rec["matched_skills"], [])


if __name__ == "__main__":
    unittest.main()
