export type FormAnswer = {
  label: string;
  value: string;
  sensitive: boolean;
};

/** Driver's license and Social Security answers stay on the staff record and are masked in lists. */
export function isSensitiveAnswerLabel(label: string) {
  return /licen[sc]e|social security|\bssn\b|security number/i.test(label);
}

/** Last 4 letters or digits, so a list never shows the full license or Social Security number. */
export function maskSensitiveValue(value: string) {
  const chars = value.match(/[A-Za-z0-9]/g) ?? [];
  if (chars.length <= 4) return "••••";
  return `••••${chars.slice(-4).join("")}`;
}

export function answerForList(answer: FormAnswer) {
  return answer.sensitive ? maskSensitiveValue(answer.value) : answer.value;
}

export function answersForAdopter(answers: FormAnswer[]) {
  return answers.filter((answer) => !answer.sensitive);
}

export function readAnswers(answersJson: string | null | undefined, extraJson?: string | null): FormAnswer[] {
  try {
    const parsed = JSON.parse(answersJson || "[]") as unknown;
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is FormAnswer => {
          if (!item || typeof item !== "object") return false;
          const row = item as Partial<FormAnswer>;
          return typeof row.label === "string" && typeof row.value === "string";
        })
        .map((item) => ({
          label: item.label,
          value: item.value,
          sensitive: item.sensitive === true || isSensitiveAnswerLabel(item.label),
        }));
    }
  } catch {
    // Fall through to the older extra-field object.
  }
  try {
    const extra = JSON.parse(extraJson || "{}") as Record<string, string>;
    return Object.entries(extra).map(([label, value]) => ({
      label,
      value: String(value),
      sensitive: isSensitiveAnswerLabel(label),
    }));
  } catch {
    return [];
  }
}
