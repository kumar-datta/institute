import { prisma } from "./db";

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "you", "your", "all", "can", "into",
  "about", "which", "their", "there", "what", "when", "where", "how", "why",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

export interface RetrievedChunk {
  lessonTitle: string;
  content: string;
  score: number;
}

/**
 * Retrieves the most relevant textbook chunks for the given standard, subject,
 * optional lesson, and optional topic query.
 */
export async function retrieveSyllabusContext(params: {
  gradeId: string;
  subjectId: string;
  lessonId?: string | null;
  topicFilter?: string | null;
  maxChunks?: number;
}): Promise<RetrievedChunk[]> {
  const { gradeId, subjectId, lessonId, topicFilter, maxChunks = 8 } = params;

  const chunks = await prisma.textbookChunk.findMany({
    where: {
      gradeId,
      subjectId,
      ...(lessonId ? { lessonId } : {}),
    },
    include: {
      lesson: { select: { title: true, lessonNumber: true } },
    },
    orderBy: [{ chunkIndex: "asc" }],
  });

  if (chunks.length === 0) {
    // Fallback to lesson summaries if no granular chunks exist yet
    const lessons = await prisma.lesson.findMany({
      where: {
        gradeId,
        subjectId,
        ...(lessonId ? { id: lessonId } : {}),
      },
      orderBy: { lessonNumber: "asc" },
    });

    return lessons
      .filter((l) => l.summary)
      .map((l) => ({
        lessonTitle: `Lesson ${l.lessonNumber}: ${l.title}`,
        content: l.summary!,
        score: 1,
      }))
      .slice(0, maxChunks);
  }

  const queryTokens = topicFilter ? tokenize(topicFilter) : [];

  const scored = chunks.map((chunk) => {
    const lessonTitle = chunk.lesson
      ? `Lesson ${chunk.lesson.lessonNumber}: ${chunk.lesson.title}`
      : "General Syllabus";

    if (queryTokens.length === 0) {
      return { lessonTitle, content: chunk.content, score: 1 };
    }

    const hayTokens = tokenize(`${lessonTitle} ${chunk.content}`);
    let score = 0;
    for (const qt of queryTokens) {
      for (const ht of hayTokens) {
        if (ht === qt) score += 2;
        else if (ht.includes(qt) || qt.includes(ht)) score += 1;
      }
    }
    return { lessonTitle, content: chunk.content, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxChunks);
}
