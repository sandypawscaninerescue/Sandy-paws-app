import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { sexLabel } from "@/lib/labels";

export function DogCard({
  href,
  name,
  breed,
  ageLabel,
  sex,
  status,
  photoId,
  sample,
}: {
  href: string;
  name: string;
  breed: string;
  ageLabel: string;
  sex: string;
  status: string;
  photoId?: string | null;
  sample?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group overflow-hidden rounded-3xl bg-card ring-1 ring-foreground/10 transition hover:-translate-y-0.5 hover:ring-lagoon/40"
    >
      <div className="aspect-[4/3] bg-[#ead9c4]">
        {photoId ? (
          <img src={`/api/files/${photoId}`} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center font-heading text-3xl text-clay/70">{name.slice(0, 1)}</div>
        )}
      </div>
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-heading text-2xl">{name}</h2>
          <StatusPill status={status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {breed} · {ageLabel} · {sexLabel(sex)}
        </p>
        {sample ? <p className="text-xs text-muted-foreground">Sample dog</p> : null}
      </div>
    </Link>
  );
}
