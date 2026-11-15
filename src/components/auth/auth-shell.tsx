import Link from "next/link";

type AuthShellProps = {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-8 pb-12 sm:pt-16">
      <Link href="/" className="mb-8 self-start text-lg font-semibold tracking-tight text-primary">
        Laurent Tutorat
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? <div className="mt-2 text-base text-muted-foreground">{description}</div> : null}
      <div className="mt-8">{children}</div>
      {footer ? <div className="mt-8 border-t pt-6 text-center text-base">{footer}</div> : null}
    </main>
  );
}
