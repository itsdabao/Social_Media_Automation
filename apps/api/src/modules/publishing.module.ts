import { Module } from "@nestjs/common";
import { PrismaMediaAssetRepository } from "@social-media/backend/media";
import { PrismaPostDraftRepository } from "@social-media/backend/post-drafts";
import {
  cancelPublication,
  PrismaPublicationRepository,
  PublicationStorageError,
  schedulePublication,
} from "@social-media/backend/publishing";
import {
  CANCEL_PUBLICATION,
  PublicationsController,
  SCHEDULE_PUBLICATION,
} from "../presentation/http/publishing/publications.controller.js";
import type {
  CancelPublication,
  SchedulePublication,
} from "../presentation/http/publishing/publications.controller.js";
import { AuthModule } from "./auth.module.js";
import { DatabaseConnection, DatabaseModule } from "./database.module.js";

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [PublicationsController],
  providers: [
    {
      provide: SCHEDULE_PUBLICATION,
      inject: [DatabaseConnection],
      useFactory:
        (database: DatabaseConnection): SchedulePublication =>
        async (input) => {
          if (!database.client) {
            throw new PublicationStorageError("unavailable");
          }

          return schedulePublication(
            {
              publications: new PrismaPublicationRepository(database.client),
              drafts: new PrismaPostDraftRepository(database.client),
              assets: new PrismaMediaAssetRepository(database.client),
              now: () => new Date(),
            },
            input,
          );
        },
    },
    {
      provide: CANCEL_PUBLICATION,
      inject: [DatabaseConnection],
      useFactory:
        (database: DatabaseConnection): CancelPublication =>
        async (input) => {
          if (!database.client) {
            throw new PublicationStorageError("unavailable");
          }

          return cancelPublication(
            new PrismaPublicationRepository(database.client),
            input,
          );
        },
    },
  ],
})
export class PublishingModule {}
