from __future__ import annotations

import unittest

from app import app


class ExtremeUpgradeTestCase(unittest.TestCase):
    def setUp(self):
        app.config["TESTING"] = True
        self.client = app.test_client()

    def test_system_capabilities_endpoint(self):
        resp = self.client.get("/api/system/capabilities")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["version"], "4.0-world-class")
        for mod in (
            "kanban_pipeline",
            "job_comparison_matrix",
            "paste_resume_text",
            "command_palette",
            "visual_a4_resume_studio",
            "xyz_bullet_quantizer",
            "named_ats_simulator_5_engines",
            "ai_cover_letter_generator",
            "salary_benchmark_negotiation",
            "application_copilot_vault",
            "negative_keyword_exclusion",
        ):
            self.assertTrue(data["modules"][mod], f"Expected module {mod} active")
        self.assertGreater(data["skills_catalog_size"], 20)

    def test_analyze_text_endpoint_and_validation(self):
        bad = self.client.post("/api/analyze-text", json={"resume_text": "curto", "include_live": False})
        self.assertEqual(bad.status_code, 422)

        sample_text = (
            "MARIANA SILVA - DESENVOLVEDORA FULL STACK PLENO\n"
            "Email: mariana.silva@exemplo.com.br | Tel: (11) 98765-4321 | linkedin.com/in/marianasilva\n"
            "Sao Paulo - SP\n\n"
            "RESUMO PROFISSIONAL\n"
            "Desenvolvedora Full Stack com 4 anos de experiencia em Python, FastAPI, Django, React, TypeScript, PostgreSQL, Docker e AWS.\n\n"
            "EXPERIENCIA PROFISSIONAL\n"
            "Desenvolvedora Full Stack Pleno - TechBrasil (2022 - 2026)\n"
            "- Otimizou APIs reduzindo latencia em 42% para 80 mil usuarios.\n\n"
            "FORMACAO ACADEMICA\n"
            "Bacharelado em Ciencia da Computacao (2018 - 2022)\n"
        )
        resp = self.client.post(
            "/api/analyze-text",
            json={"resume_text": sample_text, "include_live": False, "deep_search": False},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIn("Python", data["profile"]["skills"])
        self.assertIn("React", data["profile"]["skills"])
        self.assertGreaterEqual(data["profile"]["ats_audit"]["score"], 80)
        self.assertGreater(data["total_jobs"], 0)
        self.assertIn("recommended_courses", data)

    def test_career_copilot_xyz_ats5_cover_letter_salary_and_qa(self):
        # 1. Google XYZ Bullet Quantizer
        q_resp = self.client.post(
            "/api/copilot/quantize-bullet",
            json={"bullet": "Responsável por manter APIs em Python e PostgreSQL", "lang": "pt"},
        )
        self.assertEqual(q_resp.status_code, 200)
        q_data = q_resp.get_json()["result"]
        self.assertIn("[X%]", q_data["xyz_version"])
        self.assertIn("Python", q_data["detected_skills"])

        # 2. Named Corporate ATS 5-Engine Matrix (Workday, Greenhouse, Gupy, Lever, Taleo)
        ats_resp = self.client.post(
            "/api/copilot/ats-matrix",
            json={
                "resume_text": "MARIANA SILVA\nEmail: mariana@exemplo.com | linkedin.com/in/mariana\nRESUMO\nDev Python FastAPI AWS Docker\nEXPERIENCIA\n2022 - 2026: Reduziu latencia em 42%.\nFORMACAO\nCiencia da Computacao",
                "job_description": "Buscamos dev Python, FastAPI, Docker, AWS e Kubernetes.",
            },
        )
        self.assertEqual(ats_resp.status_code, 200)
        matrix = ats_resp.get_json()["matrix"]
        self.assertEqual(len(matrix["engines"]), 5)
        engine_names = {e["engine"] for e in matrix["engines"]}
        self.assertEqual(engine_names, {"Workday", "Greenhouse", "Gupy", "Lever", "Taleo"})
        self.assertGreaterEqual(matrix["average_score"], 60)

        # 3. Multi-tone / Multi-language Cover Letter Generator
        cl_resp = self.client.post(
            "/api/copilot/cover-letter",
            json={
                "candidate_name": "Mariana Silva",
                "seniority": "Pleno",
                "skills": ["Python", "FastAPI", "React"],
                "job_title": "Engenheira Full Stack",
                "company": "Nubank",
                "tone": "tecnico",
                "length": "media",
                "lang": "pt",
            },
        )
        self.assertEqual(cl_resp.status_code, 200)
        cl = cl_resp.get_json()
        self.assertIn("Nubank", cl["cover_letter"])
        self.assertIn("Mariana Silva", cl["cover_letter"])

        # 4. Salary Benchmark & Negotiation Script
        sal_resp = self.client.post(
            "/api/copilot/salary-benchmark",
            json={"role": "Engenheira Backend", "seniority": "Sênior", "skills": ["Python", "AWS", "Kubernetes"]},
        )
        self.assertEqual(sal_resp.status_code, 200)
        sal = sal_resp.get_json()
        self.assertLessEqual(sal["p25_monthly"], sal["median_monthly"])
        self.assertLessEqual(sal["median_monthly"], sal["p75_monthly"])
        self.assertGreater(sal["intl_remote_usd_annual_est"], 20000)
        self.assertGreater(sal["clt_net_monthly_est"], 0)
        self.assertGreater(sal["pj_equivalent_monthly_est"], sal["median_monthly"])
        self.assertIn("R$", sal["negotiation_script"])

        # 5. Application Copilot Q&A & Warm Referral Paths
        qa_resp = self.client.post(
            "/api/copilot/application-qa",
            json={"job_title": "Dev Python", "company": "Stone", "seniority": "Pleno", "skills": ["Python", "SQL"]},
        )
        self.assertEqual(qa_resp.status_code, 200)
        qa = qa_resp.get_json()
        self.assertGreaterEqual(len(qa["qa_bank"]), 4)
        self.assertEqual(len(qa["warm_paths"]), 3)
        self.assertIn("Stone", qa["referral_template"])

        # 6. Interactive Interview Simulator
        iv_resp = self.client.post(
            "/api/copilot/interview-prep",
            json={
                "job_title": "Engenheiro Backend Python",
                "company": "Nubank",
                "seniority": "Pleno",
                "matched_skills": ["Python", "FastAPI"],
                "missing_skills": ["Kafka"],
            },
        )
        self.assertEqual(iv_resp.status_code, 200)
        iv = iv_resp.get_json()
        self.assertGreaterEqual(len(iv["questions"]), 4)
        self.assertGreaterEqual(len(iv["smart_questions_to_ask"]), 3)
        self.assertGreaterEqual(len(iv["red_flags_to_avoid"]), 3)

        # 7. Compare custom job mandatory vs nice-to-have + interview likelihood
        cmp_resp = self.client.post(
            "/api/compare-job",
            json={
                "job_title": "Engenheiro Backend",
                "job_description": "Requisitos obrigatorios: Python, FastAPI, Supabase, OpenTelemetry. Diferencial: Kafka e Snowflake.",
                "skills": ["Python", "FastAPI", "Supabase"],
                "seniority": "Pleno",
                "resume_text": "Desenvolvedor Python com FastAPI e Supabase em producao.",
            },
        )
        self.assertEqual(cmp_resp.status_code, 200)
        cmp_data = cmp_resp.get_json()["comparison"]
        self.assertIn("interview_likelihood", cmp_data)
        self.assertIn("application_priority", cmp_data)
        self.assertIn("Supabase", cmp_data["matched_skills"])
        self.assertIn("Kafka", cmp_data["nice_to_have_skills"])

    def test_index_renders_extreme_and_40_components(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        html = resp.get_data(as_text=True)
        for marker in (
            "cmdPaletteModal",
            "kanbanBoard",
            "compareMatrixModal",
            "execKpiStrip",
            "pasteResumeInput",
            "linkedinCvModal",
            "employabilityModal",
            "securityModal",
            "themeToggleBtn",
            "careerCopilotModal",
            "a4PreviewStage",
            "xyzQuantizeBtn",
            "runAts5MatrixBtn",
            "excludeQueryInput",
            "saveSearchBtn",
            "modalAdaptApplyBtn",
            "a4LiveAtsBadge",
            "a4DownloadPdfBtn",
            "swiss_mono",
            "exportWorkspaceBackupBtn",
            "appHistoryList",
        ):
            self.assertIn(marker, html, f"Expected component '{marker}' in index.html")


if __name__ == "__main__":
    unittest.main()
