# Backend decisions

## Data and concurrency

Each event references one user as organizer. Registrations link users and
events, with status, original start time and timestamps for promotion and
cancellation. A partial unique index allows one active registration per
user and event while preserving cancelled attempts. Sessions store hashes
of opaque bearer tokens. PostgreSQL views derive seat counts and waitlist
positions so changes take effect on the next read.

Every edit, event cancellation, registration and withdrawal first locks the
event row with `SELECT ... FOR UPDATE` inside a read-committed transaction.
A separate query after acquiring the lock reads the latest counts, including
changes committed while waiting. If two callers compete for the last seat,
the second sees the first booking and joins the queue. New registrations
receive a sequence number under this lock. Ranking by that number also
handles simultaneous requests with equal timestamps. Queue positions count
all waiting attendees before filtering for the caller.

The lock serializes writes to one popular event while other events can proceed.
All writers must follow this protocol. Direct database edits can bypass
the service capacity checks. Using parameterized SQL with the existing
PostgreSQL driver keeps the lock and transaction boundaries explicit.

## Event policies

1. **Capacity reductions.** Reject a decrease below the confirmed count
   with HTTP 409. If eight people have seats, the organizer can lower
   capacity to eight but no further. This protects confirmed bookings
   without exceeding the venue limit.
2. **Automatic promotion.** When seats open, confirm as many people as
   fit, starting at the front of the waitlist. People who joined before
   the deadline remain eligible until the event starts. This fills seats
   immediately without requiring attendees to monitor expiring offers.
3. **Cancellation cutoff.** Confirmed and waitlisted attendees can withdraw
   up to and including 30 minutes before the current start time. For a
   6 PM event, the last cancellation time is 5:30 PM. This gives someone
   promoted after a cancellation time to travel to the venue. The right
   cutoff depends on the platform's requirements and use case. An online
   session might allow later cancellations, while an event requiring
   travel or security checks may need a longer window.
4. **Rejoining.** While registration is open, a returning attendee gets a
   free seat or joins the back of the queue. Restoring an old position
   would let them skip people who stayed in line. The earlier cancellation
   remains in the attendee's history and organizer dashboard.
5. **Rescheduling.** Keep confirmed seats and queue order so nobody has to
   compete again. On the next request, event details and personal bookings
   return the current start and a `scheduleChanged` flag comparing it with
   the booked time. The cancellation deadline moves with the start, so
   moving an event earlier can close the withdrawal window immediately.
   The registration deadline must also be at or before the new start.
6. **Organizer attendance.** The planned event form will offer an optional
   “Reserve a seat for me” checkbox, unchecked by default. Some organizers
   only manage the event. Selecting it creates a confirmed registration
   in the same transaction as the event. A ten-seat event then opens with
   nine seats left. Without a booking, all ten remain available. Organizers
   who join later follow the usual registration and waitlist rules.

The cutoff applies to attendee withdrawals. Increasing capacity can still
promote people up to the start. Organizers can also cancel the entire event
until it starts, for example if the venue becomes unavailable.

Cancelling an event cancels all active registrations in the same transaction,
without promoting anyone. The organizer retains access to cancellation history.

## AI assistance and testing

Codex helped design the schema, implement NestJS routes and write tests.
The first seed used PostgreSQL timestamps with microsecond precision.
JavaScript dates preserve only milliseconds, so a new attendee could see
a schedule change immediately after registering. The seed now truncates
both timestamps to seconds and the API accepts up to millisecond precision.

Console OTPs are a local demonstration and do not prove inbox ownership.
Pending codes and rate limits are in memory, so this setup assumes one API
process. A production deployment would need private delivery and shared state.
