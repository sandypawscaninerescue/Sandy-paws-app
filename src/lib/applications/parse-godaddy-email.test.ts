import assert from "node:assert/strict";
import test from "node:test";
import { parseGodaddyFormEmail } from "./parse-godaddy-email.ts";
import { SAMPLE_GODADDY_EMAIL } from "./sample-email.ts";

test("parses the sample GoDaddy new job form email", () => {
  const parsed = parseGodaddyFormEmail(SAMPLE_GODADDY_EMAIL);
  assert.equal(parsed.adopterName, "Priya Shah");
  assert.equal(parsed.adopterEmail, "priya.shah@example.com");
  assert.equal(parsed.phone, "(954) 555-0177");
  assert.match(parsed.address, /2200 S University Drive/);
  assert.match(parsed.address, /Davie/);
  assert.match(parsed.address, /33324/);
  assert.equal(parsed.dogInterest, "Coco");
  assert.match(parsed.household, /rent a house/);
  assert.match(parsed.household, /fenced yard/);
  assert.match(parsed.otherPets, /Noodle/);
  assert.match(parsed.experience, /beagle/);
  assert.match(parsed.message, /midday walk/);
  assert.equal(parsed.warnings.length, 0);
});

test("parses an HTML table notification", () => {
  const raw = `<html><body>
    <p>New job form</p>
    <table>
      <tr><td>Name</td><td>Alex Rivera</td></tr>
      <tr><td>Email</td><td>Alex.Rivera@example.com</td></tr>
      <tr><td>Phone</td><td>954-555-0100</td></tr>
      <tr><td>Which dog are you interested in?</td><td>Biscuit</td></tr>
    </table>
  </body></html>`;
  const parsed = parseGodaddyFormEmail(raw);
  assert.equal(parsed.adopterName, "Alex Rivera");
  assert.equal(parsed.adopterEmail, "alex.rivera@example.com");
  assert.equal(parsed.phone, "954-555-0100");
  assert.equal(parsed.dogInterest, "Biscuit");
});

test("parses labels stacked above their values", () => {
  const raw = `New job form

Name
Casey Brooks

Email
casey.brooks@example.com

Which dog are you interested in?
Pebble
`;
  const parsed = parseGodaddyFormEmail(raw);
  assert.equal(parsed.adopterName, "Casey Brooks");
  assert.equal(parsed.adopterEmail, "casey.brooks@example.com");
  assert.equal(parsed.dogInterest, "Pebble");
});

test("does not treat the dog's name as the applicant", () => {
  const parsed = parseGodaddyFormEmail("Which dog are you interested in?: Mango\nName: Sam Okonkwo\nEmail: sam.okonkwo@example.com");
  assert.equal(parsed.adopterName, "Sam Okonkwo");
  assert.equal(parsed.dogInterest, "Mango");
});

test("warns when the email is missing and keeps unknown fields", () => {
  const parsed = parseGodaddyFormEmail("Name: Riley Chen\nFavorite treat: peanut butter");
  assert.equal(parsed.adopterName, "Riley Chen");
  assert.equal(parsed.adopterEmail, "");
  assert.ok(parsed.warnings.some((warning) => /email/i.test(warning)));
  assert.equal(parsed.extra["Favorite treat"], "peanut butter");
});
