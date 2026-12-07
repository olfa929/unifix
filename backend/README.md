# UniFix API

The API is an independent Node.js 24 service backed by PostgreSQL. All browser traffic uses the versioned `/api/v1` interface.

## Start locally

Create a PostgreSQL database and a database user with migration privileges for that database. Copy `.env.example` to `.env` in this directory, then set `DATABASE_URL`, `FRONTEND_ORIGIN` and the bootstrap `ADMIN_EMAIL`.

```sh
npm ci
npm run migrate
npm run admin
npm start
```

The admin command prints a private one-time activation link for the frontend. Run it while setting up the first administrator. The service defaults to `127.0.0.1:4000`. The frontend is a separate process. PostgreSQL 17 was used for integration testing.

## Interfaces

| Method and path | Who can call it | Purpose |
|---|---|---|
| POST /api/v1/auth/activate | Invitation holder | Choose a name and password and start a session. |
| POST /api/v1/auth/login | Account holder | Sign in by email and password. |
| POST /api/v1/auth/logout | Browser client | Revoke the session and clear the cookie. |
| GET /api/v1/workspace | Signed-in member | Return the role, visible people, report list and available member management data. |
| POST /api/v1/members | Administrator | Invite a new member, reissue a pending invitation or update an active member's role. |
| POST /api/v1/reports | Student or professor | Create a report for a catalogued salle with title, category, description and up to three `photos`. |
| GET /api/v1/reports/{id} | Member with access to this report | Read the full report, photo and repair history. |
| POST /api/v1/reports/{id}/actions | Administrator or assigned technician | `assign`, `reassign`, `unassign`, `priority`, `reject` (administrator); `start`, `resolve` with optional after `photos` (technician). |
| POST /api/v1/reports/{id}/comments | Member with access to this report | Append a dated comment. |
| POST /api/v1/auth/forgot | Anyone | Email a one-hour password reset link (needs email configured). |
| POST /api/v1/auth/reset | Reset link holder | Set a new password, revoke other sessions and sign in. |
| POST /api/v1/auth/password | Signed-in member | Change password with the current one; other devices are signed out. |
| POST /api/v1/account | Signed-in member | Update name, interface/email language (`fr`, `en`, `ar`) and email notifications. |
| POST /api/v1/members `{email, action}` | Administrator | `deactivate`, `reactivate` or `reset-link` for an activated member. Technicians accept `specialties` on save. |
| POST /api/v1/rooms | Administrator | Add or update salles (`numbers` accepts `101-120, 205`), with building, floor, label and availability. |
| GET /api/v1/rooms/{number}/open | Student, professor, administrator | Open reports in a salle, shown before submitting to avoid duplicates. |
| POST /api/v1/reports/{id}/follow | Student or professor | Follow (`{follow:true}`) an open report instead of filing a duplicate; followers see it and get updates. |
| GET /api/v1/analytics?days=30\|90\|365\|0 | Administrator | Volumes, resolution and assignment times, on-target rate, categories, top salles, monthly trend, technician workload. |
| GET /health/live and GET /health/ready | Health probe | Check service liveness and database readiness. |

Send writes as `application/json` with the configured frontend `Origin`. Browser code must use `credentials: 'include'`. Errors return JSON with an `error` message and a request ID. Invitations expire after 24 hours. Sessions expire after seven days and logout invalidates them. The database holds salted scrypt password hashes and token digests.

## Release and tests

The Dockerfile builds this directory on its own. Set `DATABASE_URL` or PostgreSQL's `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and `PGPASSWORD` environment variables. Use TLS settings appropriate to the database provider. In production set `NODE_ENV=production`, configure the exact HTTPS `FRONTEND_ORIGIN`, and terminate HTTPS for the API. `HOST` and `PORT` configure the service listener.

Run migrations before updating the API. Applied migration checksums are verified on subsequent runs. Roll out compatible API changes before clients which require them. Use `/health/ready` to determine whether the service can use its database.

Set `TEST_DATABASE_URL` to a test database in which the test account can create schemas. Run `npm test`. The HTTP suite creates and removes its own schema. Supply this test URL to execute database-backed tests.

## Render

Import the backend repository as a **Web Service** and choose the **Docker** runtime. Use the repository root for a standalone backend repository or `backend` as Root Directory for the combined repository. The Dockerfile Path is `./Dockerfile` and Docker Build Context is `.`. Render starts the API with the image’s existing command.

Set `DATABASE_URL` to the PostgreSQL connection string and `FRONTEND_ORIGIN` to the exact origin of the frontend, which is `https://unifix-istmt-web.onrender.com` for ISTMT. The container already sets `NODE_ENV=production` and listens on `0.0.0.0`. Use the host-provided `PORT` and configure the health-check path as `/health/ready`.

Set `npm run migrate` as the pre-deploy command on plans with that option. Otherwise, run it from a trusted environment with access to the target database before the first deploy and on releases with new migrations. After migration, run `npm run admin` once with `ADMIN_EMAIL`, the same database and frontend origin to obtain the first activation link.

## Supabase connection

For ISTMT, set `DATABASE_SCHEMA=unifix`. Use a **Session pooler** connection from the Supabase project's **Connect** panel, or a direct PostgreSQL connection on a host with working IPv6. Enable verified TLS, using the project CA when required. The API initializes the search path on every database connection. Use session mode on port 5432 for this configuration.

