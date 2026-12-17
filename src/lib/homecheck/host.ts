export function isHomeCheckHost(host: string | null | undefined) {
  if (!host) return false;
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  return hostname.startsWith("homecheck.");
}

/** Redirect only the site root on a homecheck.* host. Every other path stays put. */
export function homeCheckRedirectPath(host: string | null | undefined, pathname: string) {
  if (pathname === "/" && isHomeCheckHost(host)) return "/homecheck";
  return null;
}
