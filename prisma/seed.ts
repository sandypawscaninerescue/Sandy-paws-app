import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { createApplicationFromParsed } from "../src/lib/applications/create";
import { parseGodaddyFormEmail } from "../src/lib/applications/parse-godaddy-email";
import { prisma } from "../src/lib/db";
import { DEMO_ADOPTER, DEMO_STAFF } from "../src/lib/demo-accounts";
import { deleteStoredFile, storeBytes } from "../src/lib/files";
import { buildPdf } from "../src/lib/pdf";
import { renderPortrait, type PortraitId } from "../src/lib/portraits";

const day = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

async function upsertUser(input: {
  name: string;
  email: string;
  password: string;
  phone: string;
  role: string;
}) {
  const password = await hashPassword(input.password);
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { name: input.name, role: input.role, phone: input.phone, emailVerified: true },
    });
    await prisma.account.updateMany({
      where: { userId: existing.id, providerId: "credential" },
      data: { password },
    });
    return existing;
  }
  const id = crypto.randomUUID();
  return prisma.user.create({
    data: {
      id,
      name: input.name,
      email: input.email,
      emailVerified: true,
      role: input.role,
      phone: input.phone,
      accounts: {
        create: {
          id: crypto.randomUUID(),
          accountId: id,
          providerId: "credential",
          password,
        },
      },
    },
  });
}

async function clearSamples() {
  const samples = await prisma.dog.findMany({
    where: { isSample: true },
    include: {
      photos: true,
      records: true,
      contract: true,
      updates: { include: { photos: true } },
    },
  });
  const fileIds = samples.flatMap((dog) => [
    ...dog.photos.map((photo) => photo.fileId),
    ...dog.records.map((record) => record.fileId),
    ...(dog.contract?.fileId ? [dog.contract.fileId] : []),
    ...dog.updates.flatMap((update) => update.photos.map((photo) => photo.fileId)),
  ]);
  await prisma.dog.deleteMany({ where: { isSample: true } });
  await prisma.application.deleteMany({ where: { source: "sample" } });
  for (const fileId of fileIds) {
    await deleteStoredFile(fileId).catch(() => undefined);
  }
}

