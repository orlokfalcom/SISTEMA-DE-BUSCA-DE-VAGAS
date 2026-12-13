# VagaPulse Elite Edition — Plataforma de Inteligência de Carreira, ATS & Defesa de Dados Críticos

Plataforma SaaS premium de **busca profunda de vagas**, **adaptação automática de currículos por vaga**, **otimização para sistemas ATS corporativos**, **Radar de Empregabilidade (`Career Intelligence`)** e **proteção ativa contra exposição de dados críticos**.

Construída em arquitetura dupla — **100% local no navegador (`docs/` · GitHub Pages · PWA)** e **Full-Stack Flask (`app.py`)** — com **Design System VagaPulse Elite Edition** (Dark Mode azul-marinho profundo `#050B19`, gradiente índigo/azul elétrico/ciano e modo claro acessível), tipografia `Inter` + `JetBrains Mono` e privacidade por padrão.

> Design System completo: [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) · Demo GitHub Pages: https://orlokfalcom.github.io/SISTEMA-DE-BUSCA-DE-VAGAS/

---

## 1. Apresentação do Sistema

O **VagaPulse** elimina o atrito da busca por emprego combinando descoberta limpa de oportunidades, engenharia de currículo orientada a ATS e controles corporativos de cibersegurança e privacidade (LGPD):

- **Sem cadastro obrigatório e privacidade local**: no modo navegador (`docs/`), leitura de PDF, NLP, embeddings locais (`MiniLM` / `BM25`), notas CRM e histórico rodam localmente em Web Workers e `IndexedDB`.
- **Adaptação real e honesta (zero alucinação)**: ao adaptar o currículo para cada vaga selecionada, o motor promove competências reais do candidato e reordena realizações por aderência, preservando lacunas com total transparência.
- **Defesa cibernética embarcada**: protege tanto a infraestrutura quanto os dados sensíveis do candidato contra vazamento de segredos, injeções web/LLM, uploads maliciosos e vagas fraudulentas/phishing.

---

## 2. Principais Funcionalidades

### Busca de Vagas & Inteligência de Matching
- **Motor de Matching Híbrido Explicável**: combina habilidades exatas, grafo de competências relacionadas (`SKILL_GRAPH`), similaridade semântica (`all-MiniLM-L6-v2` / `BM25`), aderência de senioridade e afinidade de cargo/setor, com **calibrador interativo de pesos** e adaptação por feedback (`👍/👎`).
- **Coleta Multi-Fonte (Empresas Diretas + Portais)**:
  - **Carreiras Diretas (Brasil)**: Nubank, Stone, VTEX, QuintoAndar, EBANX, Wellhub, Brex e Bosch Brasil.
  - **Carreiras Diretas (Global)**: OpenAI, Cloudflare, GitLab, Elastic, Datadog, MongoDB, Canonical, Okta, Zscaler, Databricks, Notion, Supabase e Vanta.
  - **Portais Ao Vivo**: Remotive, Jobicy, Arbeitnow, RemoteOK, Working Nomads, Landing.jobs, Himalayas, We Work Remotely e GitHub Vagas Brasil.
- **Busca Zero-Ruído**: filtro negativo de exclusão (`-PHP`, `-Presencial`), **Buscas Salvas** em 1 clique, prioridade geográfica automática, **Índice Invertido sub-10ms**, deduplicação fuzzy e **Matriz Comparativa lado a lado** (até 3 vagas).

### Candidatura Adaptada em Lote (Smart Application Runner)
- **Seleção Múltipla e Top 5 em 1 Clique**: marque vagas específicas nos cartões ou acione `Selecionar Top 5`.
- **Pacote Sob Medida por Vaga**: gera automaticamente título alinhado, resumo direcionado, competências priorizadas, experiências reordenadas por relevância, ganho real de cobertura ATS (`Antes → Depois`), **Carta de Apresentação** (`PT`/`EN`/`ES`) e **Respostas Prontas para Formulários (Q&A)**.
- **Execução Assistida & Rastreabilidade**: baixa o currículo adaptado em **PDF** (ou **DOCX** no Flask), copia a carta de apresentação, abre o portal oficial (ou e-mail direto `mailto:` quando disponível), move a vaga para **`Candidatada`** no **Kanban** e registra no histórico persistente.

