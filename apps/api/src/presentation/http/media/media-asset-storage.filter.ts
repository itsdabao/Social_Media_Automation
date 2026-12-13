import { Catch, HttpStatus, Logger } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { MediaAssetStorageError } from "@social-media/backend/media";

interface MediaErrorResponse {
  status(statusCode: number): {
    json(body: { error: { code: string } }): void;
  };
}

// Maps a failed media database call to a stable public error. The original
// error is not logged here because it may carry connection details.
@Catch(MediaAssetStorageError)
export class MediaAssetStorageFilter implements ExceptionFilter<MediaAssetStorageError> {
  private readonly logger = new Logger(MediaAssetStorageFilter.name);

  catch(error: MediaAssetStorageError, host: ArgumentsHost): void {
    const isUnavailable = error.kind === "unavailable";
    const status = isUnavailable
      ? HttpStatus.SERVICE_UNAVAILABLE
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const code = isUnavailable
      ? "database_unavailable"
      : "media_storage_failed";

    this.logger.error({ event: "media.asset_storage_failed", code });
    const response = host.switchToHttp().getResponse<MediaErrorResponse>();
    response.status(status).json({ error: { code } });
  }
}
