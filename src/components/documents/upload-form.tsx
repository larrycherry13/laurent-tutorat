"use client";

import { Loader2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { recordDocuments } from "@/actions/documents";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  DOCUMENTS_BUCKET,
  documentFileProblem,
  formatFileSize,
  MAX_FILES_PER_UPLOAD,
  safeStorageName,
  uploadBatchProblem,
} from "@/lib/documents";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/client";

type UploadFormProps = {
  /** The family's parent id: files go to « <familyParentId>/<studentId>/… » (Storage RLS checks it). */
  familyParentId: string;
  students: { id: string; firstName: string }[];
};

/** Files sent to Storage at the same time (enough for speed, gentle on phone connections). */
const PARALLEL_UPLOADS = 3;

type Uploaded = { storagePath: string; fileName: string; mimeType: string; sizeBytes: number };

const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

export function DocumentUploadForm({ familyParentId, students }: UploadFormProps) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [studentId, setStudentId] = useState(students.length === 1 ? students[0].id : "");
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [state, setState] = useState<FormState>({ status: "idle" });
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const problems = files.map((file) => documentFileProblem(file));
  const batchProblem = uploadBatchProblem(files);
  const blocked = files.length === 0 || problems.some(Boolean) || Boolean(batchProblem);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const known = new Set(files.map(fileKey));
    const added = Array.from(list).filter((file) => !known.has(fileKey(file)));
    setFiles([...files, ...added]);
    setState({ status: "idle" });
    // Reset the native input so the same file can be picked again after removing it.
    if (fileInput.current) fileInput.current.value = "";
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId) return setState({ status: "error", message: "Choisissez l'enfant concerné." });
    if (files.length === 0) return setState({ status: "error", message: "Choisissez au moins un fichier." });
    const firstProblem = batchProblem ?? problems.find(Boolean);
    if (firstProblem) return setState({ status: "error", message: firstProblem });

    startTransition(async () => {
      const supabase = createClient();
      const uploaded: Uploaded[] = [];
      const failed: string[] = [];
      setProgress({ done: 0, total: files.length });

      const queue = [...files];
      const worker = async () => {
        for (let file = queue.shift(); file; file = queue.shift()) {
          const path = `${familyParentId}/${studentId}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
          const { error } = await supabase.storage
            .from(DOCUMENTS_BUCKET)
            .upload(path, file, { contentType: file.type || undefined, upsert: false });
          if (error) failed.push(file.name);
          else uploaded.push({ storagePath: path, fileName: file.name, mimeType: file.type, sizeBytes: file.size });
          setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL_UPLOADS, files.length) }, worker));
      setProgress(null);

      if (uploaded.length === 0) {
        setState({ status: "error", message: "L'envoi n'a pas fonctionné. Vérifiez votre connexion et réessayez." });
        return;
      }

      const result = await recordDocuments({ studentId, note, files: uploaded });
      if (result.status !== "success") {
        setState(result);
        return;
      }

      // Keep only what failed, so the parent can simply try again.
      setFiles(files.filter((file) => failed.includes(file.name)));
      setNote("");
      setState(
        failed.length > 0
          ? {
              status: "error",
              message: `${result.message} Ces fichiers n'ont pas pu être envoyés, réessayez : ${failed.join(", ")}.`,
            }
          : result,
      );
      router.refresh();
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
          Fichiers
        </Label>
        <input
          ref={fileInput}
          id="field-file"
          type="file"
          multiple
          disabled={pending}
          onChange={(event) => addFiles(event.target.files)}
          aria-describedby="field-file-hint"
          className="block w-full rounded-md border border-input p-2 text-base file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-secondary file:px-4 file:text-base file:font-medium"
        />
        <p id="field-file-hint" className={batchProblem ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
          {batchProblem ??
            (files.length > 0
              ? `${files.length} fichier${files.length > 1 ? "s" : ""} · ${formatFileSize(totalBytes)}. Vous pouvez en ajouter d'autres.`
              : `PDF, photos, Word, Excel… Jusqu'à ${MAX_FILES_PER_UPLOAD} fichiers et 200 Mo par envoi, 20 Mo par fichier. Sur téléphone, vous pouvez prendre une photo.`)}
        </p>
      </div>

      {files.length > 0 ? (
        <ul className="grid max-h-80 gap-2 overflow-y-auto">
          {files.map((file, index) => (
            <li key={fileKey(file)} className="flex items-start gap-2 rounded-lg border p-2 pl-3">
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate text-base">{file.name}</span>
                <span className={problems[index] ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
                  {problems[index] ?? formatFileSize(file.size)}
                </span>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => setFiles(files.filter((f) => f !== file))}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label={`Retirer ${file.name}`}
              >
                <X className="size-5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <TextField
        name="note"
        label="Note pour Laurent (facultatif)"
        placeholder="Ex. : examen corrigé du chapitre 3"
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />

      <Button type="submit" disabled={pending || blocked} className="h-12 w-full gap-2 text-base">
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Upload className="size-5" aria-hidden />}
        {pending
          ? progress
            ? `Envoi ${progress.done} / ${progress.total}…`
            : "Enregistrement…"
          : files.length > 1
            ? `Envoyer les ${files.length} documents`
            : "Envoyer le document"}
      </Button>
    </form>
  );
}
