import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-center gap-4 px-5 py-16 text-center">
      <p className="text-base font-semibold text-primary">Page introuvable</p>
      <h1 className="text-2xl font-semibold tracking-tight">Cette page n&apos;existe pas ou n&apos;est plus disponible.</h1>
      <p className="text-base text-muted-foreground">Le lien est peut-être incomplet, ou l&apos;élément a été retiré.</p>
      <Button asChild className="mx-auto h-12 px-6 text-base">
        <Link href="/portail">Retour à mon portail</Link>
      </Button>
    </main>
  );
}
