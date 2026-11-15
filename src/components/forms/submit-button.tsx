"use client";

import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SubmitButtonProps = Omit<React.ComponentProps<typeof Button>, "type"> & {
  pendingLabel?: string;
};

export function SubmitButton({ children, pendingLabel, className, variant, ...props }: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant={variant}
      disabled={pending || props.disabled}
      aria-disabled={pending || props.disabled}
      className={cn("h-12 w-full text-base", className)}
      {...props}
    >
      {pending ? (
        <>
          <Loader2 className="size-5 animate-spin" aria-hidden />
          {pendingLabel ?? "Un instant…"}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
