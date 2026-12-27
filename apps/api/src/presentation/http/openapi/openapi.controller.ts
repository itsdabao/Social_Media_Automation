import { Controller, Get, Header } from "@nestjs/common";
import {
  DEFAULT_DRAFT_PAGE_SIZE,
  MAX_DRAFT_PAGE_SIZE,
} from "../post-drafts/post-drafts.controller.js";

const DRAFT_SECURITY = [{ sessionCookie: [] }];
const DRAFT_SCHEMA = { $ref: "#/components/schemas/Draft" };
const PUBLICATION_SCHEMA = { $ref: "#/components/schemas/Publication" };
const DRAFT_CAPTION_BODY = {
  required: true,
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/DraftCaptionInput" },
    },
  },
};
const DRAFT_FAILURES = {
  "401": { description: "The session is missing, expired, or revoked." },
  "500": { description: "The storage operation failed unexpectedly." },
  "503": { description: "Authentication or draft storage is unavailable." },
};
const DRAFT_NOT_FOUND = {
  description: "No draft with this ID belongs to the signed-in user.",
};
const DRAFT_MUTATION_FORBIDDEN = {
  description: "The browser must send mutations through the web origin.",
};
const INVALID_DRAFT_CAPTION = { description: "The caption is invalid." };

const OPENAPI_DOCUMENT = {
  openapi: "3.0.3",
  info: { title: "Social Media Automation API", version: "0.0.0" },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "social_media_session",
      },
    },
    schemas: {
      SignedInUser: {
        type: "object",
        required: ["id", "email"],
        properties: {
          id: { type: "string" },
          email: { type: "string", format: "email" },
        },
      },
      Draft: {
        type: "object",
        required: ["id", "caption"],
        properties: {
          id: { type: "string" },
          caption: { type: "string" },
        },
      },
      DraftPage: {
        type: "object",
        required: ["drafts", "nextCursor"],
        properties: {
          drafts: { type: "array", items: DRAFT_SCHEMA },
          nextCursor: {
            type: "string",
            nullable: true,
            description:
              "Send as the cursor parameter to read the next page. Null on the last page.",
          },
        },
      },
      Publication: {
        type: "object",
        required: ["id", "draftId", "caption", "scheduledFor", "status"],
        properties: {
          id: { type: "string" },
          draftId: { type: "string", nullable: true },
          caption: { type: "string" },
          scheduledFor: { type: "string", format: "date-time" },
          status: {
            type: "string",
            enum: [
              "scheduled",
              "submitting",
              "submitted_unverified",
              "pending_approval",
              "published_confirmed",
              "rejected",
              "failed",
              "cancelled",
            ],
          },
        },
      },
      SchedulePublicationInput: {
        type: "object",
        required: ["draftId", "scheduledFor", "idempotencyKey"],
        properties: {
          draftId: { type: "string", format: "uuid" },
          scheduledFor: {
            type: "string",
            format: "date-time",
            description: "Must include an offset, such as +07:00 or Z.",
          },
          idempotencyKey: {
            type: "string",
            format: "uuid",
            description:
              "Reuse it only to resend the same request. A new schedule needs a new key.",
          },
        },
      },
      DraftCaptionInput: {
        type: "object",
        required: ["caption"],
        properties: {
          caption: {
            type: "string",
            minLength: 1,
            description:
              "Trimmed before saving. Blank captions and NUL are rejected.",
          },
        },
      },
    },
  },
  paths: {
    "/drafts": {
      post: {
        operationId: "createDraft",
        summary: "Create a draft for the signed-in user",
        security: DRAFT_SECURITY,
        requestBody: DRAFT_CAPTION_BODY,
        responses: {
          "201": {
            description: "The created draft.",
            content: { "application/json": { schema: DRAFT_SCHEMA } },
          },
          "400": INVALID_DRAFT_CAPTION,
          "403": DRAFT_MUTATION_FORBIDDEN,
          ...DRAFT_FAILURES,
        },
      },
      get: {
        operationId: "listDrafts",
        summary: "List drafts of the signed-in user, newest first",
        security: DRAFT_SECURITY,
        parameters: [
          {
            name: "limit",
            in: "query",
            required: false,
            schema: {
              type: "integer",
              minimum: 1,
              maximum: MAX_DRAFT_PAGE_SIZE,
              default: DEFAULT_DRAFT_PAGE_SIZE,
            },
          },
          {
            name: "cursor",
            in: "query",
            required: false,
            description: "The nextCursor of the previous page.",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "One page of the user's drafts.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/DraftPage" },
              },
            },
          },
          "400": { description: "The limit or cursor is invalid." },
          ...DRAFT_FAILURES,
        },
      },
    },
    "/drafts/{draftId}": {
      parameters: [
        {
          name: "draftId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      get: {
        operationId: "getDraft",
        summary: "Read a draft belonging to the signed-in user",
        security: DRAFT_SECURITY,
        responses: {
          "200": {
            description: "The requested draft.",
            content: { "application/json": { schema: DRAFT_SCHEMA } },
          },
          "404": DRAFT_NOT_FOUND,
          ...DRAFT_FAILURES,
        },
      },
      patch: {
        operationId: "updateDraftCaption",
        summary: "Update the caption of a draft owned by the signed-in user",
        security: DRAFT_SECURITY,
        requestBody: DRAFT_CAPTION_BODY,
        responses: {
          "200": {
            description: "The updated draft.",
            content: { "application/json": { schema: DRAFT_SCHEMA } },
          },
          "400": INVALID_DRAFT_CAPTION,
          "403": DRAFT_MUTATION_FORBIDDEN,
          "404": DRAFT_NOT_FOUND,
          ...DRAFT_FAILURES,
        },
      },
      delete: {
        operationId: "deleteDraft",
        summary: "Delete a draft belonging to the signed-in user",
        security: DRAFT_SECURITY,
        responses: {
          "204": { description: "The draft was deleted." },
          "403": DRAFT_MUTATION_FORBIDDEN,
          "404": DRAFT_NOT_FOUND,
          ...DRAFT_FAILURES,
        },
      },
    },
    "/publications": {
      post: {
        operationId: "schedulePublication",
        summary: "Schedule a draft of the signed-in user",
        security: DRAFT_SECURITY,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SchedulePublicationInput" },
            },
          },
        },
        responses: {
          "201": {
            description:
              "The scheduled publication. A resend returns the first one.",
            content: { "application/json": { schema: PUBLICATION_SCHEMA } },
          },
          "400": { description: "A field is missing or malformed." },
          "403": DRAFT_MUTATION_FORBIDDEN,
          "404": DRAFT_NOT_FOUND,
          "409": {
            description: "The key was already used for another draft or time.",
          },
          "422": {
            description: "The time has passed, or the draft has an image.",
          },
          ...DRAFT_FAILURES,
        },
      },
    },
    "/publications/{publicationId}/cancel": {
      parameters: [
        {
          name: "publicationId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      post: {
        operationId: "cancelPublication",
        summary: "Cancel a publication that has not been sent",
        security: DRAFT_SECURITY,
        responses: {
          "200": {
            description:
              "The cancelled publication. Cancelling again also succeeds.",
            content: { "application/json": { schema: PUBLICATION_SCHEMA } },
          },
          "403": DRAFT_MUTATION_FORBIDDEN,
          "404": {
            description:
              "No publication with this ID belongs to the signed-in user.",
          },
          "409": { description: "Sending has started or already finished." },
          ...DRAFT_FAILURES,
        },
      },
    },
    "/auth/login": {
      post: {
        operationId: "login",
        summary: "Sign in with a local email and password",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", format: "password" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Signed in and issued a session cookie.",
            headers: { "Set-Cookie": { schema: { type: "string" } } },
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SignedInUser" },
              },
            },
          },
          "400": { description: "The login payload is invalid." },
          "401": { description: "The email or password is incorrect." },
          "403": {
            description: "The browser must sign in through the web origin.",
          },
          "503": { description: "Authentication is unavailable." },
        },
      },
    },
    "/auth/me": {
      get: {
        operationId: "getCurrentUser",
        summary: "Read the user associated with the current session",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "The signed-in user.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SignedInUser" },
              },
            },
          },
          "401": {
            description: "The session is missing, expired, or revoked.",
          },
          "503": { description: "Authentication is unavailable." },
        },
      },
    },
    "/auth/logout": {
      post: {
        operationId: "logout",
        summary: "Revoke the current session and clear its cookie",
        security: [{ sessionCookie: [] }, {}],
        responses: {
          "204": { description: "The browser session cookie was cleared." },
          "403": {
            description: "The browser must sign out through the web origin.",
          },
          "503": { description: "Authentication is unavailable." },
        },
      },
    },
    "/health": {
      get: {
        operationId: "getHealth",
        summary: "Check HTTP liveness",
        responses: {
          "200": {
            description: "The API can serve HTTP requests.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["status", "service"],
                  properties: {
                    status: { type: "string", enum: ["ok"] },
                    service: { type: "string", enum: ["api"] },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/ready": {
      get: {
        operationId: "getReadiness",
        summary: "Check PostgreSQL readiness",
        responses: {
          "200": {
            description: "PostgreSQL answered the readiness query.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["status"],
                  properties: { status: { type: "string", enum: ["ready"] } },
                },
              },
            },
          },
          "503": {
            description: "The database is unavailable or unconfigured.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["error"],
                  properties: {
                    error: {
                      type: "object",
                      required: ["code"],
                      properties: {
                        code: {
                          type: "string",
                          enum: ["database_unavailable"],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

@Controller("openapi.json")
export class OpenApiController {
  @Get()
  @Header("Cache-Control", "no-store")
  getDocument(): typeof OPENAPI_DOCUMENT {
    return OPENAPI_DOCUMENT;
  }
}
