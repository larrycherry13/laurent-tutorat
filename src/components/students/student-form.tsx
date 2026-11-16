"use client";

import { useActionState, useState } from "react";

import { createStudent, updateStudent } from "@/actions/students";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import {
  GRADE_LEVEL_LABELS,
  GRADE_LEVELS,
  MATH_TRACK_LABELS,
  MATH_TRACKS,
  requiresMathTrack,
  SUBJECT_LABELS,
  subjectsForLevel,
  SUBJECTS,
  type GradeLevel,
  type Subject,
} from "@/lib/catalog";
import { initialFormState } from "@/lib/forms";
import type { Tables } from "@/types/database.types";

type InitialValues = {
  firstName: string;
  lastName: string;
  gradeLevel: GradeLevel | "";
  mathTrack: string;
  subjects: Subject[];
  school: string;
  email: string;
  difficulties: string;
  goals: string;
};

function isGradeLevel(value: string): value is GradeLevel {
  return (GRADE_LEVELS as readonly string[]).includes(value);
}

function isSubject(value: string): value is Subject {
  return (SUBJECTS as readonly string[]).includes(value);
}

function fromStudent(student?: Tables<"students">): InitialValues {
  return {
    firstName: student?.first_name ?? "",
    lastName: student?.last_name ?? "",
    gradeLevel: student?.grade_level ?? "",
    mathTrack: student?.math_track ?? "",
    subjects: student?.subjects ?? [],
    school: student?.school ?? "",
    email: student?.email ?? "",
    difficulties: student?.difficulties ?? "",
    goals: student?.goals ?? "",
  };
}

function fromEcho(values: Record<string, string>): InitialValues {
  const level = values.gradeLevel ?? "";
  return {
    firstName: values.firstName ?? "",
    lastName: values.lastName ?? "",
    gradeLevel: isGradeLevel(level) ? level : "",
    mathTrack: values.mathTrack ?? "",
    subjects: (values.subjects ?? "").split(",").filter(isSubject),
    school: values.school ?? "",
    email: values.email ?? "",
    difficulties: values.difficulties ?? "",
    goals: values.goals ?? "",
  };
}

export function StudentForm({ student }: { student?: Tables<"students"> }) {
  const [state, action] = useActionState(student ? updateStudent : createStudent, initialFormState);
  const initial = state.values ? fromEcho(state.values) : fromStudent(student);
  const errors = state.fieldErrors ?? {};

  return (
    // key remounts the fields with the echoed values after each submission
    <form key={JSON.stringify(state.values ?? {})} action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />
      {student ? <input type="hidden" name="studentId" value={student.id} /> : null}

      <TextField
        name="firstName"
        label="Prénom"
        autoComplete="off"
        required
        maxLength={80}
        defaultValue={initial.firstName}
        error={errors.firstName}
      />
      <TextField
        name="lastName"
        label="Nom de famille"
        autoComplete="off"
        required
        maxLength={80}
        defaultValue={initial.lastName}
        error={errors.lastName}
      />

      <LevelAndSubjects initial={initial} errors={errors} />

      <TextField
        name="school"
        label="École (facultatif)"
        autoComplete="off"
        maxLength={120}
        defaultValue={initial.school}
        error={errors.school}
      />
      <TextField
        name="email"
        label="Courriel de l'élève (facultatif)"
        hint="Il recevra aussi la confirmation, le rappel avec le lien de la rencontre et les comptes-rendus. Vous continuez de tout recevoir."
        type="email"
        inputMode="email"
        autoComplete="off"
        maxLength={320}
        defaultValue={initial.email}
        error={errors.email}
      />
      <TextareaField
        name="difficulties"
        label="Difficultés (facultatif)"
        hint="Ex. : fractions, résolution de problèmes, stress pendant les examens…"
        maxLength={2000}
        defaultValue={initial.difficulties}
        error={errors.difficulties}
      />
      <TextareaField
        name="goals"
        label="Objectifs (facultatif)"
        hint="Ex. : réussir l'examen du ministère, remonter sa note à 75 %, prendre de l'avance…"
        maxLength={2000}
        defaultValue={initial.goals}
        error={errors.goals}
      />

      <SubmitButton pendingLabel="Enregistrement…">
        {student ? "Enregistrer les modifications" : "Ajouter cet enfant"}
      </SubmitButton>
    </form>
  );
}

