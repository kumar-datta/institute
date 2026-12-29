const GROK_API_URL = "https://api.x.ai/v1/chat/completions";
const DEFAULT_MODEL = "grok-4.7";
const TIMEOUT_MS = 90_000;

export interface GrokMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Details go to the server log only. Students see a plain message. */
export class GrokError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GrokError";
  }
}

export function hasGrokKey(): boolean {
  return Boolean(process.env.GROK_API_KEY?.trim());
}

/** Calls Grok and returns parsed JSON. The caller must check its shape. */
export async function callGrokJson(
  messages: GrokMessage[],
  options: { temperature?: number } = {}
): Promise<unknown> {
  const apiKey = process.env.GROK_API_KEY?.trim();
  if (!apiKey) throw new GrokError("GROK_API_KEY is not set.");

  let response: Response;
  try {
    response = await fetch(GROK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.GROK_MODEL?.trim() || DEFAULT_MODEL,
        messages,
        temperature: options.temperature ?? 0.4,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new GrokError(`Could not reach Grok: ${err instanceof Error ? err.message : err}`);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new GrokError(`Grok returned ${response.status}: ${detail.slice(0, 300)}`);
  }

  const data = await response.json().catch(() => null);
  const content: unknown = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new GrokError("Grok returned an empty response.");
  }
  try {
    return JSON.parse(content.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, ""));
  } catch {
    throw new GrokError("Grok returned text that is not valid JSON.");
  }
}
