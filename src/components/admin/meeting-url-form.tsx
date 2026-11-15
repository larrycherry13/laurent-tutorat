"use client";

import { useActionState } from "react";

import { updateMeetingUrl } from "@/actions/admin-sessions";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { initialFormState } from "@/lib/forms";

export function MeetingUrlForm({
  sessionId,
  meetingUrl,
  defaultUrl,
}: {
  sessionId: string;
  meetingUrl: string | null;
  defaultUrl: string | null;
}) {
  const [state, action] = useActionState(updateMeetingUrl, initialFormState);

  return (
    <form key={JSON.stringify(state.values ?? {})} action={action} className="grid gap-3" noValidate>
      <FormAlert state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <TextField
        name="meetingUrl"
        label="Lien pour cette séance (facultatif)"
        type="url"
        inputMode="url"
        placeholder={defaultUrl ?? "https://meet.google.com/…"}
        defaultValue={state.values?.meetingUrl ?? meetingUrl ?? ""}
        hint={
          defaultUrl
            ? "Vide : le lien par défaut des paramètres est utilisé."
            : "Aucun lien par défaut : ajoutez-en un ici ou dans les paramètres."
        }
        error={state.fieldErrors?.meetingUrl}
      />
      <SubmitButton variant="outline" pendingLabel="Enregistrement…">
        Enregistrer le lien
      </SubmitButton>
    </form>
  );
}
