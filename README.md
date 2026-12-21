# Sandy Paws Canine Rescue

A small web app for Sandy Paws, a foster-based dog rescue in Fort Lauderdale and Davie. Staff keep dog profiles, vet records, adoption applications, and signed contracts. Adopters sign in and see only their own dog and documents.

Sample dogs are optional. A new production site starts empty. Run `npm run db:seed` only when you want the fictional dogs for practice.

## What you can do

- **Dogs.** Add, edit, and search every dog: name, photos, breed, age, sex, weight, spay/neuter, microchip, intake date, status (available, in foster, adopted), a public story, and private staff notes.
- **Records.** Upload vet and vaccine files (PDF or image) onto the right dog. Adopters can add records for their own dog. Files are stored outside the public web folder and are served only after an access check.
- **Contracts.** Upload the signed adoption PDF onto the dog. When DocuSign credentials are added, staff can pull completed envelopes. An envelope is attached only when the signer’s **name and email** both match an application or an account.
- **Applications.** Paste a GoDaddy “New job form” email, type an application by hand, or POST the email to an ingestion endpoint. The parser is in one file so it can be adjusted when a real sample arrives.
- **Adopter logins.** Adopters create an account. If their email matches an application or a contract, the dog shows up in their account with the application, contract, and records.
- **Updates.** Staff and the adopter can post a short note and photos. Staff posts can appear on the public profile. Adopter posts stay private unless they choose to share them.
- **Home checks.** An adopter records a live walkthrough at `/homecheck` (no camera-roll upload) and adds a photo ID. Mail is required only when the address on the ID does not match the house. Staff review it on the desk.

Staff (`ADMIN`) see everything. Adopters see only dogs linked to their email.

## Stack

- Next.js, React, TypeScript, Tailwind, shadcn/ui
- Better Auth for email-and-password sessions
- Prisma and Postgres (Supabase on the free plan)
- Photos, records, and contracts in private Supabase Storage buckets, served only after the app checks who is asking

Nothing important is stored on the server’s disk, so a free host that forgets its files between requests is fine.

## Run it locally

Requires Node.js 22 and Postgres.

```bash
npm install
cp .env.example .env
# Point DATABASE_URL and DIRECT_URL at your Postgres database.
# Leave STORAGE_DRIVER=local until you are ready for Supabase.
npx prisma migrate deploy
npm run dev
```

Open http://127.0.0.1:43123 and go to `/setup` to create the first staff login.

To practice with fictional dogs instead:

```bash
npm run db:seed
```

Do not run the seed on the live rescue site.

### Sample logins

These accounts exist only after `npm run db:seed`. They are not created on a clean production database.

| Who | Email | Password |
| --- | --- | --- |
| Staff (Mara Ellis) | mara.ellis@sandypaws.example | SandyPaws-staff |
| Adopter (Jordan Lee, adopted Luna) | jordan.lee@example.com | SandyPaws-adopt |

Sam Okonkwo’s application for Mango is already imported and has no login yet. The import page can load a sample email for Priya Shah.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. On Supabase, use the pooler URL (port 6543) with `?pgbouncer=true` |
| `DIRECT_URL` | yes | Direct Postgres URL for migrations (Supabase port 5432). Locally this can match `DATABASE_URL` |
| `BETTER_AUTH_SECRET` | yes | Signs session cookies. `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | yes | Public origin, no trailing slash |
| `INGEST_SECRET` | yes, before the ingest URL is reachable | Bearer token for the application endpoint |
| `STORAGE_DRIVER` | yes in production | `supabase` on the host. `local` only on a computer you control |
| `SUPABASE_URL` | yes in production | Project URL, like `https://abcd.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes in production | Secret key. Server only. Never put this in a public setting |
| `SUPABASE_BUCKET_PHOTOS` | no | Defaults to `photos` |
| `SUPABASE_BUCKET_RECORDS` | no | Defaults to `records` |
| `SUPABASE_BUCKET_CONTRACTS` | no | Defaults to `contracts` |
| `DOCUSIGN_INTEGRATION_KEY` | no | DocuSign app integration key |
| `DOCUSIGN_USER_ID` | no | API username (GUID) to impersonate |
| `DOCUSIGN_ACCOUNT_ID` | no | Account GUID |
| `DOCUSIGN_PRIVATE_KEY` | no | Full PEM, or the base64 body on one line. The app adds the RSA headers if they are missing |
| `DOCUSIGN_BASE_PATH` | no | Default `https://demo.docusign.net/restapi` |
| `DOCUSIGN_OAUTH_BASE_PATH` | no | Default `https://account-d.docusign.com` |
| `GMAIL_CLIENT_ID` | no | Google OAuth client for the optional Gmail import |
| `GMAIL_CLIENT_SECRET` | no | OAuth client secret |
| `GMAIL_REFRESH_TOKEN` | no | Offline access to the rescue mailbox |
| `GMAIL_QUERY` | no | Overrides the default GoDaddy subject search |
| `HOME_CHECK_APPROVAL_EMAIL` | no | Off unless set to `true`. When on, approving a home check emails the adopter once |
| `APPS_SCRIPT_MAIL_URL` | no | HTTPS URL of the Google Apps Script web app that sends the approval email. Used when set |
| `APPS_SCRIPT_MAIL_SECRET` | no | Shared secret posted with each approval email. Required when `APPS_SCRIPT_MAIL_URL` is set |
| `GMAIL_SMTP_USER` | no | Gmail address for the SMTP fallback. Defaults to `sandypawscaninerescue@gmail.com` |
| `GMAIL_SMTP_APP_PASSWORD` | no | Gmail app password. Used only when `APPS_SCRIPT_MAIL_URL` is unset |

