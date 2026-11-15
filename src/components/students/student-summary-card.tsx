import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { formatSubjects, GRADE_LEVEL_LABELS, MATH_TRACK_SHORT_LABELS } from "@/lib/catalog";
import type { Tables } from "@/types/database.types";

type StudentSummary = Pick<Tables<"students">, "id" | "first_name" | "grade_level" | "math_track" | "subjects">;

export function StudentSummaryCard({
  student,
  href,
  title,
  subtitle,
}: {
  student: StudentSummary;
  href: string;
  /** Defaults to the first name. */
  title?: string;
  subtitle?: string;
}) {
  const level = GRADE_LEVEL_LABELS[student.grade_level];
  const track = student.math_track ? ` · ${MATH_TRACK_SHORT_LABELS[student.math_track]}` : "";

  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="truncate text-lg font-semibold">{title ?? student.first_name}</p>
        {subtitle ? <p className="truncate text-sm text-muted-foreground">{subtitle}</p> : null}
        <p className="text-base">
          {level}
          {track}
        </p>
        <p className="text-sm text-muted-foreground">{formatSubjects(student.subjects)}</p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
