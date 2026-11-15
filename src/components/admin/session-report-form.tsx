"use client";

import { useActionState } from "react";

import { saveSessionReport } from "@/actions/admin-sessions";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { initialFormState } from "@/lib/forms";
import type { Tables } from "@/types/database.types";

export function SessionReportForm({ sessionId, report }: { sessionId: string; report: Tables<"session_reports"> | null }) {
  const [state, action] = useActionState(saveSessionReport, initialFormState);
  const v = state.values;
  const errors = state.fieldErrors ?? {};
  const published = v ? v.publish === "on" : Boolean(report?.published_at);

  return (
    <form key={JSON.stringify(v ?? {})} action={action} className="grid gap-4" noValidate>
      <FormAlert state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <TextareaField
        name="summary"
        label="Résumé de la rencontre"
        hint="Comment ça s'est passé, points forts, difficultés observées."
        rows={5}
        maxLength={5000}
        defaultValue={v?.summary ?? report?.summary ?? ""}
        error={errors.summary}
      />
      <TextareaField
        name="topicsCovered"
        label="Notions travaillées (facultatif)"
        maxLength={2000}
        defaultValue={v?.topicsCovered ?? report?.topics_covered ?? ""}
        error={errors.topicsCovered}
      />
      <TextareaField
        name="homework"
        label="Exercices à faire (facultatif)"
        maxLength={2000}
        defaultValue={v?.homework ?? report?.homework ?? ""}
        error={errors.homework}
      />
      <TextareaField
        name="nextSteps"
        label="Prochaines étapes (facultatif)"
        maxLength={2000}
        defaultValue={v?.nextSteps ?? report?.next_steps ?? ""}
        error={errors.nextSteps}
      />
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 text-base has-[:checked]:border-primary has-[:checked]:bg-primary/5">
        <input type="checkbox" name="publish" value="on" defaultChecked={published} className="size-5 shrink-0 accent-primary" />
        <span>
          Publier au parent
          <span className="block text-sm text-muted-foreground">
            Non coché : notes privées, visibles par vous seulement. À la première publication, le parent reçoit un
            courriel.
          </span>
        </span>
      </label>
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
    </form>
  );
}
