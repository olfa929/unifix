# UniFix · ISTMT maintenance platform

UniFix lets students and teachers at the Institut Supérieur des Technologies Médicales de Tunis report problems in classrooms, labs and equipment. The administration assigns repairs, and technicians fix and document them. It also produces the quality evidence (KPIs, corrective actions, audit trail, management review) that supports the institute's ISO 21001 management system and prepares for ISO 41001.

| Folder | Contents |
|---|---|
| `frontend/` | Static web app (no framework): French/English/Arabic, installable on phones, offline drafts. See `frontend/README.md`. |
| `backend/` | Node.js 24 API with PostgreSQL. See `backend/README.md` for endpoints, migrations, email and the quality features. |
| `api/` | Vercel serverless entry points: `index.mjs` serves the API on the site's own domain, and `cron.mjs` runs the daily jobs. |

## Deploy on Vercel + Supabase

1. Import this repository into Vercel. `vercel.json` builds the frontend and deploys the API as a function in Frankfurt (`fra1`).
2. Set these environment variables (Production):

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase **Session pooler** connection string, without `sslmode` |
| `DATABASE_SCHEMA` | `unifix_v2` (or any private schema name) |
| `DATABASE_SSL_CA` | `certs/supabase-root-2021.crt` |
| `FRONTEND_ORIGIN` | the exact production URL, e.g. `https://unifix-istmt.vercel.app` |
| `TRUSTED_IP_HEADER` | `x-real-ip` |
| `DB_POOL_MAX` | `3` |
| `CRON_SECRET` | a long random string (Vercel sends it to `/api/cron`) |
| `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM` | optional, see `backend/README.md` |

3. Create the schema and run the migrations from a trusted machine with the same variables: `npm run migrate`. Then create the first administrator: `ADMIN_EMAIL=you@example.com npm run admin`, and open the printed link.

Tests: `TEST_DATABASE_URL=postgresql://… npm test` (PostgreSQL 17).