### Estúdio Visual A4, Editor ATS & Empregabilidade
- **Estúdio Visual A4 ao Vivo**: pré-visualização em folha A4 em tempo real com 4 templates ATS-safe (`Executive Modern`, `Silicon Tech`, `Classic Harvard`, `Minimalist Clean`), paletas de cores, controle de densidade e exportação PDF A4 vetorial.
- **Editor ATS com Histórico e Comparação de Versões**: salva snapshots reais a cada revisão, exibe delta de pontuação ATS e permite restaurar versões anteriores em 1 clique.
- **Bullet Quantizer (Fórmula Google XYZ & STAR)**: audita tópicos passivos e reescreve no formato *"Alcançou [X], medido por [Y], executando [Z]"* com marcadores seguros `[X%]`.
- **Simulador de 5 Motores ATS Corporativos**: simula leitura, integridade estrutural e cobertura de palavras-chave em **Workday**, **Greenhouse**, **Gupy**, **Lever** e **Taleo**.
- **Radar de Empregabilidade (`Career Intelligence`)**: gráfico Radar SVG de 6 eixos sobre dados reais, **Evolução Temporal do Score ATS**, lacunas acionáveis (`+ Domino` / `+ Meta`), metas profissionais persistidas e **Exportação de Relatório Executivo (`.MD`)**.
- **Kanban Elite em 7 Etapas & Exportação CSV**: quadro visual (`Salvas → Enviadas → Em análise → Entrevistas → Teste técnico → Aprovado / Reprovado`) com Drag & Drop + seletor rápido acessível, linha do tempo de movimentações, alertas de follow-up (`≥ 5 dias`), notas CRM, exportação do pipeline em `.CSV` e **Central de Notificações Reais**.
- **Módulo Antifraude em 5 Níveis + Auditor de Vagas Externas**: classifica vagas em `Baixo risco`, `Risco moderado`, `Alto risco`, `Risco crítico` ou `Informação insuficiente` (com extração de domínio e evidências objetivas), incluindo auditoria avulsa para colar qualquer vaga externa.

---

## 3. Proteção e Controle de Exposição de Dados Críticos

O VagaPulse foi projetado com uma camada dedicada de **Prevenção de Exposição de Dados Críticos e Defesa Cibernética Autônoma** (`services/security_ai.py`, `security_platform/`, `services/linkedin_cv/security_store.py` e `docs/js/security_ai.js`), cobrindo o ciclo completo de proteção de dados sensíveis do candidato e da aplicação:

