# Bala Edu Center

A school portal with three sign-ins: the admin (head), teachers and students. It is a prototype for demonstrations and is not ready for a live site yet.

## Set up

You need Node.js 22 or newer.

1. Install the packages: `npm install`
2. Create a file named `.env` in this folder with the settings below.
3. Create the database: `npx prisma db push`
4. Add the classes, subjects, first book and admin account: `npm run db:seed`. It prints the admin login once.
5. Start the site: `npm run dev`, then open http://localhost:3000

If you change `prisma/schema.prisma`, copy the database file somewhere safe before running `npx prisma db push` again.

To move an older database, back it up and run `npx prisma db push`. Then run `npx tsx prisma/upgrade-boards.ts` if it is from before the two boards were added, and `npx tsx prisma/upgrade-classes.ts` if it is from before Classes 9 and 10 and the two science subjects were added.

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
| `PASSKEY_ORIGIN` | On a real site | The exact address of the site, such as `https://school.example`. Default: `http://localhost:3000` |
| `PASSKEY_RP_ID` | No | The domain that passkeys belong to. Default: the domain in `PASSKEY_ORIGIN` |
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

## Identity check for fee changes

Knowing the admin password is not enough to change a fee. Each saved change to a class fee, a student's own monthly fee or a discount needs a fresh check on the admin's device, with a passkey. On Windows this is Windows Hello: face, fingerprint or PIN. The device does the check. The site stores only a public key, never a picture or a fingerprint. Recording payments, choosing terms and all other work need no check.

To set it up:

1. On the computer that runs the site, open this folder in PowerShell and run `npm run admin:passkey-code`. It prints a code that works once, for a short time.
2. Sign in as the admin and open **Identity Check** in the menu.
3. Enter the code and a name for the device, press **Set up this device**, and follow Windows.

Until then, fee amounts are read-only. Each check covers one exact change and lasts 2 minutes. The audit log keeps devices added or removed and every check that passed or failed.

If the device is lost, make a new code the same way, add another device, and remove the old one. Whoever can run commands on the server can make a code, so protect that computer.

Passkeys belong to one web address. After moving from localhost to a real domain, set `PASSKEY_ORIGIN`, serve the site over HTTPS, and set up each device again.

## Fees

The admin sets each class's fees on the dashboard. Teachers cannot see or change them.

- **Full-time**: one yearly fee, the same whatever the joining date. A student can have a discount, and can pay in terms.
- **Tuition (part-time)**: a monthly fee for the class, or a different one for one student. The joining month is charged for the days left, counting 30 days in a month: fee x (30 - joining day) / 30, to the nearest rupee. A student can have a discount on each month. Joining on the 1st pays the full month. Joining on the 30th or 31st pays nothing for that month.

Each month's tuition charge is saved once. Changing a fee later affects only months not charged yet. Unpaid months carry over to the next school year. A student who is made inactive gets no more charges. If they return, charges start again from that month.

### Terms for the yearly fee

The admin can split a full-time student's yearly fee into 1 to 10 terms over 10 or 12 months, in the student's form or with **Terms** on the Fees and profile pages.

- The fee after discount is split into whole rupees. What does not divide goes on the first term.
- Terms are due on the 10th of evenly spaced months from April, or from the joining month. ₹24,000 in 4 terms over 10 months is ₹6,000 on 10 April, June, September and November. The admin can change the dates inside the school year.
- Payments fill the oldest term first. A term can be paid in part, and later terms can be paid early.
- "Due now" counts only terms whose date has come. The rest of the year is shown separately.
- A new fee or discount changes only terms not paid yet. Money paid beyond the new fee is shown as credit.
- Terms are for one school year. Set them again each April.

### Discounts

**Add discount** is on the Fees and profile pages. It needs a reason and the identity check.

- **Full-time**: rupees off this year's fee.
- **Tuition**: rupees or a percentage off each month, from a chosen month, with or without a last month. The discount comes off first, then the days of the joining month are counted. Months already charged or paid do not change. A new student's current month is charged when they are added, so the discount starts from the month after.

Changing a student's class, course or joining date also changes what they owe. The admin sees and confirms the effect, and it is not asked for with the identity check unless their own monthly fee changes.

### Paying tuition ahead

A tuition student can pay what is due now and up to 4 months after this one, online or at the office. The server works out each month and the total. If the joining date is in a later month, the 4 months start there.

- The months are charged when the payment succeeds, at that day's fee. A later fee change does not touch them, also after April.
- With no months ahead chosen, part of the amount due can still be paid. Months ahead are always paid in full.
- Months ahead are not counted as dues, and the money counts on the day it was received. The receipt lists the months.
- Reversing a payment takes off the later months it no longer pays.
- If the student is made inactive or moves to full-time, the later months are taken off and the money stays as advance credit. The admin is told first. The credit pays tuition if the student comes back to it, at the fee of that time. Inactive students with credit are listed on the Fees page.

