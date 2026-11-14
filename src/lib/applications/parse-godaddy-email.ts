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
  extra: Record<string, string>;
  warnings: string[];
};

type Rule = {
  key: ApplicationField;
  patterns: RegExp[];
  append?: boolean;
  multiline?: boolean;
};

/**
 * Label map for the rescue's GoDaddy website form.
 * Add or reorder patterns here when a real "New job form" sample shows different wording.
 * More specific labels (the dog, the email) are listed before generic ones like "name".
 */
const RULES: Rule[] = [
  { key: "adopterEmail", patterns: [/^(e-?mail( address)?|your email)$/i] },
  { key: "phone", patterns: [/^(phone( number)?|mobile( number)?|cell( phone)?)$/i] },
  {
    key: "dogInterest",
    patterns: [
      /^(which dog.*|dog of interest|dog you.*(want|like|interested).*|interested in|dog'?s name|name of dog)$/i,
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
    patterns: [/^(message|why.*|comments|additional.*|anything else.*|tell us|notes)$/i],
    multiline: true,
  },
];

const SKIP_LINE =
  /^(new job form|new form submission|you have received\b|this email was sent\b|hello[,!]?\s*$|thank you\b)/i;

function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|li|table)>/gi, "\n")
    .replace(/<td[^>]*>/gi, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function toPlain(raw: string) {
  const trimmed = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (/<[a-z!/]/i.test(trimmed)) return htmlToText(trimmed);
  return trimmed;
}

function cleanLabel(label: string) {
  return label.trim().replace(/[:*]\s*$/, "").replace(/\s+/g, " ").trim();
}

function matchRule(label: string) {
  const cleaned = cleanLabel(label);
  if (!cleaned || /^(subject|form)$/i.test(cleaned)) return null;
  return RULES.find((rule) => rule.patterns.some((pattern) => pattern.test(cleaned))) ?? null;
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
    if (matchRule(lines[index])) break;
    if (lines[index].includes(":") && matchRule(lines[index].slice(0, lines[index].indexOf(":")))) break;
    chunk.push(lines[index]);
  }
  return { text: chunk.join("\n"), next: index };
}

export function parseGodaddyFormEmail(raw: string): ParsedApplication {
  const lines = toPlain(raw).split("\n").map((line) => line.trim());
  const values: Partial<Record<ApplicationField, string>> = {};
  const extra: Record<string, string> = {};

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line || /^[-_=]{3,}$/.test(line) || SKIP_LINE.test(line)) continue;

    if (line.includes("\t")) {
      const parts = line.split("\t").map((part) => part.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const rule = matchRule(parts[0]);
        const value = parts.slice(1).join(" ");
        if (rule) assign(values, rule.key, value, rule.append);
        else if (!/^(subject|form)$/i.test(parts[0])) extra[cleanLabel(parts[0])] = value;
        continue;
      }
    }

    const colon = line.indexOf(":");
    if (colon > 0 && colon < 90) {
      const label = line.slice(0, colon);
      const inline = line.slice(colon + 1).trim();
      const rule = matchRule(label);
      if (rule) {
        if (inline) assign(values, rule.key, inline, rule.append);
        else {
          const collected = collectFollowing(lines, index + 1, rule);
          assign(values, rule.key, collected.text, rule.append);
          index = collected.next - 1;
        }
        continue;
      }
      const unknown = cleanLabel(label);
      if (inline && unknown && !/^(subject|form)$/i.test(unknown)) {
        extra[unknown] = inline;
        continue;
      }
    }

    const rule = matchRule(line);
    if (rule) {
      const collected = collectFollowing(lines, index + 1, rule);
      assign(values, rule.key, collected.text, rule.append);
      index = collected.next - 1;
    }
  }

  const warnings: string[] = [];
  let adopterEmail = (values.adopterEmail ?? "").trim().toLowerCase();
  if (!adopterEmail) {
    const found = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (found) {
      adopterEmail = found[0].toLowerCase();
      warnings.push("The email was found in the message, not next to an Email label. Check it.");
    }
  }
  if (!values.adopterName) warnings.push("No name label was found.");
  if (!adopterEmail) warnings.push("No email address was found. An application needs one so it can be matched to a contract.");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adopterEmail)) {
    warnings.push("The email address does not look complete.");
  }
  if (Object.keys(extra).length > 0) {
    warnings.push(`Unmapped fields: ${Object.keys(extra).join(", ")}. Add them to the parser if they should be saved on their own.`);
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
    extra,
    warnings,
  };
}
