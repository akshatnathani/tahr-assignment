# tahr-assignment

Event registration with a first-come, first-served waitlist.

## Local development

Use Node.js 22.13+ with npm and Docker Compose v2 or newer.
Run these commands from the repository root.

```sh
npm install
cp .env.example .env
```

Set a local database password in `.env` using `PGPASSWORD` before starting PostgreSQL.

```sh
npm run db:up
npm run dev:api
```

In another terminal, run `npm run dev:web`. Open [the web app](http://localhost:3000)
or check [API health](http://localhost:3001/health). The health endpoint queries
PostgreSQL and returns HTTP 503 if it cannot connect.

Run `npm run build` to build both workspaces. Stop the dev servers with Ctrl+C
and run `npm run db:down` to stop PostgreSQL while retaining its data.

## Status

The Next.js starter page, NestJS health endpoint and PostgreSQL configuration
are in place. Authentication, migrations, seed accounts, event management,
registration and waitlist handling are still pending.
