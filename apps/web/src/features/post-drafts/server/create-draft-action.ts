"use server";

import { SESSION_COOKIE_NAME } from "@social-media/contracts/auth";
import { refresh } from "next/cache.js";
import { cookies } from "next/headers.js";
import { submitPostDraft } from "./draft-api.ts";
import type { DraftSaveOutcome } from "./draft-api.ts";

export async function createDraftAction(
  caption: string,
): Promise<DraftSaveOutcome> {
  const cookieStore = await cookies();
  const outcome = await submitPostDraft(
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
    caption,
  );
  if (outcome === "saved") {
    refresh();
  }
  return outcome;
}
