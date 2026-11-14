import { isSensitiveAnswerLabel, type FormAnswer } from "@/lib/applications/answers";

export type { FormAnswer } from "@/lib/applications/answers";

export type ApplicationField =
  | "adopterName"
  | "adopterEmail"
  | "phone"
  | "address"
  | "dogInterest"
  | "household"
  | "otherPets"
  | "experience"
  | "message";

export type ParsedApplication = {
  adopterName: string;
  adopterEmail: string;
  phone: string;
  address: string;
  dogInterest: string;
  household: string;
  otherPets: string;
  experience: string;
  message: string;
  /** Other questions from the form, including ones this parser does not map to a column. */
  answers: FormAnswer[];
  /** Non-sensitive answers only. Sensitive values are not copied here. */
  extra: Record<string, string>;
  formName: string;
  subject: string;
  warnings: string[];
};

type Rule = {
  key: ApplicationField;
  patterns: RegExp[];
  append?: boolean;
  multiline?: boolean;
};

type Pair = { label: string; value: string };

/**
 * Label map for the rescue's GoDaddy form.
 * "Foster Adoption Application" emails put the real answers in the HTML part.
 * Longer labels are listed before shorter ones so "Full name" is not read as "name".
 */
const RULES: Rule[] = [
  { key: "adopterEmail", patterns: [/^(e-?mail( address)?|your email)$/i] },
  { key: "phone", patterns: [/^(phone( number)?|mobile( number)?|cell( phone)?)$/i] },
  {
    key: "dogInterest",
    patterns: [
      /^(pet of interest|which dog.*|dog of interest|dog you.*(want|like|interested).*|interested in|dog'?s name|name of dog)$/i,
    ],
  },
  { key: "adopterName", patterns: [/^(full name|your name|applicant name|name|first and last name)$/i] },
  {
    key: "address",
    patterns: [/^(street address|address|city|state|zip( code)?|postal code)$/i],
    append: true,
  },
  {
    key: "household",
    patterns: [
      /^(household|about your home|your home|housing|do you rent or own.*|rent or own|type of home|do you have a (fenced )?yard.*|fenced yard)$/i,
    ],
    append: true,
    multiline: true,
  },
  {
    key: "otherPets",
    patterns: [/^(other pets|current pets|pets|do you have (other )?pets.*)$/i],
    append: true,
  },
  {
    key: "experience",
    patterns: [/^(experience|dog experience|about you|tell us about your experience.*)$/i],
    multiline: true,
  },
  {
    key: "message",
    patterns: [/^(message|why\??|why\b.*|comments|additional.*|anything else.*|tell us|notes)$/i],
    multiline: true,
  },
];

/** Phrases that separate values in GoDaddy's flattened HTML preview. Longest first. */
const INLINE_LABELS = [
  "list drivers license # or social security #",
  "list drivers license # or social security number",
  "which dog are you interested in?",
  "which dog are you interested in",
  "pet of interest",
  "first and last name",
  "full name",
  "email address",
  "your email",
  "phone number",
  "street address",
  "other pets",
  "do you have other pets?",
  "email",
  "phone",
  "address",
  "why?",
];

const SKIP_LINE =
  /^(new job form|new form submission|you have received\b|this email was sent\b|hello[,!]?\s*$|thank you\b|has received a new message\b|received a new message\b)/i;

const IGNORE_LABEL =
  /^(subject|form|from|to|reply-to|submitted from|open conversations|mime-version|content-type|content-transfer-encoding)$/i;

const BOILERPLATE =
  /received a new message|this message came from your contact form|open conversations|conversations\.godaddy\.com|mail\.conversations\.godaddy/i;

function decodeQuotedPrintable(input: string) {
  const stripped = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let index = 0; index < stripped.length; index += 1) {
    const hex = stripped.slice(index + 1, index + 3);
    if (stripped[index] === "=" && /^[0-9A-F]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else {
      const code = stripped.charCodeAt(index);
      bytes.push(code > 255 ? 32 : code);
    }
  }
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

function decodeBody(headers: string, body: string) {
  const encoding = headerValue(headers, "content-transfer-encoding").toLowerCase();
  if (encoding.includes("base64")) {
    const compact = body.replace(/\s+/g, "");
    return Buffer.from(compact, "base64").toString("utf8");
  }
  if (encoding.includes("quoted-printable")) return decodeQuotedPrintable(body);
  return body;
}

function headerValue(headers: string, name: string) {
  const lines = headers.replace(/\r\n/g, "\n").split("\n");
  const folded: string[] = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && folded.length > 0) folded[folded.length - 1] += ` ${line.trim()}`;
    else folded.push(line);
  }
  const match = folded.find((line) => line.toLowerCase().startsWith(`${name.toLowerCase()}:`));
  return match ? match.slice(name.length + 1).trim() : "";
}

