"use client";

import { parseCreatePostDraftRequest } from "@social-media/contracts/post-drafts";
import { useActionState, useRef, useState } from "react";
import { createDraftAction } from "./server/create-draft-action.ts";
import type { DraftSaveOutcome } from "./server/draft-api.ts";

type DraftFormStatus = "idle" | DraftSaveOutcome;

export function useDraftComposer() {
  const [caption, setCaption] = useState("");
  const [hasCaptionError, setHasCaptionError] = useState(false);
  const captionField = useRef<HTMLTextAreaElement>(null);
  const [status, saveDraft, isSaving] = useActionState<
    DraftFormStatus,
    FormData
  >(async (_previousStatus, data) => {
    const input = parseCreatePostDraftRequest({ caption: data.get("caption") });
    if (!input) {
      setHasCaptionError(true);
      captionField.current?.focus();
      return "invalid_caption";
    }

    try {
      const outcome = await createDraftAction(input.caption);
      if (outcome === "saved") {
        setCaption("");
      }
      if (outcome === "invalid_caption") {
        setHasCaptionError(true);
        captionField.current?.focus();
      }
      return outcome;
    } catch {
      return "uncertain";
    }
  }, "idle");

  function updateCaption(nextCaption: string): void {
    setCaption(nextCaption);
    setHasCaptionError(false);
  }

  function validateCaption(): void {
    if (caption !== "") {
      setHasCaptionError(!parseCreatePostDraftRequest({ caption }));
    }
  }

  return {
    caption,
    captionField,
    hasCaptionError,
    isSaving,
    saveDraft,
    status,
    updateCaption,
    validateCaption,
  };
}
