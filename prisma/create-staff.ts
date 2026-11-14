import "dotenv/config";
import { prisma } from "../src/lib/db";
import { createStaffAccount } from "../src/lib/staff-account";

async function main() {
  const result = await createStaffAccount({
    name: process.env.STAFF_NAME ?? "",
    email: process.env.STAFF_EMAIL ?? "",
    password: process.env.STAFF_PASSWORD ?? "",
  });
  if (!result.ok) {
    console.error(result.error);
    console.error("Set STAFF_NAME, STAFF_EMAIL, and STAFF_PASSWORD (at least 10 characters), then run this again.");
    process.exitCode = 1;
    return;
  }
  console.log(`Staff login created for ${result.email}.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
