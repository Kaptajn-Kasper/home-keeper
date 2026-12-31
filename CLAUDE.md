# Home Keeper

Shared calendar of home maintenance tasks: Angular app, Node server and SQLite in one
container. Built and deployed by the shared pipeline in the
[infrastructure](https://github.com/Kaptajn-Kasper/infrastructure) repo.

## Repository structure

- `docs/design.md` — decisions, data model, security and order of work; read it before adding a feature, and update it when a change makes it wrong
- `web/` — Angular app, built like [meal-planner](https://github.com/Kaptajn-Kasper/meal-planner)
- `web/src/styles/brand.css` — brand colours and font, to be replaced by `@kaptajn-kasper/brand` once it has a release
- `server/src/app.ts` — Fastify: API, headers and the built Angular app
- `server/src/db/` — all database code (`node:sqlite`, plain SQL)
- `server/migrations/` — database changes; read its README before adding one
- `shared/` — API schemas (TypeBox), used by both
- `e2e/` — Playwright tests; only visible text and roles
- `.github/workflows/ci.yml` — PR checks; the gate before an automatic prod deploy

## Conventions

- Development runs the server's TypeScript directly in Node: import with `.ts`, and no enums or parameter properties.
- `npm run build` bundles the server to one file; the image has no `node_modules`.
- A migration must leave the database usable by the previous version of the app.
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

Set in `/etc/apps/home-keeper/<env>.env` on the server: `ORIGIN`, the environment's
address without a final slash. The server doesn't start without it.

## Container constraints

Read-only rootfs, no capabilities, non-root user, port 8080. The server only writes to
`/data`, a Docker volume. There are no backups.
