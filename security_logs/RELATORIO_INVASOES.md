# Relatório Autônomo de Segurança — VagaPulse AI

- **Última atualização (UTC):** `2026-12-12T23:14:05.613748+00:00`
- **Total de tentativas registradas:** `273`
- **Bloqueios autônomos (403):** `145`
- **Severidade:** Crítica `145` | Alta `24` | Média `104` | Baixa `0`

## Origens Mais Frequentes

| IP / Origem | Tentativas |
| :--- | :---: |
| `127.0.0.1` | 65 |
| `203.0.113.42` | 57 |
| `198.51.100.99` | 38 |
| `198.51.100.10` | 25 |
| `198.51.100.11` | 25 |
| `198.51.100.12` | 23 |
| `198.51.100.13` | 20 |
| `198.51.100.200` | 20 |

## Registro Detalhado (Últimos 50 Incidentes)

| Timestamp (UTC) | IP | Método / Rota | Risco | Severidade | Categorias | Ação |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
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
| `2026-12-12T23:11:27.089163+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-12T23:11:27.077978+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-12T23:11:27.067790+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-12T23:11:10.748701+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-12T23:10:34.745430+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
| `2026-12-12T23:09:50.017624+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-12T23:09:50.008412+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-12T23:09:49.998909+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-13T00:04:14.620007+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-13T00:04:14.606126+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-13T00:04:14.595052+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-12T23:43:33.131020+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:33.123864+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:33.106904+00:00` | `127.0.0.1` | `POST /api/search` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:33.065470+00:00` | `127.0.0.1` | `POST /api/analyze` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:33.022010+00:00` | `127.0.0.1` | `POST /api/improve-resume` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:33.002438+00:00` | `127.0.0.1` | `POST /api/compare-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.982436+00:00` | `127.0.0.1` | `POST /api/compare-job` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.914280+00:00` | `127.0.0.1` | `POST /api/analyze` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.867682+00:00` | `127.0.0.1` | `GET /api/security/report` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.862636+00:00` | `198.51.100.99` | `GET /api/security/report` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-12T23:43:32.857291+00:00` | `203.0.113.42` | `GET /api/search` | **85/100** | CRÍTICA | SQL Injection, XSS / Script Injection | BLOQUEADO (403) |
| `2026-12-12T23:43:32.583846+00:00` | `127.0.0.1` | `GET /api/linkedin/privacy` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.560773+00:00` | `127.0.0.1` | `DELETE /api/linkedin/privacy` | **60/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.554571+00:00` | `127.0.0.1` | `POST /api/cv/export` | **50/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.549043+00:00` | `127.0.0.1` | `POST /api/cv/export` | **41/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-12T23:43:32.482899+00:00` | `127.0.0.1` | `POST /api/cv/profile` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-12T23:43:31.424583+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-12T23:43:17.031141+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
