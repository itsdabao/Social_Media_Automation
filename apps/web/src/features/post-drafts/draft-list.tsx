"use client";

import type { PostDraftPageResponse } from "@social-media/contracts/post-drafts";
import type { ReactElement } from "react";
import { DraftCaption } from "./draft-caption.tsx";
import { DraftImageUpload } from "./draft-image-upload.tsx";
import { useDraftPages } from "./use-draft-pages.ts";

interface DraftListProps {
  readonly firstPage: PostDraftPageResponse | null;
}

export function DraftList({ firstPage }: DraftListProps): ReactElement {
  const { visible, failure, isLoadingMore, loadMore } =
    useDraftPages(firstPage);
  const drafts = visible?.drafts ?? null;
  const hasMore = visible !== null && visible.nextCursor !== null;

  return (
    <section
      className="draft-card draft-list-card"
      aria-labelledby="draft-list-heading"
    >
      <header className="draft-card-header">
        <h2 id="draft-list-heading" tabIndex={-1}>
          Bản nháp đã lưu
        </h2>
        {drafts && (
          <span className="draft-list-count">
            {drafts.length}
            {hasMore ? "+" : ""} bản nháp
          </span>
        )}
      </header>
      {drafts === null && (
        <div className="draft-list-message">
          <p className="draft-error">Chưa tải được danh sách bản nháp.</p>
          <a href="/" target="_blank" rel="noopener noreferrer">
            Mở danh sách ở tab mới
          </a>
        </div>
      )}
      {drafts?.length === 0 && (
        <div className="draft-list-message">
          <h3>Chưa có bản nháp</h3>
          <p>Chọn “Tạo bản nháp” để viết bài đầu tiên.</p>
        </div>
      )}
      {drafts && drafts.length > 0 && (
        <ul className="draft-list" role="list">
          {drafts.map((draft) => (
            <li key={draft.id}>
              <span className="draft-file-icon" aria-hidden="true">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M8 14h8M8 17h5" />
                </svg>
              </span>
              <div className="draft-item-body">
                <DraftCaption caption={draft.caption} />
                <DraftImageUpload draftId={draft.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {hasMore && (
        <div className="draft-list-more">
          {!isLoadingMore && failure === "unavailable" && (
            <p className="draft-error" role="alert">
              Chưa tải được thêm bản nháp. Bấm “Xem thêm” để thử lại.
            </p>
          )}
          {!isLoadingMore && failure === "unauthenticated" && (
            <p className="draft-error" role="alert">
              Phiên đăng nhập đã hết hạn. <a href="/login">Đăng nhập lại</a>
            </p>
          )}
          <button type="button" disabled={isLoadingMore} onClick={loadMore}>
            {isLoadingMore ? "Đang tải…" : "Xem thêm"}
          </button>
        </div>
      )}
    </section>
  );
}
