import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Separator } from "@/components/ui/separator";
import { BackLink } from "@/components/layout/back-link";
import { ArchiveStudentButton } from "@/components/students/archive-student-button";
import { StudentAccessCard } from "@/components/students/student-access-card";
import { StudentForm } from "@/components/students/student-form";
import { requireParent } from "@/lib/auth/guards";
import { getMyStudent, getPendingStudentInvite } from "@/queries/students";
import { studentIdSchema } from "@/validations/students";

export const metadata: Metadata = { title: "Profil de l'enfant" };

export default async function EditStudentPage({ params }: PageProps<"/portail/eleves/[studentId]">) {
  await requireParent();
  const { studentId } = await params;

  const id = studentIdSchema.safeParse(studentId);
  if (!id.success) notFound();

  const [student, pendingInvite] = await Promise.all([getMyStudent(id.data), getPendingStudentInvite(id.data)]);
  if (!student) notFound();

  return (
    <div className="grid gap-4">
      <BackLink href="/portail/eleves">Mes enfants</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Profil de {student.first_name}</h1>
      <StudentForm student={student} />

      <Separator className="my-4" />

      <StudentAccessCard
        studentId={student.id}
        firstName={student.first_name}
        email={student.email}
        linked={student.user_id !== null}
        pendingInvite={pendingInvite}
      />

      <Separator className="my-4" />

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Retirer ce profil</h2>
        <p className="text-base text-muted-foreground">
          Le profil n&apos;apparaîtra plus dans votre portail. L&apos;historique des séances est conservé.
        </p>
        <ArchiveStudentButton studentId={student.id} firstName={student.first_name} />
      </section>
    </div>
  );
}
