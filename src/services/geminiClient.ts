// Client-side Gemini access — PROXY ONLY.
//
// SECURITY: The Gemini API key must NEVER reach the browser. A previous
// build inlined GEMINI_API_KEY into the public JS bundle via a
// VITE_GEMINI_API_KEY define in vite.config.ts, which exposed the key to
// anyone who opened the site's assets (flagged by Google Cloud, Dec 2026).
//
// All Gemini calls from client code go through the Cloudflare Pages
// Function at POST /api/gemini (functions/api/gemini.ts), which holds the
// key server-side in the non-VITE `GEMINI_API_KEY` environment variable.
//
// When the proxy is unavailable (not deployed yet, function error, or the
// server-side key is not configured), every helper here resolves to null
// and callers MUST fall back to their existing static content.

export interface GeminiProxyRequest {
  /** Prompt text (plain string; the proxy wraps it into Gemini contents). */
  contents: string;
  /** Optional system instruction text. */
  systemInstruction?: string;
  /** Model name. Must be on the proxy allowlist; omit for the default. */
  model?: string;
  /** e.g. "application/json" when a JSON response is required. */
  responseMimeType?: string;
  /** JSON-schema object (plain JSON, Gemini `Type` string values). */
  responseSchema?: Record<string, unknown>;
}

/**
 * Ask the server-side Gemini proxy for a text completion.
 * Returns the model's text, or null on ANY failure (offline, proxy not
 * configured, HTTP error, malformed response). Never throws.
 */
export async function generateGeminiText(req: GeminiProxyRequest): Promise<string | null> {
  try {
    const res = await fetch("/api/gemini", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: unknown };
    return typeof data.text === "string" && data.text.length > 0 ? data.text : null;
  } catch {
    return null;
  }
}

/**
 * Same as generateGeminiText, but parses the response text as JSON.
 * Returns null when the proxy is unavailable or the text is not JSON.
 */
export async function generateGeminiJson<T = any>(req: GeminiProxyRequest): Promise<T | null> {
  const text = await generateGeminiText({ ...req, responseMimeType: "application/json" });
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
