# Third-Party Notices

This repository distributes **Modern DX Guidance** alongside a vendored copy of **Modern Web Guidance** (`modern-web-guidance`) so coding agents and enterprise delivery teams can install and run both skill suites offline from a single package.

## Modern Web Guidance (`vendor/modern-web-guidance/` & `skills/modern-web-guidance/`)

- **Upstream Project**: [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance)
- **Authors / Stewards**: Google Chrome, Microsoft Edge, Mozilla Firefox, and MDN teams, alongside the web development community.
- **Code License**: Software code under `vendor/modern-web-guidance/skill/` and `skills/modern-web-guidance/` is licensed under the **Apache License 2.0** (see [`vendor/modern-web-guidance/LICENSE`](vendor/modern-web-guidance/LICENSE)).
- **Guide Content License**: Documentation and guide content under `vendor/modern-web-guidance/skill/guides/` and `skills/modern-web-guidance/guides/` are licensed under **Creative Commons Attribution 4.0 International (CC-BY 4.0)** ([https://creativecommons.org/licenses/by/4.0/](https://creativecommons.org/licenses/by/4.0/)).
- **Derived Specifications & Documentation**: Portions of the vendored web documentation are derived from [MDN Web Docs](https://developer.mozilla.org/) by Mozilla Contributors and [W3C](https://www.w3.org/), [WHATWG](https://whatwg.org), and [IETF](https://www.ietf.org) specifications.
- **Bundled Upstream Dependency Notices**: Preserved verbatim in [`vendor/modern-web-guidance/THIRD_PARTY_NOTICES`](vendor/modern-web-guidance/THIRD_PARTY_NOTICES) and copied to `skills/modern-web-guidance/THIRD_PARTY_NOTICES` on build.

## Schibsted Grotesk & JetBrains Mono Webfonts (`docs/fonts/`)

- **Schibsted Grotesk**: [Schibsted / Google Fonts](https://fonts.google.com/specimen/Schibsted+Grotesk), licensed under SIL Open Font License 1.1 (OFL-1.1).
- **JetBrains Mono**: [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono), licensed under SIL Open Font License 1.1 (OFL-1.1).
- **Self-Hosting**: Both variable WOFF2 families are stored locally in `docs/fonts/` so the static documentation explorer operates without third-party CDN requests.
