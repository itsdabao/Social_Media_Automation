import { Module } from "@nestjs/common";
import { PrismaMediaAssetRepository } from "@social-media/backend/media";
import { PrismaPostDraftRepository } from "@social-media/backend/post-drafts";
import {
  PrismaPublicationRepository,
  PublicationStorageError,
  schedulePublication,
} from "@social-media/backend/publishing";
import {
  PublicationsController,
  SCHEDULE_PUBLICATION,
} from "../presentation/http/publishing/publications.controller.js";
import type { SchedulePublication } from "../presentation/http/publishing/publications.controller.js";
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
  ],
})
export class PublishingModule {}
