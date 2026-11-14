# Sandy Paws Canine Rescue

A small web app for Sandy Paws, a foster-based dog rescue in Fort Lauderdale and Davie. Staff keep dog profiles, vet records, adoption applications, and signed contracts. Adopters sign in and see only their own dog and documents.

The dogs, people, and files shipped with the app are fictional sample data.

## What you can do

- **Dogs.** Add, edit, and search every dog: name, photos, breed, age, sex, weight, spay/neuter, microchip, intake date, status (available, in foster, adopted), a public story, and private staff notes.
- **Records.** Upload vet and vaccine files (PDF or image) onto the right dog. Adopters can add records for their own dog. Files are stored outside the public web folder and are served only after an access check.
- **Contracts.** Upload the signed adoption PDF onto the dog. When DocuSign credentials are added, staff can pull completed envelopes. An envelope is attached only when the signer’s **name and email** both match an application or an account.
- **Applications.** Paste a GoDaddy “New job form” email, type an application by hand, or POST the email to an ingestion endpoint. The parser is in one file so it can be adjusted when a real sample arrives.
- **Adopter logins.** Adopters create an account. If their email matches an application or a contract, the dog shows up in their account with the application, contract, and records.
- **Updates.** Staff and the adopter can post a short note and photos. Staff posts can appear on the public profile. Adopter posts stay private unless they choose to share them.

Staff (`ADMIN`) see everything. Adopters see only dogs linked to their email.

## Stack

- Next.js, React, TypeScript, Tailwind, shadcn/ui
- Better Auth for email-and-password sessions
- Prisma and SQLite
- Files on local disk, behind `/api/files/[id]`

SQLite and a local upload folder fit a single small server. They do not fit a multi-instance host unless you move the database and the files onto persistent disks.

## Run it locally

Requires Node.js 22.

```bash
npm install
cp .env.example .env
# Put real values in BETTER_AUTH_SECRET and INGEST_SECRET.
npx prisma migrate dev
npm run db:seed
npm run dev
```

Open http://127.0.0.1:43123

### Sample logins

| Who | Email | Password |
| --- | --- | --- |
| Staff (Mara Ellis) | mara.ellis@sandypaws.example | SandyPaws-staff |
| Adopter (Jordan Lee, adopted Luna) | jordan.lee@example.com | SandyPaws-adopt |

Sam Okonkwo’s application for Mango is already imported and has no login yet. The import page can load a sample email for Priya Shah.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | SQLite URL. `file:./dev.db` is stored in the `prisma/` folder. On a server, use an absolute path such as `file:/data/sandypaws.db` |
| `BETTER_AUTH_SECRET` | yes | Signs session cookies. `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | yes | Public origin, no trailing slash |
| `INGEST_SECRET` | yes, before the ingest URL is reachable | Bearer token for the application endpoint |
| `STORAGE_LOCAL_DIR` | no | Upload directory. Default `./storage` |
| `DOCUSIGN_INTEGRATION_KEY` | no | DocuSign app integration key |
| `DOCUSIGN_USER_ID` | no | API username (GUID) to impersonate |
| `DOCUSIGN_ACCOUNT_ID` | no | Account GUID |
| `DOCUSIGN_RSA_PRIVATE_KEY` | no | RSA private key. Use `\n` for line breaks |
| `DOCUSIGN_BASE_PATH` | no | Default `https://demo.docusign.net/restapi` |
| `DOCUSIGN_OAUTH_BASE_PATH` | no | Default `https://account-d.docusign.com` |

## Applications from the GoDaddy form

The rescue’s site sends each submission as an email whose subject or heading is “New job form”. Two ways to get it into the app:

1. **Paste.** Staff → Import email. There is a button that fills in a sample message.
2. **POST.** Forward the raw email to:

```bash
curl -X POST "$BETTER_AUTH_URL/api/ingest/applications" \
  -H "Authorization: Bearer $INGEST_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"subject":"New job form","raw":"<paste the email body>"}'
```

A plain-text body is accepted as well. The same email posted twice returns the original application.

The field map lives in `src/lib/applications/parse-godaddy-email.ts`. It understands `Label: value` lines, a label stacked above its value, and simple HTML tables. When a real GoDaddy sample arrives, add or reorder the label patterns in that file and extend `src/lib/applications/parse-godaddy-email.test.ts`.

## DocuSign

Manual upload works with no API credentials. The integration lives in `src/lib/docusign/`:

- `config.ts` reads the environment and reports which variables are missing
- `client.ts` requests a JWT access token and calls the eSignature REST API (list completed envelopes, read signers, download the combined PDF)
- `match.ts` attaches a contract only when email matches exactly and the first and last names agree
- `sync.ts` stores the result and links the dog when there is one clear match

To turn the pull on:

1. Create an integration key in DocuSign, grant `signature` and `impersonation`, and add an RSA keypair.
2. Add the app’s origin as a redirect URI.
3. Set the environment variables above. Use the demo host until the rescue’s production account is ready.
4. Open **Staff → DocuSign** and use the consent link once, signed in as `DOCUSIGN_USER_ID`.
5. Click **Pull completed envelopes**.

Unmatched envelopes stay on that page so staff can attach one to a dog by hand. That downloads the PDF and marks the dog adopted.

## Deploy

Run it as one Node process with a persistent disk for the database and `storage/`.

```bash
npm ci
npx prisma migrate deploy
npm run db:seed   # once, for the sample data; skip this on a real rescue
npm run build
npm start
```

The server listens on port **43123**. Put it behind HTTPS (Caddy, nginx, or the host’s proxy) and set `BETTER_AUTH_URL` to that public origin.

A `Dockerfile` is included. Mount a volume and point the app at it:

```bash
DATABASE_URL=file:/data/sandypaws.db
STORAGE_LOCAL_DIR=/data/storage
```

The container runs `prisma migrate deploy` and then `npm start`.

Before real adopters use it:

- Replace `BETTER_AUTH_SECRET` and `INGEST_SECRET`, and do not reuse the sample values.
- Remove the sample dogs (each profile has a remove box) or leave them until staff are comfortable, then delete them. The sample banner disappears when no sample dogs remain.
- Change or delete the sample staff and adopter logins, and create real staff logins from the desk.
- Turn on HTTPS.
- Give DocuSign production credentials when contracts should be pulled instead of uploaded.
- Send one real “New job form” email and adjust the parser if any label is missed.
- Back up the SQLite file and the storage directory. Both are the rescue’s records.

## Scripts

```bash
npm run dev        # http://127.0.0.1:43123
npm test           # parser, DocuSign name matching, file access rules
npm run lint
npm run db:seed
```