async function main() {
  await clearSamples();
  const staff = await upsertUser({ ...DEMO_STAFF, role: "ADMIN" });
  const adopter = await upsertUser({ ...DEMO_ADOPTER, role: "ADOPTER" });

  const dogs = [
    {
      key: "mango",
      name: "Mango",
      breed: "Hound mix",
      ageLabel: "About 3 years",
      sex: "FEMALE",
      weightLbs: 46,
      altered: "YES",
      microchip: "981000000000001",
      intakeDate: day("2026-08-12"),
      status: "AVAILABLE",
      publicBio:
        "Mango came from a Broward shelter after her family moved and could not take her. She is sunny, a little loud about the mail carrier, and she already knows sit.",
      staffNotes:
        "Heartworm negative on intake. Mild ear infection treated in August. Good with the resident cat at her foster's. Not tested with other dogs yet.",
      portrait: "mango" as PortraitId,
    },
    {
      key: "pebble",
      name: "Pebble",
      breed: "Pit bull mix",
      ageLabel: "About 14 months",
      sex: "MALE",
      weightLbs: 52,
      altered: "YES",
      microchip: "981000000000002",
      intakeDate: day("2026-09-02"),
      status: "FOSTERED",
      fosterName: "Alicia Nguyen",
      fosterPhone: "(954) 555-0164",
      publicBio:
        "Pebble is a square-headed gentleman who wants to sit on your feet. He is learning that the couch is a privilege.",
      staffNotes: "In foster in Plantation. Pulls on the leash. Reward-based training started.",
      portrait: "pebble" as PortraitId,
    },
    {
      key: "biscuit",
      name: "Biscuit",
      breed: "Beagle mix",
      ageLabel: "8 months",
      sex: "MALE",
      weightLbs: 24,
      altered: "YES",
      microchip: "981000000000003",
      intakeDate: day("2026-10-01"),
      status: "AVAILABLE",
      publicBio:
        "Biscuit follows his nose and then looks sorry about it. He is house-training with a bell and does best with a patient adult.",
      staffNotes: "Very food motivated. Not cat tested.",
      portrait: "biscuit" as PortraitId,
    },
    {
      key: "coco",
      name: "Coco",
      breed: "Small mixed breed",
      ageLabel: "5 years",
      sex: "FEMALE",
      weightLbs: 11,
      altered: "YES",
      microchip: "981000000000004",
      intakeDate: day("2026-06-18"),
      status: "AVAILABLE",
      publicBio:
        "Coco is a lap dog with opinions. She wants a quiet home, a blanket, and one person who works from the kitchen table.",
      staffNotes: "Dental cleaning recommended within the year. Shy the first day, then glued to you.",
      portrait: "coco" as PortraitId,
    },
    {
      key: "luna",
      name: "Luna",
      breed: "Shepherd mix",
      ageLabel: "4 years",
      sex: "FEMALE",
      weightLbs: 58,
      altered: "YES",
      microchip: "981000000000005",
      intakeDate: day("2026-04-03"),
      status: "ADOPTED",
      adopterEmail: DEMO_ADOPTER.email,
      adopterId: adopter.id,
      publicBio:
        "Luna watches the door and then pretends she wasn't worried. She was adopted in October 2026.",
      staffNotes: "Adopted by Jordan Lee. Contract uploaded. Rabies due November 2027.",
      portrait: "luna" as PortraitId,
    },
    {
      key: "captain",
      name: "Captain",
      breed: "Retriever mix",
      ageLabel: "11 years",
      sex: "MALE",
      weightLbs: 61,
      altered: "YES",
      microchip: "981000000000006",
      intakeDate: day("2026-07-20"),
      status: "FOSTERED",
      fosterName: "Dave Alvarez",
      fosterPhone: "(954) 555-0119",
      publicBio:
        "Captain moves slowly and greets people as if he already knows them. He wants a soft bed and a short, shady walk.",
      staffNotes: "Arthritis. On carprofen — see the vet record. Foster home is in Davie.",
      portrait: "captain" as PortraitId,
    },
  ];

  const created = new Map<string, { id: string; name: string }>();
  for (const dog of dogs) {
    const { key, portrait, ...data } = dog;
    const row = await prisma.dog.create({ data: { ...data, isSample: true } });
    created.set(key, row);
    const photo = await storeBytes({
      bytes: renderPortrait(portrait),
      originalName: `${dog.name.toLowerCase()}.png`,
      mimeType: "image/png",
      uploadedById: staff.id,
      bucket: "photos",
    });
    await prisma.dogPhoto.create({
      data: { dogId: row.id, fileId: photo.id, caption: `${dog.name}, sample portrait`, isPrimary: true, isPublic: true },
    });
  }

  const mango = created.get("mango")!;
  const luna = created.get("luna")!;
  const captain = created.get("captain")!;

  async function record(dogId: string, title: string, category: string, date: string, lines: string[]) {
    const file = await storeBytes({
      bytes: buildPdf(lines),
      originalName: `${title}.pdf`,
      mimeType: "application/pdf",
      uploadedById: staff.id,
      bucket: "records",
    });
    await prisma.medicalRecord.create({
      data: { dogId, fileId: file.id, title, category, recordDate: day(date), notes: "Sample document." },
    });
  }

  await record(mango.id, "Intake exam", "VET", "2026-08-12", [
    "Sandy Paws Canine Rescue",
    "SAMPLE — not a real medical record",
    "Patient: Mango, hound mix, female",
    "Date: August 12, 2026",
    "Heartworm: negative",
    "Mild ear infection, medication dispensed",
    "Weight: 46 lb",
  ]);
  await record(luna.id, "Rabies certificate", "VACCINE", "2026-04-10", [
    "Sandy Paws Canine Rescue",
    "SAMPLE — not a real vaccine certificate",
    "Patient: Luna, shepherd mix",
    "Rabies vaccine given April 10, 2026",
    "Next due: November 2027",
    "Tag number: SP-2207",
  ]);
  await record(luna.id, "Spay record", "VET", "2026-04-20", [
    "Sandy Paws Canine Rescue",
    "SAMPLE — not a real surgical record",
    "Patient: Luna",
    "Spay completed April 20, 2026",
    "Recovery was uneventful",
  ]);
  await record(captain.id, "Arthritis visit", "VET", "2026-09-14", [
    "Sandy Paws Canine Rescue",
    "SAMPLE — not a real medical record",
    "Patient: Captain, 11 years",
    "Carprofen prescribed September 14, 2026",
    "Short walks. No stairs if he can avoid them.",
  ]);

  const contractFile = await storeBytes({
    bytes: buildPdf([
      "Sandy Paws Canine Rescue",
      "SAMPLE adoption contract",
      "This is not a real contract.",
      "Dog: Luna",
      "Adopter: Jordan Lee",
      "Email: jordan.lee@example.com",
      "Signed: October 18, 2026",
      "Davie, Florida",
    ]),
    originalName: "Luna adoption contract.pdf",
    mimeType: "application/pdf",
    uploadedById: staff.id,
    bucket: "contracts",
  });
  await prisma.contract.create({
    data: {
      dogId: luna.id,
      fileId: contractFile.id,
      signerName: "Jordan Lee",
      signerEmail: DEMO_ADOPTER.email,
      source: "MANUAL",
      signedAt: day("2026-10-18"),
    },
  });

  const yard = await storeBytes({
    bytes: renderPortrait("mango-yard"),
    originalName: "mango-yard.png",
    mimeType: "image/png",
    uploadedById: staff.id,
    bucket: "photos",
  });
  const mangoUpdate = await prisma.dogUpdate.create({
    data: {
      dogId: mango.id,
      authorId: staff.id,
      visibility: "PUBLIC",
      body: "Mango learned to wait at the curb this week. She still has opinions about bicycles.",
      createdAt: new Date("2026-10-28T15:00:00.000Z"),
    },
  });
  await prisma.updatePhoto.create({ data: { updateId: mangoUpdate.id, fileId: yard.id } });

  const home = await storeBytes({
    bytes: renderPortrait("luna-home"),
    originalName: "luna-home.png",
    mimeType: "image/png",
    uploadedById: adopter.id,
    bucket: "photos",
  });
  const lunaUpdate = await prisma.dogUpdate.create({
    data: {
      dogId: luna.id,
      authorId: adopter.id,
      visibility: "PRIVATE",
      body: "First week home. She sleeps with her back against the couch and supervises the dishwasher.",
      createdAt: new Date("2026-10-22T23:30:00.000Z"),
    },
  });
  await prisma.updatePhoto.create({ data: { updateId: lunaUpdate.id, fileId: home.id } });

  await prisma.dogUpdate.create({
    data: {
      dogId: captain.id,
      authorId: staff.id,
      visibility: "PUBLIC",
      body: "Captain's foster says the short morning walk around the block is his favorite part of the day.",
      createdAt: new Date("2026-11-02T14:00:00.000Z"),
    },
  });

  const jordanEmail = `Subject: New job form

Name: Jordan Lee
Email: jordan.lee@example.com
Phone: (954) 555-0142
Address: 90 Sample Street, Davie, FL 33314
Which dog are you interested in?: Luna
Do you rent or own?: We own a house with a yard
Other pets: None
Tell us about your experience with dogs: I had a shepherd mix growing up and work from home most days.
Anything else we should know?: Ready to adopt Luna.
`;
  const samEmail = `Subject: New job form

Name: Sam Okonkwo
Email: sam.okonkwo@example.com
Phone: (954) 555-0188
Address: 14 Example Court, Fort Lauderdale, FL 33301
Which dog are you interested in?: Mango
Do you have a fenced yard?: Yes
Other pets: No pets right now
Tell us about your experience with dogs: I walk my neighbor's dog on weekdays.
Anything else we should know?: I can visit on Saturday mornings.
`;

  const jordan = await createApplicationFromParsed(parseGodaddyFormEmail(jordanEmail), jordanEmail, "sample");
  await prisma.application.update({
    where: { id: jordan.application.id },
    data: { status: "APPROVED", adopterId: adopter.id, dogId: luna.id },
  });
  const sam = await createApplicationFromParsed(parseGodaddyFormEmail(samEmail), samEmail, "sample");
  await prisma.application.update({
    where: { id: sam.application.id },
    data: { status: "REVIEWING", dogId: mango.id },
  });

  console.log("Seeded Sandy Paws sample dogs, records, and logins.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
