import { Prisma } from "../../../../../generated/prisma/client.js";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { PublicationStorageError } from "../../application/ports/publication.repository.port.js";
import type {
  CreateScheduledPublicationInput,
  FindPublicationByKeyInput,
  Publication,
  PublicationRepository,
} from "../../application/ports/publication.repository.port.js";

const DATABASE_UNAVAILABLE_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
]);
const UNIQUE_CONSTRAINT_CODE = "P2002";
const FOREIGN_KEY_CONSTRAINT_CODE = "P2003";

const PUBLICATION_FIELDS = {
  id: true,
  ownerId: true,
  draftId: true,
  caption: true,
  scheduledFor: true,
  status: true,
} as const;

function readPrismaErrorCode(error: unknown): string | undefined {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code;
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return error.errorCode;
  }
  return undefined;
}

function toStorageError(error: unknown): PublicationStorageError {
  const code = readPrismaErrorCode(error);
  const isUnavailable =
    code !== undefined && DATABASE_UNAVAILABLE_CODES.has(code);

  return new PublicationStorageError(
    isUnavailable ? "unavailable" : "unexpected",
  );
}

export class PrismaPublicationRepository implements PublicationRepository {
  private readonly database: Pick<PrismaClient, "publication">;

  constructor(database: Pick<PrismaClient, "publication">) {
    this.database = database;
  }

  async findByIdempotencyKey(
    input: FindPublicationByKeyInput,
  ): Promise<Publication | null> {
    try {
      return await this.database.publication.findUnique({
        where: {
          ownerId_idempotencyKey: {
            ownerId: input.ownerId,
            idempotencyKey: input.idempotencyKey,
          },
        },
        select: PUBLICATION_FIELDS,
      });
    } catch (error: unknown) {
      throw toStorageError(error);
    }
  }

  async createScheduled(
    input: CreateScheduledPublicationInput,
  ): Promise<Publication | "idempotency_key_taken" | "draft_not_found"> {
    try {
      // Prisma runs a create with nested creates as one transaction, so a
      // failure in any of the three tables leaves nothing behind.
      return await this.database.publication.create({
        data: {
          ownerId: input.ownerId,
          draftId: input.draftId,
          caption: input.caption,
          scheduledFor: input.scheduledFor,
          status: "scheduled",
          idempotencyKey: input.idempotencyKey,
          events: { create: { toStatus: "scheduled" } },
          outboxMessages: { create: { kind: "start_publication" } },
        },
        select: PUBLICATION_FIELDS,
      });
    } catch (error: unknown) {
      const code = readPrismaErrorCode(error);
      if (code === UNIQUE_CONSTRAINT_CODE) {
        return "idempotency_key_taken";
      }
      // The draft was deleted after the caller looked it up.
      if (code === FOREIGN_KEY_CONSTRAINT_CODE) {
        return "draft_not_found";
      }
      throw toStorageError(error);
    }
  }
}
