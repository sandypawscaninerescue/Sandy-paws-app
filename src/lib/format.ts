export function formatDate(date: Date | string | null | undefined) {
  if (!date) return "Not recorded";
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

export function formatWhen(date: Date | string) {
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

export function toDateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function formatWeight(lbs: number | null | undefined) {
  if (lbs == null) return "Not recorded";
  const rounded = Number.isInteger(lbs) ? String(lbs) : lbs.toFixed(1);
  return `${rounded} lb`;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function safeNextPath(value: string | null | undefined, role: string) {
  if (
    value &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/login") &&
    !value.startsWith("/register")
  ) {
    if (value.startsWith("/staff") && role !== "ADMIN") return "/account";
    return value;
  }
  return role === "ADMIN" ? "/staff" : "/account";
}
