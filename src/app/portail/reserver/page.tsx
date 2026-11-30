import type { Metadata } from "next";

import { BookingForm } from "@/components/booking/booking-form";
import { BackLink } from "@/components/layout/back-link";
import { AddStudentLink } from "@/components/students/add-student-link";
import { requirePortalUser } from "@/lib/auth/guards";
import { cancellationPolicyText } from "@/lib/booking";
import { buildStartDays } from "@/lib/booking-days";
import { getAvailableStarts, getBookingSettings, getMyFamily, getMyBookedMinutesByDay } from "@/queries/booking";
import { listMyStudents } from "@/queries/students";

export const metadata: Metadata = { title: "Réserver une séance" };

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 rounded-xl border border-dashed p-6 text-base text-muted-foreground">{children}</div>;
}

export default async function BookingPage() {
  const user = await requirePortalUser();
  const [students, settings, family] = await Promise.all([listMyStudents(), getBookingSettings(), getMyFamily()]);

  const header = (
    <>
      <BackLink href="/portail">Mon portail</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Réserver une séance</h1>
    </>
  );

  if (students.length === 0) {
    return (
      <div className="grid gap-4">
        {header}
        <Notice>
          <p>Ajoutez d&apos;abord le profil de votre enfant : il me permet de préparer la séance selon ses besoins.</p>
          <AddStudentLink />
        </Notice>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="grid gap-4">
        {header}
        <Notice>
          <p>La réservation en ligne n&apos;est pas encore ouverte. Écrivez-moi directement pour fixer une séance.</p>
        </Notice>
      </div>
    );
  }

  const [starts, bookedMinutesByDay] = await Promise.all([
    getAvailableStarts(settings.booking_horizon_days),
    getMyBookedMinutesByDay(),
  ]);
  const days = buildStartDays(starts);

  return (
    <div className="grid gap-4">
      {header}
      {days.length === 0 ? (
        <Notice>
          <p>
            Aucune plage n&apos;est libre pour le moment. De nouvelles disponibilités s&apos;ajoutent régulièrement :
            revenez bientôt ou écrivez-moi directement.
          </p>
        </Notice>
      ) : (
        <BookingForm
          students={students.map((s) => ({ id: s.id, firstName: s.first_name }))}
          days={days}
          hourlyCents={settings.session_price_cents}
          dailyLimitMinutes={settings.daily_limit_minutes}
          minNoticeHours={settings.booking_min_notice_hours}
          travelBufferMinutes={settings.travel_buffer_minutes}
          bookedMinutesByDay={bookedMinutesByDay}
          inPerson={{ feeCents: settings.travel_fee_cents, servedPrefixes: settings.in_person_postal_prefixes }}
          savedAddress={{ address: family?.address ?? "", postalCode: family?.postal_code ?? "" }}
          addressEditable={!user.student}
          cancellationPolicy={cancellationPolicyText(
            settings.cancellation_window_hours,
            settings.late_cancellation_fee_percent,
          )}
        />
      )}
    </div>
  );
}
