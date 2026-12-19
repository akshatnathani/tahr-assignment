import { Controller, Get, Header, ServiceUnavailableException } from "@nestjs/common";
import { Database } from "./database";

@Controller("health")
export class HealthController {
  constructor(private readonly db: Database) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async health() {
    try {
      await this.db.pool.query("SELECT 1");
      return { status: "ok" };
    } catch {
      throw new ServiceUnavailableException("Database unavailable");
    }
  }
}
