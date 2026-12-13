"use client";

import { useRef } from "react";
import type { ReactElement } from "react";
import { useDraftComposer } from "./use-draft-composer.ts";

export function DraftComposer(): ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    caption,
    captionField,
    hasCaptionError,
    isSaving,
    saveDraft,
    status,
    updateCaption,
    validateCaption,
  } = useDraftComposer();

  return (
    <>
      <button
        type="button"
        className="drafts-create-button"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          captionField.current?.focus();
        }}
      >
        <span aria-hidden="true">+</span> Tạo bản nháp
      </button>
      <dialog
        ref={dialog}
        className="draft-composer"
        aria-labelledby="composer-heading"
      >
        <header className="draft-composer-header">
          <h2 id="composer-heading">Tạo bản nháp</h2>
          <button
            type="button"
            className="draft-composer-close"
            aria-label="Đóng trình soạn thảo"
            onClick={() => dialog.current?.close()}
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <div className="draft-composer-body">
          <form action={saveDraft} noValidate>
            <label htmlFor="draft-caption">Nội dung bài viết</label>
            <textarea
              ref={captionField}
              id="draft-caption"
              name="caption"
              rows={7}
              required
              readOnly={isSaving}
              value={caption}
              aria-invalid={hasCaptionError}
              aria-describedby={
                hasCaptionError ? "draft-caption-error" : undefined
              }
              placeholder="Bạn muốn chia sẻ điều gì?"
              onChange={(event) => updateCaption(event.target.value)}
              onBlur={validateCaption}
            />
            {hasCaptionError && (
              <p id="draft-caption-error" className="draft-error" role="alert">
                Nhập nội dung bài viết hợp lệ để lưu bản nháp.
              </p>
            )}
            <div className="draft-composer-footer">
              <button type="submit" disabled={isSaving}>
                {isSaving ? "Đang lưu…" : "Lưu bản nháp"}
              </button>
              <span role="status">
                {!isSaving && status === "saved" && caption === ""
                  ? "Đã lưu bản nháp."
                  : ""}
              </span>
            </div>
            {!isSaving && status === "uncertain" && (
              <p className="draft-error" role="alert">
                Chưa xác nhận được bản nháp đã lưu.{" "}
                <a href="/" target="_blank" rel="noopener noreferrer">
                  Kiểm tra danh sách ở tab mới
                </a>{" "}
                trước khi lưu lại.
              </p>
            )}
            {!isSaving && status === "unauthenticated" && (
              <p className="draft-error" role="alert">
                Phiên đăng nhập đã hết hạn.{" "}
                <a href="/login" target="_blank" rel="noopener noreferrer">
                  Đăng nhập lại ở tab mới
                </a>{" "}
                để giữ nội dung đang nhập.
              </p>
            )}
          </form>
          <section
            className="draft-preview"
            aria-labelledby="draft-preview-heading"
          >
            <h3 id="draft-preview-heading">Xem trước</h3>
            <div className="draft-preview-card">
              <div className="draft-preview-account">
                <span className="workspace-mark" aria-hidden="true">
                  S
                </span>
                <strong>Social Media</strong>
              </div>
              <p>{caption.trim() || "Nội dung bài viết sẽ xuất hiện ở đây."}</p>
            </div>
          </section>
        </div>
      </dialog>
    </>
  );
}
