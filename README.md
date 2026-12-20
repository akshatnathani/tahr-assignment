# TAHR

Event registration with limited seats and a first-come, first-served waitlist.
The NestJS API includes email/password authentication with console OTPs,
event management, registration, automatic promotion, organizer dashboards
and personal registration history. The Next.js frontend uses Tailwind CSS and locally adapted shadcn/ui components.
It includes search, event details, registration and waitlist management,
personal history, event creation, editing and organizer attendee lists.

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

In a second terminal, run `npm run dev:web` from the root and open
[TAHR](http://localhost:3000). Next.js proxies requests under `/api`
to `http://127.0.0.1:4000`. Set `API_URL` in the web process if the API
runs elsewhere. The browser stores the session token in sessionStorage.
With no active session, the site opens at /login. Choose Create an account
for /signup. After submitting credentials, enter the six-digit code printed
in the API terminal on /otp. The events site opens after verification.
Use Resend code before the five-minute timer runs out to replace the code.
After expiry, start over with your credentials. Sign out to switch demo accounts.

Event details at `/events/<id>` and organizer dashboards at
`/events/<id>/dashboard` can be bookmarked. Signing in returns you to the
requested page. Event lists, registration history, event details and dashboards
refresh every 15 seconds in a visible tab and on focus. Editing pauses detail
refresh so an in-progress form keeps its values. The server checks deadlines
and availability on every booking request.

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

## Frontend checks

```sh
npm test -w @tahr/web
npm run build -w @tahr/web -- --webpack
```

## Backend checks

```sh
npm run build -w @tahr/api
npm test -w @tahr/api
npm run test:integration -w @tahr/api
```

The integration suite needs PostgreSQL and permission to create a temporary
schema. It runs migrations there, tests competing requests and the event
lifecycle, and drops only its own schema at the end.
