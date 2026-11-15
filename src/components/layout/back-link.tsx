import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-1 inline-flex h-11 items-center gap-1 self-start rounded-md px-1 text-base text-muted-foreground hover:text-foreground"
    >
      <ChevronLeft className="size-5" aria-hidden />
      {children}
    </Link>
  );
}
