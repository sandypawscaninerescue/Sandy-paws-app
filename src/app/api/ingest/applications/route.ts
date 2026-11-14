import { createHash, timingSafeEqual } from "node:crypto";
import { answerForList } from "@/lib/applications/answers";
import { createApplicationFromParsed } from "@/lib/applications/create";
import { parseGodaddyFormEmail, type ParsedApplication } from "@/lib/applications/parse-godaddy-email";
import { revalidateApplications, revalidateDog } from "@/lib/revalidate";

function publicParsed(parsed: ParsedApplication) {
  return {
    adopterName: parsed.adopterName,
    adopterEmail: parsed.adopterEmail,
    phone: parsed.phone,
    dogInterest: parsed.dogInterest,
    formName: parsed.formName,
    warnings: parsed.warnings,
    answers: parsed.answers.map((answer) => ({
      label: answer.label,
      sensitive: answer.sensitive,
      value: answerForList(answer),
    })),
  };
}

function secretsMatch(provided: string, expected: string) {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const secret = process.env.INGEST_SECRET;
  if (!secret) {
    return Response.json({ error: "INGEST_SECRET is not configured." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token || !secretsMatch(token, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  let raw = "";
  let subject = "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as { raw?: unknown; body?: unknown; subject?: unknown };
    raw = String(body.raw ?? body.body ?? "");
    subject = String(body.subject ?? "");
  } else {
    raw = await request.text();
  }
  if (subject && !/^subject:/im.test(raw)) raw = `Subject: ${subject}\n\n${raw}`;
  if (raw.length < 10 || raw.length > 500_000) {
    return Response.json({ error: "Send the email body, up to 500 KB." }, { status: 422 });
  }

  const parsed = parseGodaddyFormEmail(raw);
  try {
    const { application, duplicate } = await createApplicationFromParsed(parsed, raw, "godaddy-email");
    revalidateApplications();
    if (application.dogId) revalidateDog(application.dogId);
    return Response.json({
      id: application.id,
      duplicate,
      warnings: parsed.warnings,
      adopterName: application.adopterName,
      adopterEmail: application.adopterEmail,
      dogId: application.dogId,
    });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Could not save that email.",
        warnings: parsed.warnings,
        parsed: publicParsed(parsed),
      },
      { status: 422 },
    );
  }
}
