import { Module } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import {
  createSiloConnection,
  readSiloConfig,
} from "@social-media/backend/storage";
import type { SiloConnection } from "@social-media/backend/storage";

// Holds the Silo client for the API's lifetime. `silo` is null when the
// SILO_* settings are missing, so the API still starts without object storage,
// the same way DatabaseConnection allows a missing DATABASE_URL.
export class StorageConnection implements OnModuleDestroy {
  constructor(readonly silo: SiloConnection | null) {}

  onModuleDestroy(): void {
    this.silo?.client.destroy();
  }
}

@Module({
  providers: [
    {
      provide: StorageConnection,
      useFactory: (): StorageConnection => {
        const siloConfig = readSiloConfig(process.env);

        if (!siloConfig) {
          return new StorageConnection(null);
        }

        return new StorageConnection(createSiloConnection(siloConfig));
      },
    },
  ],
  exports: [StorageConnection],
})
export class StorageModule {}
