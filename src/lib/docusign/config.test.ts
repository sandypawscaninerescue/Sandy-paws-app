import assert from "node:assert/strict";
import test from "node:test";
import { normalizeDocuSignPrivateKey } from "./config.ts";

test("keeps a full PEM and turns escaped newlines into real ones", () => {
  const pem = normalizeDocuSignPrivateKey(
    "-----BEGIN RSA PRIVATE KEY-----\\nMIIE\\n-----END RSA PRIVATE KEY-----",
  );
  assert.equal(pem.includes("\\n"), false);
  assert.match(pem, /^-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----\n$/);
});

test("wraps a one-line base64 body as an RSA private key", () => {
  const body = "A".repeat(80);
  const pem = normalizeDocuSignPrivateKey(body);
  const lines = pem.split("\n").filter((line) => line && !line.includes("PRIVATE KEY"));
  assert.equal(lines[0].length, 64);
  assert.equal(lines[1].length, 16);
  assert.equal(lines.join(""), body);
  assert.match(pem, /^-----BEGIN RSA PRIVATE KEY-----\n/);
  assert.match(pem, /-----END RSA PRIVATE KEY-----\n$/);
});
