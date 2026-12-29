# Bala Edu Center

A school portal with three sign-ins: the admin (head), teachers and students. It is a prototype for demonstrations and is not ready for a live site yet.

## Set up

You need Node.js 20 or newer.

1. Install the packages: `npm install`
2. Create a file named `.env` in this folder with the settings below.
3. Create the database: `npx prisma db push`
4. Add the classes, subjects, first book and admin account: `npm run db:seed`. It prints the admin login once.
5. Start the site: `npm run dev`, then open http://localhost:3000

If you change `prisma/schema.prisma`, copy the database file somewhere safe before running `npx prisma db push` again.

To move a database from before the two boards were added, run `npx tsx prisma/upgrade-boards.ts` after `npx prisma db push`.

## Settings in `.env`

| Name | Needed | What it does |
| --- | --- | --- |
| `DATABASE_URL` | Yes | The database file, such as `file:./local.db` (inside `prisma/`) |
| `AI_API_KEY` | For AI | Key for making questions and marking written answers |
| `AI_BASE_URL` | No | Address of the AI service. Default: `https://api.groq.com/openai/v1` |
| `AI_MODEL` | No | Default: `openai/gpt-oss-120b` |
| `GROK_API_KEY` | No | Used for xAI's Grok, only when `AI_API_KEY` is not set |
| `GROK_MODEL` | No | Default: `grok-4.7` |
| `DAILY_TEST_LIMIT` | No | Tests a student can make in a day. Default: 10 |
| `DEMO_PAYMENTS` | No | `on` allows the demo payment page with `npm start`. It is always on with `npm run dev`. Never set it on a real site |
| `SMTP_USER` | For email | Gmail address that sends the reminders |
| `SMTP_PASS` | For email | A Google app password, not the account's normal password |
| `EMAIL_TEST_TO` | For email tests | In test mode every email goes to this address |
| `EMAIL_MODE` | No | `test` (default) or `live`. Live sends to the address saved for each student |
| `EMAIL_FROM` | No | Sender address. Default: `SMTP_USER` |
| `SMTP_HOST`, `SMTP_PORT` | No | Default: `smtp.gmail.com` and `465` |
| `SEED_ADMIN_PASSWORD` | No | First admin password. A random one is made if it is not set |

Never commit `.env`. Restart the site after changing it.

Without an AI key, tests use the sample questions for three Class 8 lessons, and written answers wait to be marked.

### Limits of the AI service

A test uses about two requests, and more when some questions fail the answer check. When the service's limit is reached, the site waits for a short time, then uses saved questions or asks the student to try later. Every new question is saved in the question bank. Once a lesson has twice as many as a test needs, no request is made at all.

AI questions can still be wrong. Lesson summaries help a lot, so add them for each lesson. Ask a teacher to read the questions before relying on the scores.

## Sample data

- `npm run demo:seed` adds 24 full-time and 4 tuition students, 5 teachers, fees, payments and test results. All are made up. Running it again replaces them with a fresh set.
- `npm run demo:clear` removes them.

Sample accounts have login IDs that start with `DEMO-`. Their password is in `prisma/local.db-demo-login.txt`, which git ignores. Real records are never changed. Run `demo:clear` before real use.

## Fees

The admin sets each class's fees on the dashboard. Teachers cannot see or change them.

- **Full-time**: one yearly fee, the same whatever the joining date. A student can have a discount.
- **Tuition (part-time)**: a monthly fee for the class, or a different one for one student. The joining month is charged for the days left, counting 30 days in a month: fee x (30 - joining day) / 30, to the nearest rupee. Joining on the 1st pays the full month. Joining on the 30th or 31st pays nothing for that month.

Each month's tuition charge is saved once. Changing a fee later affects only months not charged yet. Unpaid months carry over to the next school year. A student who is made inactive gets no more charges. If they return, charges start again from that month.

The office records cash, UPI, bank and cheque payments. Students can also pay online from their fees page. For now this opens a demo page where no money moves. To connect a real service such as Razorpay, add it in `src/lib/payment-gateway.ts`.

Each student with a balance gets one reminder a month, on their home page in the app. Reminders are made when the site starts, every hour while it runs, and when the student opens their home page.

### Email, WhatsApp and SMS

The Reminders list under Fees shows the state of each.

- **Email**: free with a Gmail account. Turn on 2-Step Verification in the Google account, create an app password, and fill in `SMTP_USER`, `SMTP_PASS` and `EMAIL_TEST_TO`. In test mode the admin presses Email reminders and every email goes to the test address. In live mode emails also go out by themselves, once a month for each student. At most 400 are sent in a day, as Gmail stops at about 500. Live mode refuses to send while sample fees are in use.
- **WhatsApp**: the button opens WhatsApp with the message typed in, and the admin presses Send there. The site records only that it was opened. It is off for classes that still have a sample fee.
- **SMS**: not connected. It needs a paid service. The list shows the exact text.

To add a paid SMS or WhatsApp service, start in `src/lib/notifications.ts`.

## Textbooks

Add books under Books and Lessons in the admin area. There are three kinds:

- **Google Drive**: share the file as "Anyone with the link", then paste its link.
- **This server**: put the PDF in the `textbooks` folder and enter its file name. Only students of that class and board can open it.
- **Amazon S3**: not connected yet.

### Moving from Drive to S3

The database keeps a kind (`source`) and a place (`location`) for each book, so no page has to change.

1. Create a private S3 bucket and upload the books. Use names such as `state/class-8/science.pdf`.
2. Add the S3 package (`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`) and put the bucket name, region and keys in `.env`.
3. In `src/lib/textbook-source.ts`, fill in the two S3 branches: one checks the file's name, the other makes a link that expires after a few minutes.
4. In `src/components/ContentManagerClient.tsx`, switch on the Amazon S3 choice.
5. Change each book's kind to S3 and its place to the file's name in the bucket.

## Before going live

- Move from SQLite to a database server such as PostgreSQL, with daily backups.
- Serve the site over HTTPS, behind a proxy that sets the visitor's address itself. The login limit relies on it.
- Full screen, watching for tab switches and blocking copying discourage cheating but cannot prevent it.
- Online fee payment is a demo. Connect a real service and leave `DEMO_PAYMENTS` unset.

## Checks

`npx tsc --noEmit`, `npm run lint` and `npm run build`. Stop the development site before building in the same folder.
