import type { Metadata } from "next";
import { FileText } from "lucide-react";

import { deleteDocument } from "@/actions/documents";
import { DocumentUploadForm } from "@/components/documents/upload-form";
import { ActionButton } from "@/components/forms/action-button";
import { AddStudentLink } from "@/components/students/add-student-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { formatDate } from "@/lib/datetime";
import { formatFileSize } from "@/lib/documents";
import { listMyDocuments } from "@/queries/documents";
import { listMyStudents } from "@/queries/students";

export const metadata: Metadata = { title: "Documents" };

export default async function ParentDocumentsPage() {
  const user = await requirePortalUser();
  const [students, documents] = await Promise.all([listMyStudents(), listMyDocuments()]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="text-base text-muted-foreground">
          Examens corrigés, notes de cours, exercices difficiles : déposez-les ici, Laurent les consulte avant la séance.
          Vos fichiers restent privés.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Envoyer un document</CardTitle>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <div className="grid gap-3">
              <p className="text-base text-muted-foreground">Ajoutez d&apos;abord le profil de votre enfant.</p>
              <AddStudentLink />
            </div>
          ) : (
            <DocumentUploadForm familyParentId={user.familyParentId} students={students.map((s) => ({ id: s.id, firstName: s.first_name }))} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Mes documents</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucun document pour l&apos;instant.</p>
          ) : (
            <ul className="grid gap-3">
              {documents.map((doc) => (
                <li key={doc.id} className="grid gap-3 rounded-lg border p-3">
                  <a href={`/fichiers/${doc.id}`} target="_blank" rel="noopener" className="flex items-start gap-3 hover:underline">
                    <FileText className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    <span className="grid min-w-0 gap-0.5">
                      <span className="text-base font-medium break-all">{doc.file_name}</span>
                      <span className="text-sm text-muted-foreground">
                        {doc.students?.first_name} · {formatDate(doc.created_at)} · {formatFileSize(doc.size_bytes)}
                      </span>
                      {doc.note ? <span className="text-sm text-muted-foreground">{doc.note}</span> : null}
                    </span>
                  </a>
                  <ActionButton
                    action={deleteDocument}
                    fields={{ documentId: doc.id }}
                    confirm={`Supprimer « ${doc.file_name} » ? Laurent n'y aura plus accès.`}
                    className="text-destructive hover:text-destructive"
                  >
                    Supprimer
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
