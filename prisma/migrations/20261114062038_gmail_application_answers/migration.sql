-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Application" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adopterName" TEXT NOT NULL,
    "adopterEmail" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "dogInterest" TEXT NOT NULL DEFAULT '',
    "dogId" TEXT,
    "household" TEXT NOT NULL DEFAULT '',
    "otherPets" TEXT NOT NULL DEFAULT '',
    "experience" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "extraJson" TEXT NOT NULL DEFAULT '{}',
    "answersJson" TEXT NOT NULL DEFAULT '[]',
    "formName" TEXT NOT NULL DEFAULT '',
    "gmailMessageId" TEXT,
    "warnings" TEXT NOT NULL DEFAULT '',
    "rawEmail" TEXT NOT NULL DEFAULT '',
    "rawHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "adopterId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'godaddy-email',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Application_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "Dog" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Application_adopterId_fkey" FOREIGN KEY ("adopterId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Application" ("address", "adopterEmail", "adopterId", "adopterName", "createdAt", "dogId", "dogInterest", "experience", "extraJson", "household", "id", "message", "otherPets", "phone", "rawEmail", "rawHash", "source", "status", "warnings") SELECT "address", "adopterEmail", "adopterId", "adopterName", "createdAt", "dogId", "dogInterest", "experience", "extraJson", "household", "id", "message", "otherPets", "phone", "rawEmail", "rawHash", "source", "status", "warnings" FROM "Application";
DROP TABLE "Application";
ALTER TABLE "new_Application" RENAME TO "Application";
CREATE UNIQUE INDEX "Application_gmailMessageId_key" ON "Application"("gmailMessageId");
CREATE UNIQUE INDEX "Application_rawHash_key" ON "Application"("rawHash");
CREATE INDEX "Application_adopterEmail_idx" ON "Application"("adopterEmail");
CREATE INDEX "Application_status_idx" ON "Application"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
