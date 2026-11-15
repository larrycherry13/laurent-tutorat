import { Plus } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export function AddStudentLink() {
  return (
    <Button asChild className="h-12 w-full gap-2 text-base">
      <Link href="/portail/eleves/nouveau">
        <Plus className="size-5" aria-hidden />
        Ajouter un enfant
      </Link>
    </Button>
  );
}
