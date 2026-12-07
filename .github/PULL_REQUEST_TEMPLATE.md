## Summary

<!-- Briefly describe what this pull request changes and why. -->

## Related Issue(s)

<!-- Link any related issues (e.g., Fixes #123). -->

## Type of Change

- [ ] New or updated guidance document (`guides/`)
- [ ] Legacy scanner rule or reporter (`src/legacy-scan/`)
- [ ] CLI / RAG / build / validation tooling (`src/`)
- [ ] Standalone skill pack (`skills-src/`)
- [ ] Evaluation suite, CI workflow, or documentation

## Verification Checklist

Please confirm all items below before requesting review:

- [ ] Ran `npm run preflight` (`npm run build && npm run validate && npm test`) and confirmed all checks pass with `skills/` synchronized (no manual edits under `skills/`).
- [ ] Ran `npm run eval:calibrate -- --check` (if applicable) and verified calibration parity.
- [ ] Preserved **zero external npm dependencies** (`"dependencies"` and `"devDependencies"` remain empty/absent in `package.json`).
- [ ] Obeyed `tsconfig.json` constraints (`erasableSyntaxOnly: true`, `strict: true`, explicit relative `.ts` imports).
- [ ] Confirmed **100% open-source neutrality** (no employer, client, private-domain, internal tool, or personal filesystem path leaks).
- [ ] Maintained the **strict engineering scope boundary** (no non-coding MarOps workflows in guides or skill triggers).
