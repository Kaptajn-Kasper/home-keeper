# Home Keeper: design

Status: agreed. Steps 1 to 4 of the [order of work](#order-of-work) are built.

## What it is

A calendar of maintenance tasks for your home. You choose house or apartment, see what to do
this month and through the year, tick tasks off, and add your own. People in the same home
share it. It replaces [bolig-kalender](https://github.com/Rosenkrands/bolig-kalender).

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Sign-in | Passkeys, no email or password | Nothing worth stealing to look after, and no email service needed |
| Lost passkey | One-time recovery codes, and several passkeys per person | Works without email |
| Sign-up | By invitation only | The site is public |
| Server | Node + TypeScript, Fastify | One language, with types shared with the Angular app |
| Database | SQLite, one file | One small server, few users. No database server to run in three environments |
| Backups | None. Homes can be exported to a file | Keeps the server disposable |
| Offline | Not supported | The server always has the truth, so there are no conflicts |
| Reminders | Calendar feed to subscribe to | No notification service or permissions |

## Overview

```mermaid
flowchart LR
    browser["<b>Browser</b><br/>Angular app"]
    phone["<b>Calendar app</b><br/>Reads the feed"]
    subgraph vm["Hetzner server"]
        caddy["<b>Caddy</b><br/>HTTPS"]
        subgraph container["home-keeper container"]
            node["<b>Node server</b><br/>App files, API and feed"]
        end
        db[("<b>SQLite file</b><br/>Docker volume, /data")]
    end
    browser --> caddy
    phone --> caddy
    caddy --> node --> db
```

One image serves both the app and the API. That fits `bin/deploy`, which takes one image per
app, and everything is on the same address, so no cross-origin setup is needed. dev, preprod
and prod each have their own container, volume and data.

## People and homes

- A **person** has a name, a language and one or more passkeys. No email is stored.
- A **home** has a name and a type (house or apartment). The database lets a person belong to
  several homes. The app shows one at a time, with buttons to switch.
- Everyone in a home can do everything with its tasks, and can invite others. Only the
  **owner** can remove people or delete the home. An owner who wants to leave hands the home
  over first, or deletes it.
- There are two kinds of invitation link. Both work once and expire after 7 days.
  Everyone in a home sees its open invitations and can cancel them, but not see the links again.
  - **Join a home:** made in the app.
  - **Start a new home:** made by you with a command on the server. This is also how the
    very first account is created.

### Signing in

- Passkeys are tied to the exact address of each environment, such as
  `home-keeper.kaptajnkasper.net`. A dev passkey doesn't work in prod. **Changing the address
  later would make every passkey useless.**
- After sign-up, the person gets 8 recovery codes. A code signs them in once, and they are
  asked to add a new passkey.
- Someone who has lost both can be invited to the home again as a new person. The home's
  data is not affected.
- A sign-in lasts 90 days from the last visit, and can be ended from the app, on this
  device or on all others. Removing a passkey or making new recovery codes also ends the
  person's sign-ins on other devices.

## Tasks

- **Built-in tasks** are part of the code, in Danish and English, each with months and home
  types. A home can hide the ones it doesn't need. Corrections reach everyone with a release.
- **Own tasks** belong to a home and have a title, a description and months.
- Tasks repeat every year. **Each chosen month is a separate time to do the task**: with
  April and October chosen, it has to be ticked off twice a year.
- A task that isn't done stays visible as "not done yet" until it is ticked off, skipped, or
  its next month comes, but for 5 months at most: a task from March is gone in September. By
  then it is usually too late in the year. A new home starts clean, without tasks from earlier months.
- "Now" has this month first, then what is not done yet, folded when it is more than 3 tasks.
- The year view shows this month and the next 11. A task can be ticked off early there.
- An own task expects nothing from months before it was added. The same goes for a task whose
  months are changed: it starts afresh.
- "This month" follows Danish time, by the server's clock.

Not included: other intervals (every 3 months, every 5 years), one-off tasks and assigning
tasks to people. All three can be added later without changing existing data.

## Data

```mermaid
erDiagram
    person ||--o{ passkey : has
    person ||--o{ recovery_code : has
    person ||--o{ session : has
    person ||--o{ membership : in
    home ||--o{ membership : has
    home ||--o{ invitation : "invites to"
    home ||--o{ own_task : has
    home ||--o{ hidden_task : hides
    home ||--o{ completion : logs
    membership ||--o| calendar_feed : has
```

- **`completion`** has the key home + task + year + month, and stores done or skipped, by
  whom and when. Two people ticking the same task at once is therefore harmless.
- A task is identified by a text id: a fixed name for built-in tasks (`clean-gutters`) and a
  random id for own tasks. Built-in ids never change once released.
- Session, invitation, recovery and calendar secrets are stored only as hashes.
- Deleting a person keeps the home's history, without their name.

### Changing the database

Numbered SQL files run at startup, each in a transaction, after a copy of the database has
been saved next to it.

`bin/deploy` goes back to the previous image if a new version is unhealthy, but the database
stays changed. **Every change must therefore work with the previous version of the app**: add
first, and remove only in a later release.

### Losing the data

Deploys and restarts keep the volume. Rebuilding the server, or losing it, deletes all homes
**and all accounts**.

A home can be exported to a JSON file with its tasks and history, but no people or passkeys.
Anyone in the home can do it.
A file can only be imported when starting a new home, so nothing has to be merged.

## API

All under `/api`, as JSON. Requests and responses are described once as TypeBox schemas in
`shared/`, which give both the validation on the server and the types in the Angular app.

| Path | What for |
|---|---|
| `/api/health` | Health check, including that the database answers |
| `/api/auth/…` | Sign up, sign in, sign out here or on other devices, use a recovery code |
| `/api/me` | Name, language, homes, passkeys, new recovery codes, delete account |
| `/api/invitations/…` | Look at and accept an invitation |
| `/api/homes/:home` | Home, people, invitations |
| `/api/homes/:home/export` | The home as a file |
| `/api/homes/:home/tasks` | Built-in and own tasks, and what is done |
| `/api/homes/:home/hidden-tasks/:task` | Hide a built-in task, or show it again |
| `/api/homes/:home/completions/:task/:year/:month` | Mark as done or skipped, or undo |
| `/calendar/<secret>.ics` | Calendar feed (not JSON) |

### Calendar feed

Each person has their own secret link per home, which stops working when they leave the home
or make a new one. It has one all-day event on the 1st of the month for each task not done,
12 months ahead. Calendar apps decide how often they fetch it, often only once or a few times a
day, and whether they notify. The feed can't be used on dev and preprod, which require a password.

## Security

- The session is a random value in a cookie that scripts can't read and other sites can't
  send (`__Host-`, `HttpOnly`, `Secure`, `SameSite=Strict`). Changes also require the right
  `Origin`.
- Every path under a home checks that the person belongs to it, in one shared place. Others
  get 404, as if the home didn't exist. A test goes through all of them.
- Sign-in, invitations and recovery codes are rate limited.
- Invitation secrets are in the part of the link after `#`, which browsers don't send to the
  server. Visits are not logged, so calendar links don't end up in logs.
- A strict Content Security Policy. Everything is self-hosted, as in Meal Planner.

## Code

```
web/       Angular app, built like meal-planner
server/    Fastify API, migrations, command for invitations
shared/    API schemas and the built-in tasks
e2e/       Playwright tests
```

- npm workspaces with one lock file. The server is bundled to a single file, so the final
  image has no `node_modules`.
- **SQLite through Node's own `node:sqlite`.** It is a release candidate in Node 26, not yet
  marked stable. All SQL stays in `server/src/db/`, so it can be replaced by a library. Plain
  SQL, no ORM.
- **Passkeys through SimpleWebAuthn**, which has both a browser and a server part.
- **The look through `@kaptajn-kasper/brand`**, installed from a release URL: colours, type,
  spacing and font. Upgraded by hand by changing the URL.
- **One page for phone and computer.** The same HTML in reading order; only CSS moves things.
  From 720 px a home's sections stand side by side, as many as fit. Sign-in and forms stay
  narrow. What had focus keeps it when a list changes (`web/src/app/services/keep-focus.ts`).

### Tests

- Server: against a real SQLite database in memory.
- End to end: against the container, as in Meal Planner. Chromium can simulate a passkey, so
  sign-up and sign-in are tested for real. The tests must use `localhost`, because passkeys
  don't work on an IP address.
- Upgrade: the previous release's database is opened by the new version.

## Changes in the infrastructure repo

- `apps/home-keeper/` with a named volume on `/data`, a 256 MB memory limit and
  `/api/health` as health check. The rest of the container stays read-only.
- `ORIGIN`, the environment's address, is the only setting. `bin/deploy` works it out from
  `app.conf`, so there is nothing to fill in. The server refuses to start without it.
- `docs/SECURITY.md` and `README.md` must say that a rebuild now deletes data.

Deploys replace the container, so the app is away for a few seconds.

## Order of work

Each step is a pull request that can go to prod by itself, since nobody gets in without an
invitation.

1. **Skeleton:** server, empty app, database, tests, pipeline and the infrastructure change
2. **People and homes:** passkeys, recovery codes, invitations
3. **Tasks:** this month, the year, own tasks, and a first list of about 25 built-in tasks for you to correct
4. **Export and import**
5. **Calendar feed:** waits for now
