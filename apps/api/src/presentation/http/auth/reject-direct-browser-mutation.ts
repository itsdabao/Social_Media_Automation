import { ForbiddenException } from "@nestjs/common";

// Browsers add an Origin header to mutations. They must go through the web app,
// whose server calls the API without one.
export function rejectDirectBrowserMutation(origin: string | undefined): void {
  if (origin !== undefined) {
    throw new ForbiddenException({ error: { code: "origin_not_allowed" } });
  }
}