## Applications from the GoDaddy form

GoDaddy Conversations sends each adoption form from `notifications@mail.conversations.godaddy.com`. The subject looks like:

`New job form message for S P C R via Foster Adoption Application`

`Foster Adoption Application` is the form name (the text after `via`). The plain-text part of the message does **not** contain the answers. It only says a new message arrived, repeats the sender’s email, and links to Conversations. The answers are in the HTML part, label then value: Email, Pet of interest, Full name, Phone, Address, and the rest of the questions.

Pet of interest is matched to a dog when the name is exactly one dog on file. Every other question is kept. The driver’s license / Social Security answer is stored for staff only, masked to the last 4 characters in the answer list, and never shown on an adopter page.

Three ways in:

1. **Paste.** Staff → Import email. Paste the whole message (HTML included). A sample button fills an older practice email.
2. **POST.** Same parser:

```bash
curl -X POST "$BETTER_AUTH_URL/api/ingest/applications" \
  -H "Authorization: Bearer $INGEST_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"subject":"New job form message for S P C R via Foster Adoption Application","raw":"<html or the full email>"}'
```

The same body posted twice returns the original application. API responses mask the license number.

3. **Gmail (optional).** Staff → Import email → Check Gmail. This searches

`from:notifications@mail.conversations.godaddy.com subject:"New job form message"`

and skips any Gmail message id already stored. It needs a Google Cloud OAuth client with the Gmail API enabled and the scope `https://www.googleapis.com/auth/gmail.readonly`.

| Variable | Purpose |
| --- | --- |
| `GMAIL_CLIENT_ID` | OAuth client id |
| `GMAIL_CLIENT_SECRET` | OAuth client secret |
| `GMAIL_REFRESH_TOKEN` | Offline access for the rescue mailbox |
| `GMAIL_QUERY` | Optional. Overrides the search above |

Set the redirect URI in Google to `$BETTER_AUTH_URL/api/gmail/oauth/callback`. Then open **Connect Gmail** while signed in as staff, approve access for `Sandypawscaninerescue@gmail.com`, and put the refresh token in `GMAIL_REFRESH_TOKEN`. Restart the app. Paste and POST keep working if Gmail is not connected.

The field map lives in `src/lib/applications/parse-godaddy-email.ts`.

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

## Free hosting

Use Supabase for the database and the files, and a free web host for the app. The recommended free host for this rescue is **Render**, because volunteers upload PDFs and Render’s free web service accepts those uploads. Vercel’s free Hobby plan is also fine for a small site, with one limit called out below. Connecting this Cursor project to Vercel needs an Origin namespace linked to Vercel. If that connection is not available, use Render or Netlify instead. Neither of those needs a disk.

### Free-tier limits to know about

