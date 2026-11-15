import { AppHeader, type HeaderLink } from "@/components/layout/app-header";
import { requireAdmin } from "@/lib/auth/guards";

const ADMIN_LINKS: HeaderLink[] = [
  { href: "/admin", label: "Accueil" },
  { href: "/admin/calendrier", label: "Calendrier" },
  { href: "/admin/paiements", label: "Paiements" },
  { href: "/admin/eleves", label: "Élèves" },
  { href: "/admin/disponibilites", label: "Disponibilités" },
  { href: "/admin/parametres", label: "Paramètres" },
];

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();

  return (
    <>
      <AppHeader homeHref="/admin" badge="Tuteur" links={ADMIN_LINKS} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
