import assert from "node:assert/strict";
import test from "node:test";
import { canViewFile, type FileLink } from "./access.ts";

const adopter = { id: "adopter-1", role: "ADOPTER" };
const other = { id: "adopter-2", role: "ADOPTER" };
const staff = { id: "staff-1", role: "ADMIN" };

test("public profile photos are visible without signing in", () => {
  const links: FileLink[] = [{ kind: "dog-photo", isPublic: true, adopterId: null }];
  assert.equal(canViewFile(null, links), true);
});

test("medical records and contracts stay private", () => {
  const record: FileLink[] = [{ kind: "record", adopterId: "adopter-1" }];
  const contract: FileLink[] = [{ kind: "contract", adopterId: "adopter-1" }];
  assert.equal(canViewFile(null, record), false);
  assert.equal(canViewFile(other, record), false);
  assert.equal(canViewFile(adopter, record), true);
  assert.equal(canViewFile(staff, contract), true);
  assert.equal(canViewFile(null, contract), false);
});

test("a public photo does not unlock a record stored on the same file", () => {
  const links: FileLink[] = [
    { kind: "dog-photo", isPublic: true, adopterId: "adopter-1" },
    { kind: "record", adopterId: "adopter-1" },
  ];
  assert.equal(canViewFile(null, links), false);
  assert.equal(canViewFile(adopter, links), true);
});

test("update photos follow the update's visibility", () => {
  const publicUpdate: FileLink[] = [
    { kind: "update-photo", visibility: "PUBLIC", adopterId: "adopter-1" },
  ];
  const privateUpdate: FileLink[] = [
    { kind: "update-photo", visibility: "PRIVATE", adopterId: "adopter-1" },
  ];
  assert.equal(canViewFile(null, publicUpdate), true);
  assert.equal(canViewFile(null, privateUpdate), false);
  assert.equal(canViewFile(adopter, privateUpdate), true);
  assert.equal(canViewFile(other, privateUpdate), false);
});

test("orphan files are staff-only", () => {
  assert.equal(canViewFile(null, []), false);
  assert.equal(canViewFile(adopter, []), false);
  assert.equal(canViewFile(staff, []), true);
});
