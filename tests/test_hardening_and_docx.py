from __future__ import annotations

import io
import unittest

from app import app, rate_limiter
from services.job_sources import _CACHE
from services.linkedin_cv.profile_and_cv import CvBuilderService


SAMPLE_TEXT = (
    "CARLOS ALMEIDA - ENGENHEIRO DE SOFTWARE SENIOR\n"
    "Email: carlos@exemplo.com.br | Tel: (11) 99999-1234 | linkedin.com/in/carlosalmeida\n\n"
    "RESUMO PROFISSIONAL\n"
    "Engenheiro Backend com 6 anos de experiencia em Python, FastAPI, Supabase, PostgreSQL, Kafka, Docker e AWS.\n\n"
    "EXPERIENCIA PROFISSIONAL\n"
    "Tech Lead - FinTech BR (2021 - 2026)\n"
    "- Reduziu latencia de APIs em 48% atendendo 120 mil usuarios diarios.\n"
)


class HardeningAndDocxTestCase(unittest.TestCase):
    def setUp(self):
        app.config["TESTING"] = True
        app.config["ENABLE_RATE_LIMIT_IN_TESTS"] = False
        rate_limiter.reset()

    def tearDown(self):
        app.config["ENABLE_RATE_LIMIT_IN_TESTS"] = False
        rate_limiter.reset()

    def test_session_isolation_for_language_and_application_history(self):
        client_a = app.test_client()
        client_b = app.test_client()

        # Client A sets language to 'en' and submits an application
        r1 = client_a.post("/api/preferences/language", json={"preferred_language": "en"})
        self.assertEqual(r1.status_code, 200)
        s1 = client_a.post(
            "/api/applications/submit",
            json={"job_id": "iso-job-a", "title": "Staff Python", "company": "AlphaCorp"},
        )
        self.assertEqual(s1.status_code, 200)

        # Client B must NOT see Client A's language or application history
        lang_b = client_b.get("/api/preferences/language").get_json()["preferred_language"]
        self.assertEqual(lang_b, "pt")
        hist_b = client_b.get("/api/applications/history").get_json()["history"]
        self.assertFalse(any(h.get("job_id") == "iso-job-a" for h in hist_b))

        # Client A sees its own data
        self.assertEqual(client_a.get("/api/preferences/language").get_json()["preferred_language"], "en")
        hist_a = client_a.get("/api/applications/history").get_json()["history"]
        self.assertTrue(any(h.get("job_id") == "iso-job-a" for h in hist_a))

    def test_rate_limiter_enforces_429_and_retry_after(self):
        orig_rules = dict(rate_limiter.rules)
        try:
            rate_limiter.rules["copilot"] = (2, 60)
            rate_limiter.reset()
            app.config["ENABLE_RATE_LIMIT_IN_TESTS"] = True
            client = app.test_client()
            payload = {"bullet": "Desenvolveu APIs Python com 40% menos latencia."}
            self.assertEqual(client.post("/api/copilot/quantize-bullet", json=payload).status_code, 200)
            self.assertEqual(client.post("/api/copilot/quantize-bullet", json=payload).status_code, 200)
            third = client.post("/api/copilot/quantize-bullet", json=payload)
            self.assertEqual(third.status_code, 429)
            self.assertIn("Retry-After", third.headers)
        finally:
            rate_limiter.rules = orig_rules
            app.config["ENABLE_RATE_LIMIT_IN_TESTS"] = False
            rate_limiter.reset()

    def test_docx_upload_analysis_and_fake_docx_rejection(self):
        client = app.test_client()
        docx_bytes = CvBuilderService().export_docx_bytes(SAMPLE_TEXT)
        resp = client.post(
            "/api/analyze",
            data={
                "file": (io.BytesIO(docx_bytes), "curriculo_carlos.docx"),
                "include_live": "false",
                "deep_search": "false",
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["profile"]["filename"], "curriculo_carlos.docx")
        self.assertIn("Python", data["profile"]["skills"])
        self.assertIn("Supabase", data["profile"]["skills"])

        # Fake DOCX without PK header must be rejected with 422
        bad = client.post(
            "/api/analyze",
            data={"file": (io.BytesIO(b"not a real docx file"), "fake.docx"), "include_live": "false"},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad.status_code, 422)

    def test_shared_sqlite_ttl_cache_roundtrip(self):
        import time

        key = "unit_test_shared_cache_key"
        now = time.time()
        _CACHE[key] = (now, [{"id": "cached-1", "title": "Backend"}])
        # Simulate another worker by clearing L1 memory map only
        _CACHE._mem.clear()
        self.assertIn(key, _CACHE)
        ts, items = _CACHE[key]
        self.assertAlmostEqual(ts, now, places=1)
        self.assertEqual(items[0]["id"], "cached-1")


if __name__ == "__main__":
    unittest.main()
