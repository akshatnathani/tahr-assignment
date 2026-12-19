BEGIN;
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id uuid NOT NULL REFERENCES users(id),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 5000),
  venue text NOT NULL CHECK (length(btrim(venue)) BETWEEN 1 AND 300),
  start_time timestamptz NOT NULL,
  capacity integer NOT NULL CHECK (capacity > 0),
  registration_deadline timestamptz NOT NULL CHECK (registration_deadline <= start_time),
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_start ON events(start_time);

CREATE TABLE IF NOT EXISTS registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id),
  user_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('CONFIRMED','WAITLISTED','CANCELLED')),
  queue_order bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  original_start timestamptz NOT NULL,
  promoted_at timestamptz,
  cancelled_at timestamptz,
  CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS registrations_active
  ON registrations(event_id, user_id) WHERE status <> 'CANCELLED';
CREATE INDEX IF NOT EXISTS registrations_queue ON registrations(event_id, status, queue_order);
CREATE INDEX IF NOT EXISTS registrations_by_user ON registrations(user_id);

-- Rank the entire queue before filtering by attendee.
CREATE OR REPLACE VIEW registration_details AS
SELECT id, event_id AS "eventId", user_id AS "userId", status, queue_order,
       registered_at AS "registeredAt", cancelled_at AS "cancelledAt",
       promoted_at AS "promotedAt", original_start AS "originalStart",
       CASE WHEN status = 'WAITLISTED' THEN
         (row_number() OVER (PARTITION BY event_id, status ORDER BY queue_order))::int
       END AS "waitlistPosition"
FROM registrations;

CREATE OR REPLACE VIEW event_details AS
SELECT e.id, e.organizer_id AS "organizerId", e.title, e.description, e.venue,
       e.start_time AS "startTime", e.capacity, e.registration_deadline AS "registrationDeadline",
       e.cancelled_at AS "cancelledAt",
       (count(r.id) FILTER (WHERE r.status = 'CONFIRMED'))::int AS "confirmedCount",
       (count(r.id) FILTER (WHERE r.status = 'WAITLISTED'))::int AS "waitlistCount"
FROM events e LEFT JOIN registrations r ON r.event_id = e.id
GROUP BY e.id;
COMMIT;
