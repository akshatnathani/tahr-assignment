import { Pool } from "pg";
import type { Account, AuthStore } from "./auth";

type User = { id: string; email: string };

export class Database implements AuthStore {
  readonly pool = new Pool({ connectionTimeoutMillis: 3000 });

  async onModuleDestroy() {
    await this.pool.end();
  }

  async find(email: string) {
    const result = await this.pool.query<User & { password_hash: string }>(
      "SELECT id, email, password_hash FROM users WHERE email = $1", [email]);
    return result.rows[0];
  }

  async issue(account: Account, tokenHash: string) {
    // The account and session must either both persist or both roll back.
    const signup = "passwordHash" in account;
    const selectAccount = signup
      ? `INSERT INTO users (email, password_hash) VALUES ($1, $2)
         ON CONFLICT (email) DO NOTHING RETURNING id, email`
      : "SELECT id, email FROM users WHERE email = $1 AND id = $2";
    const result = await this.pool.query<User>(`
      WITH account AS (${selectAccount}),
      expired AS (DELETE FROM auth_sessions WHERE expires_at <= now()),
      issued AS (
        INSERT INTO auth_sessions (user_id, token_hash, expires_at)
        SELECT id, $3, now() + interval '24 hours' FROM account
        RETURNING user_id
      )
      SELECT id, email FROM account JOIN issued ON account.id = issued.user_id
    `, [account.email, signup ? account.passwordHash : account.userId, tokenHash]);
    return result.rows[0];
  }

  async current(tokenHash: string) {
    const result = await this.pool.query<User>(`
      SELECT u.id, u.email FROM users u JOIN auth_sessions s ON s.user_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > now()
    `, [tokenHash]);
    return result.rows[0];
  }
}
