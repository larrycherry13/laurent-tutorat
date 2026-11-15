import Link from "next/link";

import { SignOutButton } from "@/components/auth/sign-out-button";

export type HeaderLink = { href: string; label: string };

export function AppHeader({ homeHref, badge, links }: { homeHref: string; badge?: string; links?: HeaderLink[] }) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
        <Link href={homeHref} className="flex min-w-0 items-center gap-2 text-base font-semibold tracking-tight text-primary">
          <span className="truncate">Laurent Tutorat</span>
          {badge ? (
            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
              {badge}
            </span>
          ) : null}
        </Link>
        <SignOutButton />
      </div>
      {links && links.length > 0 ? (
        <nav aria-label="Navigation principale" className="mx-auto w-full max-w-3xl px-2">
          <ul className="flex flex-wrap gap-1 pb-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex h-11 items-center rounded-md px-3 text-base font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
