"""
VagaPulse — Rate Limiter por IP em Janela Deslizante (Thread-Safe)
Protege rotas pesadas de análise de PDF, scraping/busca e geração de documentos contra abuso.
"""
from __future__ import annotations

import threading
import time
from collections import deque


class SlidingWindowRateLimiter:
    """Rate limiter em memória com janela deslizante por chave (ip + bucket)."""

    def __init__(self, rules: dict[str, tuple[int, int]] | None = None):
        # bucket -> (max_requests, window_seconds)
        self.rules: dict[str, tuple[int, int]] = rules or {
            "analyze": (30, 60),
            "search": (60, 60),
            "applications": (40, 60),
            "copilot": (60, 60),
        }
        self._hits: dict[tuple[str, str], deque[float]] = {}
        self._lock = threading.Lock()

    def classify_path(self, path: str) -> str | None:
        if path in ("/api/analyze", "/api/analyze-text"):
            return "analyze"
        if path in ("/api/search", "/api/live-jobs", "/api/compare-job"):
            return "search"
        if path.startswith("/api/applications/"):
            return "applications"
        if path.startswith("/api/copilot/") or path == "/api/improve-resume":
            return "copilot"
        return None

    def check(self, ip: str, path: str) -> tuple[bool, int]:
        """Retorna (allowed, retry_after_seconds)."""
        bucket = self.classify_path(path)
        if not bucket or bucket not in self.rules:
            return True, 0
        max_req, window = self.rules[bucket]
        now = time.monotonic()
        cutoff = now - window
        key = (ip or "unknown", bucket)
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= max_req:
                retry_after = max(1, int(round(window - (now - q[0]))))
                return False, retry_after
            q.append(now)
            # Evita crescimento ilimitado de chaves ociosas
            if len(self._hits) > 4096:
                stale = [k for k, dq in self._hits.items() if not dq or dq[-1] <= cutoff]
                for k in stale[:512]:
                    self._hits.pop(k, None)
        return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
