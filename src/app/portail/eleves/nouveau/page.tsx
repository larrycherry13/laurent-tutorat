import type { Metadata } from "next";

import { BackLink } from "@/components/layout/back-link";
import { StudentForm } from "@/components/students/student-form";
import { requireParent } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Ajouter un enfant" };

export default async function NewStudentPage() {
  await requireParent();

  return (
    <div className="grid gap-4">
      <BackLink href="/portail/eleves">Mes enfants</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Ajouter un enfant</h1>
      <StudentForm />
    </div>
  );
}
