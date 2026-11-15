import type { Metadata } from "next";

import { AddStudentLink } from "@/components/students/add-student-link";
import { StudentSummaryCard } from "@/components/students/student-summary-card";
import { requireParent } from "@/lib/auth/guards";
import { listMyStudents } from "@/queries/students";

export const metadata: Metadata = { title: "Mes enfants" };

export default async function StudentsPage() {
  await requireParent();
  const students = await listMyStudents();

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Mes enfants</h1>
        <p className="text-base text-muted-foreground">
          Ces informations m&apos;aident à préparer chaque séance selon les besoins de votre enfant.
        </p>
      </div>

      {students.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-base text-muted-foreground">
          Aucun profil pour l&apos;instant. Ajoutez votre enfant pour pouvoir réserver une séance.
        </p>
      ) : (
        <ul className="grid gap-3">
          {students.map((student) => (
            <li key={student.id}>
              <StudentSummaryCard student={student} href={`/portail/eleves/${student.id}`} />
            </li>
          ))}
        </ul>
      )}

      <AddStudentLink />
    </div>
  );
}
