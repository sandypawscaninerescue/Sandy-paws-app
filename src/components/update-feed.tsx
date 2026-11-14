import { deleteUpdate } from "@/actions/dogs";
import { formatWhen } from "@/lib/format";

export function UpdateFeed({
  updates,
  canDeleteIds,
}: {
  updates: Array<{
    id: string;
    body: string;
    visibility: string;
    createdAt: Date;
    author: { name: string };
    photos: Array<{ id: string; file: { id: string } }>;
    dogId: string;
  }>;
  canDeleteIds: Set<string>;
}) {
  if (updates.length === 0) {
    return <p className="text-sm text-muted-foreground">No updates yet.</p>;
  }
  return (
    <ol className="grid gap-4">
      {updates.map((update) => (
        <li key={update.id} className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{update.author.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatWhen(update.createdAt)} · {update.visibility === "PUBLIC" ? "On the public page" : "Private"}
            </p>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{update.body}</p>
          {update.photos.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {update.photos.map((photo) => (
                <img key={photo.id} src={`/api/files/${photo.file.id}`} alt="" className="aspect-square rounded-xl object-cover" />
              ))}
            </div>
          ) : null}
          {canDeleteIds.has(update.id) ? (
            <form action={deleteUpdate} className="mt-3">
              <input type="hidden" name="dogId" value={update.dogId} />
              <input type="hidden" name="updateId" value={update.id} />
              <button type="submit" className="text-xs text-muted-foreground underline">
                Remove update
              </button>
            </form>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
