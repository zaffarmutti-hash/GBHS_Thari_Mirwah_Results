# GBHS Thari Mirwah — school website & result office

Premium public website for Government Boys High School, Thari Mirwah, with the existing Neon-backed examination office behind a staff PIN.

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
- Configure `STAFF_PIN` (at least 12 characters) and `STAFF_SESSION_SECRET` (at least 32 random characters) in `.env.local` and your deployment environment. Never commit either value.
- Data lives in Neon (`DATABASE_URL` in `.env.local`) with a browser cache

## Project map

- `app/(site)/` — public pages
- `app/portal/` — examination office
- `lib/db.js` — Postgres state, public result lookup, inquiries
- `lib/subjects.js` — classes, papers, grades
- `lib/school.js` — school copy used on the website