function splitMimeParts(body: string, boundary: string) {
  const marker = `--${boundary}`;
  return body
    .split(marker)
    .map((chunk) => chunk.replace(/^\r?\n/, "").replace(/\r?\n$/, ""))
    .filter((chunk) => chunk && chunk !== "--")
    .map((chunk) => {
      const split = chunk.match(/^([\s\S]*?)\n\n([\s\S]*)$/);
      if (!split) return { headers: chunk, body: "" };
      return { headers: split[1], body: split[2].replace(/\n--$/, "") };
    });
}

export function formNameFromSubject(subject: string) {
  const cleaned = subject.replace(/^["'\s]+|["'\s]+$/g, "").trim();
  const via = cleaned.match(/\bvia\s+(.+)$/i);
  if (via) return via[1].trim().replace(/^["']|["']$/g, "");
  if (/foster adoption application/i.test(cleaned)) return "Foster Adoption Application";
  return "";
}

/** Pull the subject, HTML, and plain text out of a raw message. HTML carries the form answers. */
export function extractEmailParts(raw: string) {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const headerEnd = normalized.indexOf("\n\n");
  const head = headerEnd >= 0 ? normalized.slice(0, headerEnd) : "";
  const looksLikeHeaders = /^(subject|from|mime-version|content-type):/im.test(head || normalized.slice(0, 1500));
  if (!looksLikeHeaders || headerEnd < 0) {
    if (/<[a-z!/]/i.test(normalized)) return { subject: "", html: normalized, text: "" };
    return { subject: "", html: "", text: normalized };
  }
  const body = normalized.slice(headerEnd + 2);
  const subject = headerValue(head, "subject");
  const contentType = headerValue(head, "content-type");
  const boundary = contentType.match(/boundary="?([^";\s]+)"?/i)?.[1];
  if (!boundary) {
    const decoded = decodeBody(head, body);
    if (contentType.toLowerCase().includes("text/html") || /<[a-z!/]/i.test(decoded)) {
      return { subject, html: decoded, text: "" };
    }
    return { subject, html: "", text: decoded };
  }
  let html = "";
  let text = "";
  for (const part of splitMimeParts(body, boundary)) {
    const type = headerValue(part.headers, "content-type").toLowerCase();
    const decoded = decodeBody(part.headers, part.body);
    if (type.includes("multipart/")) {
      const nested = extractEmailParts(`${part.headers}\n\n${part.body}`);
      html = html || nested.html;
      text = text || nested.text;
    } else if (type.includes("text/html") && !html) html = decoded;
    else if (type.includes("text/plain") && !text) text = decoded;
  }
  return { subject, html, text };
}

function htmlToText(html: string) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|li|table|section)>/gi, "\n")
    .replace(/<td[^>]*>/gi, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\u00a0/g, " ");
}

