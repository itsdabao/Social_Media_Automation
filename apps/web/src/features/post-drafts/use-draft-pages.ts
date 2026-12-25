"use client";

import type { PostDraftPageResponse } from "@social-media/contracts/post-drafts";
import { useState, useTransition } from "react";
import { appendDraftPage } from "./append-draft-page.ts";
import { loadMoreDraftsAction } from "./server/load-more-drafts-action.ts";

type LoadMoreFailure = "unauthenticated" | "unavailable";

export interface DraftPages {
  // Null when the server could not load the first page.
  readonly visible: PostDraftPageResponse | null;
  readonly failure: LoadMoreFailure | null;
  readonly isLoadingMore: boolean;
  readonly loadMore: () => void;
}

export function useDraftPages(
  firstPage: PostDraftPageResponse | null,
): DraftPages {
  const [shownFirstPage, setShownFirstPage] = useState(firstPage);
  const [visible, setVisible] = useState(firstPage);
  const [failure, setFailure] = useState<LoadMoreFailure | null>(null);
  const [isLoadingMore, startLoading] = useTransition();

  // Saving a draft makes the server send a new first page. Older pages followed
  // the previous one, so keeping them could hide the draft that was pushed out.
  if (firstPage !== shownFirstPage) {
    setShownFirstPage(firstPage);
    setVisible(firstPage);
    setFailure(null);
  }

  function loadMore(): void {
    const cursor = visible?.nextCursor;
    if (!cursor || isLoadingMore) {
      return;
    }

    setFailure(null);
    startLoading(async () => {
      const result = await loadMoreDraftsAction(cursor).catch(
        () => ({ status: "unavailable" }) as const,
      );
      if (result.status !== "loaded") {
        setFailure(result.status);
        return;
      }

      setVisible(
        (current) => current && appendDraftPage(current, cursor, result.page),
      );
    });
  }

  return { visible, failure, isLoadingMore, loadMore };
}
