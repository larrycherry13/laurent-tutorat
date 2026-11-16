import type { Metadata } from "next";

import { ExamForm } from "@/components/exams/exam-form";
import { BackLink } from "@/components/layout/back-link";
import { AddStudentLink } from "@/components/students/add-student-link";
import { requirePortalUser } from "@/lib/auth/guards";
import { monthKeyOf } from "@/lib/datetime";
import { listMyStudents } from "@/queries/students";
import { dateKeySchema } from "@/validations/exams";

export const metadata: Metadata = { title: "Ajouter un examen" };

export default async function NewExamPage({ searchParams }: PageProps<"/portail/calendrier/examens/nouveau">) {
  await requirePortalUser();
  const { date } = await searchParams;
  const defaultDate = dateKeySchema.safeParse(typeof date === "string" ? date : "");
  const students = await listMyStudents();

  const backHref = defaultDate.success
    ? `/portail/calendrier?mois=${monthKeyOf(defaultDate.data)}&jour=${defaultDate.data}`
    : "/portail/calendrier";

  return (
    <div className="grid gap-4">
      <BackLink href={backHref}>Calendrier</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Ajouter un examen</h1>
      {students.length === 0 ? (
        <div className="grid gap-4 rounded-xl border border-dashed p-6 text-base text-muted-foreground">
          <p>Ajoutez d&apos;abord le profil de votre enfant pour noter ses examens.</p>
          <AddStudentLink />
        </div>
      ) : (
        <ExamForm
          students={students.map((s) => ({ id: s.id, firstName: s.first_name, subjects: s.subjects }))}
          defaultDate={defaultDate.success ? defaultDate.data : undefined}
        />
      )}
    </div>
  );
}
