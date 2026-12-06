# TixDesk — API Automation Suite

Playwright end-to-end API tests for **TixDesk**, a multi-tenant help-desk ticketing system
(ASP.NET Core / .NET 10 backend, PostgreSQL, React admin console, Flutter mobile app —
[Google Play](https://play.google.com/store/apps/details?id=com.tixdesk.app)).

Every test talks to a **real deployed backend and a real PostgreSQL database**. There is no
mocking anywhere in this suite: the point is to prove that the system which actually runs —
including its configuration, routing, authorization and persistence — behaves as promised.

```
15 passed  — core suite      (auth contract + ticket lifecycle)
 2 passed  — negative cases  (opt-in)
 1 passed  — rate limiter    (opt-in, HTTP 429)
```

## What is covered

| Spec | Behaviour under test |
|---|---|
| `tests/auth.spec.js` | health contract, admin/end-user token claims, tampered token rejected (401), protected endpoint without auth |
| `tests/ticket-lifecycle.spec.js` | create ticket → visible to agent → move to In Progress → resolve → message rejected while Resolved → requester reopens; role-scoped counters; **cross-division assignment guard** |
| `tests/auth-negative.spec.js` | wrong credentials rejected, duplicate registration refused (opt-in) |
| `tests/rate-limit.spec.js` | 6th login inside one minute → `429 RATE_LIMIT_EXCEEDED` (opt-in) |

Coverage notes worth reading:

- **State machine.** A ticket cannot jump from Open straight to Resolved, and a Resolved
  ticket rejects new requester messages (`400`) before the message is ever stored.
- **Zero-trust authorization.** A requester cannot read admin-only counters (`403`), and a
  tampered JWT is rejected (`401`) rather than trusted.
- **Cross-division guard.** An admin cannot assign an agent who belongs to a different
  division than the ticket (`400`) — the check lives in `TicketService`, and this test proves
  it survives the whole HTTP stack.

## Setup

```bash
npm install
cp .env.example .env      # then fill in your development backend URL and seeded accounts
npm test
```

`.env` is git-ignored. `API_BASE_URL` and the seeded credentials are **required** — the suite
fails fast instead of silently pointing at the wrong environment.

```bash
npm test                  # core suite (15 tests)
npm run test:negative     # negative cases (waits 60s so the auth rate limiter resets)
npm run test:rate-limit   # proves 429 (also waits 60s)
npm run report            # interactive HTML report
```

### Against a local backend instead

```bash
API_BASE_URL=http://localhost:5213/api npm test
```

The backend must be migrated and seeded (`TestingSeeder`) so the admin and end-user accounts
exist.

## Design decisions

1. **One login per role, not per test.** The API enforces 5 login attempts per minute per IP;
   `global-setup.js` logs in once per role and stores the JWTs in `.auth/` (git-ignored).
2. **Rate-limit and negative suites are opt-in.** They intentionally exhaust the auth quota, so
   they run in their own Playwright projects after a cooldown.
3. **Retries only for network faults.** `withRetry` retries DNS/connection errors, never a wrong
   status code — a failing assertion must stay visible.
4. **Independent tests.** Any test that needs a ticket creates its own; nothing depends on
   execution order, so a single case can be run with `-g "AC-19"`.
5. **Failures must explain themselves.** Assertions carry the actual status and body, e.g.
   `expect(res.status(), \`status aktual: ${res.status()} — ${await res.text()}\`).toBe(400)`.

## Known limitations

- Tests create data in the development database; there is no admin delete endpoint, so test
  tickets accumulate. A dedicated test database is the clean solution.
- Test agents are created with unique timestamped emails each run, so they do not depend on
  seeded data that may change.
- This suite does not replace unit tests (`TixDesk.Api.Tests`); it verifies the interface
  contract that clients actually consume.

## Repository layout

```
global-setup.js            warm-up + DNS check + one login per role
lib/env.js                 tiny .env loader (no dependency)
tests/helpers.js           token loading, auth headers, unique emails
tests/*.spec.js            the suites
docs/ENVIRONMENT-NOTES.md  field notes: build issues, dummy integrations, QStash timeouts
docs/LAB.md                learning path used to build this suite, step by step
```
