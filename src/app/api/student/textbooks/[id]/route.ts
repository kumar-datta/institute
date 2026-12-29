import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { studentContentWhere } from "@/lib/student-content";
import { resolveLocalTextbook } from "@/lib/textbook-source";

/** Sends a textbook PDF that is stored on this server. */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole([Role.STUDENT, Role.TEACHER, Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);

  const { id } = await context.params;
  const book = await prisma.textbook.findUnique({ where: { id } });
  if (!book || book.source !== "LOCAL") return fail("Textbook not found.", 404);

  if (auth.user.role === Role.STUDENT) {
    const own = studentContentWhere(auth.user);
    if (!own || own.gradeId !== book.gradeId || own.board !== book.board) {
      return fail("This textbook is not for your class and board.", 403);
    }
  }

  const file = resolveLocalTextbook(book.location);
  const stat = file ? await fs.promises.stat(file).catch(() => null) : null;
  if (!file || !stat?.isFile()) return fail("Textbook PDF file not found on the server.", 404);

  // Streamed, so many students opening a large book does not fill the memory.
  const body = Readable.toWeb(fs.createReadStream(file)) as ReadableStream;
  const name = encodeURIComponent(path.basename(file));
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${name}`,
      "Content-Length": String(stat.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
