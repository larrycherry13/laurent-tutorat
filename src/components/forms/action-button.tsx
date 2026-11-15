"use client";

import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState, type FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

type ActionButtonProps = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** Hidden inputs sent with the action (ids, target status…). */
  fields: Record<string, string>;
  children: React.ReactNode;
  pendingLabel?: string;
  /** Native confirmation shown before submitting. */
  confirm?: string;
  variant?: "default" | "outline" | "secondary" | "destructive";
  className?: string;
};

/** One-button form bound to a Server Action, with its own error/success message. */
export function ActionButton({ action, fields, children, pendingLabel, confirm, variant = "outline", className }: ActionButtonProps) {
  const [state, formAction] = useActionState(action, initialFormState);

  return (
    <form
      action={formAction}
      className="grid gap-2"
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      <FormAlert state={state} />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton variant={variant} pendingLabel={pendingLabel} className={cn(className)}>
        {children}
      </SubmitButton>
    </form>
  );
}
