import { Module } from "@nestjs/common";
import { Database } from "./database";
import { AuthService } from "./auth";
import { AuthController } from "./auth.controller";
import { HealthController } from "./health.controller";
import { EventsController } from "./events.controller";
import { EventsService } from "./events.service";

@Module({
  controllers: [HealthController, AuthController, EventsController],
  providers: [
    Database,
    EventsService,
    {
      provide: AuthService,
      inject: [Database],
      useFactory: (db: Database) => new AuthService(db, (flow, email, code) => {
        console.log(`[DEV OTP] ${flow} ${email}: ${code}`);
      }),
    },
  ],
})
export class AppModule {}
