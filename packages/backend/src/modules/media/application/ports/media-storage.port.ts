import type { ImageContentType } from "../../domain/image-rules.js";

export class MediaStorageError extends Error {
  readonly kind: "unavailable" | "unexpected";

  // Fields are declared explicitly because Node's TypeScript stripping used by
  // `node --test` does not support constructor parameter properties.
  constructor(kind: "unavailable" | "unexpected") {
    super(kind);
    this.kind = kind;
  }
}

export interface PutMediaInput {
  readonly key: string;
  readonly bytes: Buffer;
  readonly contentType: ImageContentType;
}

export interface MediaStorage {
  // Rejects with MediaStorageError when the object was not stored.
  put(input: PutMediaInput): Promise<void>;
}
