import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteExamButton } from "@/components/exams/delete-exam-button";
import { ExamForm } from "@/components/exams/exam-form";
import { BackLink } from "@/components/layout/back-link";
import { Separator } from "@/components/ui/separator";
import { requirePortalUser } from "@/lib/auth/guards";
import { monthKeyOf } from "@/lib/datetime";
import { getExam } from "@/queries/exams";
import { listMyStudents } from "@/queries/students";
import { examIdSchema } from "@/validations/exams";

export const metadata: Metadata = { title: "Modifier l'examen" };

export default async function EditExamPage({ params }: PageProps<"/portail/calendrier/examens/[examId]">) {
  await requirePortalUser();
  const { examId } = await params;

  const id = examIdSchema.safeParse(examId);
  if (!id.success) notFound();

  // RLS: another family's exam is invisible, so it is a 404 here.
  const [exam, students] = await Promise.all([getExam(id.data), listMyStudents()]);
  if (!exam) notFound();

  return (
    <div className="grid gap-4">
      <BackLink href={`/portail/calendrier?mois=${monthKeyOf(exam.exam_date)}&jour=${exam.exam_date}`}>
        Calendrier
      </BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Modifier l&apos;examen</h1>
      <ExamForm
        students={students.map((s) => ({ id: s.id, firstName: s.first_name, subjects: s.subjects }))}
        exam={exam}
      />
      <Separator className="my-4" />
      <DeleteExamButton examId={exam.id} />
    </div>
  );
}
