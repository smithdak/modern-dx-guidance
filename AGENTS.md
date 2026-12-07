# AGENTS.md — Coding Agent Instructions for `modern-dx-guidance`

This repository builds and distributes **Modern DX Guidance**, an offline-first guidance corpus, legacy-pattern scanner, and multi-agent skill suite for modern digital experience and agentic engineering across composable DXP, commerce, and privacy-first Martech.

## Repository Architecture

- `src/core/` — Category definitions, `.mdgrc` config resolution, YAML frontmatter parser, `GUIDE_REF` macro expander, and runtime data-dir/version helpers.
- `src/rag/` — Hybrid retrieval engine (`BM25 + TF-IDF cosine + Reciprocal Rank Fusion k=60`), guide loader, and `.mdgrc`-gated `retrieveUseCase`.
- `src/legacy-scan/` — Deterministic scanner detecting deprecated DXP, commerce, and Martech patterns with `keepWhen`/`dropWhen` context rules.
- `src/cli/` — Zero-dependency CLI (`modern-dx.ts`, `installer.ts`, `skills-runner.ts`, `args.ts`, `version.ts`).
- `src/build/` — Build pipeline (`build-dist.ts`), upstream web sync (`sync-web.ts`), and repository integrity validator (`validate-repo.ts`).
- `guides/` — Authoritative Markdown source guides (`11` categories, `52` guides) plus `guides/modern-dx-guidance/SKILL.md`.
- `skills-src/` — Source standalone skill packs (`dxp-platform-architecture`, `composable-commerce-checkout`, `martech-privacy-telemetry`, `agency-consulting-operations`).
- `vendor/modern-web-guidance/` — Vendored upstream `modern-web-guidance` skill bundle synced via `npm run sync:web` (`UPSTREAM.json`, `LICENSE`, `THIRD_PARTY_NOTICES`, `skill/`).
- `skills/` — Generated distributable output created by `npm run build` (**never hand-edit `skills/`**; edit `src/`, `guides/`, or `skills-src/`, or run `npm run sync:web`, and rebuild).
- `tests/` — `node:test` end-to-end and unit test suite.

## Coding Rules for Agents Working in This Repo

1. **TypeScript Constraints**:
   - Follow `tsconfig.json`: `erasableSyntaxOnly: true`, `strict: true`, `allowImportingTsExtensions: true`.
   - Use relative `.ts` import specifiers everywhere in `src/` and `tests/`.
   - Do **not** add npm runtime dependencies.
2. **Generated Files**:
   - After editing `src/`, `guides/`, or `skills-src/`, always run `npm run build` so `skills/` stays synchronized.
3. **Cross-Platform Path & Home Rules**:
   - Normalize relative paths in scanner/test assertions to POSIX forward slashes (`/`).
   - Resolve user home via `process.env.HOME || process.env.USERPROFILE || os.homedir()` so global CLI operations behave identically on Linux, macOS, and Windows.
4. **Verification Gate**:
   - Always run `npm run preflight` (`npm run build && npm run validate && npm test`) before finalizing changes.
