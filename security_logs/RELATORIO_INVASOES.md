# Relatório Autônomo de Segurança — VagaPulse AI

- **Última atualização (UTC):** `2026-12-12T23:43:33.132878+00:00`
- **Total de tentativas registradas:** `241`
- **Bloqueios autônomos (403):** `134`
- **Severidade:** Crítica `134` | Alta `13` | Média `94` | Baixa `0`

## Origens Mais Frequentes

| IP / Origem | Tentativas |
| :--- | :---: |
| `203.0.113.42` | 56 |
| `127.0.0.1` | 51 |
| `198.51.100.99` | 37 |
| `198.51.100.10` | 21 |
| `198.51.100.11` | 21 |
| `198.51.100.12` | 19 |
| `198.51.100.13` | 18 |
| `198.51.100.200` | 18 |

## Registro Detalhado (Últimos 50 Incidentes)

| Timestamp (UTC) | IP | Método / Rota | Risco | Severidade | Categorias | Ação |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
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
| `2026-12-12T23:42:17.359403+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-12T23:42:17.350548+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-12T23:42:17.342430+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-11T14:36:59.343418+00:00` | `127.0.0.1` | `POST /api/search` | **56/100** | ALTA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-11T14:36:59.336434+00:00` | `127.0.0.1` | `POST /api/search` | **46/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-11T14:36:59.320329+00:00` | `127.0.0.1` | `POST /api/search` | **38/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-11T14:36:59.113322+00:00` | `198.51.100.99` | `GET /api/security/report` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-11T14:36:59.105997+00:00` | `203.0.113.42` | `GET /api/search` | **85/100** | CRÍTICA | SQL Injection, XSS / Script Injection | BLOQUEADO (403) |
| `2026-12-11T14:36:58.731568+00:00` | `127.0.0.1` | `POST /api/cv/profile` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-11T14:36:58.252788+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-11T14:36:47.931126+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
| `2026-12-11T14:36:13.912970+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-11T14:36:13.905898+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-11T14:36:13.899133+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-11T14:03:48.516265+00:00` | `127.0.0.1` | `POST /api/search` | **37/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-11T14:03:48.302724+00:00` | `198.51.100.99` | `GET /api/security/report` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-11T14:03:48.297062+00:00` | `203.0.113.42` | `GET /api/search` | **85/100** | CRÍTICA | SQL Injection, XSS / Script Injection | BLOQUEADO (403) |
| `2026-12-11T14:03:47.911203+00:00` | `127.0.0.1` | `POST /api/cv/profile` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-11T14:03:47.412691+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-11T14:03:38.668107+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
| `2026-12-11T14:03:01.082940+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-11T14:03:01.076413+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-11T14:03:01.070148+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
| `2026-12-11T13:54:49.889405+00:00` | `127.0.0.1` | `POST /api/search` | **37/100** | MÉDIA | Anomalia de Taxa (Burst) | MONITORADO |
| `2026-12-11T13:54:49.381724+00:00` | `198.51.100.99` | `GET /api/security/report` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-11T13:54:49.373657+00:00` | `203.0.113.42` | `GET /api/search` | **85/100** | CRÍTICA | SQL Injection, XSS / Script Injection | BLOQUEADO (403) |
| `2026-12-11T13:54:48.721139+00:00` | `127.0.0.1` | `POST /api/cv/profile` | **40/100** | MÉDIA | Acesso Não Autorizado | NEGADO |
| `2026-12-11T13:54:48.173732+00:00` | `198.51.100.200` | `POST /api/search` | **90/100** | CRÍTICA | Server-Side Template Injection (SSTI), Credential / API Key Leakage | BLOQUEADO (403) |
| `2026-12-11T13:54:36.665254+00:00` | `198.51.100.13` | `POST /api/search` | **45/100** | MÉDIA | Credential / API Key Leakage | MONITORADO |
| `2026-12-11T13:53:55.437889+00:00` | `198.51.100.12` | `POST /api/search` | **38/100** | MÉDIA | AI Prompt Injection / Jailbreak | MONITORADO |
| `2026-12-11T13:53:55.431168+00:00` | `198.51.100.11` | `POST /api/search` | **100/100** | CRÍTICA | XML External Entity (XXE), Path Traversal / LFI / RFI, SSRF / Cloud Metadata Probing | BLOQUEADO (403) |
| `2026-12-11T13:53:55.425212+00:00` | `198.51.100.10` | `POST /api/search` | **87/100** | CRÍTICA | Server-Side Template Injection (SSTI), Prototype Pollution | BLOQUEADO (403) |
