"use client";

import { useActionState } from "react";

import { addAvailabilityBlock, addAvailabilityRule } from "@/actions/admin-settings";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { SESSION_MODE_LABELS, SESSION_MODES } from "@/lib/catalog";
import { initialFormState } from "@/lib/forms";

const WEEKDAYS: [string, string][] = [
  ["1", "Lundi"],
  ["2", "Mardi"],
  ["3", "Mercredi"],
  ["4", "Jeudi"],
  ["5", "Vendredi"],
  ["6", "Samedi"],
  ["7", "Dimanche"],
];

const checkboxClass =
  "flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 text-base has-[:checked]:border-primary has-[:checked]:bg-primary/5";

function GroupError({ message }: { message?: string }) {
  return message ? <p className="text-sm font-medium text-destructive">{message}</p> : null;
}

export function AvailabilityRuleForm() {
  const [state, action] = useActionState(addAvailabilityRule, initialFormState);
  const e = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormAlert state={state} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-base font-medium">Jours</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WEEKDAYS.map(([value, label]) => (
            <label key={value} className={checkboxClass}>
              <input type="checkbox" name="weekdays" value={value} className="size-5 accent-primary" />
              {label}
            </label>
          ))}
        </div>
        <GroupError message={e.weekdays} />
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <TextField name="startTime" label="De" type="time" defaultValue="16:00" error={e.startTime} />
        <TextField name="endTime" label="À" type="time" defaultValue="21:00" error={e.endTime} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-base font-medium">Formats offerts</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SESSION_MODES.map((mode) => (
            <label key={mode} className={checkboxClass}>
              <input type="checkbox" name="modes" value={mode} defaultChecked className="size-5 accent-primary" />
              {SESSION_MODE_LABELS[mode]}
            </label>
          ))}
        </div>
        <GroupError message={e.modes} />
      </fieldset>
      <SubmitButton pendingLabel="Ajout…">Ajouter cette plage</SubmitButton>
    </form>
  );
}

export function AvailabilityBlockForm({ todayKey }: { todayKey: string }) {
  const [state, action] = useActionState(addAvailabilityBlock, initialFormState);
  const v = state.status === "error" ? (state.values ?? {}) : {};
  const e = state.fieldErrors ?? {};

  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <FormAlert state={state} />
      <div className="grid grid-cols-2 gap-3">
        <TextField name="startDate" label="Du" type="date" min={todayKey} defaultValue={v.startDate ?? todayKey} error={e.startDate} />
        <TextField name="endDate" label="Au (inclus)" type="date" min={todayKey} defaultValue={v.endDate ?? todayKey} error={e.endDate} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <TextField name="startTime" label="Dès (facultatif)" type="time" defaultValue={v.startTime} error={e.startTime} />
        <TextField name="endTime" label="Jusqu'à (facultatif)" type="time" defaultValue={v.endTime} error={e.endTime} />
      </div>
      <p className="text-sm text-muted-foreground">Sans heures : les journées complètes sont bloquées.</p>
      <TextField name="reason" label="Motif (privé, facultatif)" placeholder="Vacances, rendez-vous…" defaultValue={v.reason} error={e.reason} />
      <SubmitButton pendingLabel="Blocage…">Bloquer cette période</SubmitButton>
    </form>
  );
}
