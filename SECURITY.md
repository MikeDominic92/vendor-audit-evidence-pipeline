# Security Policy

## Scope

VendorAuditAI is a clean-room demonstration of evidence-grounded vendor review. It processes only the synthetic packets in `golden/cases/` or text you type into your own browser. Nothing leaves the browser build: the production CSP sets `connect-src 'self'` and the Playwright suite fails on any cross-origin request.

## What this repository guarantees

- **No secrets.** No API keys, tokens or credentials are committed. The Tines story uses `<<CREDENTIAL.*>>` and `<<RESOURCE.*>>` placeholders, and its webhook secret is the literal `replace-on-import`. CI runs `gitleaks git --log-opts="--all"` against full history.
- **No real organizations or people.** Vendors use RFC 2606 `.invalid` domains; auditor and tester firm names are fictional and marked as such in every packet.
- **No proprietary questionnaire content.** All 40 questions are self-authored; controls are cited by public identifier only. `scripts/check_confidentiality.py` enforces this with an encoded denylist on every file and on the built `frontend/dist`.
- **No sourcemaps shipped.** `build.sourcemap` is `false` and the checker fails on any `.map` file or `sourceMappingURL` comment in `dist/`.

## Threat model of the gate itself

The verbatim gate defends a scoring pipeline against an untrusted extractor and untrusted vendor text. It is deliberately fail-closed: a false positive in the injection detector costs a vendor score points (the row is routed to a human), never a false "met". Known limits are documented in `docs/ARCHITECTURE.md` (for example, a directive split across four or more lines with blank padding still joins, but an instruction phrased without any of the detector's verbs is treated as ordinary text and must still pass the anchor and wording checks to count).

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting on this repository (Security tab, "Report a vulnerability"). Do not open a public issue for a bypass of the verbatim gate or the injection detector; include a minimal packet and claim that reproduces it. Expect an acknowledgement within five business days.
