import { AppHeader, type HeaderLink } from "@/components/layout/app-header";
import { PrivacyConsentBanner } from "@/components/profile/profile-forms";
import { requirePortalUser } from "@/lib/auth/guards";

const PARENT_LINKS: HeaderLink[] = [
  { href: "/portail", label: "Accueil" },
  { href: "/portail/calendrier", label: "Calendrier" },
  { href: "/portail/seances", label: "Séances" },
  { href: "/portail/documents", label: "Documents" },
  { href: "/portail/eleves", label: "Mes enfants" },
  { href: "/portail/profil", label: "Profil" },
];

// A student account manages its own sessions and documents, not the family's children.
const STUDENT_LINKS: HeaderLink[] = PARENT_LINKS.filter((link) => link.href !== "/portail/eleves");

export default async function ParentLayout({ children }: LayoutProps<"/portail">) {
  const user = await requirePortalUser();

  return (
    <>
      <AppHeader homeHref="/portail" links={user.student ? STUDENT_LINKS : PARENT_LINKS} />
      {user.profile.privacy_consent_at ? null : <PrivacyConsentBanner />}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
