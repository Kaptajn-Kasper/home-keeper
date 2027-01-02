# Home Keeper

Shared calendar of home maintenance tasks: Angular app, Node server and SQLite in one
container. Built and deployed by the shared pipeline in the
[infrastructure](https://github.com/Kaptajn-Kasper/infrastructure) repo.

## Repository structure

- `docs/design.md` — decisions, data model, security and order of work; read it before adding a feature, and update it when a change makes it wrong
- `web/` — Angular app, built like [meal-planner](https://github.com/Kaptajn-Kasper/meal-planner)
- `web/src/styles/controls.scss` — layout, buttons, fields and checkboxes shared by the screens
- `web/src/app/services/back-button.ts` — makes the browser's Back go back inside the app; the same file in meal-planner, map-guesser-game and home-keeper
- `web/src/icons/` — the app's own icon. `icon.svg` is the full drawing, also rendered as `apple-touch-icon.png` (no rounded corners); `favicon.svg` is simplified for small sizes, also rendered as `favicon.ico`
- `server/src/app.ts` — Fastify: API, headers and the built Angular app
- `server/src/access.ts` — who may do what: sessions, origin check and membership of a home
- `server/src/routes/` — the API; everything about one home goes under `homes.ts`, which checks membership
- `server/src/passkeys.ts` — making and checking passkeys (SimpleWebAuthn)
- `server/src/invite.ts` — command that makes an invitation to start a new home
- `server/src/db/` — all database code (`node:sqlite`, plain SQL)
- `server/test/` — a stand-in passkey device and browser for the API tests
- `server/migrations/` — database changes; read its README before adding one
- `shared/src/index.ts` — API schemas (TypeBox), used by both; the web app only imports types from it, to stay small
- `shared/src/schedule.ts` — which tasks are to be done when
- `shared/src/built-in-tasks.ts` — the tasks everyone gets, in both languages; never change or reuse an id
- `e2e/` — Playwright tests; only visible text and roles
- `.github/workflows/ci.yml` — PR checks; the gate before an automatic prod deploy

## Conventions

- Neutral look, like meal-planner: colours only through the `--kk-color-*` role tokens, so dark mode (follows the system) and a new theme in the brand package work. CI checks this. Use them in the pairs listed in brand-identity's `check-contrast.mjs`. No shadows.
- Colours, type, spacing and font come from [brand-identity](https://github.com/Kaptajn-Kasper/brand-identity); don't copy them here. Upgrade by hand: `npm uninstall @kaptajn-kasper/brand -w web`, then `npm install <newer release URL> -w web`. Without the first, npm keeps the old version.
- Development runs the server's TypeScript directly in Node: import with `.ts`, and no enums or parameter properties.
- `npm run build` bundles the server to one file; the image has no `node_modules`.
- A migration must leave the database usable by the previous version of the app.
- API paths need a signed-in person unless marked `public: true`; `api.spec.ts` lists the public ones.
- Errors are codes from `ERROR_CODES` in `shared/`, each with a text in both language files.
- Secrets are stored only as hashes (`server/src/secrets.ts`).
- No requests to other sites. The Content Security Policy blocks them.
- Use `localhost`, never `127.0.0.1`, in tests: passkeys don't work on an IP address.

## Deployment

Do not deploy manually. **Merging a PR ships it to prod**, via dev and preprod, with no
manual approval. Run the `pipeline` workflow manually from another branch to deploy that
branch to dev; its migrations then stay in dev's database.

| Environment | URL |
|-------------|-----|
| Prod | `https://home-keeper.kaptajnkasper.net` |
| Preprod | `https://home-keeper-preprod.kaptajnkasper.net` (basic auth) |
| Dev | `https://home-keeper-dev.kaptajnkasper.net` (basic auth) |

`bin/deploy` in the infrastructure repo sets `ORIGIN`, the environment's address. It is the
only setting, and the server doesn't start without it.

## Container constraints

Read-only rootfs, no capabilities, non-root user, port 8080. The server only writes to
`/data`, a Docker volume. There are no backups.
