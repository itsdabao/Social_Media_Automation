import { randomUUID } from "node:crypto";
import { Module } from "@nestjs/common";
import {
  PrismaMediaAssetRepository,
  SiloMediaStorage,
  uploadDraftImage,
} from "@social-media/backend/media";
import {
  DraftStorageError,
  PrismaPostDraftRepository,
} from "@social-media/backend/post-drafts";
import { DraftImageController } from "../presentation/http/media/draft-image.controller.js";
import { UPLOAD_DRAFT_IMAGE } from "../presentation/http/media/draft-image.controller.js";
import type { UploadDraftImage } from "../presentation/http/media/draft-image.controller.js";
import { AuthModule } from "./auth.module.js";
import { DatabaseConnection, DatabaseModule } from "./database.module.js";
import { StorageConnection, StorageModule } from "./storage.module.js";

@Module({
  imports: [AuthModule, DatabaseModule, StorageModule],
  controllers: [DraftImageController],
  providers: [
    {
      provide: UPLOAD_DRAFT_IMAGE,
      inject: [DatabaseConnection, StorageConnection],
      useFactory: (
        database: DatabaseConnection,
        storage: StorageConnection,
      ): UploadDraftImage => {
        return async (input) => {
          // Object storage is checked first: without it no upload can succeed,
          // so there is no reason to query the database.
          if (!storage.silo) {
            return { status: "storage_unavailable" };
          }
          if (!database.client) {
            throw new DraftStorageError("unavailable");
          }

          return uploadDraftImage(
            {
              drafts: new PrismaPostDraftRepository(database.client),
              assets: new PrismaMediaAssetRepository(database.client),
              storage: new SiloMediaStorage(storage.silo),
              createAssetId: randomUUID,
            },
            input,
          );
        };
      },
    },
  ],
})
export class MediaModule {}