- **Supabase database:** 500 MB. Enough for years of applications and notes. It does not hold the photos.
- **Supabase file storage:** 1 GB total, and each file can be up to 50 MB. Phone photos and normal PDFs fit. A huge scan might need to be saved as a smaller PDF.
- **Supabase pauses a free project after about a week with too little use.** The data is still there. Open the project in the Supabase dashboard and click Resume, or just use the website a few times a week. Supabase emails the project owner before it pauses. A paused project can be restored for up to a year.
- **Supabase allows 2 active free projects.**
- **Vercel Hobby** is free for personal use. Serverless requests are cut off at about **4.5 MB**, so a large vet PDF can fail there even though the app allows 10 MB. Hobby is also not meant for a commercial organization.
- **Render free web service** spins down after 15 minutes of no visitors. The next visit can take about a minute to wake up. It does not keep a disk, which is fine because files are in Supabase. Render gives 750 free hours a month.
- **Netlify Free** can host this Next.js app. It pauses the project when the monthly free credits run out, until the next month.

### 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free account.
2. Click **New project**. Name it `sandy-paws`. Pick a region close to Florida. Choose a database password and save it in a password manager.
3. Wait until the project status is healthy.

### 2. Copy the database values

1. In the project, open **Connect** (or Project Settings → Database).
2. Copy the **Transaction pooler** connection string (port **6543**). This is `DATABASE_URL`. Add `?pgbouncer=true` at the end if it is not already there.
3. Copy the **Direct connection** string (port **5432**). This is `DIRECT_URL`. Migrations use this one.
4. Replace `[YOUR-PASSWORD]` in both strings with the database password. If the password has symbols such as `@` or `#`, use the URI-encoded form Supabase shows you.

### 3. Create the private file buckets

1. Open **Storage** in the Supabase sidebar.
2. Click **New bucket** three times. Name them exactly `photos`, `records`, and `contracts`.
3. Leave **Public bucket** turned off for all three. The website decides who can see a file. A public link must never work for a vet record or a contract.

The app will also try to create a missing private bucket the first time someone uploads, as long as the service role key is set.

### 4. Copy the storage values

1. Open **Project Settings → API** (or Data API).
2. Copy the **Project URL**. This is `SUPABASE_URL`.
3. Copy the **service_role** secret. This is `SUPABASE_SERVICE_ROLE_KEY`. It can read and write every file. Put it only in the host’s secret settings, never in the website code and never in a `NEXT_PUBLIC_` variable.

### 5. Put the same values on the host

Set these on Vercel, Render, or Netlify. Use the host’s environment settings, not a file you commit.

| Name | Where it comes from |
| --- | --- |
| `DATABASE_URL` | Supabase pooler, port 6543 |
| `DIRECT_URL` | Supabase direct, port 5432 |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role secret |
| `STORAGE_DRIVER` | `supabase` |
| `BETTER_AUTH_SECRET` | A long random string |
| `BETTER_AUTH_URL` | The site’s public address, such as `https://sandy-paws.onrender.com`, with no slash at the end |
| `INGEST_SECRET` | Another long random string, for the application email endpoint |

Optional later: `DOCUSIGN_PRIVATE_KEY` (full PEM or one line of base64), `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`.

### 6. Create the tables

On a computer that has this project and Node.js:

```bash
npm install
npx prisma migrate deploy
```

Use a `.env` file that contains the Supabase `DATABASE_URL` and `DIRECT_URL` from step 2. This talks to Supabase. It does not create sample dogs.

### 7. Create the first staff account

After the site is deployed and `BETTER_AUTH_URL` is the real address, open:

`https://your-site.example/setup`

Enter a name, email, and a password of at least 10 characters. That page works only while there are no accounts. Afterward, sign in and add other staff from the desk. Adopters use **Create account**.

If you would rather do it from the computer before the site is public:

```bash
STAFF_NAME="Mara Ellis" STAFF_EMAIL="mara@example.com" STAFF_PASSWORD="a-long-password" npm run staff:create
```

### 8. Deploy the website

**Render (best free fit)**

1. Push this project to a Git host Render can see.
2. New → **Web Service**. Pick the repo. Runtime **Node**.
3. Build command: `npm ci --include=dev && npm run build` (this runs `prisma generate`, `prisma migrate deploy`, and `next build`). A `render.yaml` in the repo sets the free plan and runs migrations again just before start.
4. Start command: `npm start` (listens on Render’s `$PORT`)
5. Instance type: **Free**.
6. Add the environment variables from step 5. Render gives you a URL. Put that URL in `BETTER_AUTH_URL` and redeploy once.
7. The free service sleeps when nobody visits. The first click after a quiet spell is slow, then it is normal.

**Vercel Hobby**