| Vetor de Exposição de Dados Críticos | Proteção Implementada no VagaPulse | Referência / Padrão |
| :--- | :--- | :--- |
| **Vazamento de Chaves, Tokens e Credenciais** | Regra `CLOUD_SECRET_EXPOSURE` detecta e bloqueia automaticamente AWS Access Keys (`AKIA...`), tokens GitHub (`ghp_...`) e chaves privadas (`BEGIN RSA/EC PRIVATE KEY`) em requisições, buscas e payloads. | `OWASP-API2` · `CWE-798` · `MITRE T1552.001` |
| **SSRF & Exposição de Metadados Cloud** | Regra `CLOUD_SSRF_METADATA` bloqueia sondagens a `169.254.169.254`, `metadata.google.internal`, `100.100.100.200`, `file://` e `gopher://`. | `OWASP-A10` · `CWE-918` · `MITRE T1552.005` |
| **Leitura de Arquivos Sensíveis & Path Traversal** | Bloqueio de `../`, `%2e%2e%2f`, `.env`, `.git`, `/etc/passwd`, `win.ini`, `/wp-admin`, `/phpmyadmin` e rotas administrativas não autorizadas. | `OWASP-A01` · `CWE-22` · `MITRE T1083 / T1595` |
| **Exposição de Tokens OAuth em Repouso ou Logs** | `LinkedinTokenManager` utiliza criptografia **Encrypt-then-MAC** com separação de chaves, rotação por `key_id`, OAuth 2.0 + **PKCE** (proteção contra replay/state/redirect tampering) e **zero exposição de tokens em logs ou respostas**. | `LGPD Art. 46` · `RFC 7636 (PKCE)` |
| **Privacidade de Dados Pessoais (PII) & LGPD** | Consentimento granular em **6 finalidades explícitas** (Art. 7º e Art. 12 da LGPD), processamento local no navegador (`docs/`), isolamento de sessão via cookie `HttpOnly` assinado com HMAC-SHA256 (`vp_uid`), proteção CSRF (`vp_csrf`) e **Exclusão Completa (Erasure)** em 1 clique. | `LGPD (Lei 13.709/2018)` |
| **Coleta Indevida de Dados via Vagas Falsas / Phishing** | **Motor Antifraude 2.0 (`docs/js/fraud/`)** analisa domínio, empresa, padrões léxicos de golpe, salários irreais e *ghost jobs*, filtrando vagas maliciosas antes que o candidato exponha CPF, telefone ou currículo. | `Anti-Phishing` · `Threat Intelligence` |
| **Injeções Web, API e AI Prompt Injection** | Detecção e bloqueio de **SQLi** (`CWE-89`), **NoSQLi** (`CWE-943`), **XSS** (`CWE-79`), **SSTI** (`CWE-1336`), **XXE** (`CWE-611`), **Command Injection / RCE** (`CWE-78`), **Prototype Pollution** (`CWE-1321`), **JWT `alg=none`** (`CWE-347`) e **Prompt Injection / Jailbreak** (`OWASP-LLM01` / `AML.T0051`). | `OWASP Top 10` · `OWASP LLM Top 10` |
| **Uploads Maliciosos (PDF/DOCX)** | Limite rígido de `10 MB`, validação de assinatura binária (`%PDF`), inspeção estática (`inspect_file_static`) com hash **SHA-256**, detecção de assinaturas maliciosas/EICAR e quarentena automática. | `Static Malware Inspection` |
| **Adulteração de Logs & Auditoria** | **Cadeia Forense Imutável (`ForensicCustodyLog`)** encadeada por hash criptográfico com verificação contínua de integridade (`verify_chain_integrity`), além de cabeçalhos `CSP`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy` e `Permissions-Policy`. | `Chain of Custody` · `Defense in Depth` |

### Governança Ativa na Central de Segurança
- **Correlação Comportamental (`ThreatCorrelator`)**: correlaciona múltiplos eventos por IP em janela deslizante para escalonar incidentes coordenados.
- **Playbooks SOAR Reversíveis (`SoarPlaybookEngine`)**: suporta modo `dry_run`, aprovação humana obrigatória para ações de alto impacto, proteção automática contra bloqueio de `localhost` e `rollback` reversível (`/api/security/soar/rollback`).
- **Controle de Acesso & Anti-Brute-Force (`AdminAccessControl`)**: bloqueio progressivo por falhas repetidas e autorização explícita nas rotas `/api/security/*`.
- **Inventário de Dependências SCA / SBOM (`/api/security/sca`)**: auditoria de pacotes instalados diretamente pela Central de Segurança na interface.

> Documentação detalhada adicional: [`docs/FRAUD_ENGINE_2_0.md`](docs/FRAUD_ENGINE_2_0.md) · [`docs/LINKEDIN_INTEGRATION.md`](docs/LINKEDIN_INTEGRATION.md) · [`docs/MATHEMATICS.md`](docs/MATHEMATICS.md)

---

## 4. Arquitetura do Projeto

```text
SISTEMA-DE-BUSCA-DE-VAGAS/
├── app.py                          # Servidor Flask (Waitress/Gunicorn), WAF autônomo e APIs REST
├── templates/index.html            # Interface Full-Stack Flask (paridade total com docs/)
├── static/                         # Design system CSS Elite Edition e controlador JS Flask
├── services/
│   ├── resume_parser.py            # Extração PDF/DOCX/texto, catálogo de skills e plano de melhoria ATS
│   ├── job_sources.py              # Coleta paralela + cache compartilhado L1/L2 SQLite WAL
│   ├── rate_limiter.py             # Rate limiter por IP/rota com cabeçalho Retry-After
│   ├── job_matcher.py              # Matching TF-IDF, grafo de skills, salários e trilhas de cursos
│   ├── career_copilot.py           # Bullet Quantizer XYZ, Simulador 5 ATS, Cover Letter, Salários e Q&A
│   ├── application_engine.py       # Adaptação profunda por vaga, candidatura em lote e histórico JSONL
│   ├── security_ai.py              # Motor autônomo de detecção de invasões e relatórios de auditoria
│   ├── employability/              # Blueprint: Simulador ATS, Skills Gap, Perfil Mestre e Tracker SQLite
│   └── linkedin_cv/                # Blueprint: OAuth PKCE, criptografia de tokens, LGPD e export PDF/DOCX
├── security_platform/              # Regras OWASP/MITRE, cadeia forense, correlator, SOAR, RBAC e SCA
├── docs/                           # Versão 100% estática (GitHub Pages) com Web Workers, i18n e Antifraude 2.0
└── tests/                          # Suíte automatizada Python (unittest) e testes ES em docs/tests/
```

---

## 5. Principais Endpoints da API (Flask)

| Categoria | Endpoints |
| :--- | :--- |
| **Análise & Busca** | `POST /api/analyze` · `POST /api/analyze-text` · `POST /api/search` · `GET /api/live-jobs` · `POST /api/compare-job` · `POST /api/improve-resume` |
| **Candidatura Adaptada** | `POST /api/applications/prepare-batch` · `POST /api/applications/export-pdf` · `POST /api/applications/submit` · `GET /api/applications/history` |
| **Career Copilot** | `POST /api/copilot/quantize-bullet` · `POST /api/copilot/ats-matrix` · `POST /api/copilot/cover-letter` · `POST /api/copilot/salary-benchmark` · `POST /api/copilot/application-qa` |
| **CV Builder & Empregabilidade** | `/api/cv/generate` · `/api/cv/export` · `/api/employability/ats-simulate` · `/api/employability/skills-gap` · `/api/employability/opportunities` · `/api/employability/dashboard` |
| **Defesa Cibernética & Saúde** | `GET /api/health` · `GET /api/system/capabilities` · `GET /api/security/dashboard` · `GET /api/security/sca` · `POST /api/security/scan-file` · `POST /api/security/soar/rollback` |

---

## 6. Como Executar e Testar

### Execução Rápida (Windows — 1 Clique)
Dê duplo clique em **`iniciar_vagamatch.bat`** para iniciar o servidor de produção (`Waitress`) e abrir automaticamente `http://127.0.0.1:5000`.

### Via Terminal (PowerShell)
```powershell
.\.venv\Scripts\python.exe app.py
```

### Executar Testes Automatizados
- **Suíte Backend Python (39 testes — Matching, ATS, Candidatura em Lote, Copilot, Empregabilidade, LinkedIn/LGPD e Defesa Cibernética):**
  ```powershell
  .\.venv\Scripts\python.exe -m unittest discover -s tests -v
  ```
- **Suíte Frontend ES Modules (`docs/`):**
  ```powershell
  .\.venv\Scripts\python.exe -m http.server 8080 -d docs
  ```
  Abra `http://127.0.0.1:8080/tests/test-runner.html`, `v2-runner.html` ou `fraud-runner.html`.

### Publicação Estática no GitHub Pages (`docs/`)
1. Envie o repositório para o GitHub (`git push`).
2. Em **Settings → Pages**, selecione **GitHub Actions** ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)) ou **Deploy from a branch** (`main` / `/docs`).
3. Em cerca de 1 minuto a versão 100% no navegador estará disponível online.
