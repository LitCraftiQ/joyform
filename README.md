# JoyForm (Next.js)

Google-Forms-style collector. Duplicate submissions are blocked: only one record is saved.

## Run
```
npm install
cp .env.example .env.local     # set NEXT_PUBLIC_GOOGLE_CLIENT_ID and SESSION_SECRET
npm run dev                    # http://localhost:3000
```
Open the site and tap "Continue with Google" (one click if you're already signed in to Google), build a form and share the links.
Anyone can sign up; each person only sees and manages their own forms.

## Links
- Dashboard (account holders): `/`
- Form (respondents): `/f/<5-char id>`   short, no login, goes straight to the questions
- Work list (team):   `/w/<key>`         search, set status, add notes, export CSV / copy for Sheets

## Google sign-in (one-time setup, free)
1. Go to https://console.cloud.google.com and create a project.
2. APIs & Services > OAuth consent screen: choose External, enter app name "JoyForm" and your email, save.
3. APIs & Services > Credentials > Create credentials > OAuth client ID > Web application.
4. Under "Authorized JavaScript origins" add `http://localhost:3000` and your live site URL (e.g. `https://joyform.com`).
5. Copy the Client ID into `.env.local` as NEXT_PUBLIC_GOOGLE_CLIENT_ID. No client secret is needed.
6. To let anyone sign in (not only test users), set the consent screen's publishing status to "In production".

## Duplicates
`lib/dedupe.js` builds the record id from the normalised "detect duplicates" answers
(case, extra spaces, phone symbols ignored). Same info => same id => no second record.
Check-and-save runs in one synchronous step in `submit/route.js`, so simultaneous identical submissions can't both save.

## Email sync
Fill the SMTP_* values in `.env.local` and each new response is emailed to the form's collector email.

## Data and deploying
Data is stored in `data/db.json`. That works on your computer or a VPS, but NOT on
Vercel/serverless (the disk resets). For those, replace load()/save() in `lib/db.js`
with Postgres/Supabase/Mongo. Keep the dedupe id as the primary key.

## Short links
Deploy on a short domain (e.g. frm.yourname.com) and links look like `frm.yourname.com/f/k7x2m`.

## Security
Anyone with a work-list link can edit statuses and notes, so share it only with your team.
Each Google account only sees its own forms. The server verifies Google's token before logging anyone in; no passwords are stored.
SESSION_SECRET signs login cookies: set it, keep it private, and never change it casually (it signs everyone out).
