# Implementation Plan: MacroBrief — V1

Source spec: `SPEC.md`

## Overview
Build `MacroBrief`, a zero-cost, mobile-first dual-perspective macro & financial research PWA hosted on GitHub Pages with automated daily updates via GitHub Actions. The system cleanly separates Python ingestion/import (`pipeline/ingest.py`, `pipeline/import_drop.py`), deterministic + optional free-tier Gemini analysis (`pipeline/analyze.py`), and an editorial financial-newspaper React/TypeScript/Tailwind PWA (`web/`).

## Architecture Decisions
- **Static JSON bundle (`web/public/data/site-bundle.json`)**: Zero backend/database server costs; instant mobile loading; works offline once cached.
- **Per-source failure isolation**: Each source adapter runs concurrently and records explicit status (`ok` / `error` + item count) into `site-bundle.json` so one flaky source never blocks a daily update.
- **Graceful zero-key analysis**: `pipeline/analyze.py` produces real bilingual topic clustering, metric extraction, and Wall Street vs. China Official dual-perspective cards with zero API keys, and automatically upgrades summaries when `GEMINI_API_KEY` (free tier) is present.
- **Editorial financial-brief UI (no AI purple gradients)**: Warm newsprint light surface (`#FAF8F4`) + comfortable dark ink mode (`#111318`), semantic camp accents (Wall Street Deep Navy `#1D4ED8` vs. CCTV Crimson `#B91C1C`), mobile-first sticky bottom 4-tab bar + PWA manifest (`Add to Home Screen`).
- **GitHub Pages relative base path (`base: './'`)**: Works seamlessly on any `https://<user>.github.io/<repo>/` URL or local preview without hardcoding repo name.

## Task List

### Phase 1: Python Pipeline & Data Contract
- [ ] Task 1: Define `data/sources.json`, `pipeline/models.py`, and `pipeline/requirements.txt`
- [ ] Task 2: Build concurrent multi-source `pipeline/ingest.py` (RSS + CCTV JSONP + MS HTML) and `pipeline/import_drop.py` (inbox PDF/MD + specials MD)
- [ ] Task 3: Build `pipeline/analyze.py` (topic clustering, Wall Street vs. CCTV dual-perspective pairing, optional free Gemini API summarizer, `site-bundle.json` exporter) and `pipeline/tests/test_pipeline.py`

### Checkpoint 1: Pipeline Verified
- [ ] `python -m pytest pipeline/tests -v` passes 100%
- [ ] Live run `python -m pipeline.ingest && python -m pipeline.import_drop && python -m pipeline.analyze` produces real Wall Street + CCTV data & dual-perspective cards

### Phase 2: Mobile-First Editorial PWA (`web/`)
- [ ] Task 4: Scaffold `web/` (React 19 + Vite + TypeScript strict + Tailwind CSS + Vitest + PWA manifest & SVG icons)
- [ ] Task 5: Build modular UI components (`Header`, `BottomNav`, `DualViewCard`, `SourceCard`, `SpecialCard`, `DetailDrawer`, `FilterBar`, `HealthStatusBanner`) with WCAG AA contrast, keyboard navigation, bookmarks (`localStorage`), and dark/light theme
- [ ] Task 6: Write `web/src/__tests__/App.test.tsx` covering all 4 tabs, topic filtering, search, bookmarks, empty states, and theme switching

### Checkpoint 2: Frontend Verified
- [ ] `npm --prefix web run typecheck && npm --prefix web test -- --run && npm --prefix web run build` passes cleanly
- [ ] Visual & layout inspection at mobile (390x844) and desktop (1440x900) confirms zero horizontal overflow and zero console errors

### Phase 3: Automation & Delivery
- [ ] Task 7: Add `.github/workflows/daily-update.yml` (daily 07:30 CST cron + manual dispatch + GitHub Pages deploy), `.gitignore`, and concise `README.md` with 3-step GitHub Pages activation guide

## Risks and Mitigations
| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Upstream HTML/RSS structure changes | Medium | Per-source error isolation + status transparency banner in UI + unit-tested parsers |
| No `GEMINI_API_KEY` configured | Low | Full deterministic rule-based bilingual clustering, data-point extraction, and dual-perspective pairing works out of the box |
| GitHub Pages sub-path asset 404s | Medium | Use `base: './'` in `vite.config.ts` and relative `./data/site-bundle.json` fetch |