1. Import the project. Framework preset Next.js. Build command `npm run build`.
2. Add the same environment variables.
3. Deploying from Cursor’s Origin needs the Origin namespace connected to Vercel. If that is not set up, deploy from the Vercel website instead, or use Render or Netlify.
4. Keep uploads under about 4.5 MB on this plan. Larger PDFs should go through Render.

**Netlify**

1. Add a new site from Git. Netlify detects Next.js.
2. Build command: `npm run build`.
3. Add the same environment variables, including `BETTER_AUTH_URL` set to the Netlify address.
4. Publish. Netlify’s free plan pauses the site if the monthly credits run out.

### Before real adopters use it

- Do not run `npm run db:seed` on the live database.
- Use a new `BETTER_AUTH_SECRET` and `INGEST_SECRET`.
- Open `/setup` and create a real staff login. Do not share the sample passwords from this README.
- DocuSign and Gmail can wait. Uploading a signed PDF and pasting an application email already work.
- Supabase does not keep automatic backups on the free plan. For anything you cannot lose, use the dashboard’s backup export from time to time.

## Home checks

Adopters open `/homecheck` after they have already submitted an adoption application. They confirm that, then enter their name, email, phone, the address being verified, and the dog or cat they want. They record a live walkthrough in the browser. The page shows a 4-digit code and today's Eastern Time date, and asks them to say both while showing the house number. A photo ID is always required. If the address on that ID does not match the house in the video, they also add a piece of physical mail. After a preview they can re-record or continue.

Video and ID files upload through server-signed URLs into a private Supabase bucket named `home-checks` (50 MB per file, not public). The service role key stays on the server. Submission rows live in `home_checks`.

A host whose name starts with `homecheck.` (for example `homecheck.sandy-paws.onrender.com`) redirects `/` to `/homecheck`. Other hosts, including `sandy-paws.onrender.com`, keep the regular home page.

Staff use the same login as the rest of the desk, then open **Home checks** (`/staff/homechecks`). They can approve, reject, delete the video and ID, or approve and delete the files in one click. There is no separate home-check password.

When `HOME_CHECK_APPROVAL_EMAIL=true`, Approve emails the adopter once at the address they entered on the form. The message says the home check was approved and how to pick up the pet: call (754) 610-8684, email `sandypawscaninerescue@gmail.com`, or visit https://spcrfl.org/events-1. It is signed by Desiree Remington and uses reply-to `sandypawscaninerescue@gmail.com`. The email does not include the street address, ID numbers, video links, or ID images. A send failure is logged, the approval still stands, and staff see **Approval email sent** or **Approval email failed** on the submission. Clicking Approve again, or deleting the ID and video later, does not send a second email. Reject sends nothing. Leave the flag off until the owner approves the wording.

The send is an HTTPS POST to a Google Apps Script web app when `APPS_SCRIPT_MAIL_URL` is set (`APPS_SCRIPT_MAIL_SECRET` goes in the JSON body). Render's free plan blocks outbound SMTP, which is why that path timed out. When the URL is unset, the app falls back to Gmail SMTP. The subject and body stay the same either way.

`supabase/migrations/20261217_home_checks.sql` creates the table, turns on row level security with no public policies, and creates the private bucket. Later home-check migrations add the mail columns and the approval-email status. `prisma migrate deploy` runs the same SQL on deploy. Production already has `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `STORAGE_DRIVER=supabase`. On Render, set `APPS_SCRIPT_MAIL_URL` and `APPS_SCRIPT_MAIL_SECRET` before turning the flag on. `GMAIL_SMTP_APP_PASSWORD` is only needed on a host that can open SMTP.

Approved home checks that never recorded a send can be emailed once with `npm run approval-email:backfill`. `--dry-run` prints a count and first names only. The script reads `DATABASE_URL` (the Supabase Postgres connection), checks again that `approval_email_sent_at` is still null, sends with the same mailer, then sets `approval_email_sent_at` and `approval_email_status`.

## Scripts

```bash
npm run dev          # http://127.0.0.1:43123
npm test
npm run lint
npm run db:deploy    # create or update tables on Postgres
npm run staff:create # one staff login from STAFF_NAME, STAFF_EMAIL, STAFF_PASSWORD
npm run db:seed      # fictional dogs, for practice only
npx tsx scripts/backfill-approval-emails.ts --dry-run
npx tsx scripts/backfill-approval-emails.ts
```
