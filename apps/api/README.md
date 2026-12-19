# Local authentication

From the repository root, run `npm install`. Copy `.env.example` to `.env` if
needed, set `PGPASSWORD`, and use `NODE_ENV=development` for console codes.

```sh
npm run db:up
npm run migrate -w @tahr/api
npm run dev:api
```

Send JSON requests to `http://localhost:4000`.

1. Call `POST /auth/signup` with `{"email":"ada@example.com","password":"example passphrase"}`.
   For an existing account, send the same fields to `POST /auth/login`.
2. Copy the returned `challengeId` and read the six-digit code from the API
   terminal. Call `POST /auth/verify-otp` with
   `{"challengeId":"<returned ID>","otp":"012345"}`, substituting your values.
   Keep the OTP as a string to preserve leading zeros.
3. Use the returned `accessToken` in the `Authorization: Bearer <accessToken>`
   header for `GET /auth/me`. Sessions expire after 24 hours.

Requesting another code for the same email replaces the previous challenge.
A code expires after five minutes or five wrong guesses. The API limits
requests to five per email and twenty per IP per five minutes.
Pending challenges and limits live in a single API process and reset on restart.
Console codes are for local testing only. They do not verify inbox ownership.
Signup and login return HTTP 503 outside development until a delivery provider is configured.

Run `npm test -w @tahr/api` for service tests with an in-memory store.

## Health check

Call `GET /health` without authentication. Each request runs `SELECT 1` against
PostgreSQL. A successful query returns HTTP 200 with `{"status":"ok"}`.
A failed query returns HTTP 503 with the message `Database unavailable`.

```sh
curl -i http://localhost:4000/health
```

## Events and registrations

Use the bearer token from OTP verification. Only event listing, public event
details, health and the authentication flow allow anonymous access.
Event times require ISO timestamps with a timezone. Responses use UTC.

| Method | Path | Result |
| --- | --- | --- |
| GET | /events | All events in start order, with availability and counts |
| GET | /events/:id | Event details and the caller's active `myRegistration` if signed in |
| POST | /events | Create an event as its organizer |
| PATCH | /events/:id | Organizer updates one or more event fields |
| DELETE | /events/:id | Organizer cancels the event and all active registrations |
| POST | /events/:id/registrations | Register the authenticated user |
| DELETE | /events/:id/registrations/me | Cancel the caller's current registration |
| GET | /events/:id/dashboard | Organizer receives confirmed, waitlisted and cancelled lists with emails |
| GET | /me/registrations | Caller receives confirmed, waitlisted and pastOrCancelled groups |

Example body for `POST /events` (choose future dates when testing).

```json
{
  "title": "Pottery workshop",
  "description": "Make a clay cup.",
  "venue": "Studio 2",
  "capacity": 2,
  "registerOrganizer": true,
  "startTime": "2030-06-01T14:00:00+05:30",
  "registrationDeadline": "2030-06-01T12:00:00+05:30"
}
```

On creation, the optional boolean `registerOrganizer` defaults to `false`.
The example reserves one of two seats for the organizer, so `seatsLeft` is 1.
To join or withdraw later, use the regular registration endpoints.

Event responses and personal registrations include `cancellationDeadline`.
Confirmed and waitlisted attendees can withdraw through that instant, exactly
30 minutes before the current start. Later withdrawals return HTTP 409.
The deadline is recalculated when the event moves. The organizer can still
cancel the entire event before it starts.

The server derives ownership and attendee identity from the token.
Register and cancel without a request body. For example, with an attendee
token in `TOKEN` and an event UUID in `ID`, run

```sh
curl -X POST -H "Authorization: Bearer $TOKEN" "http://localhost:4000/events/$ID/registrations"
curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/me/registrations
```

Event responses provide `confirmedCount`, `waitlistCount`, `seatsLeft` and
`status`. Show seats for `OPEN` and “Full – waitlist open” for `WAITLIST_OPEN`.
`CLOSED`, `STARTED` and `CANCELLED` prevent new registrations.
A registration returns `status` and a one-based `waitlistPosition` (null
outside the queue). Refetch details or personal registrations after changes.
`scheduleChanged` indicates that the start differs from the original booking.

Errors use HTTP 400 for invalid input, 401 for missing or invalid sessions,
403 for organizer-only operations, 404 for absent records and 409 for
conflicts such as duplicate registrations or an invalid capacity decrease.
