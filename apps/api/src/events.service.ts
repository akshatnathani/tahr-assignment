import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { Database } from "./database";
import { availability, cancellationDeadline, creationInput, eventInput, EventRow, requireOrganizer } from "./event";

const registrationFields = `r.id, r."eventId", r."userId", r.status, r."registeredAt",
  r."cancelledAt", r."promotedAt", r."waitlistPosition"`;

@Injectable()
export class EventsService {
  constructor(private readonly db: Database) {}

  async list() {
    const result = await this.db.pool.query<EventRow>('SELECT * FROM event_details ORDER BY "startTime", id');
    return result.rows.map(event => availability(event));
  }

  async detail(id: string, userId?: string) {
    const result = await this.db.pool.query<EventRow>(`
      SELECT e.*, (SELECT json_build_object('id', r.id, 'status', r.status,
        'waitlistPosition', r."waitlistPosition", 'scheduleChanged', r."originalStart" <> e."startTime")
        FROM registration_details r WHERE r."eventId" = e.id AND r."userId" = $2
          AND r.status <> 'CANCELLED') AS "myRegistration"
      FROM event_details e WHERE e.id = $1`, [id, userId ?? null]);
    if (!result.rows.length) throw new NotFoundException("Event not found");
    return availability(result.rows[0]);
  }

  async create(userId: string, body: unknown) {
    const data = creationInput(body);
    const id = await this.transaction(async client => {
      const result = await client.query<{ id: string }>(`
        INSERT INTO events(organizer_id, title, description, venue, start_time, capacity, registration_deadline)
        VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [userId, data.title, data.description, data.venue, data.startTime, data.capacity, data.registrationDeadline]);
      const eventId = result.rows[0].id;
      if (data.registerOrganizer) {
        await client.query(`
          INSERT INTO registrations(event_id, user_id, status, original_start)
          VALUES ($1,$2,'CONFIRMED',$3)`, [eventId, userId, data.startTime]);
      }
      return eventId;
    });
    return this.detail(id, userId);
  }

  private async transaction<T>(action: (client: PoolClient) => Promise<T>) {
    const client = await this.db.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      const result = await action(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  // Lock first, then read counts in a fresh READ COMMITTED snapshot after any wait.
  private change<T>(id: string, organizer: string | null,
    action: (client: PoolClient, event: EventRow, now: Date) => Promise<T>) {
    return this.transaction(async client => {
      const lock = await client.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [id]);
      if (!lock.rowCount) throw new NotFoundException("Event not found");
      const event = await this.read(client, id);
      if (organizer !== null) requireOrganizer(event, organizer);
      const now = new Date();
      if (event.cancelledAt || event.startTime <= now) {
        throw new ConflictException("Event cancelled or already started");
      }
      return action(client, event, now);
    });
  }

  private async read(client: PoolClient, id: string) {
    const result = await client.query<EventRow>("SELECT * FROM event_details WHERE id=$1", [id]);
    return result.rows[0];
  }

  private async promote(client: PoolClient, id: string, seats: number) {
    if (seats <= 0) return;
    await client.query(`
      UPDATE registrations SET status='CONFIRMED', promoted_at=clock_timestamp()
      WHERE id IN (SELECT id FROM registrations WHERE event_id=$1 AND status='WAITLISTED'
                   ORDER BY queue_order LIMIT $2)`, [id, seats]);
  }

  edit(id: string, userId: string, body: unknown) {
    return this.change(id, userId, async (client, event, now) => {
      const data = eventInput(body, event, now);
      await client.query(`
        UPDATE events SET title=$2, description=$3, venue=$4, start_time=$5,
          capacity=$6, registration_deadline=$7 WHERE id=$1`,
        [id, data.title, data.description, data.venue, data.startTime, data.capacity, data.registrationDeadline]);
      await this.promote(client, id, data.capacity - event.confirmedCount);
      return availability(await this.read(client, id));
    });
  }

  cancelEvent(id: string, userId: string) {
    return this.change(id, userId, async (client, event, now) => {
      await client.query("UPDATE events SET cancelled_at=$2 WHERE id=$1", [id, now]);
      await client.query(`UPDATE registrations SET status='CANCELLED', cancelled_at=$2
        WHERE event_id=$1 AND status <> 'CANCELLED'`, [id, now]);
      return availability(await this.read(client, event.id));
    });
  }

  register(id: string, userId: string) {
    return this.change(id, null, async (client, event, now) => {
      if (event.registrationDeadline <= now) throw new ConflictException("Registration closed");
      const status = event.confirmedCount < event.capacity ? "CONFIRMED" : "WAITLISTED";
      const result = await client.query(`
        INSERT INTO registrations(event_id, user_id, status, original_start)
        VALUES ($1,$2,$3,$4) ON CONFLICT (event_id,user_id) WHERE status <> 'CANCELLED'
        DO NOTHING RETURNING id`, [id, userId, status, event.startTime]);
      if (!result.rowCount) throw new ConflictException("Already registered");
      return { id: result.rows[0].id, eventId: id, status,
        waitlistPosition: status === "WAITLISTED" ? event.waitlistCount + 1 : null };
    });
  }

  withdraw(id: string, userId: string) {
    return this.change(id, null, async (client, event, now) => {
      if (now > cancellationDeadline(event.startTime)) {
        throw new ConflictException("Cancel at least 30 minutes before the event starts");
      }
      const result = await client.query(`
        UPDATE registrations SET status='CANCELLED', cancelled_at=$3
        WHERE event_id=$1 AND user_id=$2 AND status <> 'CANCELLED' RETURNING id`, [id, userId, now]);
      if (!result.rowCount) throw new NotFoundException("No active registration");
      const updated = await this.read(client, event.id);
      await this.promote(client, id, updated.capacity - updated.confirmedCount);
      return { id: result.rows[0].id, eventId: id, status: "CANCELLED" };
    });
  }

  async dashboard(id: string, userId: string) {
    const event = await this.detail(id, userId);
    requireOrganizer(event, userId);
    const { rows } = await this.db.pool.query(`
      SELECT ${registrationFields}, u.email FROM registration_details r
      JOIN users u ON u.id=r."userId" WHERE r."eventId"=$1 ORDER BY r.queue_order`, [id]);
    return { confirmed: rows.filter(r => r.status === "CONFIRMED"),
      waitlisted: rows.filter(r => r.status === "WAITLISTED"),
      cancelled: rows.filter(r => r.status === "CANCELLED") };
  }

  async mine(userId: string) {
    const result = await this.db.pool.query(`
      SELECT ${registrationFields}, e.title, e.venue, e.start_time AS "startTime",
        e.start_time <> r."originalStart" AS "scheduleChanged"
      FROM registration_details r JOIN events e ON e.id=r."eventId"
      WHERE r."userId"=$1 ORDER BY e.start_time, r.queue_order`, [userId]);
    const rows = result.rows.map(r => ({ ...r, cancellationDeadline: cancellationDeadline(r.startTime) }));
    const now = new Date();
    return { confirmed: rows.filter(r => r.status === "CONFIRMED" && r.startTime > now),
      waitlisted: rows.filter(r => r.status === "WAITLISTED" && r.startTime > now),
      pastOrCancelled: rows.filter(r => r.status === "CANCELLED" || r.startTime <= now) };
  }
}
