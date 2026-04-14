# CLAUDE.md

Guidance for AI assistants working in this repository. Read this before
making changes.

## Project overview

**Aryeh's Mortgage CRM** — an internal CRM for a mortgage lending business.
It tracks leads, deals (loan applications), per-deal "needs" checklists, and
tasks. It also ingests leads from Outlook/Gmail inboxes, sends scheduled
daily summary emails, and uses Telegram bots to chase missing lead data.

The codebase mixes a Node/Express web server + vanilla-JS frontend with a
fleet of Python automation scripts. The production deployment runs on
Railway as three separate processes (see `Procfile`).

## Tech stack

- **Web / API**: Node.js `18.x`, Express 4, CommonJS
- **Database**: PostgreSQL via `pg` in production; SQLite only in the legacy
  `server.js`
- **Frontend**: vanilla HTML/CSS/JS in `public/` + one React JSX file
  (`task-mobile-app.jsx`) for the mobile task PWA. No bundler, no build step.
- **Email**: Nodemailer (Outlook SMTP) for sending, Maton API gateway for
  polling inboxes
- **Scheduling**: `node-cron` (JS workers)
- **Python automation**: Python 3 + `requests` + `PyPDF2` for email
  parsing, attachment extraction, and Telegram bots
- **Deployment**: Railway (three processes via `Procfile`). A `vercel.json`
  exists but Railway is the live target.

## Repo layout

```
aryeh-crm/
├── server-postgresql.js         # MAIN server (npm start runs this)
├── server.js                    # Legacy SQLite server — do not edit unless asked
├── email-parser-cron.js         # Older email worker (not deployed)
├── email-parser-pdf-enhanced.js # Deployed email worker (Procfile "worker")
├── daily-summary-service.js     # Deployed mailer (Procfile "mailer"; 8 AM + 5 PM EST)
├── init_and_seed.js             # Creates tables and inserts sample data
├── seed_data.js                 # Sample data generator
├── Procfile                     # Railway process model (web / worker / mailer)
├── vercel.json                  # Unused deploy config
├── package.json                 # Node deps + scripts
├── .env.example                 # Env var inventory (contains leaked-looking secrets — see Gotchas)
├── crm_data.db                  # Checked-in SQLite file used by server.js
│
├── public/                      # Frontend served by express.static
│   ├── index.html               # Main dashboard (auto-loads on GET /)
│   ├── script.js                # Dashboard logic
│   ├── app.js                   # Additional app logic
│   ├── style.css
│   └── tasks.html               # Mobile task PWA (GET /tasks)
├── login.html                   # Login page (at repo root, not under public/)
├── manifest.json                # PWA manifest (served at GET /manifest.json)
├── task-mobile-app.jsx          # React component for the PWA (standalone, not bundled)
├── task-mobile-app.css
│
├── Python: email parsing
│   ├── email_to_crm_parser.py
│   ├── email_to_crm_parser_outlook.py
│   ├── email_to_crm_parser_gmail.py
│   ├── email_parser_integration.py
│   └── crm_enhancements.py
│
├── Python: missing-data workflow
│   ├── missing_data_detector.py
│   ├── missing_data_bot.py
│   ├── missing_data_request_bot.py
│   └── missing_data_workflow_service.py   # entrypoint: pass <TOKEN> <CHAT_ID>
│
├── Python: Telegram + misc
│   ├── telegram_crm_bot.py
│   ├── system_updates_bot.py
│   └── needs_list_tracker_optimized.py
│
├── Python: tests / verification
│   ├── test_missing_data_workflow.py     # ad-hoc test suite
│   └── verify_installation.py
│
└── Docs (reference; don't treat as spec)
    ├── README.md
    ├── IMPLEMENTATION_SUMMARY.md
    ├── MISSING_DATA_WORKFLOW.md
    ├── README_MISSING_DATA_WORKFLOW.md
    ├── DEPLOYMENT_COMPLETE.md
    ├── DEPLOY_NOW.md
    ├── HOW_TO_USE.md
    └── deploy-setup.md
```

## Commands

Only the commands below are real. There is **no** test runner, linter,
formatter, or typechecker configured — don't try `npm test`, `npm run
lint`, `npm run build`, etc.

```bash
# Install Node deps
npm install

# Run the production web server (port 3000, auto-init DB)
npm start                        # = node server-postgresql.js

# Run the legacy SQLite server (only if explicitly asked)
node server.js

# Run the email worker locally (npm script runs the older cron variant)
npm run email-parser             # node email-parser-cron.js
# To match the deployed worker instead:
node email-parser-pdf-enhanced.js

# Run the daily summary service locally
npm run daily-summary            # node daily-summary-service.js

