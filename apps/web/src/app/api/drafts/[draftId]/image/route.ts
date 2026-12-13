import type { NextRequest } from "next/server.js";
import { forwardDraftImage } from "../../../../../features/post-drafts/server/draft-image-api.ts";

interface DraftImageRouteContext {
  readonly params: Promise<{ readonly draftId: string }>;
}

export async function POST(
  request: NextRequest,
  context: DraftImageRouteContext,
): Promise<Response> {
  const { draftId } = await context.params;
  return forwardDraftImage(request, draftId);
}
