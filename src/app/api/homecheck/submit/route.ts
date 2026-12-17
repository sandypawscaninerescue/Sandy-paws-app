import { allowHomeCheckRequest, clientIp } from "@/lib/homecheck/rate-limit";
import { saveHomeCheck } from "@/lib/homecheck/uploads";

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  if (!allowHomeCheckRequest(`submit:${clientIp(request)}`)) {
    return jsonError("Too many home checks from this network. Wait a few minutes and try again.", 429);
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 16_000) return jsonError("That request is too large.", 413);
  const body = (await request.json().catch(() => null)) as {
    grant?: unknown;
    adopterName?: unknown;
    adopterEmail?: unknown;
    adopterPhone?: unknown;
    streetAddress?: unknown;
    petName?: unknown;
  } | null;
  if (!body) return jsonError("Check the form and try again.", 400);
  try {
    const saved = await saveHomeCheck({
      grantToken: body.grant,
      adopterName: body.adopterName,
      adopterEmail: body.adopterEmail,
      adopterPhone: body.adopterPhone,
      streetAddress: body.streetAddress,
      petName: body.petName,
    });
    if ("error" in saved) return jsonError(saved.error, 400);
    return Response.json(saved);
  } catch (error) {
    console.error("homecheck submit", error instanceof Error ? error.message : error);
    return jsonError("We couldn't save the home check. Your files are still here — try submitting again.", 500);
  }
}
