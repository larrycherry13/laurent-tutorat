import { LogOut } from "lucide-react";

import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="ghost" className="h-11 gap-2 px-3 text-base">
        <LogOut className="size-5" aria-hidden />
        <span>Déconnexion</span>
      </Button>
    </form>
  );
}
