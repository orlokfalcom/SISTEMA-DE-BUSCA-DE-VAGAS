# VagaPulse — Elite Edition Design System

Sistema de design SaaS para inteligência de carreira e empregabilidade, aplicado com paridade integral em `docs/styles.css` (GitHub Pages) e `static/styles.css` (Flask).

## 1. Tokens de Cor

| Token | Dark Mode (Padrão) | Light Mode | Uso |
| :--- | :--- | :--- | :--- |
| `--background` / `--bg` | `#050B19` | `#F5F7FC` | Fundo principal da aplicação |
| `--surface` / `--bg-card` | `#101B33` | `#FFFFFF` | Cartões, modais e superfícies primárias |
| `--surface-secondary` / `--bg-elevated` | `#162544` | `#EEF2FA` | Superfícies elevadas, chips e hover |
| `--primary` | `#635BFF` | `#635BFF` | Ação primária, foco e item ativo |
| `--primary-light` | `#398BFF` | `#2563EB` | Gradientes e realce secundário |
| `--accent` | `#00CFFF` | `#0284C7` | Detalhes luminosos e destaques técnicos |
| `--success` | `#10D6A0` | `#059669` | Alta compatibilidade ATS, verificado, aprovado |
| `--warning` | `#FFB547` | `#D97706` | Risco moderado, follow-up, atenção |
| `--danger` | `#FF5470` | `#E11D48` | Alto risco, erro, reprovado |
| `--text-primary` | `#F7F9FF` | `#0B132B` | Títulos e valores principais |
| `--text-secondary` | `#A9B7D0` | `#475569` | Descrições e metadados |
| `--border` | `rgba(130, 160, 220, 0.18)` | `rgba(15, 23, 42, 0.10)` | Contornos sutis de cartões e divisores |

## 2. Tipografia
- **Interface e Títulos**: `Inter` (pesos `400`, `500`, `600`, `700`), com `font-feature-settings: "cv02", "cv03", "cv04", "cv11"`.
- **Dados Tabulares e Badges**: `JetBrains Mono` com `font-variant-numeric: tabular-nums`.

## 3. Componentes Reutilizáveis
- **Topbar & Navegação Elite**: `.topbar`, `.brand-mark` (gradiente `--elite-gradient`), `.notif-btn-wrap` / `.notif-popover`, `.cmd-trigger-btn`.
- **Sidebar Inteligente 10 Seções**: `.elite-workspace-shell`, `.elite-nav-sidebar`, `.elite-nav-item.active` (desktop `222px`, recolhida/tablet `64px`, mobile bottom nav `.mobile-bottom-nav`).
- **Hero Search Multi-Critério**: `.hero-search-bar`, `.hero-quick-tags`.
- **Dashboard Executivo**: `.exec-kpi-strip`, `.exec-kpi-card`, `.exec-dist-bar`, `.radial-gauge`.
- **Central de Vagas**: `.jobs-grid` (Grade e `.view-list`), `.job-card` (com faixa lateral semântica `.band-high/.band-mid/.band-low`), `.company-avatar`.
- **Kanban 7 Estágios**: `.kanban-board.kanban-7-cols`, `.kanban-col[data-stage]` com Drag & Drop (`.drag-target`, `.is-dragging`) e `.kanban-funnel-bar`.
- **Painel Antifraude 5 Níveis**: `.fraud-hero-card`, `.fraud-verdict-badge`, `.fraud-pillars-grid`, `.fraud-signal-item`.
- **Career Intelligence (Radar)**: `.radar-shell`, `.radar-svg-card`, `.career-goal-row`.
- **Acessibilidade (WCAG 2.2 AA)**: anéis `:focus-visible`, Focus Trap + retorno de foco (`docs/js/ui/modal_a11y.js` e `static/ui_helpers.js`), suporte a `prefers-reduced-motion` e suporte completo a RTL (`ar`, `he`, `fa`, `ur`).
