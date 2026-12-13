"use client";

import { useEffect, useRef, useState } from "react";
import { requestDraftImageUpload } from "./draft-image-client.ts";
import type { DraftImageOutcome } from "./server/draft-image-api.ts";

export type DraftImageUploadStatus = "idle" | "uploading" | DraftImageOutcome;

export interface DraftImageUpload {
  readonly status: DraftImageUploadStatus;
  // Size of the latest chosen file, so a failure message can name it.
  readonly fileBytes: number | null;
  readonly uploadImage: (file: File) => Promise<void>;
}

export function useDraftImageUpload(draftId: string): DraftImageUpload {
  const [status, setStatus] = useState<DraftImageUploadStatus>("idle");
  const [fileBytes, setFileBytes] = useState<number | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  // Leaving the page cancels the request so a late answer cannot update an
  // unmounted component.
  useEffect(() => {
    return () => activeRequest.current?.abort();
  }, []);

  async function uploadImage(file: File): Promise<void> {
    // A newer choice replaces the one in flight; only the latest may set state.
    activeRequest.current?.abort();
    const request = new AbortController();
    activeRequest.current = request;
    setFileBytes(file.size);
    setStatus("uploading");

    const outcome = await requestDraftImageUpload(
      draftId,
      file,
      request.signal,
    );
    if (request.signal.aborted) {
      return;
    }

    setStatus(outcome);
  }

  return { status, fileBytes, uploadImage };
}
