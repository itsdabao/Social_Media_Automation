import { Catch, HttpStatus, Logger } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { PublicationStorageError } from "@social-media/backend/publishing";

interface PublicationErrorResponse {
  status(statusCode: number): {
    json(body: { error: { code: string } }): void;
  };
}

@Catch(PublicationStorageError)
export class PublicationStorageFilter implements ExceptionFilter<PublicationStorageError> {
  private readonly logger = new Logger(PublicationStorageFilter.name);

  catch(error: PublicationStorageError, host: ArgumentsHost): void {
    const isUnavailable = error.kind === "unavailable";
    const status = isUnavailable
      ? HttpStatus.SERVICE_UNAVAILABLE
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const code = isUnavailable
      ? "database_unavailable"
      : "publication_storage_failed";

    this.logger.error({ event: "publication.storage_failed", code });
    const response = host
      .switchToHttp()
      .getResponse<PublicationErrorResponse>();
    response.status(status).json({ error: { code } });
  }
}
