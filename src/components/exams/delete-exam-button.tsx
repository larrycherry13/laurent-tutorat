"use client";

import { useActionState } from "react";

import { deleteExam } from "@/actions/exams";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/forms";

export function DeleteExamButton({ examId }: { examId: string }) {
  const [state, action] = useActionState(deleteExam, initialFormState);

  return (
    <form
      action={action}
      className="grid gap-2"
      onSubmit={(event) => {
        if (!window.confirm("Supprimer cet examen du calendrier ?")) event.preventDefault();
      }}
    >
      <FormAlert state={state} />
      <input type="hidden" name="examId" value={examId} />
      <SubmitButton variant="outline" pendingLabel="Suppression…" className="text-destructive hover:text-destructive">
        Supprimer cet examen
      </SubmitButton>
    </form>
  );
}
