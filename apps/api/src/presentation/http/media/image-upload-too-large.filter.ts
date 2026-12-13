import { Catch, HttpException, HttpStatus } from "@nestjs/common";
import type { ArgumentsHost } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

// Only the image upload route answers with the media error contract; other
// routes keep Nest's default 413 response.
const IMAGE_UPLOAD_PATH = /^\/drafts\/[^/]+\/image$/;

interface UploadRequest {
  readonly method: string;
  readonly path: string;
}

interface TooLargeDetails {
  readonly maxBytes: number;
  readonly actualBytes?: number;
}

interface TooLargeResponse {
  status(statusCode: number): {
    json(body: { error: { code: "too_large" } & TooLargeDetails }): void;
  };
}

function isImageUploadRequest(request: UploadRequest): boolean {
  return request.method === "POST" && IMAGE_UPLOAD_PATH.test(request.path);
}

// The body parser rejects an oversized body before routing, so a controller
// filter never sees it. Nest wraps the parser error as HttpException(413) and
// keeps the original error in `cause`.
function readTooLargeDetails(exception: HttpException): TooLargeDetails | null {
  const cause: unknown = exception.cause;
  if (typeof cause !== "object" || cause === null) {
    return null;
  }
  if (!("type" in cause) || cause.type !== "entity.too.large") {
    return null;
  }
  if (!("limit" in cause) || typeof cause.limit !== "number") {
    return null;
  }

  // `length` is the declared Content-Length. A chunked body has none, and the
  // parser stops reading at the limit, so its real size is unknown.
  if (!("length" in cause) || typeof cause.length !== "number") {
    return { maxBytes: cause.limit };
  }

  return { maxBytes: cause.limit, actualBytes: cause.length };
}

// Registered globally because parser errors happen before Nest knows which
// controller owns the request. Every other HttpException keeps the default
// response through BaseExceptionFilter.
@Catch(HttpException)
export class ImageUploadTooLargeFilter extends BaseExceptionFilter {
  override catch(exception: HttpException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const details = readTooLargeDetails(exception);
    const isImageUpload = isImageUploadRequest(
      http.getRequest<UploadRequest>(),
    );

    if (details === null || !isImageUpload) {
      super.catch(exception, host);
      return;
    }

    http
      .getResponse<TooLargeResponse>()
      .status(HttpStatus.PAYLOAD_TOO_LARGE)
      .json({ error: { code: "too_large", ...details } });
  }
}
