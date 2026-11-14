export function nameTokens(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

/**
 * First and last name must agree. A middle name or initial may be present on only one side.
 * A single token is not enough, so "Lee" does not match "Jordan Lee" by itself.
 */
export function namesMatch(a: string, b: string) {
  const left = nameTokens(a);
  const right = nameTokens(b);
  if (left.length < 2 || right.length < 2) return false;
  return left[0] === right[0] && left[left.length - 1] === right[right.length - 1];
}

export function emailsMatch(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function matchSigner(
  signer: { name: string; email: string },
  adopter: { name: string; email: string },
) {
  const emailMatch = emailsMatch(signer.email, adopter.email);
  const nameMatch = namesMatch(signer.name, adopter.name);
  return { emailMatch, nameMatch, matched: emailMatch && nameMatch };
}
