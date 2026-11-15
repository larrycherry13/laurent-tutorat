"use client";

import { useActionState } from "react";

import { archiveStudent } from "@/actions/students";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/forms";

export function ArchiveStudentButton({ studentId, firstName }: { studentId: string; firstName: string }) {
  const [state, action] = useActionState(archiveStudent, initialFormState);

  return (
    <form
      action={action}
      className="grid gap-3"
      onSubmit={(event) => {
        if (!window.confirm(`Retirer le profil de ${firstName} ? Il n'apparaîtra plus dans votre portail.`)) {
          event.preventDefault();
        }
      }}
    >
      <FormAlert state={state} />
      <input type="hidden" name="studentId" value={studentId} />
      <SubmitButton variant="outline" pendingLabel="Retrait…" className="text-destructive hover:text-destructive">
        Retirer ce profil
      </SubmitButton>
    </form>
  );
}
