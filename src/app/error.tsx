"use client";

import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-center gap-4 px-5 py-16 text-center">
      <p className="text-base font-semibold text-primary">Oups</p>
      <h1 className="text-2xl font-semibold tracking-tight">Une erreur est survenue.</h1>
      <p className="text-base text-muted-foreground">
        Réessayez dans quelques instants. Si le problème persiste, écrivez à Laurent.
        {digest ? ` (code : ${digest})` : ""}
      </p>
      <div className="mx-auto grid w-full max-w-xs gap-3">
        <Button type="button" onClick={() => retry()} className="h-12 text-base">
          Réessayer
        </Button>
        <Button asChild variant="outline" className="h-12 text-base">
          <Link href="/portail">Retour à mon portail</Link>
        </Button>
      </div>
    </main>
  );
}
