"use client";

import { useId, useState } from "react";
import type { ReactElement } from "react";

// A caption past either limit starts collapsed. CSS clamps it to the same
// number of lines, and the button keeps the full text reachable.
const CAPTION_PREVIEW_MAX_LINES = 4;
const CAPTION_PREVIEW_MAX_CHARACTERS = 280;

interface DraftCaptionProps {
  readonly caption: string;
}

export function DraftCaption({ caption }: DraftCaptionProps): ReactElement {
  const captionId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong =
    caption.length > CAPTION_PREVIEW_MAX_CHARACTERS ||
    caption.split("\n").length > CAPTION_PREVIEW_MAX_LINES;

  return (
    <div className="draft-caption">
      <p
        id={captionId}
        className={isLong && !isExpanded ? "draft-caption--clamped" : undefined}
      >
        {caption}
      </p>
      {isLong && (
        <button
          type="button"
          className="draft-caption-toggle"
          aria-expanded={isExpanded}
          aria-controls={captionId}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? "Thu gọn" : "Xem thêm"}
        </button>
      )}
    </div>
  );
}