The office records cash, UPI, bank and cheque payments. Students can also pay online from their fees page. For now this opens a demo page where no money moves. To connect a real service such as Razorpay, add it in `src/lib/payment-gateway.ts`.

Each student with something to pay this month gets one reminder a month, on their home page in the app. It names what is due, such as "Term 2 of 4: ₹6,000 due 10 June 2026", and anything overdue. Nothing is sent in a month when nothing is due. Reminders are made when the site starts, every hour while it runs, and when the student opens their home page.

### Email, WhatsApp and SMS

The Reminders list under Fees shows the state of each.

- **Email**: free with a Gmail account. Turn on 2-Step Verification in the Google account, create an app password, and fill in `SMTP_USER`, `SMTP_PASS` and `EMAIL_TEST_TO`. In test mode the admin presses Email reminders and every email goes to the test address. In live mode emails also go out by themselves, once a month for each student. At most 400 are sent in a day, as Gmail stops at about 500. Live mode refuses to send while sample fees are in use.
- **WhatsApp**: the button opens WhatsApp with the message typed in, and the admin presses Send there. The site records only that it was opened. It is off for classes that still have a sample fee.
- **SMS**: not connected. It needs a paid service. The list shows the exact text.

To add a paid SMS or WhatsApp service, start in `src/lib/notifications.ts`.

## Signing in

Everyone signs in with an ID and a password. A student's class comes from their record, so the sign-in page does not ask for it. Five wrong passwords in a row lock the account for 15 minutes.

## Classes and boards

The school runs Classes 1 to 10, each with Telugu, English, Hindi, Maths, Science and Social on both boards. In Classes 8 to 10, Physical Science and Biology take the place of Science. A class with no fee shows "Fee not set": its students can be added, but nothing is due and no reminder is made until the admin sets the fee. A tuition student is then charged for every month since joining.

A student has a class but no board. Every student can open the CBSE and State Board books, lessons and tests of their class. Each test result keeps its board, and averages count both. The old `board` column of the student table is not used.

## Textbooks

Subject teachers add books and lessons under Books and Lessons in their own portal, for the classes and subjects they are assigned, on both boards. The admin has no such page. A class needs a subject teacher before its books can change. There are three kinds of book:

- **Google Drive**: share the file as "Anyone with the link", then paste its link.
- **This server**: put the PDF in the `textbooks` folder and enter its file name. Only students of that class can open it.
- **Amazon S3**: not connected yet.

### Moving from Drive to S3

The database keeps a kind (`source`) and a place (`location`) for each book, so no page has to change.

1. Create a private S3 bucket and upload the books. Use names such as `state/class-8/science.pdf`.
2. Add the S3 package (`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`) and put the bucket name, region and keys in `.env`.
3. In `src/lib/textbook-source.ts`, fill in the two S3 branches: one checks the file's name, the other makes a link that expires after a few minutes.
4. In `src/components/ContentManagerClient.tsx`, switch on the Amazon S3 choice.
5. Change each book's kind to S3 and its place to the file's name in the bucket.

## Student profiles

In the admin portal, a student's name opens their profile: details, fees, sign-ins, tests with answers and feedback, and a timeline of what they did. Only the admin can open it.

The timeline records signing in and out, password changes, books opened, tests, results viewed and payments. It never holds answers or passwords. Books and results are recorded from the first start of this version. The page shows the date. If a student left without pressing Sign out, it says "No sign-out recorded".

## Speaking written answers

Written tests have a microphone button beside each answer. It uses the browser's own speech recognition, in Telugu, Hindi or English. The site does not record, store or upload sound, but the browser may send it to its own provider. Chrome uses Google. Where the browser has no speech recognition, students type.

Students allow the microphone on the rules page, before Start. It cannot be allowed during a test, because leaving the page ends the test. On a real domain the microphone needs HTTPS.

## Before going live

- Move from SQLite to a database server such as PostgreSQL, with daily backups.
- Serve the site over HTTPS, set `PASSKEY_ORIGIN`, and set up the admin's devices again.
- Run the site behind a proxy that sets the visitor's address itself. The login limit relies on it.
- Full screen, watching for tab switches and blocking copying discourage cheating but cannot prevent it.
- Online fee payment is a demo. Connect a real service and leave `DEMO_PAYMENTS` unset.

## Checks

`npx tsc --noEmit`, `npm run lint` and `npm run build`. Stop the development site before building in the same folder.

## How the site looks

- Colours, type sizes, corners and print settings: `src/app/globals.css`.
- Fonts: `src/app/fonts`. They are stored in the project, so the site does not need the internet for them.
- Shared pieces: `src/components/ui` (buttons, boxes, labels, dialogs) and `src/components/site` (school name, header, menu, footer).
- Words on the home page: the `SiteContent` table. `npx prisma studio` opens it. The first version is in `prisma/seed.ts`.
