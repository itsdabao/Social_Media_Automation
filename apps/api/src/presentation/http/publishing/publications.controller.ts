import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Header,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  UnprocessableEntityException,
  UseFilters,
} from "@nestjs/common";
import type { PasswordSessionService } from "@social-media/backend/auth";
import type {
  cancelPublication,
  Publication,
  schedulePublication,
} from "@social-media/backend/publishing";
import { parseSchedulePublicationRequest } from "@social-media/contracts/publishing";
import type { PublicationResponse } from "@social-media/contracts/publishing";
import { PASSWORD_SESSION_SERVICE } from "../auth/auth.controller.js";
import { rejectDirectBrowserMutation } from "../auth/reject-direct-browser-mutation.js";
import { requireSignedInUser } from "../auth/require-signed-in-user.js";
import { MediaAssetStorageFilter } from "../media/media-asset-storage.filter.js";
import { DraftStorageFilter } from "../post-drafts/draft-storage.filter.js";
import { PublicationStorageFilter } from "./publication-storage.filter.js";

export const SCHEDULE_PUBLICATION = Symbol("SCHEDULE_PUBLICATION");

export type SchedulePublication = (
  input: Parameters<typeof schedulePublication>[1],
) => ReturnType<typeof schedulePublication>;

export const CANCEL_PUBLICATION = Symbol("CANCEL_PUBLICATION");

export type CancelPublication = (
  input: Parameters<typeof cancelPublication>[1],
) => ReturnType<typeof cancelPublication>;

function toPublicationResponse(publication: Publication): PublicationResponse {
  return {
    id: publication.id,
    draftId: publication.draftId,
    caption: publication.caption,
    scheduledFor: publication.scheduledFor.toISOString(),
    status: publication.status,
  };
}

@Controller("publications")
@UseFilters(
  PublicationStorageFilter,
  DraftStorageFilter,
  MediaAssetStorageFilter,
)
export class PublicationsController {
  constructor(
    @Inject(PASSWORD_SESSION_SERVICE)
    private readonly sessions: PasswordSessionService | null,
    @Inject(SCHEDULE_PUBLICATION)
    private readonly schedulePublication: SchedulePublication,
    @Inject(CANCEL_PUBLICATION)
    private readonly cancelPublication: CancelPublication,
  ) {}

  @Post()
  @Header("Cache-Control", "no-store")
  async schedule(
    @Body() body: unknown,
    @Headers("cookie") cookieHeader: string | undefined,
    @Headers("origin") origin: string | undefined,
  ): Promise<PublicationResponse> {
    rejectDirectBrowserMutation(origin);
    const user = await requireSignedInUser(cookieHeader, this.sessions);
    const request = parseSchedulePublicationRequest(body);
    if (!request) {
      throw new BadRequestException({
        error: { code: "invalid_schedule_request" },
      });
    }

    const result = await this.schedulePublication({
      ownerId: user.id,
      ...request,
    });

    switch (result.status) {
      case "scheduled":
        return toPublicationResponse(result.publication);
      case "draft_not_found":
        throw new NotFoundException({ error: { code: result.status } });
      case "idempotency_key_reused":
        throw new ConflictException({ error: { code: result.status } });
      case "schedule_time_not_allowed":
      case "draft_image_not_supported":
        throw new UnprocessableEntityException({
          error: { code: result.status },
        });
    }
  }

  @Post(":publicationId/cancel")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async cancel(
    @Param("publicationId") publicationId: string,
    @Headers("cookie") cookieHeader: string | undefined,
    @Headers("origin") origin: string | undefined,
  ): Promise<PublicationResponse> {
    rejectDirectBrowserMutation(origin);
    const user = await requireSignedInUser(cookieHeader, this.sessions);
    const result = await this.cancelPublication({
      ownerId: user.id,
      publicationId,
    });

    switch (result.status) {
      case "cancelled":
        return toPublicationResponse(result.publication);
      case "publication_not_found":
        throw new NotFoundException({ error: { code: result.status } });
      case "publication_not_cancellable":
        throw new ConflictException({ error: { code: result.status } });
    }
  }
}
