# DemoStacker review rules
Apply these to every pull request, whichever tool or person wrote it.
Full contributor standards live in /CLAUDE.md and docs/DESIGN_SYSTEM.md.
## Flag as must-fix
1. No hard-coded colours in components. Use design-system CSS tokens
 such as var(--primary), var(--green), var(--green-soft), var(--panel).
 Never hex, rgb or named colour literals.
2. No English-only user-facing text. New text must use t('namespace.key')
 and exist in all six locale files in lib/i18n/locales/ (en, es, fr, it, ja, ko).
3. No secrets or personal data. Never commit API keys or tokens, and never
 log user emails, tokens or session objects.
