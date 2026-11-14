export type FileLink =
  | { kind: "dog-photo"; isPublic: boolean; adopterId: string | null }
  | { kind: "record"; adopterId: string | null }
  | { kind: "contract"; adopterId: string | null }
  | { kind: "update-photo"; visibility: string; adopterId: string | null };

export type FileViewer = { id: string; role: string } | null;

function isSensitive(link: FileLink) {
  if (link.kind === "record" || link.kind === "contract") return true;
  if (link.kind === "dog-photo") return !link.isPublic;
  return link.visibility !== "PUBLIC";
}

function isPublicListing(link: FileLink) {
  if (link.kind === "dog-photo") return link.isPublic;
  if (link.kind === "update-photo") return link.visibility === "PUBLIC";
  return false;
}

/**
 * Profile photos and public updates can be shown on the website.
 * Vet records, contracts, and private updates stay with staff and that dog's adopter.
 */
export function canViewFile(viewer: FileViewer, links: FileLink[]) {
  if (links.length === 0) return viewer?.role === "ADMIN";
  const sensitive = links.some(isSensitive);
  if (!sensitive && links.some(isPublicListing)) return true;
  if (!viewer) return false;
  if (viewer.role === "ADMIN") return true;
  return links.some((link) => link.adopterId !== null && link.adopterId === viewer.id);
}
