/**
 * The one place that talks to the AI service. Any service with an
 * OpenAI-style "chat completions" address works. Groq is the default:
 *   AI_API_KEY, and optionally AI_BASE_URL and AI_MODEL.
 * xAI's Grok still works when only GROK_API_KEY (and GROK_MODEL) is set.
 */
const GROQ_URL = "https://api.groq.com/openai/v1";
const XAI_URL = "https://api.x.ai/v1";
const GROQ_MODEL = "openai/gpt-oss-120b";
const XAI_MODEL = "grok-4.7";
const TIMEOUT_MS = 60_000;
const DEFAULT_WAIT_MS = 30_000;

/** Keys that belong to one company are never sent to another. */
const KEY_HOSTS: [prefix: string, host: string][] = [
  ["gsk_", "api.groq.com"],
  ["xai-", "api.x.ai"],
];

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Details go to the server log only. Students see a plain message. */
export class AiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiError";
  }
}

/** The service's limit is reached for longer than the caller can wait. */
export class AiBusyError extends AiError {
  constructor(public retryAfterMs: number) {
    super(`The AI service's limit is reached for another ${Math.ceil(retryAfterMs / 1000)} s.`);
    this.name = "AiBusyError";
  }
}

function settings() {
  const env = (name: string) => process.env[name]?.trim() || undefined;
  const own = env("AI_API_KEY");
  if (own) {
    return {
      key: own,
      url: env("AI_BASE_URL") ?? GROQ_URL,
      model: env("AI_MODEL") ?? GROQ_MODEL,
    };
  }
  const grok = env("GROK_API_KEY");
  return grok ? { key: grok, url: XAI_URL, model: env("GROK_MODEL") ?? XAI_MODEL } : null;
}

export function hasAiKey(): boolean {
  return settings() !== null;
}

function checkKeyMatchesHost(key: string, url: string) {
  const { hostname, protocol } = new URL(url);
  if (protocol !== "https:") throw new AiError("AI_BASE_URL must start with https://.");
  const owner = KEY_HOSTS.find(([prefix]) => key.startsWith(prefix));
  if (owner && owner[1] !== hostname) {
    throw new AiError(`This key belongs to ${owner[1]}, so it was not sent to ${hostname}.`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Shared by every request, so one refusal makes the others wait too. */
let blockedUntil = 0;

/**
 * Asks for a reply that follows a JSON schema and returns the parsed JSON. The
 * caller must still check it, as not every service enforces the schema.
 */
export async function callAiJson(
  messages: AiMessage[],
  options: {
    schemaName: string;
    schema: object;
    maxTokens: number;
    temperature?: number;
    /** How much the model thinks first, where it can be set. */
    effort?: "low" | "medium";
    /** The longest total time to wait for the service's limit to clear. */
    maxWaitMs?: number;
  }
): Promise<unknown> {
  const config = settings();
  if (!config) throw new AiError("No AI key is set.");
  checkKeyMatchesHost(config.key, config.url);

  // Groq enforces the schema for these models. Others get plain JSON mode.
  const strict = config.model.startsWith("openai/gpt-oss");
  const body = JSON.stringify({
    model: config.model,
    messages: strict
      ? messages
      : [
          ...messages,
          { role: "system", content: `Reply with JSON for this schema: ${JSON.stringify(options.schema)}` },
        ],
    temperature: options.temperature ?? 0.4,
    max_completion_tokens: options.maxTokens,
    ...(strict ? { reasoning_effort: options.effort ?? "low", include_reasoning: false } : {}),
    response_format: strict
      ? {
          type: "json_schema",
          json_schema: { name: options.schemaName, strict: true, schema: options.schema },
        }
      : { type: "json_object" },
  });

  const giveUpAt = Date.now() + (options.maxWaitMs ?? DEFAULT_WAIT_MS);
  let response: Response;
  while (true) {
    const wait = blockedUntil - Date.now();
    if (wait > 0) {
      if (Date.now() + wait > giveUpAt) throw new AiBusyError(wait);
      await sleep(wait);
    }
    try {
      response = await fetch(`${config.url.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.key}` },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new AiError(
        `Could not reach the AI service: ${err instanceof Error ? err.message : err}`
      );
    }
    const h = (name: string) => response.headers.get(`x-ratelimit-${name}`) ?? "?";
    console.info(
      `AI ${options.schemaName}: ${response.status}, requests left ${h("remaining-requests")} of ` +
        `${h("limit-requests")}, tokens left ${h("remaining-tokens")} of ${h("limit-tokens")}`
    );
    if (response.status !== 429) break;
    const seconds = Number(response.headers.get("retry-after"));
    blockedUntil = Date.now() + (seconds > 0 ? seconds : 10) * 1000 + 250;
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new AiError(`The AI service returned ${response.status}: ${detail.slice(0, 300)}`);
  }
  const choice = (await response.json().catch(() => null))?.choices?.[0];
  const content: unknown = choice?.message?.content;
  if (choice?.finish_reason === "length") throw new AiError("The AI reply was cut short.");
  if (typeof content !== "string" || !content.trim()) {
    throw new AiError("The AI service returned an empty reply.");
  }
  try {
    return JSON.parse(content.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, ""));
  } catch {
    throw new AiError("The AI service returned text that is not valid JSON.");
  }
}
