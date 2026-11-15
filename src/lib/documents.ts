// File rules shared by the upload form (browser) and the Server Action.
// The Storage bucket also enforces the 20 MB limit and the folder ownership (RLS).

export const DOCUMENTS_BUCKET = "documents";
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

/** Executables and scripts are refused: everything else (PDF, photos, Word, Excel…) is accepted. */
const BLOCKED_EXTENSIONS = new Set([
  "exe", "msi", "bat", "cmd", "com", "scr", "pif", "cpl", "vbs", "vbe", "js", "jse", "wsf", "wsh",
  "ps1", "psm1", "sh", "jar", "apk", "app", "dmg", "pkg", "deb", "rpm", "lnk", "reg", "dll", "hta",
]);

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function isBlockedFile(name: string): boolean {
  return BLOCKED_EXTENSIONS.has(fileExtension(name));
}

/** Storage-safe file name: accents removed, spaces → "-", only [a-z0-9._-], max 80 chars. */
export function safeStorageName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .toLowerCase();
  return (cleaned || "document").slice(-80);
}

/** « 1,2 Mo » */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/** Problem with a file before upload, in French, or null when it is acceptable. */
export function documentFileProblem(file: { name: string; size: number }): string | null {
  if (file.size === 0) return "Ce fichier est vide.";
  if (file.size > MAX_DOCUMENT_BYTES) return "Ce fichier dépasse 20 Mo. Réduisez-le ou envoyez-le en plusieurs parties.";
  if (isBlockedFile(file.name)) return "Ce type de fichier n'est pas accepté (programme ou script).";
  return null;
}
