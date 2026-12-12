# Relatório Autônomo de Segurança — VagaPulse AI

- **Última atualização (UTC):** `2026-12-12T23:52:45.043260+00:00`
- **Total de tentativas registradas:** `302`
- **Bloqueios autônomos (403):** `149`
- **Severidade:** Crítica `149` | Alta `43` | Média `110` | Baixa `0`

## Origens Mais Frequentes

| IP / Origem | Tentativas |
| :--- | :---: |
| `127.0.0.1` | 87 |
| `203.0.113.42` | 58 |
| `198.51.100.99` | 39 |
| `198.51.100.10` | 26 |
| `198.51.100.11` | 26 |
| `198.51.100.12` | 24 |
| `198.51.100.13` | 21 |
| `198.51.100.200` | 21 |

## Registro Detalhado (Últimos 50 Incidentes)

| Timestamp (UTC) | IP | Método / Rota | Risco | Severidade | Categorias | Ação |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `2026-12-12T23:52:45.041588+00:00` | `127.0.0.1` | `DELETE /api/v3/master-profile` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:45.034527+00:00` | `127.0.0.1` | `POST /api/v3/watchlist/evaluate` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:45.020772+00:00` | `127.0.0.1` | `POST /api/v3/copilot/star-coach` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:45.011058+00:00` | `127.0.0.1` | `POST /api/v3/ats/diagnose` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:45.004400+00:00` | `127.0.0.1` | `POST /api/v3/trust/audit-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.996006+00:00` | `127.0.0.1` | `DELETE /api/v3/master-profile` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.982738+00:00` | `127.0.0.1` | `GET /api/v3/master-profile` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.943759+00:00` | `127.0.0.1` | `POST /api/v3/master-profile` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.929344+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.923147+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.901292+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.865048+00:00` | `127.0.0.1` | `POST /api/analyze` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.821847+00:00` | `127.0.0.1` | `POST /api/improve-resume` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.803117+00:00` | `127.0.0.1` | `POST /api/compare-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.781126+00:00` | `127.0.0.1` | `POST /api/compare-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.720224+00:00` | `127.0.0.1` | `POST /api/analyze` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.619555+00:00` | `127.0.0.1` | `GET /api/security/report` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:44.608966+00:00` | `198.51.100.99` | `GET /api/security/report` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-12T23:52:44.601414+00:00` | `203.0.113.42` | `GET /api/search` | **85/100** | CRÍTICA | SQL Injection, XSS / Script Injection | BLOQUEADO (403) |
| `2026-12-12T23:52:43.806864+00:00` | `127.0.0.1` | `GET /api/linkedin/privacy` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:43.761989+00:00` | `127.0.0.1` | `DELETE /api/linkedin/privacy` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:43.753111+00:00` | `127.0.0.1` | `POST /api/cv/export` | **50/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:43.742336+00:00` | `127.0.0.1` | `POST /api/cv/export` | **41/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:52:43.521492+00:00` | `127.0.0.1` | `POST /api/cv/profile` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-12T23:52:41.853567+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-12T23:52:30.768053+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
| `2026-12-12T23:52:13.761449+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-12T23:52:13.753958+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-12T23:52:13.746067+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-12T23:14:05.611639+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.603078+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.586929+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.560417+00:00` | `127.0.0.1` | `POST /api/analyze` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.523908+00:00` | `127.0.0.1` | `POST /api/improve-resume` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.511299+00:00` | `127.0.0.1` | `POST /api/compare-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.503186+00:00` | `127.0.0.1` | `POST /api/compare-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.460194+00:00` | `127.0.0.1` | `POST /api/analyze` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.401768+00:00` | `127.0.0.1` | `GET /api/security/report` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.396367+00:00` | `198.51.100.99` | `GET /api/security/report` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-12T23:14:05.391100+00:00` | `203.0.113.42` | `GET /api/search` | **85/100** | CRÍTICA | SQL Injection, XSS / Script Injection | BLOQUEADO (403) |
| `2026-12-12T23:14:05.118324+00:00` | `127.0.0.1` | `GET /api/linkedin/privacy` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.094038+00:00` | `127.0.0.1` | `DELETE /api/linkedin/privacy` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.087445+00:00` | `127.0.0.1` | `POST /api/cv/export` | **50/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.080526+00:00` | `127.0.0.1` | `POST /api/cv/export` | **41/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:14:05.014298+00:00` | `127.0.0.1` | `POST /api/cv/profile` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-12T23:14:04.173241+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-12T23:13:41.045521+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
| `2026-12-12T23:13:31.657014+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-12T23:13:31.647028+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-12T23:13:31.631999+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
