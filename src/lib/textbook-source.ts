import path from "path";
import type { TextbookSource } from "@prisma/client";

/**
 * The only file that knows where textbooks are kept.
 *
 * Every textbook row has a `source` and a `location`:
 *   DRIVE  a public Google Drive or Google Docs share link
 *   LOCAL  a PDF file name inside the project's /textbooks folder
 *   S3     an object key in an S3 bucket (not switched on yet)
 *
 * To move to S3, implement the two S3 branches below. Pages, forms and API
 * routes only use the functions in this file, so nothing else has to change.
 */

const DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const DOC_KINDS = new Set(["document", "presentation", "spreadsheets"]);
const TEXTBOOKS_DIR = "textbooks";

export const SOURCE_LABEL: Record<TextbookSource, string> = {
  DRIVE: "Google Drive link",
  LOCAL: "File on this server",
  S3: "Amazon S3",
};

export function parseTextbookSource(raw: unknown): TextbookSource | null {
  return raw === "DRIVE" || raw === "LOCAL" || raw === "S3" ? raw : null;
}

export type TextbookView =
  | { kind: "embed"; embedUrl: string; openUrl: string; openLabel: string }
  | { kind: "unavailable"; message: string };

interface DriveTarget {
  openUrl: string;
  embedUrl: string;
}

function parseDriveLink(raw: string): DriveTarget | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    !DRIVE_HOSTS.has(url.hostname) ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    return null;
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const isId = (value: string | null | undefined): value is string =>
    Boolean(value && /^[A-Za-z0-9_-]{10,}$/.test(value));

  // Older shared files need this key to open for people without an account.
  const key = url.searchParams.get("resourcekey");
  const keyParam = key ? `resourcekey=${encodeURIComponent(key)}` : "";
  const withKey = (base: string) =>
    keyParam ? `${base}${base.includes("?") ? "&" : "?"}${keyParam}` : base;

  const dIndex = parts.indexOf("d");
  const pathId = dIndex >= 0 ? parts[dIndex + 1] : null;

  if (url.hostname === "docs.google.com") {
    const kind = parts[0];
    if (!DOC_KINDS.has(kind) || !isId(pathId)) return null;
    const base = `https://docs.google.com/${kind}/d/${pathId}`;
    return { openUrl: withKey(`${base}/view`), embedUrl: withKey(`${base}/preview`) };
  }

  const folderIndex = parts.indexOf("folders");
  if (folderIndex >= 0) {
    const id = parts[folderIndex + 1];
    if (!isId(id)) return null;
    return {
      openUrl: withKey(`https://drive.google.com/drive/folders/${id}`),
      embedUrl: `${withKey(`https://drive.google.com/embeddedfolderview?id=${id}`)}#grid`,
    };
  }

  const fileId = isId(pathId) ? pathId : url.searchParams.get("id");
  if (!isId(fileId)) return null;
  const base = `https://drive.google.com/file/d/${fileId}`;
  return { openUrl: withKey(`${base}/view`), embedUrl: withKey(`${base}/preview`) };
}

/** Full path of a LOCAL textbook, or null if the name points anywhere else. */
export function resolveLocalTextbook(fileName: string): string | null {
  if (
    !fileName ||
    fileName !== path.basename(fileName) ||
    /[\\/:\0]/.test(fileName) ||
    !fileName.toLowerCase().endsWith(".pdf")
  ) {
    return null;
  }
  const root = path.resolve(process.cwd(), TEXTBOOKS_DIR);
  const full = path.resolve(root, fileName);
  return full.startsWith(root + path.sep) ? full : null;
}

/** Checks what an admin or teacher typed before it is saved. */
export function validateTextbookLocation(
  source: TextbookSource,
  raw: string
): { ok: true; location: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (source === "DRIVE") {
    const target = parseDriveLink(value);
    return target
      ? { ok: true, location: target.openUrl }
      : {
          ok: false,
          error:
            "Paste an https share link from drive.google.com or docs.google.com that points to a file or folder.",
        };
  }
  if (source === "LOCAL") {
    return resolveLocalTextbook(value)
      ? { ok: true, location: value }
      : {
          ok: false,
          error: "Enter the name of a PDF file in the textbooks folder, such as science-8.pdf.",
        };
  }
  return { ok: false, error: "Amazon S3 is not configured yet." };
}

/** How the student page should show a textbook. */
export function getTextbookView(book: {
  id: string;
  source: TextbookSource;
  location: string;
}): TextbookView {
  if (book.source === "DRIVE") {
    const target = parseDriveLink(book.location);
    return target
      ? { kind: "embed", ...target, openLabel: "Open in Drive" }
      : { kind: "unavailable", message: "This textbook link is not valid. Please tell your teacher." };
  }
  if (book.source === "LOCAL") {
    const url = `/api/student/textbooks/${book.id}`;
    return { kind: "embed", embedUrl: url, openUrl: url, openLabel: "Open in a new tab" };
  }
  return { kind: "unavailable", message: "Amazon S3 is not configured yet." };
}
