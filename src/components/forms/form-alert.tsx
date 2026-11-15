import { CircleAlert, CircleCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import type { FormState } from "@/lib/forms";

export function FormAlert({ state }: { state: FormState }) {
  if (!state.message) return null;

  if (state.status === "success") {
    return (
      <Alert className="border-success/30 bg-success/10 text-success" role="status">
        <CircleCheck aria-hidden />
        <AlertDescription className="text-success">{state.message}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive" role="alert">
      <CircleAlert aria-hidden />
      <AlertDescription>{state.message}</AlertDescription>
    </Alert>
  );
}
