"use client";

import { useActionState, useState } from "react";

import { createExam, updateExam } from "@/actions/exams";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { EXAM_KIND_LABELS, EXAM_KINDS, SUBJECT_LABELS, type Subject } from "@/lib/catalog";
import { initialFormState } from "@/lib/forms";
import type { Tables } from "@/types/database.types";

export type ExamStudent = { id: string; firstName: string; subjects: Subject[] };

type ExamFormProps = {
  students: ExamStudent[];
  exam?: Tables<"exams">;
  /** Pre-filled date (YYYY-MM-DD) when adding from a calendar day. */
  defaultDate?: string;
};

export function ExamForm({ students, exam, defaultDate }: ExamFormProps) {
  const [state, action] = useActionState(exam ? updateExam : createExam, initialFormState);
  const v = state.values;
  const errors = state.fieldErrors ?? {};

  const initial = {
    studentId: v?.studentId ?? exam?.student_id ?? (students.length === 1 ? students[0].id : ""),
    kind: v?.kind ?? exam?.kind ?? "exam",
    subject: v?.subject ?? exam?.subject ?? "",
    title: v?.title ?? exam?.title ?? "",
    examDate: v?.examDate ?? exam?.exam_date ?? defaultDate ?? "",
    startTime: v?.startTime ?? exam?.start_time?.slice(0, 5) ?? "",
    notes: v?.notes ?? exam?.notes ?? "",
  };

  return (
    // key remounts the fields with the echoed values after each submission
    <form key={JSON.stringify(v ?? {})} action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />
      {exam ? <input type="hidden" name="examId" value={exam.id} /> : null}
      <ExamFields students={students} initial={initial} errors={errors} />
      <SubmitButton pendingLabel="Enregistrement…">{exam ? "Enregistrer les modifications" : "Ajouter au calendrier"}</SubmitButton>
    </form>
  );
}

function ExamFields({
  students,
  initial,
  errors,
}: {
  students: ExamStudent[];
  initial: Record<"studentId" | "kind" | "subject" | "title" | "examDate" | "startTime" | "notes", string>;
  errors: Record<string, string | undefined>;
}) {
  const [studentId, setStudentId] = useState(initial.studentId);
  const [subject, setSubject] = useState(initial.subject);
  const student = students.find((s) => s.id === studentId);
  const subjects = student?.subjects ?? [];

  return (
    <>
      {students.length === 1 ? (
        <input type="hidden" name="studentId" value={students[0].id} />
      ) : (
        <SelectField
          name="studentId"
          label="Pour quel enfant ?"
          value={studentId}
          onChange={(event) => {
            const next = students.find((s) => s.id === event.target.value);
            setStudentId(event.target.value);
            if (!next?.subjects.some((s) => s === subject)) setSubject("");
          }}
          error={errors.studentId}
        >
          <option value="" disabled>
            Choisir…
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.firstName}
            </option>
          ))}
        </SelectField>
      )}

      <SelectField name="kind" label="Type" defaultValue={initial.kind} error={errors.kind}>
        {EXAM_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {EXAM_KIND_LABELS[kind]}
          </option>
        ))}
      </SelectField>

      <SelectField
        name="subject"
        label="Matière (facultatif)"
        value={subject}
        onChange={(event) => setSubject(event.target.value)}
        disabled={!student}
        error={errors.subject}
      >
        <option value="">{student ? "Non précisée" : "Choisissez d'abord l'enfant"}</option>
        {subjects.map((s) => (
          <option key={s} value={s}>
            {SUBJECT_LABELS[s]}
          </option>
        ))}
      </SelectField>

      <TextField
        name="title"
        label="Description"
        placeholder="Ex. : Examen chapitre 4, fonctions"
        maxLength={120}
        required
        defaultValue={initial.title}
        error={errors.title}
      />

      <TextField name="examDate" label="Date" type="date" required defaultValue={initial.examDate} error={errors.examDate} />

      <TextField
        name="startTime"
        label="Heure (facultatif)"
        type="time"
        defaultValue={initial.startTime}
        error={errors.startTime}
      />

      <TextareaField
        name="notes"
        label="Notes (facultatif)"
        hint="Ex. : matière couverte, documents permis, pondération…"
        maxLength={1000}
        defaultValue={initial.notes}
        error={errors.notes}
      />
    </>
  );
}