Run schema migrations as the schema owner using the same `DATABASE_SCHEMA`. After the first migration, run `scripts/supabase-access.sql` as the owner. It grants the database permissions used by the API to a group named `unifix_app`. Issue a dedicated PostgreSQL login with the `INHERIT` attribute, grant that login membership in `unifix_app`, and set Render's secret `DATABASE_URL` to its connection string. Keep the owner's credentials in your migration environment. Use `npm run admin` with the API login, `ADMIN_EMAIL`, and the final `FRONTEND_ORIGIN` to bootstrap the administrator.

The image includes the official Supabase Root 2021 CA for the pooler's verified TLS connection. For a local connection to this hosted database, set `NODE_EXTRA_CA_CERTS` to the absolute path to `certs/supabase-root-2021.crt` before starting Node. The certificate expires April 26, 2031. [Supabase SSL documentation](https://supabase.com/docs/guides/platform/ssl-enforcement)

## Maintenance operations (migration 003)

- **Room catalogue.** Reports must name a salle from the `rooms` table. The migration copies every salle already used by existing reports into the catalogue. Add the remaining salles from the administration's **Rooms** page before announcing the update.
- **Duplicates.** Members see the open reports for the salle they type and can follow one instead of filing a new report.
- **Photos.** Up to three photos when reporting and up to three after the repair.
- **Response-time targets.** A new report should be reviewed within 48 hours. Repairs should be resolved within 2 days (high), 7 days (medium) or 14 days (low) of assignment. Overdue reports are flagged, and the administrator and technician get one email. The targets are in `sla` in `src/domain.mjs`.
- **Reassignment and specialties.** Administrators can reassign, unassign or reprioritise open repairs. Technician specialties drive the suggested technician.
- **Deactivation.** Deactivated members cannot sign in, and their history is kept. Technicians must have no open repairs first.

### Email

Email is optional. Without `MAIL_PROVIDER`, everything works as before: invitation and reset links appear in the administration page to copy, and notifications are off.

| Variable | Value |
|---|---|
| `MAIL_PROVIDER` | `brevo` (free tier, sends from a verified sender address without owning a domain), `resend` (needs a verified domain) or `log` (prints emails, for development) |
| `MAIL_API_KEY` | The provider API key |
| `MAIL_FROM` | The verified sender address |
| `MAIL_FROM_NAME` | Optional, defaults to `UniFix ISTMT` |

Delivery uses the providers' HTTPS APIs, so SMTP ports are never needed. Workflow notifications are written to the `email_outbox` table in the same transaction as the change, and a background worker sends them with retries. Members choose their email language and can turn notifications off under **My account**.

### Upgrading an existing deployment

1. Deploy the new API image. `npm run migrate` applies `003_operations.sql`. It runs in one transaction and is safe on a database that already holds reports.
2. On Supabase, run `scripts/supabase-access.sql` again as the schema owner so `unifix_app` can use the new tables.
3. Optionally set the `MAIL_*` variables on Render and redeploy.
4. Deploy the frontend, then add the salles under **Rooms**.

## Quality management and audit readiness (migration 004)

UniFix produces evidence for ISO 21001:2018 (your existing certification) and prepares for ISO 41001:2018 (facility management). The **Qualité → Correspondance ISO** page maps each requirement to the evidence. Have your quality manager confirm the clause numbers against your copy of the standards.

- **Tamper-proof records.** Database triggers refuse UPDATE and DELETE on `report_events`, `maintenance_records`, `corrective_action_events`, `kpi_snapshots` and `audit_log`, and refuse DELETE on `reports` and `corrective_actions`.
- **Audit log.** Administrative actions are logged to `audit_log`: member changes, salles, equipment, plans, maintenance records, KPI targets, corrective actions, exports, management reviews and password events. Each entry stores the SHA-256 of the previous entry, so `GET /api/v1/audit` detects any later change, even one made by a database superuser who bypasses the triggers.
- **KPIs.** 19 indicators in six groups, each with a target (editable, defaults in `kpiDefinitions` in `src/quality.mjs`), a comparison with the previous period and ISO clause references. A background job writes an immutable snapshot for every completed month. Snapshots back-filled for older months leave the two "current state" indicators empty.
- **Corrective actions.** A register with root cause, action plan, owner, due date and effectiveness verification. Not effective reopens the action. The system suggests actions for recurring problems (3 or more reports in the same salle and category within 90 days), safety hazards and failed calibrations.
- **Equipment and maintenance.** Equipment register; preventive, inspection and calibration plans with intervals; permanent records with certificate references. A failed calibration or inspection puts the equipment out of service. Reminders are emailed 3 days before the due date.
- **Safety hazards.** Reporters can flag a hazard. Hazards have a 4-hour review target and a 24-hour repair target, and the administrator is emailed immediately.
- **Registers and management review.** `GET /api/v1/export/{reports|history|corrective-actions|maintenance|equipment|kpis|audit-log}?from&to` returns CSV files (semicolon-separated with a BOM for Excel, with formula injection neutralised). `GET /api/v1/management-review?from&to` feeds the printable ISO 21001 §9.3 report. Every export and every review is logged.
- **Not covered.** Learner and staff satisfaction (ISO 21001 §9.1.2) is not measured.

After deploying, run `npm run migrate`, then re-run `scripts/supabase-access.sql` on Supabase.
