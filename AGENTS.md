# AGENTS.md

## Project
`MacroBrief` is a personal, mobile-first dual-perspective macro & financial research briefing website hosted as a zero-cost static PWA. It aggregates clean public official sources from Wall Street giants (Goldman Sachs, J.P. Morgan, Morgan Stanley, BlackRock BII, Bridgewater) and authoritative Chinese sources (CCTV Finance/Economy, NBS, PBOC), supports local PDF/URL/Google Docs imports, and produces structured "Wall Street vs. China/CCTV" comparative briefs.

## Commands (agents may run these without asking)
- Python pipeline test: `python -m pytest pipeline/tests -q`
- Run live public source ingest: `python -m pipeline.ingest`
- Run dual-perspective analyzer: `python -m pipeline.analyze`
- Import local PDF/Markdown/Google Doc drop: `python -m pipeline.import_drop`
- Web install: `npm --prefix web ci`
- Web unit test: `npm --prefix web test -- --run`
- Web typecheck: `npm --prefix web run typecheck`
- Web build: `npm --prefix web run build`
- Web dev server: `npm --prefix web run dev`

## Ownership (for parallel `/swarm` lanes)
- `pipeline/` → Python source ingestion, normalization, deduplication, PDF/Markdown import, and dual-perspective analysis scripts
- `web/` → Mobile-first React + TypeScript + Vite PWA frontend
- `content/` → User-dropped PDFs/Markdown (`content/inbox/`) and hand-curated/Antigravity deep-dive briefs (`content/specials/`)
- `data/` → Generated normalized JSON datasets consumed by `web/` (written by pipeline scripts only, never hand-edited unless fixing schema fixtures)
- `.github/workflows/` → Scheduled daily ingest/build/deploy workflow (ask user before altering deployment targets)

## Done means
- All relevant tests (`pytest` and/or `vitest`), TypeScript typecheck, and production build pass **without deleting or weakening existing assertions**
- Every item published into `data/` carries a verifiable source `url`, `published_at`, and `source_name` — never invent numbers, dates, or quotes
- Report cites repo-relative paths + 1-based line numbers and pastes the last 20 lines of verification command output

## Never
- Never commit API keys, tokens, cookies, or `.env*` files
- Never scrape login-gated, paywalled, or CAPTCHA-protected institutional portals
- Never invent financial metrics, forecasts, or citations — mark missing items `not measured` / `原文未披露`
- Never push to a remote or deploy without explicit user confirmation
