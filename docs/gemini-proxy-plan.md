# Gemini API key exposure — fix and proxy design

Status: **implemented in the working tree (Dec 2026), not yet deployed.**

## What happened

`vite.config.ts` mapped `GEMINI_API_KEY -> VITE_GEMINI_API_KEY` and defined
both into the client bundle. Vite inlines `VITE_*` / defined values into the
public JavaScript assets at build time, so the live Gemini API key shipped
to every visitor of findmerates.pages.dev and was readable in the built
chunks (including the main bundle and the intelligence/chat/analyzer
chunks). Google Cloud compliance flagged the key (project
voicetowebsite-com) and scheduled it for deletion.

## The fix (this change)

1. **Build config** — `vite.config.ts` no longer defines `GEMINI_API_KEY`
   or `VITE_GEMINI_API_KEY` into the client. A comment in the file warns
   against re-adding them. After this change a build cannot inline the
   Gemini key: no client code references it and nothing defines it.
2. **Client consumers** — all direct `@google/genai` browser calls were
   removed from:
   - `src/services/intelligenceService.ts`
   - `src/services/newsService.ts` (previously instantiated the SDK with
     the key at module load)
   - `src/components/GeminiChat.tsx`
   - `src/components/BestOptionAnalyzer.tsx`
   - `src/components/PredictiveBriefing.tsx`

   They now call the shared helper `src/services/geminiClient.ts`, which
   POSTs to `/api/gemini` and resolves `null` on any failure. Every caller
   keeps its pre-existing graceful fallback (static weekly briefs, live
   FRED rates, the static Pro Guide, and the "live AI unavailable"
   messages), so the site works unchanged — minus live AI — until the
   proxy is live.
3. **Server-side proxy** — `functions/api/gemini.ts` (Cloudflare Pages
   Function):
   - Reads the key from the **server-side** env var `GEMINI_API_KEY`
     (Pages project settings / `wrangler pages secret put`). Never a
     `VITE_*` name.
   - `POST /api/gemini` accepts `{ contents, systemInstruction?, model?,
     responseMimeType?, responseSchema? }` and returns `{ text }`.
   - Model allowlist (`gemini-2.0-flash`, `gemini-2.5-flash`,
     `gemini-3-flash-preview`), prompt/schema size caps, same-origin
     check, key sent to Google via the `x-goog-api-key` header (never in
     a URL), upstream error bodies not forwarded.
   - Returns `503 gemini_not_configured` when the server key is absent —
     the client treats that as "AI unavailable" and falls back.

## Rollout checklist (deploy time)

1. In Google Cloud Console: confirm/delete the exposed key (Boss step,
   tracked separately) and create a **new** key for the project.
2. Set the new key as `GEMINI_API_KEY` in the Cloudflare Pages project
   environment (Production). Do **not** create any `VITE_GEMINI_API_KEY`.
3. Build and deploy as usual, then verify: fetch the live JS chunks and
   confirm the new key value appears in **none** of them, and that
   `POST /api/gemini` returns 200 while a direct browser call to Google
   with the site key is impossible (no key in the client at all).
4. Remove `GEMINI_API_KEY` from any local `.env.local` used for client
   builds, or leave it — with this change it is ignored by the client
   build (it is only read by local tooling, never defined into output).

## Known remaining exposure (separate, lower privilege)

`src/lib/media.ts` uses `VITE_PEXELS_API_KEY` / `VITE_UNSPLASH_ACCESS_KEY`
client-side by design, and `vite.config.ts` still defines
`PEXELS_API_KEY`/`UNSPLASH_ACCESS_KEY` fallbacks. Those keys are therefore
also present in built output. They are media-search keys, not the Gemini
key, and were left untouched by this fix; moving them behind a Pages
Function proxy (same pattern as `/api/gemini`) is the recommended
follow-up. Firebase web config values are public by design and are not
secrets.
