# GBHS Thari Mirwah — school website & result office

Premium public website for Government Boys High School, Thari Mirwah, with the Neon-backed examination office behind staff authentication.

```bash
npm install
npm run db:setup   # schema + class rosters in Neon Postgres
npm run dev        # http://localhost:3000
```

## Public site

- Home, About, Academics, Admissions, Campus, Notices, Contact
- **Results** — parent lookup by class + seat number (`/results`)
- Admission / office messages stored in Postgres (`inquiries`)

## Staff portal

- `/portal` — students, marks entry, class results, print cards/sheets, backup, inquiries inbox
- Configure `STAFF_SESSION_SECRET` (at least 32 random characters) in `.env.local` and your deployment environment. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` and never commit it.
- Run `npm run staff:setup` once to create the staff account. It generates a one-time random password, saves it under your operating system's temporary folder, and stores only a salted hash in Neon. Open the file path printed by the command, sign in, change the password before accessing school records, then delete the temporary file.
- Data lives in Neon (`DATABASE_URL` in `.env.local`) with a browser cache

## Project map

- `app/(site)/` — public pages
- `app/portal/` — examination office
- `lib/db.js` — Postgres state, public result lookup, inquiries
- `lib/subjects.js` — classes, papers, grades
- `lib/school.js` — school copy used on the website
