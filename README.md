# Tally — a calmer form builder

A working MVP of a simplified Tally: sign in, write a one-page Form, share its public link, read the Submissions. Built for the Systeme.io Product Engineer assignment.

**Live service:** [http://35.237.5.1:3000](http://35.237.5.1:3000) — sign in with the credentials sent with the submission.
**Seeded example:** open **Contact us** after signing in. It already has a public link, four Questions, three Submissions and a Thank-you page.

## What it is

Tally is a small, opinionated form studio. A reviewer signs in with the one handed-over Account, finds a finished **Contact us** Form already waiting, and can open, edit, or delete it — or create another. Each saved Form is a single scrolling page at its own public link; a Respondent needs no Account. Replies arrive as Submissions, newest first.

The interface is designed as an editorial workspace rather than an admin panel: warm paper, a deep-ink rail, one vermilion signal, Instrument Serif for display text and Geist for the working UI. The public Form is the same family with the chrome removed.

### What is in the MVP

| Area | Included |
|---|---|
| Account | One seeded Account. Email + password sign-in, wrong-password refusal, sign-out. No signup. |
| Forms | List with live status, public path, response count and last reply. Create, rename, delete with confirmation. |
| Questions | Short text, Long text, Single choice, Email. Add, edit prompt, mark required, move earlier/later, remove. |
| Single choice | Two or more Options, add/rename/remove Options, no "other" option. |
| Public link | `/f/<formId>`, live as soon as a Form is saved. No Account needed. |
| Submissions | Server-side validation (required, email, one valid Option, two-Option minimum), answers kept on refusal, newest-first reading, delete one Submission. |
| Thank-you page | User-written text, Question mentions, line breaks, or the fixed sentence when no custom page exists. |
| States | Empty forms, empty Questions, no Submissions, no Questions at the public link, 404, validation errors, saved confirmation. |

### What was deliberately left out

Payments, subscriptions and pricing; signup, teams and roles; a phone app; more Question kinds; file uploads; logic and branching; integrations; unknown/other Options; redirects; CSV export; charts; a template gallery. These are either explicitly outside the assignment or added surface that would not help a reviewer try the core loop. See [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/0001-tally-patterns-naya-look.md`](docs/adr/0001-tally-patterns-naya-look.md).

## How it works

- **Next.js 16** (App Router, server components) + **React 19** + TypeScript. No client-side state library; every change is a real POST that lands on a server-rendered page.
- **SQLite** via Node's built-in `node:sqlite`, in `data/service.sqlite`. The first request seeds the Account, the Contact us Form, its four Questions, three Options, the Thank-you page and three Submissions. `data/` is gitignored and disposable.
- **Auth** is a signed, HttpOnly, SameSite=Lax session cookie (HMAC-SHA256, 14 days). The password is hashed with scrypt. `SESSION_SECRET` is required in production — the development fallback is never used when `NODE_ENV=production`.
- **No URL leaks.** A refused Submission gets an opaque one-time draft token; the typed answers wait in SQLite for one page load. The address never contains a name, message or email.
- **Forms are small POST endpoints.** Every admin mutation checks the Account. All public validation lives in `lib/service.ts`, so a tampered POST is refused the same way as the page.
- **Saved feedback.** Successful edits redirect with `?saved=1` and an anchor, so the page confirms the save and returns to the Question or section you were editing.
- **Tests** are one Playwright suite at the Service boundary: 23 passing tests. The web server uses `TALLY_DATA_DIR=data/e2e` and resets that store before every run, so tests cannot touch the demo data.

### Project map

```
app/                    pages and POST route handlers
  page.tsx              sign-in
  forms/                Form list, new, editor, delete, mutation routes
  f/[formId]/           public Form, submit route, Thank-you page
components/             icon set, wordmark, shell, thank-you renderer, copy-link
lib/service.ts          all Form/Question/Option/Submission rules
lib/db.ts               SQLite schema, seed, TALLY_DATA_DIR support
lib/session.ts          signed cookie + safe redirect helpers
e2e/service.spec.ts     Service-boundary Playwright suite
scripts/reset-data.mjs  safe reset of data/ (or TALLY_DATA_DIR)
session-logs/           raw Sandcastle run logs, issues #3–#7
Dockerfile              production image used for the live service
```

## Run it locally

Requires **Node 24+** (for `node:sqlite`).

```bash
npm install
npm run dev
# http://127.0.0.1:3000
```

Local demo credentials seeded into a fresh store:

```
Email:    reviewer@tally.test
Password: pearl-review
```

Useful commands:

```bash
npm run typecheck   # tsc --noEmit
npm run build       # production build
npm test            # Playwright; uses data/e2e and resets it first (stop any dev server on :3000)
npm run reset       # wipe data/ so the next request reseeds the demo
```

> `npm test` starts its own server on port 3000 with `reuseExistingServer: false`. Stop `npm run dev` first.

### Production

```bash
npm run build
SESSION_SECRET="$(openssl rand -hex 32)" npm start
```

Required/available environment variables:

| Variable | Why |
|---|---|
| `SESSION_SECRET` | Required when `NODE_ENV=production`; at least 32 chars. Signs the session cookie. Generate a fresh one per deployment. |
| `SEED_EMAIL`, `SEED_PASSWORD` | Optional; change the Account credentials before the first boot of a fresh store. Run `npm run reset` before boot if you change them on an existing store. |
| `TALLY_DATA_DIR` | Optional; defaults to `data/`. The e2e suite uses `data/e2e`. |

### Docker

```bash
docker build -t tally .
docker run -d --name tally --restart unless-stopped \
  -p 3000:3000 \
  -v /path/to/tally-data:/app/data \
  --env-file /path/to/tally.env \
  tally
```

`tally.env` holds `SESSION_SECRET`, `SEED_EMAIL` and `SEED_PASSWORD`. The store needs a persistent filesystem; mount `/app/data` on a volume.

The live service is deployed this way on a GCP Compute Engine VM, served on port 3000. The Form data lives on a persistent host directory.

## Design notes

The interface is built from a small shared layer: warm paper `#f3eee6`, ink `#1c1917`, one vermilion signal `#c4421d`, Instrument Serif display + Geist UI, and a 44px minimum interactive target. The signed-in workspace uses a sticky ink rail; phones get a 60px top bar. The editor gives the title, public link, section navigation, Add-a-question inspector and Questions a clear order, with the inspector before the document on narrow screens. The public Form drops the workspace chrome and internal vocabulary: it is a single paper document, with "Send response", linked field errors, first-error focus, and a Thank-you page that reads like a reply.

## What I would add next

1. **Editing ergonomics**: unsaved-change guard and inline auto-save for prompts/options; confirm before removing a Question that already has answers; undo for Submission or block removal.
2. **Account hygiene**: sign-in rate limiting, revocable sessions, password change flow and self-service credential rotation.
3. **Accessibility hardening**: unique accessible names for repeated row actions (e.g. "Save prompt for Your name"), a keyboard-visible focus indicator audited at 200% zoom, and a formal screen-reader pass.
4. **Submission reading at scale**: filtering, search and CSV export.
5. **Hosting**: HTTPS and a custom domain; the current deployment is HTTP on a raw IP.

## Agent work and logs

The build was driven by a Sandcastle queue of GitHub issues #1–#7 (parent spec: 51 user stories) with per-ticket acceptance criteria, two-axis code review and browser walks. The runner configuration and prompt are in `.sandcastle/`.

Raw run logs for issues #3–#7 are included in [`session-logs/`](session-logs/) (old demo credentials redacted). The parent issue's closing comment notes that delivery work was deferred to a separate step; the live URL, rotated credentials, README, logs and repository access in this submission complete that step. Logs for issue #2 and the owner/main session were not captured by the Sandcastle runner; issue comments on GitHub contain the review and walk summaries.
