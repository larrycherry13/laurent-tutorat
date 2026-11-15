"use client";

import { Loader2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { recordDocument } from "@/actions/documents";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DOCUMENTS_BUCKET, documentFileProblem, formatFileSize, safeStorageName } from "@/lib/documents";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/client";

type UploadFormProps = {
  /** The signed-in parent's id: files go to « <userId>/<studentId>/… » (Storage RLS checks it). */
  userId: string;
  students: { id: string; firstName: string }[];
};

export function DocumentUploadForm({ userId, students }: UploadFormProps) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [studentId, setStudentId] = useState(students.length === 1 ? students[0].id : "");
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<FormState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const problem = file ? documentFileProblem(file) : null;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId) return setState({ status: "error", message: "Choisissez l'enfant concerné." });
    if (!file) return setState({ status: "error", message: "Choisissez un fichier." });
    if (problem) return setState({ status: "error", message: problem });

    startTransition(async () => {
      const path = `${userId}/${studentId}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
      const supabase = createClient();
      const { error } = await supabase.storage
        .from(DOCUMENTS_BUCKET)
        .upload(path, file, { contentType: file.type || undefined, upsert: false });

      if (error) {
        setState({ status: "error", message: "L'envoi du fichier n'a pas fonctionné. Vérifiez votre connexion et réessayez." });
        return;
      }

      const result = await recordDocument({
        studentId,
        storagePath: path,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        note,
      });
      setState(result);
      if (result.status === "success") {
        setFile(null);
        setNote("");
        if (fileInput.current) fileInput.current.value = "";
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <FormAlert state={state} />

      {students.length > 1 ? (
        <SelectField name="studentId" label="Pour quel enfant ?" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="" disabled>
            Choisir…
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.firstName}
            </option>
          ))}
        </SelectField>
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="field-file" className="text-base">
          Fichier
        </Label>
        <input
          ref={fileInput}
          id="field-file"
          type="file"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setState({ status: "idle" });
          }}
          aria-describedby="field-file-hint"
          className="block w-full rounded-md border border-input p-2 text-base file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-secondary file:px-4 file:text-base file:font-medium"
        />
        <p id="field-file-hint" className={problem ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
          {problem ?? (file ? `${file.name} · ${formatFileSize(file.size)}` : "PDF, photo, Word, Excel… 20 Mo maximum. Sur téléphone, vous pouvez prendre une photo.")}
        </p>
      </div>

      <TextField
        name="note"
        label="Note pour Laurent (facultatif)"
        placeholder="Ex. : examen corrigé du chapitre 3"
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />

      <Button type="submit" disabled={pending || !file || Boolean(problem)} className="h-12 w-full gap-2 text-base">
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Upload className="size-5" aria-hidden />}
        {pending ? "Envoi en cours…" : "Envoyer le document"}
      </Button>
    </form>
  );
}
