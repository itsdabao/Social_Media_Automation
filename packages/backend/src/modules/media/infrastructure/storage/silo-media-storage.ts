import type { SiloConnection } from "../../../../infrastructure/storage/create-silo-client.ts";
import { MediaStorageError } from "../../application/ports/media-storage.port.ts";
import type {
  MediaStorage,
  PutMediaInput,
} from "../../application/ports/media-storage.port.js";
import { uploadToSilo } from "./upload-to-silo.ts";

export class SiloMediaStorage implements MediaStorage {
  private readonly silo: SiloConnection;

  constructor(silo: SiloConnection) {
    this.silo = silo;
  }

  async put(input: PutMediaInput): Promise<void> {
    try {
      await uploadToSilo(this.silo.client, {
        bucket: this.silo.bucket,
        key: input.key,
        bytes: input.bytes,
        contentType: input.contentType,
      });
    } catch {
      // The vendor error is dropped on purpose: it can carry endpoint or
      // credential details. Callers must treat this as "not stored".
      throw new MediaStorageError("unavailable");
    }
  }
}
