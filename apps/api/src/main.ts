import "reflect-metadata";
import { Controller, Get, Module, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Pool } from "pg";

@Controller()
class HealthController implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionTimeoutMillis: 3000 });

  @Get("health")
  async health() {
    try {
      await this.pool.query("SELECT 1");
      return { status: "ok" };
    } catch {
      throw new ServiceUnavailableException("Database unavailable");
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}

@Module({ controllers: [HealthController] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.API_PORT ?? 3001));
}

void bootstrap();