# Initialize / seed the database
node init_and_seed.js

# Python: run the missing-data Telegram workflow
python missing_data_workflow_service.py <BOT_TOKEN> <CHAT_ID>

# Python: ad-hoc test suite for the missing-data workflow
python test_missing_data_workflow.py

# Python: verify install/environment
python verify_installation.py
```

## Entry points & request flow

- **HTTP server** — `server-postgresql.js`:
  - Boots on `process.env.PORT || 3000`.
  - `initializeDatabase()` runs on start and `CREATE TABLE IF NOT EXISTS`-es
    every table. There are no migration files — this function is the schema
    source of truth.
  - Seeds the default admin user `aryeh` / `password123` and the list of
    referral sources (`Direct Referral`, `Realtor`, `Website`, `Zillow`,
    `Facebook`, `Google Ads`, `Other`) on first boot.
  - `express.static('public')` serves the frontend; `GET /` returns
    `public/index.html`.

- **Email worker** — `email-parser-pdf-enhanced.js` (deployed) or
  `email-parser-cron.js` (older): polls the Maton API every 15 minutes,
  parses subject/body/PDF attachments, and inserts leads.

- **Daily summary** — `daily-summary-service.js`: `node-cron` jobs at
  `0 8 * * *` and `0 17 * * *` (America/New_York) query the DB and send an
  HTML summary email via Nodemailer.

- **Python missing-data workflow** —
  `missing_data_workflow_service.py` composes `missing_data_detector`
  (finds leads with empty phone / referral fields) and `missing_data_bot`
  (Telegram chat prompting for the missing fields).

## API surface (server-postgresql.js)

These are the only routes actually defined — don't assume `GET /:id` or
`PUT` endpoints exist.

| Method | Path                         | Purpose                                  |
| ------ | ---------------------------- | ---------------------------------------- |
| POST   | `/api/login`                 | Plaintext username/password auth         |
| GET    | `/api/leads`                 | List all leads (newest first)            |
| POST   | `/api/leads`                 | Create a lead                            |
| GET    | `/api/deals`                 | List deals joined with lead name         |
| POST   | `/api/deals`                 | Create a deal                            |
| GET    | `/api/deals/:id/needs`       | List needs for a deal                    |
| POST   | `/api/deals/:id/needs`       | Add a need                               |
| GET    | `/api/tasks`                 | List tasks (incomplete first, due asc)   |
| POST   | `/api/tasks`                 | Create a task                            |
| PATCH  | `/api/tasks/:id`             | Update a task (completion/fields)        |
| GET    | `/api/stats`                 | Dashboard counts                         |
| GET    | `/health`                    | Liveness check                           |
| GET    | `/`                          | `public/index.html`                      |
| GET    | `/tasks`                     | `public/tasks.html` (mobile PWA)         |
| GET    | `/manifest.json`             | PWA manifest                             |

Note: `/api/stats` filters active deals by `status IN ('pre-approval',
'in-progress', 'closing')`, but the schema default and other code use
`'pre-approval' / 'processing' / 'underwriting' / 'clear-to-close' /
'closed'`. The stats query will miss most real rows — known bug, leave alone
unless asked to fix.

## Database schema

Tables created by `initializeDatabase()` in `server-postgresql.js`:

- `users` — `id, username (unique), password, name, email, role, created_at`
- `leads` — `id, name, phone, email, loan_amount, property_address,
  property_city, property_state, source, status ('new' default), notes,
  created_at, updated_at`
- `deals` — `id, lead_id (FK leads), deal_name, loan_amount, status
  ('pre-approval' default), borrower_name, co_borrower_name,
  property_address, loan_type, interest_rate, pre_approval_date,
  days_in_stage, notes, created_at, updated_at`
- `deal_needs` — `id, deal_id (FK deals), item, completed, due_date,
  created_at`
- `deal_status_history` — `id, deal_id, previous_status, new_status,
  changed_at`
- `tasks` — `id, title, description, assigned_to, deal_id (FK deals),
  completed, due_date, priority ('medium' default), created_at`
- `referral_sources` — `id, name (unique), description, total_leads,
  closed_deals, revenue, created_at`

If you change schema, update `initializeDatabase()` and re-run the server
(fresh `CREATE TABLE IF NOT EXISTS` will skip existing tables — you may need
to drop or `ALTER` manually).

## Environment variables

All from `.env.example`:

| Var                        | Used for                                          |
| -------------------------- | ------------------------------------------------- |
| `DATABASE_URL`             | PostgreSQL connection (Railway auto-sets it)      |
| `NODE_ENV`                 | `production` / `development`                      |
| `PORT`                     | Web server port (default 3000)                    |
| `EMAIL_USER`               | Outlook SMTP sender for daily summaries           |
| `EMAIL_PASSWORD`           | Outlook app password (not the real password)      |
| `MATON_API_KEY`            | Maton API token for inbox polling                 |
| `MATON_API_GATEWAY`        | Maton API base URL                                |
| `CRM_BOT_TOKEN`            | Telegram CRM bot                                  |
| `MISSING_DATA_BOT_TOKEN`   | Telegram bot used by missing-data workflow        |
| `SYSTEM_UPDATES_BOT_TOKEN` | Telegram bot for system notifications             |

## Deployment (Railway)

`Procfile`:

```
web:    node server-postgresql.js
worker: node email-parser-pdf-enhanced.js
mailer: node daily-summary-service.js
```

Railway auto-deploys on push to the default branch. PostgreSQL is a Railway
add-on; `DATABASE_URL` is injected.

## Conventions

- **File naming**: Node JS files use `kebab-case.js`
  (`server-postgresql.js`, `daily-summary-service.js`). Python uses
  `snake_case.py`. Frontend-root JSX uses kebab-case
  (`task-mobile-app.jsx`).
- **Node**: CommonJS (`require` / `module.exports`), `async/await`. Queries
  use `pg` with numbered placeholders (`$1, $2`). Errors return
  `res.status(5xx).json({ error: err.message })`.
- **Python**: stdlib + `requests` / `PyPDF2`. Dict-based records. Print
  statements for logging (no `logging` module configured).
- **Frontend**: no bundler. Scripts load via `<script>` tags; do not
  introduce `import` / `export` ES-module syntax without also setting up a
  build step.
- **Commit messages**: imperative sentences, **not** Conventional Commits.
  Recent examples:
  - `Switch email parser to enhanced PDF version in Procfile`
  - `Add enhanced email parser with PDF attachment extraction`
  - `Add mobile task manager app - PWA for phone`

## Gotchas

- **Two servers exist.** `server-postgresql.js` is the one `npm start` runs
  and the one Railway deploys. Only touch `server.js` if explicitly asked
  — it's the legacy SQLite version and is not wired to prod.
- **`npm run email-parser` ≠ deployed worker.** The npm script runs
  `email-parser-cron.js`, but `Procfile` deploys
  `email-parser-pdf-enhanced.js`. If the user asks you to fix "the email
  worker", clarify which one — the pdf-enhanced one is what runs in prod.
- **Hardcoded auth.** `POST /api/login` compares plaintext passwords. The
  default admin is `aryeh` / `password123`. Do **not** "helpfully" add
  bcrypt, JWT, sessions, etc. without asking.
- **`.env.example` contains real-looking secrets.** Treat the Maton API
  key and the three Telegram bot tokens in that file as already leaked.
  Do not copy them into new files, do not paste them into commit bodies
  or PR descriptions, and do not regenerate `.env.example` with them. If
  asked to rotate, note that the old values still need manual revocation.
- **`crm_data.db` is a checked-in SQLite file.** It's only used by the
  legacy `server.js`; production data lives in PostgreSQL. Don't assume
  it reflects prod state.
- **No tests / lint / typecheck.** `test_missing_data_workflow.py` is the
  closest thing to a test suite (ad-hoc, Python only). Do not try to run
  `npm test`, `eslint`, `prettier`, `pytest`, etc. — they're not set up.
- **`/api/stats` has a status-value mismatch** (see API surface above).
  Don't rely on it as a sanity check.
- **Node version is pinned to `18.x`** in `package.json` `engines`.
  Don't use Node 20+ syntax.

## When making changes

- **API or schema edits** (`server-postgresql.js`): restart with
  `npm start`, then hit `GET /health` and the route you touched.
  Remember `initializeDatabase()` won't add new columns to existing
  tables — you may need to drop the table or add an `ALTER TABLE` call.
- **Email worker edits**: run `node email-parser-pdf-enhanced.js` once
  locally and watch the console / `email-parser.log`.
- **Daily summary edits**: invoke the exported function directly or run
  `npm run daily-summary` with cron-schedule temporarily shortened for
  testing. Revert the schedule before committing.
- **Python missing-data edits**: run `python test_missing_data_workflow.py`
  — it's self-contained.
- **Frontend edits**: just reload `http://localhost:3000/`. No build,
  no HMR.

## Git

- Primary working branch for this documentation task:
  `claude/add-claude-documentation-CXRIK`.
- Repo is `aryehbrecher/aryeh-crm` on GitHub. GitHub operations go
  through the `mcp__github__*` tools; do not shell out to `gh`.
- Only open PRs when the user explicitly asks.
