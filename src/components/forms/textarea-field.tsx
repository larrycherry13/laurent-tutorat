import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type TextareaFieldProps = Omit<React.ComponentProps<"textarea">, "id"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
};

export function TextareaField({ name, label, hint, error, className, ...props }: TextareaFieldProps) {
  const id = `field-${name}`;
  const describedBy = [hint && !error ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");

  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      <textarea
        id={id}
        name={name}
        rows={4}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          "min-h-28 w-full rounded-md border border-input bg-transparent px-3 py-3 text-base shadow-xs outline-none placeholder:text-muted-foreground dark:bg-input/30",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "aria-invalid:border-destructive",
          className,
        )}
        {...props}
      />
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
