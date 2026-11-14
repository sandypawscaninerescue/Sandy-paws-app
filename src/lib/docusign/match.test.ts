import assert from "node:assert/strict";
import test from "node:test";
import { matchSigner } from "./match.ts";

test("matches when the email and the first and last name agree", () => {
  const result = matchSigner(
    { name: "Jordan A. Lee", email: "Jordan.Lee@example.com" },
    { name: "Jordan Lee", email: "jordan.lee@example.com" },
  );
  assert.equal(result.emailMatch, true);
  assert.equal(result.nameMatch, true);
  assert.equal(result.matched, true);
});

test("does not match on email alone", () => {
  const result = matchSigner(
    { name: "Someone Else", email: "jordan.lee@example.com" },
    { name: "Jordan Lee", email: "jordan.lee@example.com" },
  );
  assert.equal(result.emailMatch, true);
  assert.equal(result.nameMatch, false);
  assert.equal(result.matched, false);
});

test("does not match a last name by itself", () => {
  const result = matchSigner(
    { name: "Lee", email: "jordan.lee@example.com" },
    { name: "Jordan Lee", email: "jordan.lee@example.com" },
  );
  assert.equal(result.matched, false);
});

test("matches a first and last name when a middle name is on the application", () => {
  const result = matchSigner(
    { name: "Mary Smith", email: "mary.smith@example.com" },
    { name: "Mary Ann Smith", email: "mary.smith@example.com" },
  );
  assert.equal(result.matched, true);
});