function cleanLabel(label: string) {
  return label
    .trim()
    .replace(/[:*]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchRule(label: string) {
  const cleaned = cleanLabel(label);
  if (!cleaned || IGNORE_LABEL.test(cleaned)) return null;
  return RULES.find((rule) => rule.patterns.some((pattern) => pattern.test(cleaned))) ?? null;
}

function isKnownLabel(label: string) {
  const cleaned = cleanLabel(label).toLowerCase();
  if (!cleaned || IGNORE_LABEL.test(cleaned) || BOILERPLATE.test(cleaned)) return false;
  if (matchRule(cleaned) || isSensitiveAnswerLabel(cleaned)) return true;
  if (/[?#]$/.test(cleaned) && cleaned.length <= 120 && !cleaned.includes("http")) return true;
  return INLINE_LABELS.some((phrase) => phrase === cleaned);
}

function assign(
  values: Partial<Record<ApplicationField, string>>,
  key: ApplicationField,
  value: string,
  append?: boolean,
) {
  const next = value.trim();
  if (!next) return;
  const current = values[key];
  if (append && current) values[key] = `${current}, ${next}`;
  else if (!current) values[key] = next;
}

function collectFollowing(lines: string[], start: number, rule: Rule) {
  let index = start;
  while (index < lines.length && lines[index] === "") index += 1;
  if (index >= lines.length) return { text: "", next: index };
  if (!rule.multiline) return { text: lines[index], next: index + 1 };
  const chunk: string[] = [];
  for (; index < lines.length; index += 1) {
    if (lines[index] === "") break;
    if (isKnownLabel(lines[index])) break;
    if (lines[index].includes(":") && matchRule(lines[index].slice(0, lines[index].indexOf(":")))) break;
    chunk.push(lines[index]);
  }
  return { text: chunk.join("\n"), next: index };
}

function pairsFromLines(text: string): Pair[] {
  const lines = text.split("\n").map((line) => line.trim());
  const pairs: Pair[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line || /^[-_=]{3,}$/.test(line) || SKIP_LINE.test(line) || BOILERPLATE.test(line)) continue;

    if (line.includes("\t")) {
      const parts = line.split("\t").map((part) => part.trim()).filter(Boolean);
      if (parts.length >= 2 && isKnownLabel(parts[0])) {
        pairs.push({ label: cleanLabel(parts[0]), value: parts.slice(1).join(" ") });
        continue;
      }
    }

    const colon = line.indexOf(":");
    if (colon > 0 && colon < 90) {
      const label = cleanLabel(line.slice(0, colon));
      const inline = line.slice(colon + 1).trim();
      const usableLabel =
        Boolean(label) &&
        !IGNORE_LABEL.test(label) &&
        label.length <= 80 &&
        !label.includes("@") &&
        (isKnownLabel(label) || !/^\d/.test(label));
      if (usableLabel && !BOILERPLATE.test(inline)) {
        if (inline) pairs.push({ label, value: inline });
        else {
          const rule = matchRule(label);
          const collected = collectFollowing(lines, index + 1, rule ?? { key: "message", patterns: [], multiline: false });
          if (collected.text && !BOILERPLATE.test(collected.text)) pairs.push({ label, value: collected.text });
          index = Math.max(index, collected.next - 1);
        }
        continue;
      }
    }

    if (isKnownLabel(line)) {
      const rule = matchRule(line);
      const collected = collectFollowing(lines, index + 1, rule ?? { key: "message", patterns: [], multiline: false });
      if (collected.text && !BOILERPLATE.test(collected.text)) {
        pairs.push({ label: cleanLabel(line), value: collected.text });
      }
      index = Math.max(index, collected.next - 1);
    }
  }
  return pairs;
}

function boundaryBefore(text: string, index: number) {
  return index === 0 || /[\s.>)]/.test(text[index - 1] ?? "");
}

function findInlineLabels(text: string) {
  const lower = text.toLowerCase();
  const found: { start: number; end: number; label: string }[] = [];
  const questions = [...text.matchAll(/(?:^|[\n.]|\s)([A-Za-z][^?\n]{0,100}\?)/g)];
  const candidates: { start: number; end: number; label: string }[] = [];
  for (const phrase of INLINE_LABELS) {
    let from = 0;
    while (from < lower.length) {
      const start = lower.indexOf(phrase, from);
      if (start < 0) break;
      const end = start + phrase.length;
      if (boundaryBefore(text, start)) candidates.push({ start, end, label: text.slice(start, end) });
      from = start + phrase.length;
    }
  }
  for (const question of questions) {
    const label = question[1];
    if (!label || BOILERPLATE.test(label) || label.length > 80 || /\d|#/.test(label)) continue;
    const lower = label.toLowerCase();
    const containsAnotherLabel = INLINE_LABELS.some(
      (phrase) => phrase.length > 3 && lower.includes(phrase) && lower !== phrase,
    );
    if (containsAnotherLabel) continue;
    const start = question.index! + question[0].length - label.length;
    candidates.push({ start, end: start + label.length, label });
  }
  candidates.sort((a, b) => a.start - b.start || b.label.length - a.label.length);
  let cursor = 0;
  for (const candidate of candidates) {
    if (candidate.start < cursor) continue;
    found.push(candidate);
    cursor = candidate.end;
  }
  return found;
}

function pairsFromInline(text: string): Pair[] {
  const labels = findInlineLabels(text);
  const pairs: Pair[] = [];
  for (let index = 0; index < labels.length; index += 1) {
    const current = labels[index];
    const next = labels[index + 1];
    const value = text.slice(current.end, next ? next.start : text.length).replace(/^[\s.:-]+/, "").trim();
    if (!value || BOILERPLATE.test(value) || /^https?:/i.test(value)) continue;
    pairs.push({ label: cleanLabel(current.label), value });
  }
  return pairs;
}

function notificationAddress(email: string) {
  return /godaddy\.com$/i.test(email.split("@")[1] ?? "") || /notifications@/i.test(email);
}

function applyPairs(pairs: Pair[], values: Partial<Record<ApplicationField, string>>, answers: FormAnswer[]) {
  for (const pair of pairs) {
    const label = cleanLabel(pair.label);
    const value = pair.value.trim();
    if (!label || !value || IGNORE_LABEL.test(label)) continue;
    const sensitive = isSensitiveAnswerLabel(label);
    const already = answers.find((answer) => answer.label.toLowerCase() === label.toLowerCase());
    if (already) {
      if (value.length > already.value.length) already.value = value;
      already.sensitive = already.sensitive || sensitive;
    } else {
      const covered = answers.some(
        (answer) => answer.sensitive && answer.value.includes(value) && value.length >= 4 && answer.label !== label,
      );
      if (!covered) answers.push({ label, value, sensitive });
    }
    const rule = matchRule(label);
    if (rule && !sensitive && !(values[rule.key] ?? "").includes(value)) {
      assign(values, rule.key, value, rule.append);
    }
  }
}

export function parseGodaddyFormEmail(raw: string, options?: { subject?: string }): ParsedApplication {
  const parts = extractEmailParts(raw);
  const subject = (options?.subject || parts.subject || "").trim();
  const htmlText = parts.html ? htmlToText(parts.html) : "";
  const values: Partial<Record<ApplicationField, string>> = {};
  const answers: FormAnswer[] = [];

  // The HTML part is the one that contains the form. Plain text is only a fallback.
  if (htmlText.trim()) {
    applyPairs(pairsFromLines(htmlText), values, answers);
    applyPairs(pairsFromInline(htmlText), values, answers);
  }
  const plain = parts.text || (!parts.html ? raw : "");
  if (plain.trim()) {
    const before = { ...values };
    const plainValues: Partial<Record<ApplicationField, string>> = {};
    const plainAnswers: FormAnswer[] = [];
    applyPairs(pairsFromLines(plain), plainValues, plainAnswers);
    applyPairs(pairsFromInline(plain), plainValues, plainAnswers);
    for (const key of Object.keys(plainValues) as ApplicationField[]) {
      if (!before[key] && plainValues[key]) values[key] = plainValues[key];
    }
    for (const answer of plainAnswers) {
      if (!answers.some((existing) => existing.label.toLowerCase() === answer.label.toLowerCase())) {
        if (!htmlText.trim()) answers.push(answer);
      }
    }
  }

  const warnings: string[] = [];
  let adopterEmail = (values.adopterEmail ?? "").trim().toLowerCase();
  if (notificationAddress(adopterEmail)) adopterEmail = "";
  if (!adopterEmail) {
    const found = [...raw.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((match) => match[0].toLowerCase());
    const usable = found.find((email) => !notificationAddress(email));
    if (usable) {
      adopterEmail = usable;
      if (!values.adopterEmail) warnings.push("The email was found in the message, not next to an Email label. Check it.");
    }
  }
  if (!values.adopterName) warnings.push("No name label was found.");
  if (!adopterEmail) warnings.push("No email address was found. An application needs one so it can be matched to a contract.");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adopterEmail)) {
    warnings.push("The email address does not look complete.");
  }

  const extra: Record<string, string> = {};
  for (const answer of answers) {
    if (answer.sensitive) continue;
    if (matchRule(answer.label)) continue;
    extra[answer.label] = answer.value;
  }

  return {
    adopterName: values.adopterName ?? "",
    adopterEmail,
    phone: values.phone ?? "",
    address: values.address ?? "",
    dogInterest: values.dogInterest ?? "",
    household: values.household ?? "",
    otherPets: values.otherPets ?? "",
    experience: values.experience ?? "",
    message: values.message ?? "",
    answers,
    extra,
    formName: formNameFromSubject(subject),
    subject,
    warnings,
  };
}
