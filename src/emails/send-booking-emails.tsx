import "server-only";

import { BookingConfirmationEmail, type EmailSessionLine } from "@/emails/booking-confirmation";
import { BookingNotificationEmail } from "@/emails/booking-notification";
import { cancellationPolicyText } from "@/lib/booking";
import { SESSION_MODE_LABELS, type SessionMode } from "@/lib/catalog";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { adminNotificationAddress, sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { formatCents } from "@/lib/money";

export type BookingEmailData = {
  studentId: string;
  sessions: {
    startsAt: string;
    endsAt: string;
    mode: SessionMode;
    /** Total of the session, travel fee included. */
    priceCents: number;
    travelFeeCents: number;
    /** Address of an in-person session (the family's home). */
    location: string | null;
  }[];
  parentMessage: string | null;
  student: { firstName: string; lastName: string; email: string | null };
  parent: { fullName: string; email: string; phone: string | null };
  /** The student booked from their own account (the parent is still the recipient). */
  bookedByStudent: boolean;
  settings: {
    interacEmail: string;
    inPersonAddress: string | null;
    cancellationWindowHours: number;
    lateCancellationFeePercent: number;
  };
};

/** Confirmation to the parent + notice to the tutor. Never throws (see sendEmail). */
export async function sendBookingEmails(data: BookingEmailData): Promise<void> {
  const { sessions, student, parent, settings } = data;
  const lines: EmailSessionLine[] = sessions.map((s) => ({
    when: formatDateTime(s.startsAt),
    duration: formatDuration(minutesBetween(s.startsAt, s.endsAt)),
    mode: SESSION_MODE_LABELS[s.mode],
    price:
      s.travelFeeCents > 0
        ? `${formatCents(s.priceCents)} (dont ${formatCents(s.travelFeeCents)} de déplacement)`
        : formatCents(s.priceCents),
  }));
  // The tutor's copy says where each in-person session takes place.
  const adminLines: EmailSessionLine[] = lines.map((line, i) => {
    const location = sessions[i].location;
    return location ? { ...line, mode: `${line.mode} · ${location}` } : line;
  });
  const inPersonLocation = sessions.find((s) => s.mode === "in_person")?.location ?? null;
  const total = formatCents(sessions.reduce((sum, s) => sum + s.priceCents, 0));
  const hasInPerson = sessions.some((s) => s.mode === "in_person");
  const hasOnline = sessions.some((s) => s.mode === "online");
  const adminEmail = adminNotificationAddress();
  const studentFullName = `${student.firstName} ${student.lastName}`;
  const first = lines[0]?.when ?? "";
  const subjectSuffix = sessions.length > 1 ? `${sessions.length} séances, dès le ${first}` : first;

  await Promise.all([
    sendEmail({
      to: parent.email,
      cc: student.email,
      subject:
        (data.bookedByStudent ? `${student.firstName} a réservé · ` : "") +
        (sessions.length > 1 ? `Séances confirmées : ${subjectSuffix}` : `Séance confirmée : ${first}`),
      replyTo: adminEmail ?? undefined,
      react: (
        <BookingConfirmationEmail
          parentFirstName={parent.fullName.split(" ")[0] || "bonjour"}
          studentFirstName={student.firstName}
          sessions={lines}
          total={total}
          interacEmail={settings.interacEmail}
          inPersonAddress={hasInPerson ? (inPersonLocation ?? settings.inPersonAddress) : null}
          hasOnline={hasOnline}
          cancellationPolicy={cancellationPolicyText(settings.cancellationWindowHours, settings.lateCancellationFeePercent)}
          portalUrl={`${publicEnv.NEXT_PUBLIC_SITE_URL}/portail`}
        />
      ),
    }),
    adminEmail
      ? sendEmail({
          to: adminEmail,
          subject: `Nouvelle réservation${data.bookedByStudent ? " (par l'élève)" : ""} : ${studentFullName}, ${subjectSuffix}`,
          replyTo: parent.email,
          react: (
            <BookingNotificationEmail
              studentFullName={studentFullName}
              sessions={adminLines}
              total={total}
              parentName={parent.fullName}
              parentEmail={parent.email}
              parentPhone={parent.phone}
              parentMessage={data.parentMessage}
              calendarUrl={`${publicEnv.NEXT_PUBLIC_SITE_URL}/admin/calendrier`}
              studentUrl={`${publicEnv.NEXT_PUBLIC_SITE_URL}/admin/eleves/${data.studentId}`}
            />
          ),
        })
      : Promise.resolve(false),
  ]);
}
