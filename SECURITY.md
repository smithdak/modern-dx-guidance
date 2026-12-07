# Security Policy

## Supported Versions

Security fixes and guidance-corpus integrity updates are provided for the current major release line:

| Version | Supported |
| :--- | :--- |
| `1.x` | Yes |
| `< 1.0` | No |

## Scope

This policy covers:
- The `modern-dx-guidance` CLI (`src/cli/`, `skills/modern-dx-guidance/modern-dx.mjs`), including local search, retrieval, and project configuration resolution (`.mdgrc`).
- The deterministic legacy-pattern scanner (`src/legacy-scan/`) and its SARIF/Markdown/JSON reporters.
- The vendored `modern-web-guidance` synchronization and integrity verification script (`src/build/sync-web.ts`).
- The packaged skill packs and distribution manifests under `skills/`, `plugin.json`, and ecosystem plugin directories.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues or pull requests.

Instead, submit a private report via **GitHub Security Advisories**:
- [Report a vulnerability on GitHub](https://github.com/smithdak/modern-dx-guidance/security/advisories/new)

When submitting a report, please include:
1. A clear description of the vulnerability and affected component (CLI, installer, `legacy-scan`, `sync:web`, or packaging manifest).
2. Minimal reproduction steps or a proof of concept.
3. Expected vs. actual behavior and potential impact (for example: path traversal during skill installation, command injection, integrity bypass, or arbitrary file write).

## Response Targets

- **Acknowledgment**: Within 3 business days of receiving a private advisory report.
- **Triage & Assessment**: Within 7 business days with severity classification and remediation plan.
- **Fix & Disclosure**: Coordinated patch release on the `1.x` line followed by a public advisory once a release is available.
