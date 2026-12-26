const GROK_API_URL = "https://api.x.ai/v1/chat/completions";

export interface GrokMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class GrokConfigError extends Error {
  constructor(message = "GROK_API_KEY is not configured in environment variables.") {
    super(message);
    this.name = "GrokConfigError";
  }
}

export async function callGrokJson<T>(
  messages: GrokMessage[],
  options: { temperature?: number; model?: string } = {}
): Promise<T> {
  const apiKey = process.env.GROK_API_KEY?.trim();
  if (!apiKey) {
    throw new GrokConfigError();
  }

  const model = options.model || process.env.GROK_MODEL || "grok-3-mini";

  const response = await fetch(GROK_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: options.temperature ?? 0.4,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Grok API request failed (${response.status}): ${errText.slice(0, 300)}`
    );
  }

  const data = await response.json();
  const content: string | undefined = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Grok API returned an empty response.");
  }

  const cleaned = content
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return JSON.parse(cleaned) as T;
}
