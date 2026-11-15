import type { Metadata } from "next";
import { Search } from "lucide-react";

import { StudentSummaryCard } from "@/components/students/student-summary-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth/guards";
import { listAllStudents } from "@/queries/students";

export const metadata: Metadata = { title: "Élèves" };

function countLabel(count: number): string {
  return count > 1 ? `${count} élèves actifs` : `${count} élève actif`;
}

export default async function AdminStudentsPage({ searchParams }: PageProps<"/admin/eleves">) {
  await requireAdmin();
  const { q } = await searchParams;
  const search = (typeof q === "string" ? q : "").trim().slice(0, 80);
  const students = await listAllStudents(search);

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Élèves</h1>

      <form action="/admin/eleves" method="get" role="search" className="flex gap-2">
        <label htmlFor="student-search" className="sr-only">
          Rechercher un élève par nom
        </label>
        <Input
          id="student-search"
          name="q"
          type="search"
          defaultValue={search}
          placeholder="Prénom ou nom de l'élève"
          maxLength={80}
          autoComplete="off"
          className="h-12 flex-1 text-base"
        />
        <Button type="submit" className="h-12 gap-2 px-4 text-base">
          <Search className="size-5" aria-hidden />
          <span className="sr-only sm:not-sr-only">Rechercher</span>
        </Button>
      </form>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {students.length > 0
          ? countLabel(students.length)
          : search
            ? `Aucun élève actif ne correspond à « ${search} ».`
            : "Aucun élève actif pour l'instant."}
      </p>

      {students.length > 0 ? (
        <ul className="grid gap-3">
          {students.map((student) => (
            <li key={student.id}>
              <StudentSummaryCard
                student={student}
                href={`/admin/eleves/${student.id}`}
                title={`${student.first_name} ${student.last_name}`}
                subtitle={student.parent?.full_name ? `Parent : ${student.parent.full_name}` : undefined}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
