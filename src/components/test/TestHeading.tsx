import { Badge } from "@/components/ui/Badge";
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
      <h1 className="text-lg font-semibold text-navy-800 sm:text-xl">
        {heading.subject}: {CATEGORY_LABEL[heading.category]}
      </h1>
      <p className="text-xs text-slate-600">
        {BOARD_LABEL[heading.board]} · {heading.lessonLabel}
        {heading.topicFilter ? ` · Topic: ${heading.topicFilter}` : ""}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {heading.usesSample && (
          <Badge tone="warning">
            Sample questions, as the AI was not available
          </Badge>
        )}
        {heading.generalLevel && (
          <Badge tone="warning">
            General class-level questions, not from the textbook
          </Badge>
        )}
      </div>
    </div>
  );
}
