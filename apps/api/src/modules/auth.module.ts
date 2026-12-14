import { Module } from "@nestjs/common";
import {
  createPasswordSessionService,
  LoginThrottle,
} from "@social-media/backend/auth";
import type { PasswordSessionService } from "@social-media/backend/auth";
import {
  AuthController,
  LOGIN_THROTTLE,
  PASSWORD_SESSION_SERVICE,
} from "../presentation/http/auth/auth.controller.js";
import { DatabaseConnection, DatabaseModule } from "./database.module.js";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController],
  providers: [
    {
      provide: PASSWORD_SESSION_SERVICE,
      inject: [DatabaseConnection],
      useFactory: (
        database: DatabaseConnection,
      ): PasswordSessionService | null => {
        return database.client
          ? createPasswordSessionService(database.client)
          : null;
      },
    },
    {
      // One instance for the whole app: its in-memory counters must be shared
      // by every login request. A factory (not useValue) gives each started
      // app, including each test app, its own fresh counters.
      provide: LOGIN_THROTTLE,
      useFactory: (): LoginThrottle => new LoginThrottle(),
    },
  ],
  exports: [PASSWORD_SESSION_SERVICE],
})
export class AuthModule {}
