"use server";

import { SESSION_COOKIE_NAME } from "@social-media/contracts/auth";
import { cookies } from "next/headers.js";
import { readPostDrafts } from "./draft-api.ts";
import type { DraftListResult } from "./draft-api.ts";

export async function loadMoreDraftsAction(
  cursor: string,
): Promise<DraftListResult> {
  const cookieStore = await cookies();
  return readPostDrafts(cookieStore.get(SESSION_COOKIE_NAME)?.value, cursor);
}
