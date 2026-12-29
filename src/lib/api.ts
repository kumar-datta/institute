import { NextRequest, NextResponse } from "next/server";

export function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

/** Reads a JSON object from the request, or returns null if it is not one. */
export async function readBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Trimmed text, cut to a maximum length. Anything that is not text becomes "". */
export function text(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
