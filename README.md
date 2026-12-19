# tahr-assignment

Event registration with limited seats and a first-come, first-served waitlist.
The NestJS API includes email/password authentication with console OTPs,
event management, registration, automatic promotion, organizer dashboards
and personal registration history. The Next.js frontend is a starter page.

## Run locally

Use Node.js 22.13+ with npm and Docker Compose v2 or newer. From the root,
run `npm ci`. For a fresh checkout, copy `.env.example` to `.env`, set a local
`PGPASSWORD` and keep `NODE_ENV=development` for console OTPs.

```sh
npm run db:up
npm run migrate -w @tahr/api
npm run seed -w @tahr/api
npm run dev:api
```

Open [API health](http://localhost:4000/health). See the [API guide](apps/api/README.md)
for requests and [design decisions](DECISIONS.md) for the waitlist rules.
Stop the server with Ctrl+C. Run `npm run db:down` to stop PostgreSQL and keep the data.

## Try the waitlist

The development seed creates a two-seat pottery workshop seven days ahead.
Sign in with `host@example.test` to manage it. Register `ada@example.test`,
`sam@example.test` and `lee@example.test` in order. All four accounts use the
local demo password `DemoSeats!42`. Each login also requires its own code
from the API terminal. Lee should be first in line. Cancel Ada's registration
and check Lee's registrations again to see the promotion.

The seed can be rerun without overwriting existing users or resetting the workshop.
The workshop ID is `00000000-0000-4000-8000-000000000001`.

## Backend checks

```sh
npm run build -w @tahr/api
npm test -w @tahr/api
npm run test:integration -w @tahr/api
```

The integration suite needs PostgreSQL and permission to create a temporary
schema. It runs migrations there, tests competing requests and the event
lifecycle, and drops only its own schema at the end.
