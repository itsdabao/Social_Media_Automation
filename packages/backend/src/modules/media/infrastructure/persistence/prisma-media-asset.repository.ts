import { Prisma } from "../../../../../generated/prisma/client.js";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { MediaAssetStorageError } from "../../application/ports/media-asset.repository.port.js";
import type {
  CreateMediaAssetInput,
  MediaAsset,
  MediaAssetRepository,
} from "../../application/ports/media-asset.repository.port.js";
import type { ImageContentType } from "../../domain/image-rules.js";

const DATABASE_UNAVAILABLE_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
]);
const UNIQUE_CONSTRAINT_CODE = "P2002";

interface MediaAssetRow {
  readonly id: string;
  readonly ownerId: string;
  readonly draftId: string;
  readonly storageKey: string;
  readonly contentType: string;
  readonly byteSize: number;
  readonly createdAt: Date;
}

function readPrismaErrorCode(error: unknown): string | undefined {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code;
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return error.errorCode;
  }
  return undefined;
}

function toStorageError(error: unknown): MediaAssetStorageError {
  const code = readPrismaErrorCode(error);

  if (code !== undefined && DATABASE_UNAVAILABLE_CODES.has(code)) {
    return new MediaAssetStorageError("unavailable");
  }

  return new MediaAssetStorageError("unexpected");
}

// The column is plain text, so a row with an unknown value means the data was
// written by something other than this code. Fail instead of guessing.
function toImageContentType(value: string): ImageContentType {
  if (value === "image/jpeg" || value === "image/png") {
    return value;
  }

  throw new MediaAssetStorageError("unexpected");
}

function toMediaAsset(row: MediaAssetRow): MediaAsset {
  return {
    id: row.id,
    ownerId: row.ownerId,
    draftId: row.draftId,
    storageKey: row.storageKey,
    contentType: toImageContentType(row.contentType),
    byteSize: row.byteSize,
    createdAt: row.createdAt,
  };
}

export class PrismaMediaAssetRepository implements MediaAssetRepository {
  private readonly database: Pick<PrismaClient, "mediaAsset">;

  constructor(database: Pick<PrismaClient, "mediaAsset">) {
    this.database = database;
  }

  async create(
    input: CreateMediaAssetInput,
  ): Promise<MediaAsset | "already_attached"> {
    try {
      const row = await this.database.mediaAsset.create({ data: input });
      return toMediaAsset(row);
    } catch (error: unknown) {
      if (readPrismaErrorCode(error) === UNIQUE_CONSTRAINT_CODE) {
        return "already_attached";
      }
      if (error instanceof MediaAssetStorageError) {
        throw error;
      }
      throw toStorageError(error);
    }
  }

  async findByDraftId(draftId: string): Promise<MediaAsset | null> {
    try {
      const row = await this.database.mediaAsset.findUnique({
        where: { draftId },
      });
      return row ? toMediaAsset(row) : null;
    } catch (error: unknown) {
      if (error instanceof MediaAssetStorageError) {
        throw error;
      }
      throw toStorageError(error);
    }
  }
}
