import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/layout/back-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";
import {
  EXAM_KIND_LABELS,
  GRADE_LEVEL_LABELS,
  MATH_TRACK_LABELS,
  PAYMENT_STATUS_LABELS,
  REFERRAL_SOURCE_LABELS,
  SESSION_MODE_LABELS,
  sessionStatusLabel,
  SUBJECT_LABELS,
} from "@/lib/catalog";
import {
  formatDate,
  formatDateKey,
  formatDateTime,
  formatDuration,
  formatLocalTime,
  minutesBetween,
  toLocalDateKey,
} from "@/lib/datetime";
import { formatFileSize } from "@/lib/documents";
import { formatCents } from "@/lib/money";
import { listDocumentsForStudent } from "@/queries/documents";
import { listUpcomingExamsForStudent } from "@/queries/exams";
import { getStudentDetail } from "@/queries/students";
import { studentIdSchema } from "@/validations/students";

export const metadata: Metadata = { title: "Fiche élève" };

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-base break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

function NotProvided() {
  return <span className="text-muted-foreground">Non précisé</span>;
}

export default async function AdminStudentPage({ params }: PageProps<"/admin/eleves/[studentId]">) {
  await requireAdmin();
  const { studentId } = await params;

  const id = studentIdSchema.safeParse(studentId);
  if (!id.success) notFound();

  const [detail, exams, documents] = await Promise.all([
    getStudentDetail(id.data),
    listUpcomingExamsForStudent(id.data, toLocalDateKey(new Date())),
    listDocumentsForStudent(id.data),
  ]);
  if (!detail) notFound();

  const { student, sessions } = detail;
  const parent = student.parent;

  return (
    <div className="grid gap-6">
      <BackLink href="/admin/eleves">Élèves</BackLink>

      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {student.first_name} {student.last_name}
        </h1>
        {student.archived_at ? (
          <p className="text-base font-medium text-destructive">
            Profil retiré par le parent le {formatDate(student.archived_at)}
          </p>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Élève</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4">
            <InfoRow label="Niveau">{GRADE_LEVEL_LABELS[student.grade_level]}</InfoRow>
            {student.math_track ? (
              <InfoRow label="Séquence de mathématiques">{MATH_TRACK_LABELS[student.math_track]}</InfoRow>
            ) : null}
            <InfoRow label="Matières">{student.subjects.map((s) => SUBJECT_LABELS[s]).join(", ")}</InfoRow>
            <InfoRow label="École">{student.school ?? <NotProvided />}</InfoRow>
            <InfoRow label="Accès élève">
              {student.user_id ? "Actif : l'élève réserve et dépose ses documents avec son propre compte" : <NotProvided />}
            </InfoRow>
            <InfoRow label="Courriel de l'élève">
              {student.email ? (
                <a href={`mailto:${student.email}`} className="text-primary underline-offset-4 hover:underline">
                  {student.email}
                </a>
              ) : (
                <NotProvided />
              )}
            </InfoRow>
            <InfoRow label="Difficultés">{student.difficulties ?? <NotProvided />}</InfoRow>
            <InfoRow label="Objectifs">{student.goals ?? <NotProvided />}</InfoRow>
            <InfoRow label="Profil créé le">{formatDate(student.created_at)}</InfoRow>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Parent</CardTitle>
        </CardHeader>
        <CardContent>
          {parent ? (
            <dl className="grid gap-4">
              <InfoRow label="Nom">{parent.full_name || <NotProvided />}</InfoRow>
              <InfoRow label="Courriel">
                <a href={`mailto:${parent.email}`} className="text-primary underline-offset-4 hover:underline">
                  {parent.email}
                </a>
              </InfoRow>
              <InfoRow label="Téléphone">
                {parent.phone ? (
                  <a href={`tel:${parent.phone}`} className="text-primary underline-offset-4 hover:underline">
                    {parent.phone}
                  </a>
                ) : (
                  <NotProvided />
                )}
              </InfoRow>
              <InfoRow label="Source d'inscription">
                {parent.referral_source ? REFERRAL_SOURCE_LABELS[parent.referral_source] : <NotProvided />}
              </InfoRow>
            </dl>
          ) : (
            <p className="text-base text-muted-foreground">Coordonnées du parent introuvables.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Documents déposés</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucun document.</p>
          ) : (
            <ul className="grid gap-2">
              {documents.map((doc) => (
                <li key={doc.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-base font-medium break-all">{doc.file_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(doc.created_at)} · {formatFileSize(doc.size_bytes)}
                      {doc.note ? ` · ${doc.note}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={`/fichiers/${doc.id}`}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex h-12 items-center rounded-md border px-4 text-base font-medium hover:bg-accent"
                    >
                      Ouvrir
                    </a>
                    <a
                      href={`/fichiers/${doc.id}?telecharger=1`}
                      className="inline-flex h-12 items-center rounded-md border px-4 text-base font-medium hover:bg-accent"
                    >
                      Télécharger
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Examens à venir</CardTitle>
        </CardHeader>
        <CardContent>
          {exams.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucun examen noté par le parent.</p>
          ) : (
            <ul className="grid gap-3">
              {exams.map((exam) => (
                <li key={exam.id} className="grid gap-1 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/40">
                  <p className="text-base font-medium first-letter:uppercase">
                    {formatDateKey(exam.exam_date)}
                    {exam.start_time ? ` à ${formatLocalTime(exam.start_time)}` : ""}
                  </p>
                  <p className="text-base">
                    {EXAM_KIND_LABELS[exam.kind]} : {exam.title}
                    {exam.subject ? ` · ${SUBJECT_LABELS[exam.subject]}` : ""}
                  </p>
                  {exam.notes ? <p className="text-sm whitespace-pre-line text-muted-foreground">{exam.notes}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">10 dernières séances</CardTitle>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune séance pour l&apos;instant.</p>
          ) : (
            <ul className="grid gap-3">
              {sessions.map((session) => (
                <li key={session.id}>
                  <Link href={`/admin/seances/${session.id}`} className="grid gap-1 rounded-lg border p-4 hover:bg-accent">
                  <p className="text-base font-medium first-letter:uppercase">{formatDateTime(session.starts_at)}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDuration(minutesBetween(session.starts_at, session.ends_at))} · {SESSION_MODE_LABELS[session.mode]} ·{" "}
                    {sessionStatusLabel(session.status, session.cancellation_fee_cents)}
                    {session.amount_due_cents > 0
                      ? ` · ${formatCents(session.amount_due_cents)} · ${PAYMENT_STATUS_LABELS[session.payment_status]}`
                      : ""}
                  </p>
                </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
