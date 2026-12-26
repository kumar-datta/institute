import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole([Role.STUDENT, Role.TEACHER, Role.ADMIN]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const textbook = await prisma.textbook.findUnique({
    where: { id },
    include: { grade: true, subject: true },
  });

  if (!textbook) {
    return NextResponse.json({ error: "Textbook not found." }, { status: 404 });
  }

  // Students can only access textbooks assigned to their registered standard
  if (auth.user.role === Role.STUDENT) {
    const studentGradeId = auth.user.studentProfile?.gradeId;
    if (!studentGradeId || studentGradeId !== textbook.gradeId) {
      return NextResponse.json(
        { error: "You do not have access to this standard's textbook." },
        { status: 403 }
      );
    }
  }

  // Resolve file safely inside the textbooks directory (prevent path traversal)
  const textbooksRoot = path.resolve(process.cwd(), "textbooks");
  const resolvedPath = path.resolve(textbooksRoot, textbook.fileName);
  if (
    !resolvedPath.startsWith(textbooksRoot + path.sep) ||
    !fs.existsSync(resolvedPath)
  ) {
    return NextResponse.json(
      { error: "Textbook PDF file not found on the server." },
      { status: 404 }
    );
  }

  const fileBuffer = await fs.promises.readFile(resolvedPath);
  const safeName = path.basename(textbook.fileName).replace(/"/g, "");

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Content-Length": String(fileBuffer.byteLength),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
