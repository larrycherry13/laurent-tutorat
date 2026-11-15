"use client";

import { useActionState } from "react";

import { saveSettings } from "@/actions/admin-settings";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { initialFormState } from "@/lib/forms";

export type SettingsValues = {
  interacEmail: string;
  hourlyRate: string;
  inPersonAddress: string;
  onlineMeetingUrl: string;
  bookingMinNoticeHours: string;
  cancellationWindowHours: string;
  bookingHorizonDays: string;
  dailyLimitMinutes: string;
  lateCancellationFeePercent: string;
};

const DAILY_LIMITS = [
  ["60", "1 h"],
  ["90", "1 h 30"],
  ["120", "2 h"],
  ["150", "2 h 30"],
  ["180", "3 h"],
  ["240", "4 h"],
  ["300", "5 h"],
] as const;

export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const [state, action] = useActionState(saveSettings, initialFormState);
  const v = { ...initial, ...(state.values ?? {}) } as SettingsValues;
  const e = state.fieldErrors ?? {};

  return (
    <form key={JSON.stringify(state.values ?? {})} action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />

      <h2 className="text-lg font-semibold">Paiement</h2>
      <TextField name="interacEmail" label="Courriel Interac" type="email" defaultValue={v.interacEmail} error={e.interacEmail} />
      <TextField
        name="hourlyRate"
        label="Tarif horaire ($)"
        inputMode="decimal"
        defaultValue={v.hourlyRate}
        hint="Les séances de 1 h 30 ou 2 h sont calculées au prorata. Les séances déjà réservées gardent leur prix."
        error={e.hourlyRate}
      />

      <h2 className="pt-2 text-lg font-semibold">Lieux</h2>
      <TextField
        name="inPersonAddress"
        label="Adresse des séances en personne"
        defaultValue={v.inPersonAddress}
        error={e.inPersonAddress}
      />
      <TextField
        name="onlineMeetingUrl"
        label="Lien de rencontre en ligne par défaut"
        type="url"
        inputMode="url"
        placeholder="https://meet.google.com/…"
        defaultValue={v.onlineMeetingUrl}
        hint="Envoyé dans le rappel et affiché au parent. Modifiable séance par séance."
        error={e.onlineMeetingUrl}
      />

      <h2 className="pt-2 text-lg font-semibold">Règles de réservation</h2>
      <TextField
        name="bookingMinNoticeHours"
        label="Délai minimum avant une réservation (heures)"
        inputMode="numeric"
        defaultValue={v.bookingMinNoticeHours}
        error={e.bookingMinNoticeHours}
      />
      <TextField
        name="bookingHorizonDays"
        label="Réservation possible jusqu'à (jours à l'avance)"
        inputMode="numeric"
        defaultValue={v.bookingHorizonDays}
        error={e.bookingHorizonDays}
      />
      <SelectField
        name="dailyLimitMinutes"
        label="Maximum par famille et par jour"
        defaultValue={v.dailyLimitMinutes}
        error={e.dailyLimitMinutes}
      >
        {DAILY_LIMITS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>

      <h2 className="pt-2 text-lg font-semibold">Annulation</h2>
      <TextField
        name="cancellationWindowHours"
        label="Annulation gratuite jusqu'à (heures avant)"
        inputMode="numeric"
        defaultValue={v.cancellationWindowHours}
        error={e.cancellationWindowHours}
      />
      <TextField
        name="lateCancellationFeePercent"
        label="Frais d'annulation tardive (% de la séance)"
        inputMode="numeric"
        defaultValue={v.lateCancellationFeePercent}
        error={e.lateCancellationFeePercent}
      />

      <SubmitButton pendingLabel="Enregistrement…">Enregistrer les paramètres</SubmitButton>
    </form>
  );
}
