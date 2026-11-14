import { applicationStatusLabel, dogStatusLabel, statusTone } from "@/lib/labels";

export function StatusPill({ status, kind = "dog" }: { status: string; kind?: "dog" | "application" }) {
  const label = kind === "dog" ? dogStatusLabel(status) : applicationStatusLabel(status);
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(status)}`}>
      {label}
    </span>
  );
}
