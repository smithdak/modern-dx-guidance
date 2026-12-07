# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-06

### Added
- Authoritative guidance corpus of **52 DX guides across 11 categories** covering composable DXP, enterprise commerce, analytics/sGTM, CDPs, personalization/feature flags, privacy/consent, CRM/webhooks, technical SEO/feeds, and agency consulting lifecycle governance.
- Zero-dependency hybrid retrieval engine (`BM25 + TF-IDF cosine + Reciprocal Rank Fusion k=60`) with `.mdgrc` delivery profile policy support (`enterprise`, `composable`, `standard`) and `previewFeature` gating.
- Deterministic `legacy-scan` pattern scanner expanded to **30 rules** with `keepWhen`/`dropWhen` false-positive guards, modernization scoring, and `--format text|json|markdown|sarif` (SARIF 2.1.0), `--output`, and `--fail-on-findings` reporters.
- Offline `doctor` stack auto-detector and guide/profile recommender in `modern-dx-guidance doctor`.
- Reproducible `evals/` benchmark harness (12 tasks across 8 domains, 24 baseline/golden fixtures, deterministic grader, `npm run eval:calibrate`, and `evals/results.json`).
- Automated open-source neutrality gate (`validateNeutrality`) in `src/build/validate-repo.ts` (`tests/neutrality.test.ts`) and repository OSS metadata (`repository`, `homepage`, `bugs`) in `package.json`.
- Vendored upstream GoogleChrome `modern-web-guidance` bundle (214 web platform guides) synchronized via `npm run sync:web` with SHA-512 integrity verification and `THIRD_PARTY_NOTICES.md`.
- Six distributable skill packs (`modern-dx-guidance`, `modern-web-guidance`, `dxp-platform-architecture`, `composable-commerce-checkout`, `martech-privacy-telemetry`, `agency-consulting-operations`) and 12 packaging manifests/policies across 10 agent ecosystems.
- GitHub Actions CI matrix, weekly upstream `sync-web` PR automation, tag-triggered `release.yml` (`npm publish --provenance`), reusable `action.yml`, and community health files (`SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `ROADMAP.md`, PR/Issue templates).
- `1280x640` social preview assets (`assets/social-preview.{svg,png}`) and zero-dependency static GitHub Pages explorer (`docs/` built via `npm run build:docs`).
- Native Node.js `>= 22` TypeScript build, validation, and `node:test` preflight pipeline with zero external runtime dependencies.

[Unreleased]: https://github.com/smithdak/modern-dx-guidance/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/smithdak/modern-dx-guidance/releases/tag/v1.0.0
