# Contributing to DemoStacker

Thanks for helping improve DemoStacker Community Edition.

## Development

```bash
npm install
npm run dev
```

See [docs/self-hosting.md](docs/self-hosting.md) for a full Supabase-backed setup.

## Guidelines

- Keep Community Edition free of proprietary Cloud-only modules (AI assist, etc.).
- Prefer feature flags on `organizations.features` for optional CE capabilities.
- Do not commit secrets (`.env`, service-role keys, Stripe keys).
- Match existing TypeScript, i18n, and design-token patterns.

## License

By contributing, you agree that your contributions are licensed under the
Apache License 2.0 (see [LICENSE](LICENSE)).
