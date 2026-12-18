# Prospector

[![CI](https://github.com/daviandradedev/prospector/actions/workflows/ci.yml/badge.svg)](https://github.com/daviandradedev/prospector/actions/workflows/ci.yml)

**Production:** https://prospector.daviandrade.dev  
**Shared UI Kit:** [`@daviandrade/ui`](https://ui.daviandrade.dev)  
**Authentication Hub:** https://auth.daviandrade.dev

---

## English

### Overview

**Prospector** is a GitLab-inspired prospecting CRM and lead-discovery workspace built to find local service businesses on Google Maps, audit their public websites and developer/agency credits, and organize human-in-the-loop WhatsApp outreach without spam or automation bans.

Unauthenticated visitors can explore the full interface with pre-populated fictional demo data in memory (zero database writes). Signing in via the shared `auth.daviandrade.dev` SSO hub isolates each user's real clients, tags, and activity timeline in Neon Postgres.

### Key Capabilities

- **Google Places API (New) Scanner (`POST /api/scan`):** searches service businesses by city, neighborhood, and high-conversion service niches while filtering out e-commerce stores, restaurants, and retail.
- **SSRF-Safe Website & Agency Auditor (`POST /api/leads/[id]/audit`):** inspects public HTML to classify `no_site`, `social_only` (Instagram/Facebook/Linktree), `site_outdated`, `agency_monthly`, or `has_site`, detects footer developer/agency credits, and scans public agency pages for recurring monthly-fee signals.
- **GitLab-Style Pipeline Board & Responsive List:** 8-stage board with collapsible sidebar, multi-tag filtering, campaign groups, follow-up overdue alerts (`3+ days`), container-query responsive table, and inner-only scrolling on desktop.
- **Human-in-the-Loop WhatsApp Outreach:** generates tailored outreach and 3-day / 7-day follow-up drafts with one-click copy and `wa.me` handoff. Never auto-sends messages.
- **Bilingual & Accessible:** full PT/EN dictionary, light/dark themes, `@daviandrade/ui` shell primitives, and WCAG 2.2 AA verified with `eslint-plugin-jsx-a11y` and `axe-core`.

### Architecture Decisions

1. **Official Google Places API (New) over headless scraping:** avoids brittle DOM scrapers, CAPTCHAs, and IP blocks while guaranteeing structured ratings, review counts, phone numbers, and website URLs.
2. **Dual Postgres connection pools (`DATABASE_URL` + `AUTH_DATABASE_URL`):** keeps shared SSO session tables cleanly decoupled from Prospector domain tables (`prospector_*`), with idempotent schema initialization on first write.
3. **SSRF-hardened website auditor with strict timeouts:** validates schemes, rejects private/link-local IPv4/IPv6 ranges before fetching, enforces a 6-second abort controller, and caps body reads so slow or hostile targets never stall API routes.
4. **Zero-write visitor mode in memory:** unauthenticated visitors get an immediately usable workspace without mutating production tables; every write route enforces a `401 AUTH_REQUIRED` guard on the server.
5. **Human-in-the-loop outreach only:** deliberately omits WhatsApp automation APIs to stay compliant with Meta policies, preserve high reply rates, and keep human judgment on every message.

### Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict)
- Tailwind CSS v4, `@daviandrade/ui`, `@fontsource-variable` (local fonts), Lucide Icons, Sonner
- Neon Postgres (`pg` + `@vercel/functions`), Better Auth (`oneTimeToken` + `bearer` SSO), Zod
- Vitest, Testing Library, `axe-core`, ESLint (`jsx-a11y` strict)

### Local Setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Runs on `http://localhost:3900`.

### Scripts

```bash
pnpm dev
pnpm check-types
pnpm lint
pnpm test
pnpm build
```

---

## Português

### Visão geral

O **Prospector** é um CRM de prospecção inspirado no GitLab criado para encontrar estabelecimentos e profissionais de serviço no Google Maps, auditar sites públicos e créditos de agências no rodapé e organizar abordagens 100% manuais no WhatsApp.

Visitantes sem login podem testar todo o painel imediatamente com dados fictícios em memória (sem gravar nada no banco). Ao entrar pelo hub único `auth.daviandrade.dev`, cada usuário tem seus clientes, etiquetas e histórico salvos de forma isolada no Neon Postgres.

### Principais recursos

- **Scanner oficial Google Places API (New) (`POST /api/scan`):** busca negócios de serviço por cidade, bairro e nicho de alta conversão, descartando automaticamente e-commerces, restaurantes, lanchonetes e varejo.
- **Auditor público de sites e agências (`POST /api/leads/[id]/audit`):** protege contra SSRF, classifica `Sem site`, `Só Linktree / Redes`, `Site antigo / lento`, `Agência c/ mensalidade` ou `Com site`, identifica créditos no rodapé e analisa páginas públicas da agência em busca de cobrança recorrente.
- **Quadro estilo GitLab + Lista responsiva:** funil em 8 etapas com menu lateral retrátil, filtros combinados, etiquetas coloridas, grupos de campanha, alerta de follow-up vencido (`3+ dias`) e tabela adaptável via container queries.
- **Abordagem 100% manual no WhatsApp:** gera mensagens sob medida (abordagem inicial e follow-ups de 3 e 7 dias) com cópia em 1 clique e abertura direta no `wa.me`, sem envio automático.
- **Bilíngue e acessível:** interface completa em PT/EN, tema claro e escuro, componentes compartilhados `@daviandrade/ui` e conformidade WCAG 2.2 AA verificada com `jsx-a11y` e `axe-core`.

### Decisões de arquitetura

1. **Google Places API (New) oficial em vez de scraping:** elimina bloqueios de CAPTCHA e fragilidade de seletores, entregando notas, avaliações, telefone e website estruturados.
2. **Pools separados de Postgres (`DATABASE_URL` + `AUTH_DATABASE_URL`):** mantém as tabelas de autenticação compartilhada desacopladas das tabelas `prospector_*`, com criação idempotente do schema.
3. **Auditor protegido contra SSRF e timeouts:** valida protocolo, bloqueia faixas privadas/locais de IPv4/IPv6 antes da requisição, aplica timeout de 6s e limita leitura de HTML para proteger as rotas da API.
4. **Modo visitante sem escrita no banco:** permite testar toda a experiência em memória sem poluir dados de produção, enquanto o backend exige sessão válida (`401 AUTH_REQUIRED`) em todas as rotas de escrita.
5. **Envio estritamente manual:** evita automações no WhatsApp para respeitar as políticas da Meta e manter abordagens humanas de alta conversão.

### Como rodar localmente

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Disponível em `http://localhost:3900`.
