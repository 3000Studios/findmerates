// POST /api/gemini — server-side Gemini proxy (Cloudflare Pages Function).
//
// SECURITY: This is the ONLY place the Gemini API key is used. It is read
// from the server-side environment variable `GEMINI_API_KEY` — set it in
// Cloudflare Pages → Settings → Environment variables (Production) or via
// `wrangler pages secret put GEMINI_API_KEY`. It must NEVER be renamed to
// a VITE_* variable: Vite inlines VITE_* values into the public client JS
// bundle, which is exactly how the previous key was exposed (Dec 2026).
//
// Contract (see src/services/geminiClient.ts):
//   Request  JSON: { contents: string, systemInstruction?: string,
//                    model?: string, responseMimeType?: string,
//                    responseSchema?: object }
//   Response JSON: { text: string }
//   503 { error: "gemini_not_configured" } when the server key is absent —
//   the client treats any non-200 as "AI unavailable" and falls back to
//   static content.

interface GeminiEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

// Only the models the site's client code actually requests.
const ALLOWED_MODELS = new Set([
  "gemini-2.0-flash",
  "gemini-2.5-flash",
  "gemini-3-flash-preview",
]);
const DEFAULT_MODEL = "gemini-2.0-flash";
const MAX_PROMPT_CHARS = 20000;
const MAX_SCHEMA_CHARS = 20000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export const onRequestPost: PagesFunction<GeminiEnv> = async ({ request, env }) => {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return json({ error: "gemini_not_configured" }, 503);
  }

  // Same-origin only when an Origin header is present (browsers always
  // send one on POST fetch); blocks casual cross-site abuse of the quota.
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return json({ error: "forbidden_origin" }, 403);
      }
    } catch {
      return json({ error: "forbidden_origin" }, 403);
    }
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const contents = typeof body?.contents === "string" ? body.contents : "";
  if (!contents || contents.length > MAX_PROMPT_CHARS) {
    return json({ error: "invalid_contents" }, 400);
  }

  const requestedModel =
    typeof body?.model === "string" && body.model ? body.model : DEFAULT_MODEL;
  const model = ALLOWED_MODELS.has(requestedModel)
    ? requestedModel
    : env.GEMINI_MODEL && ALLOWED_MODELS.has(env.GEMINI_MODEL)
      ? env.GEMINI_MODEL
      : DEFAULT_MODEL;

  const generationConfig: Record<string, unknown> = {};
  if (body?.responseMimeType === "application/json") {
    generationConfig.responseMimeType = "application/json";
  }
  if (body?.responseSchema && typeof body.responseSchema === "object") {
    if (JSON.stringify(body.responseSchema).length > MAX_SCHEMA_CHARS) {
      return json({ error: "invalid_schema" }, 400);
    }
    generationConfig.responseSchema = body.responseSchema;
  }

  const payload: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: contents }] }],
  };
  if (typeof body?.systemInstruction === "string" && body.systemInstruction) {
    payload.systemInstruction = { parts: [{ text: body.systemInstruction }] };
  }
  if (Object.keys(generationConfig).length > 0) {
    payload.generationConfig = generationConfig;
  }

  let upstream: Response;
  try {
    upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // Header auth (not ?key=) so the key never lands in URLs/logs.
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(payload),
      },
    );
  } catch {
    return json({ error: "upstream_unreachable" }, 502);
  }

  if (!upstream.ok) {
    // Deliberately do not forward upstream error bodies — they can echo
    // request details; the client only needs "unavailable".
    return json({ error: "upstream_error", status: upstream.status }, 502);
  }

  const data: any = await upstream.json().catch(() => null);
  const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("");
  if (!text) {
    return json({ error: "empty_response" }, 502);
  }
  return json({ text });
};

export const onRequest: PagesFunction<GeminiEnv> = async (context) => {
  if (context.request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }
  return onRequestPost(context);
};
