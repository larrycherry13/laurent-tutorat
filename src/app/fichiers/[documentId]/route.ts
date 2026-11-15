import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/guards";
import { DOCUMENTS_BUCKET } from "@/lib/documents";
import { createClient } from "@/lib/supabase/server";
import { documentIdSchema } from "@/validations/documents";

/**
 * Opens a document through a short-lived signed URL.
 * RLS decides access: the parent who uploaded it, or the admin. Anyone else gets a 404.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/fichiers/[documentId]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/connexion", request.url));

  const { documentId } = await params;
  const id = documentIdSchema.safeParse(documentId);
  if (!id.success) return new NextResponse("Document introuvable.", { status: 404 });

  const supabase = await createClient();
  const { data: document } = await supabase
    .from("documents")
    .select("storage_path, file_name")
    .eq("id", id.data)
    .maybeSingle();
  if (!document) return new NextResponse("Document introuvable.", { status: 404 });

  const download = request.nextUrl.searchParams.get("telecharger") === "1";
  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(document.storage_path, 60, download ? { download: document.file_name } : undefined);
  if (error || !data) return new NextResponse("Document indisponible pour le moment.", { status: 502 });

  return NextResponse.redirect(data.signedUrl);
}
