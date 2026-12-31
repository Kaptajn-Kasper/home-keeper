# Home Keeper

A shared calendar of maintenance tasks for your home. In Danish (as *Boligkalender*) and
English. It replaces [bolig-kalender](https://github.com/Rosenkrands/bolig-kalender).

Under construction: so far there is a start page, a server and an empty database.
[docs/design.md](docs/design.md) describes what is coming and how it is built.

## Getting started

Needs Node 26.

```bash
npm install
npm start          # http://localhost:4200
```

The database is in `server/.data/`. Delete the folder to start over.

## Tests

```bash
npm run typecheck                 # server and shared code
npm test                          # unit tests
npx playwright install chromium   # once
npm run e2e                       # end-to-end tests
```

## Deployment

Merging to `main` releases to [home-keeper.kaptajnkasper.net](https://home-keeper.kaptajnkasper.net)
automatically, like the other apps in the
[infrastructure](https://github.com/Kaptajn-Kasper/infrastructure) repo.
