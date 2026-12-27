import { Prisma } from "../../../../../generated/prisma/client.js";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { PublicationStorageError } from "../../application/ports/publication.repository.port.js";
import type {
  ChangePublicationStatusInput,
  CreateScheduledPublicationInput,
  FindPublicationByKeyInput,
  FindPublicationInput,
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

type PublicationDatabase = Pick<PrismaClient, "publication" | "$transaction">;

export class PrismaPublicationRepository implements PublicationRepository {
  private readonly database: PublicationDatabase;

  constructor(database: PublicationDatabase) {
    this.database = database;
  }

  async findById(input: FindPublicationInput): Promise<Publication | null> {
    try {
      return await this.database.publication.findFirst({
        where: { id: input.publicationId, ownerId: input.ownerId },
        select: PUBLICATION_FIELDS,
      });
    } catch (error: unknown) {
      throw toStorageError(error);
    }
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

  async changeStatus(
    input: ChangePublicationStatusInput,
  ): Promise<"changed" | "status_mismatch"> {
    try {
      return await this.database.$transaction(async (transaction) => {
        // Checking the status inside the UPDATE itself is what makes this safe.
        // Reading it first and updating afterwards would let two callers pass.
        const { count } = await transaction.publication.updateMany({
          where: {
            id: input.publicationId,
            ownerId: input.ownerId,
            status: input.from,
          },
          data: { status: input.to },
        });
        if (count === 0) {
          return "status_mismatch";
        }

        await transaction.publicationEvent.create({
          data: {
            publicationId: input.publicationId,
            fromStatus: input.from,
            toStatus: input.to,
          },
        });
        return "changed";
      });
    } catch (error: unknown) {
      throw toStorageError(error);
    }
  }
}
