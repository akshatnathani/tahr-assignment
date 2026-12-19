import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";

export type Flow = "signup" | "login";
type User = { id: string; email: string };
export interface AuthStore {
  find(email: string): Promise<(User & { password_hash: string }) | undefined>;
  issue(account: Account, tokenHash: string): Promise<User | undefined>;
  current(tokenHash: string): Promise<User | undefined>;
}

export class AuthError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export type Account = { email: string; passwordHash: string } | { email: string; userId: string };

type Challenge = Account & {
  codeHash: string;
  attempts: number;
  expires: number;
};

const lifetime = 5 * 60_000;

export class AuthService {
  private pending = new Map<string, Challenge>();
  private limits = new Map<string, { count: number; until: number }>();

  constructor(
    private store: AuthStore,
    private deliver: (flow: Flow, email: string, code: string) => void,
  ) {}

  private limit(key: string, max: number) {
    const now = Date.now();
    const bucket = this.limits.get(key) ?? { count: 0, until: now + lifetime };
    if (++bucket.count > max || this.limits.size >= 10000) {
      throw new AuthError(429, "Too many requests. Try again later.");
    }
    this.limits.set(key, bucket);
  }

  async begin(flow: Flow, body: { email?: unknown; password?: unknown } | null, ip: string) {
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = body?.password;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== "string" || password.length < 8 || password.length > 128) {
      throw new AuthError(400, "Provide a valid email and an 8–128 character password.");
    }
    const now = Date.now();
    for (const [key, bucket] of this.limits) if (bucket.until <= now) this.limits.delete(key);
    for (const [id, entry] of this.pending) if (entry.expires <= now) this.pending.delete(id);
    this.limit("ip:" + ip, 20);
    this.limit("email:" + email, 5);

    const user = await this.store.find(email);
    let account: Account;
    if (flow === "signup") {
      if (user) throw new AuthError(409, "Email already registered.");
      account = { email, passwordHash: await hashPassword(password) };
    } else {
      const [salt, expected] = (user?.password_hash ?? "dummy:").split(":");
      const actual = await derive(password, salt);
      if (!user || !timingSafeEqual(actual, Buffer.from(expected, "hex"))) {
        throw new AuthError(401, "Invalid email or password.");
      }
      account = { email, userId: user.id };
    }

    // Replace any previous challenge only after checking credentials.
    for (const [id, entry] of this.pending) if (entry.email === email) this.pending.delete(id);
    const challengeId = randomUUID();
    const code = randomInt(1_000_000).toString().padStart(6, "0");
    this.pending.set(challengeId, {
      ...account, codeHash: digest(challengeId + code),
      attempts: 5, expires: Date.now() + lifetime,
    });
    this.deliver(flow, email, code);
    return { challengeId, expiresInSeconds: lifetime / 1000 };
  }

  async verify(body: { challengeId?: unknown; otp?: unknown } | null) {
    const id = body?.challengeId;
    const code = body?.otp;
    if (typeof id !== "string" || typeof code !== "string" || !/^\d{6}$/.test(code)) {
      throw new AuthError(400, "Provide challengeId and a six-digit OTP string.");
    }
    const entry = this.pending.get(id);
    if (!entry || entry.expires <= Date.now() || digest(id + code) !== entry.codeHash) {
      if (entry && (--entry.attempts <= 0 || entry.expires <= Date.now())) this.pending.delete(id);
      throw new AuthError(401, "Invalid or expired OTP.");
    }

    // Consume before the first await so concurrent submissions cannot reuse the code.
    this.pending.delete(id);
    const accessToken = randomBytes(32).toString("hex");
    const user = await this.store.issue(entry, digest(accessToken));
    if (!user) throw new AuthError(409, "Account changed. Start again.");
    return { user, accessToken, tokenType: "Bearer", expiresInSeconds: 86400 };
  }

  async me(header?: string) {
    const token = header?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
    const user = token && await this.store.current(digest(token));
    if (!user) throw new AuthError(401, "Invalid or expired session.");
    return user;
  }
}
