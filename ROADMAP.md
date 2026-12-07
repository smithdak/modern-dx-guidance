# Roadmap

This document outlines the public roadmap for **Modern DX Guidance** (`modern-dx-guidance`). Priorities are guided by platform deprecations, regulatory shifts, and community contributions while preserving our zero-dependency, offline-first architecture.

## v1.0 — Public Open-Source Launch

- **Open-Source Hygiene & Governance**: Automated neutrality validation in `npm run validate`, complete npm repository metadata, community health files, and GitHub issue/PR templates.
- **Expanded Legacy Scanner & Reporters**: 30+ deterministic legacy-pattern rules with `dropWhen` false-positive guards, Modernization Score grading, Markdown summaries, and SARIF 2.1.0 output for GitHub Code Scanning.
- **Offline Stack Detector (`doctor`)**: Project stack classification across DXP, commerce, analytics, CDP, personalization, privacy, and CRM domains with `.mdgrc` profile and guide recommendations.
- **Reproducible Benchmark Suite (`evals/`)**: Offline deterministic task fixtures and calibration runner verifying guided vs. baseline compliance.
- **CI/CD, Reusable Action & Static Docs**: Cross-platform GitHub Actions CI, reusable `action.yml`, weekly automated `sync:web` PRs, social preview assets, and a static GitHub Pages catalog explorer (`docs/`).

## v1.1 — Community Rule Packs & Ecosystem Extensions

- **Community Scanner Rule Contributions**: Streamlined contribution workflow for high-precision legacy rules across emerging composable DXP and commerce SDK migrations.
- **Extended Stack Detection Profiles**: Deeper framework and multi-package monorepo heuristics for Next.js App Router, React Router, Astro, and edge runtime middleware.
- **Cross-Ecosystem Manifest Verification**: Automated schema checks across all supported coding-agent marketplaces and CLI plugins.

## v1.2+ — Multi-Agent Benchmarks & Continuous Freshness

- **Multi-Agent Benchmark Expansion**: Expanded offline evaluation tasks covering multi-file migrations, consent enforcement, and webhook idempotency verification.
- **Quarterly Corpus Freshness Cadence**: Scheduled `last-verified` guide audits against official DXP, commerce, Martech, and privacy documentation.
- **Automated Upstream Web Sync**: Ongoing weekly `npm run sync:web` synchronization with upstream `modern-web-guidance` releases.
