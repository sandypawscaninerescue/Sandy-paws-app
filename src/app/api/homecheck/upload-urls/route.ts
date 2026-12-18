import { allowHomeCheckRequest, clientIp } from "@/lib/homecheck/rate-limit";
import { planHomeCheckUpload } from "@/lib/homecheck/uploads";

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function originFrom(request: Request) {
  const configured = process.env.BETTER_AUTH_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!allowHomeCheckRequest(`upload:${clientIp(request)}`)) {
    return jsonError("Too many home checks from this network. Wait a few minutes and try again.", 429);
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 8_000) return jsonError("That request is too large.", 413);
  const body = (await request.json().catch(() => null)) as {
    challenge?: unknown;
    videoType?: unknown;
    idDocType?: unknown;
    idMatchesAddress?: unknown;
    applicationSubmitted?: unknown;
    mailDocType?: unknown;
  } | null;
  if (!body) return jsonError("Check the form and try again.", 400);
  try {
    const plan = await planHomeCheckUpload({
      challengeToken: body.challenge,
      videoType: body.videoType,
      idDocType: body.idDocType,
      idMatchesAddress: body.idMatchesAddress,
      applicationSubmitted: body.applicationSubmitted,
      mailDocType: body.mailDocType,
      origin: originFrom(request),
    });
    if ("error" in plan) return jsonError(plan.error, 400);
    return Response.json(plan);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload setup failed.";
    console.error("homecheck upload-urls", message);
    return jsonError("Home check storage isn't available right now. Try again in a minute.", 503);
  }
}
