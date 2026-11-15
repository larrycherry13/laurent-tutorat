import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type SelectFieldProps = Omit<React.ComponentProps<"select">, "id"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
};

/** Native <select>: the most reliable control in mobile and in-app (Facebook) browsers. */
export function SelectField({ name, label, hint, error, className, children, ...props }: SelectFieldProps) {
  const id = `field-${name}`;
  const describedBy = [hint && !error ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");

  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      <select
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none dark:bg-input/30",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "aria-invalid:border-destructive",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
