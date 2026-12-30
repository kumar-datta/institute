import { BOARD_LABEL } from "@/lib/boards";

export interface Heading {
  board: "CBSE" | "STATE";
  subject: string;
  category: "MCQ" | "MATCH" | "DESCRIPTIVE";
  lessonLabel: string;
  topicFilter: string | null;
  usesSample: boolean;
  generalLevel: boolean;
}

export const CATEGORY_LABEL = {
  MCQ: "Multiple choice",
  MATCH: "Match the following",
  DESCRIPTIVE: "Written answers",
} as const;

export function TestHeading({ heading }: { heading: Heading }) {
  return (
    <div>
      <h1 className="text-lg font-bold text-slate-900">
        {heading.subject}: {CATEGORY_LABEL[heading.category]}
      </h1>
      <p className="text-xs text-slate-500">
        {BOARD_LABEL[heading.board]} · {heading.lessonLabel}
        {heading.topicFilter ? ` · Topic: ${heading.topicFilter}` : ""}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {heading.usesSample && (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
            Sample questions, as the AI was not available
          </span>
        )}
        {heading.generalLevel && (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
            General class-level questions, not from the textbook
          </span>
        )}
      </div>
    </div>
  );
}
