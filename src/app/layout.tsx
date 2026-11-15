import type { Metadata, Viewport } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Laurent Tutorat — Maths et sciences à Québec",
    template: "%s · Laurent Tutorat",
  },
  description:
    "Tutorat privé 1:1 en mathématiques et en sciences pour le secondaire et le cégep, à Québec ou en ligne.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1f4e9c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr-CA" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {children}
        <footer className="mx-auto w-full max-w-3xl px-4 py-6 text-center text-sm text-muted-foreground">
          <Link href="/confidentialite" className="underline-offset-4 hover:underline">
            Politique de confidentialité
          </Link>
        </footer>
      </body>
    </html>
  );
}
