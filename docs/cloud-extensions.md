# Cloud extensions (open core)

DemoStacker is open core. This repo (Apache-2.0) holds the whole product,
including the **UI** for Cloud-only features. The proprietary **logic** behind
those features runs only on DemoStacker Cloud.

| In this repo (public) | In `demostacker-cloud` (private) |
|---|---|
| Buttons, panels and upgrade prompts (`components/cloud/AiAssistGate.tsx`) | Prompts, model calls, orchestration |
| Client wrappers that call an endpoint by name (`lib/studio/ai-client.ts`) | The real Supabase Edge Functions with those names |
| Entitlements (`my_entitlements()`, `useOrg().hasFeature('aiAssist')`) | Provider keys (`ANTHROPIC_API_KEY`) as Supabase secrets |
| **Stub** Edge Functions that answer `501 AI_NOT_AVAILABLE` | CI that deploys to the Cloud Supabase project |

## How it is deployed

1. The Cloud project gets this repo's migrations and Edge Functions, stubs included.
2. The private repo then deploys functions with the **same names** to the Cloud
   project only, replacing the stubs there.
3. Self-hosted projects keep the stubs. The AI UI is hidden outside the Cloud
   edition (`isCloudEdition()`), and a direct call gets `501`.

Private code never ships to browsers: the client only knows the function name
and the JSON contract below.

## Contract: `generate-demo-steps`

`POST /functions/v1/generate-demo-steps`, with the caller's Supabase JWT.

Request:

```json
{ "demoId": "uuid", "steps": [{ "stepId": "s1", "imageUrl": "https://…" }] }
```

Success `200`:

```json
{ "steps": [{ "stepId": "s1", "title": "…", "caption": "…", "hotspots": [{ "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.1 }] }] }
```

Hotspot rects are normalized to `0..1`. Every field except `stepId` is optional.

Errors return `{ "error": "<message>", "code": "<CODE>" }`:

| Status | `code` | Meaning |
|---|---|---|
| 400 | — | Bad request (`steps[]` missing) |
| 403 | `AI_NOT_ENTITLED` | The caller's org isn't on a trial/paid plan and has no `aiAssist` flag |
| 501 | `AI_NOT_AVAILABLE` | This deployment has no AI backend (Community Edition stub) |

Both implementations must run the same entitlement check before doing any work.

## Adding a new Cloud-only feature

1. Define the endpoint name and JSON contract here.
2. In this repo: add the UI behind a gate, a client wrapper that maps error codes
   to i18n keys (all six locales), and a stub function that answers `501`.
3. In `demostacker-cloud`: implement the function with the same name and deploy it.