function LevelAndSubjects({
  initial,
  errors,
}: {
  initial: InitialValues;
  errors: Record<string, string | undefined>;
}) {
  const [level, setLevel] = useState<GradeLevel | "">(initial.gradeLevel);
  const [subjects, setSubjects] = useState<Subject[]>(initial.subjects);
  const [mathTrack, setMathTrack] = useState(initial.mathTrack);
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);

  const available = level ? subjectsForLevel(level) : [];
  const showTrack = level !== "" && requiresMathTrack(level, subjects);

  function changeLevel(next: string) {
    if (!isGradeLevel(next)) return;
    const allowed = subjectsForLevel(next);
    const kept = subjects.filter((subject) => allowed.includes(subject));
    const removed = subjects.filter((subject) => !allowed.includes(subject));
    setLevel(next);
    setSubjects(kept);
    if (!requiresMathTrack(next, kept)) setMathTrack("");
    setRemovedNotice(
      removed.length > 0
        ? `Retiré, car non offert à ce niveau : ${removed.map((s) => SUBJECT_LABELS[s]).join(", ")}.`
        : null,
    );
  }

  function toggleSubject(subject: Subject, checked: boolean) {
    const next = checked ? [...subjects, subject] : subjects.filter((s) => s !== subject);
    setSubjects(next);
    if (level === "" || !requiresMathTrack(level, next)) setMathTrack("");
  }

  return (
    <>
      <SelectField
        name="gradeLevel"
        label="Niveau scolaire"
        required
        value={level}
        onChange={(event) => changeLevel(event.target.value)}
        error={errors.gradeLevel}
      >
        <option value="" disabled>
          Choisir…
        </option>
        {GRADE_LEVELS.map((value) => (
          <option key={value} value={value}>
            {GRADE_LEVEL_LABELS[value]}
          </option>
        ))}
      </SelectField>

      <fieldset
        className="grid gap-2"
        aria-describedby={errors.subjects ? "field-subjects-error" : undefined}
        aria-invalid={errors.subjects ? true : undefined}
      >
        <legend className="mb-2 text-base font-medium">Matières</legend>
        {level === "" ? (
          <p className="text-sm text-muted-foreground">Choisissez d&apos;abord le niveau scolaire.</p>
        ) : (
          <div className="grid gap-2">
            {available.map((subject) => {
              const checked = subjects.includes(subject);
              return (
                <label
                  key={subject}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 text-base has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                >
                  <input
                    type="checkbox"
                    name="subjects"
                    value={subject}
                    checked={checked}
                    onChange={(event) => toggleSubject(subject, event.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  {SUBJECT_LABELS[subject]}
                </label>
              );
            })}
          </div>
        )}
        {removedNotice ? (
          <p role="status" className="text-sm text-muted-foreground">
            {removedNotice}
          </p>
        ) : null}
        {errors.subjects ? (
          <p id="field-subjects-error" className="text-sm font-medium text-destructive">
            {errors.subjects}
          </p>
        ) : null}
      </fieldset>

      {showTrack ? (
        <SelectField
          name="mathTrack"
          label="Séquence de mathématiques"
          required
          value={mathTrack}
          onChange={(event) => setMathTrack(event.target.value)}
          hint="Indiquée sur le bulletin ou l'horaire de votre enfant."
          error={errors.mathTrack}
        >
          <option value="" disabled>
            Choisir…
          </option>
          {MATH_TRACKS.map((value) => (
            <option key={value} value={value}>
              {MATH_TRACK_LABELS[value]}
            </option>
          ))}
        </SelectField>
      ) : null}
    </>
  );
}
