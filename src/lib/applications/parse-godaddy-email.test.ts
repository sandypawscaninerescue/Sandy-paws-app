import assert from "node:assert/strict";
import test from "node:test";
import { maskSensitiveValue } from "./answers.ts";
import { formNameFromSubject, parseGodaddyFormEmail } from "./parse-godaddy-email.ts";
import { SAMPLE_GODADDY_EMAIL } from "./sample-email.ts";

const PLAIN_CONVERSATIONS = ` has received a new message -

From: jane@example.com

Email: jane@example.com

Submitted From: Apply

---

Message: 


---

Open Conversations: https://conversations.godaddy.com/conversations/abc?conversation=1&ref=email_notification

This message came from your contact form, S P C R
`;

const HTML_ANSWERS = `<html><body>
<p>SPCR received a new message.</p>
<p>Email</p><p>jane@example.com</p>
<p>Pet of interest</p><p>Buddy</p>
<p>Full name</p><p>Jane Q Sample</p>
<p>Phone</p><p>9545550100</p>
<p>Address</p><p>123 Example St, Davie FL 33312</p>
<p>List drivers license # or social security #</p>
<p>FLORIDA DL: X000-000-00-000-0</p>
<p>Why?</p><p>I work from home and have a fenced yard.</p>
<p>Do you have other pets?</p><p>One cat</p>
</body></html>`;

function conversationsMime() {
  const boundary = "----sandy-paws";
  return [
    "From: notifications@mail.conversations.godaddy.com",
    "To: Sandypawscaninerescue@gmail.com",
    'Subject: New job form message for S P C R via Foster Adoption Application',
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "",
    PLAIN_CONVERSATIONS.trim(),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "",
    HTML_ANSWERS,
    `--${boundary}--`,
    "",
  ].join("\n");
}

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
  assert.equal(parsed.answers.find((answer) => answer.label === "Favorite treat")?.value, "peanut butter");
});

test("reads Foster Adoption Application answers from the HTML part", () => {
  const parsed = parseGodaddyFormEmail(conversationsMime());
  assert.equal(parsed.subject, "New job form message for S P C R via Foster Adoption Application");
  assert.equal(parsed.formName, "Foster Adoption Application");
  assert.equal(parsed.adopterEmail, "jane@example.com");
  assert.equal(parsed.adopterName, "Jane Q Sample");
  assert.equal(parsed.dogInterest, "Buddy");
  assert.equal(parsed.phone, "9545550100");
  assert.equal(parsed.address, "123 Example St, Davie FL 33312");
  assert.match(parsed.message, /fenced yard/);
  assert.match(parsed.otherPets, /One cat/);
  const license = parsed.answers.find((answer) => /licen[sc]e/i.test(answer.label));
  assert.ok(license);
  assert.equal(license?.sensitive, true);
  assert.equal(license?.value, "FLORIDA DL: X000-000-00-000-0");
  assert.equal(parsed.extra[license!.label], undefined);
  assert.equal(maskSensitiveValue(license!.value), "••••0000");
});

test("plain text alone does not invent the form answers", () => {
  const parsed = parseGodaddyFormEmail(
    `Subject: New job form message for S P C R via Foster Adoption Application\n\n${PLAIN_CONVERSATIONS}`,
  );
  assert.equal(parsed.formName, "Foster Adoption Application");
  assert.equal(parsed.adopterEmail, "jane@example.com");
  assert.equal(parsed.adopterName, "");
  assert.equal(parsed.dogInterest, "");
  assert.equal(parsed.answers.some((answer) => answer.sensitive), false);
});

test("parses the flattened HTML preview when labels are not on their own lines", () => {
  const preview = `<div>SPCR received a new message. Email jane@example.com Pet of interest Buddy Full name Jane Q Sample Phone 9545550100 Address 123 Example St, Davie FL 33312 List drivers license # or social security # FLORIDA DL: X000-000-00-000-0 Why? I work from home.</div>`;
  const parsed = parseGodaddyFormEmail(preview, {
    subject: "New job form message for S P C R via Foster Adoption Application",
  });
  assert.equal(formNameFromSubject(parsed.subject), "Foster Adoption Application");
  assert.equal(parsed.adopterName, "Jane Q Sample");
  assert.equal(parsed.dogInterest, "Buddy");
  assert.equal(parsed.phone, "9545550100");
  assert.equal(parsed.address, "123 Example St, Davie FL 33312");
  assert.equal(parsed.message, "I work from home.");
  const license = parsed.answers.find((answer) => answer.sensitive);
  assert.equal(license?.value, "FLORIDA DL: X000-000-00-000-0");
});
