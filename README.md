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
| `SEED_ADMIN_PASSWORD` | No | First admin password. A random one is made if it is not set |

Never commit `.env`. Restart the site after changing it.

Without an AI key, tests use the sample questions for three Class 8 lessons, and written answers wait to be marked.

### Limits of the AI service

A test uses about two requests, and more when some questions fail the answer check. When the service's limit is reached, the site waits for a short time, then uses saved questions or asks the student to try later. Every new question is saved in the question bank. Once a lesson has twice as many as a test needs, no request is made at all.

AI questions can still be wrong. Lesson summaries help a lot, so add them for each lesson. Ask a teacher to read the questions before relying on the scores.

## Sample data

- `npm run demo:seed` adds 24 made-up students, 5 teachers, fees, payments and test results. Running it again replaces them with a fresh set.
- `npm run demo:clear` removes them.

Sample accounts have login IDs that start with `DEMO-`. Their password is in `prisma/local.db-demo-login.txt`, which git ignores. Real records are never changed. Run `demo:clear` before real use.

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
- Watching for tab switches and blocking copying discourage cheating but cannot prevent it.
- Online fee payment is not connected.

## Checks

`npx tsc --noEmit`, `npm run lint` and `npm run build`. Stop the development site before building in the same folder.
