# GBHS Result System (Next.js + Neon Postgres)

```bash
npm install
npm run db:setup   # apply db/schema.sql & seed initial class rosters into Neon Postgres
npm run dev        # open http://localhost:3000
```

- All students, marks, and exam settings are stored in **Neon Lakebase Postgres** (`DATABASE_URL` in `.env.local`), with a local browser cache and JSON backup/restore under **Settings / Backup**.
- Database schema is in `db/schema.sql`, initial class rosters (`VI-A` ... `X-B`) are in `lib/seed.js`, and subject/grading rules are in `lib/subjects.js`.
