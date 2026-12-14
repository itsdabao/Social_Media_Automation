import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { MAX_IMAGE_BYTES } from "@social-media/backend/media";
import { IMAGE_UPLOAD_CONTENT_TYPE } from "@social-media/contracts/media";
import { AppModule } from "../modules/app.module.js";
import { ImageUploadTooLargeFilter } from "../presentation/http/media/image-upload-too-large.filter.js";

export async function createApi(): Promise<NestExpressApplication> {
  const application = await NestFactory.create<NestExpressApplication>(
    AppModule,
    {
      // main.ts reports sanitized startup errors instead of raw framework exceptions.
      // Reject the startup Promise so main.ts can close resources and report failure.
      abortOnError: false,
    },
  );

  // Image uploads arrive as raw bytes. Only this content type is read as a
  // Buffer, and the parser stops reading at the size limit (413).
  application.useBodyParser("raw", {
    type: IMAGE_UPLOAD_CONTENT_TYPE,
    limit: MAX_IMAGE_BYTES,
  });
  // Gives that 413 the same `{ error: { code } }` shape as other upload errors.
  application.useGlobalFilters(
    new ImageUploadTooLargeFilter(application.getHttpAdapter()),
  );

  application.disable("x-powered-by");
  // The web server calls this API on the user's behalf and forwards the
  // user's address in X-Forwarded-For. Only a caller on this machine may set
  // it: from anyone else the header is ignored, so a client cannot pick a new
  // address per request to escape the login throttle.
  application.set("trust proxy", "loopback");
  application.enableShutdownHooks(["SIGINT", "SIGTERM"]);

  return application;
}
