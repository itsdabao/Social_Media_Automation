"use client";

import { useId } from "react";
import type { ChangeEvent, ReactElement } from "react";
import {
  describeTooLargeImage,
  DRAFT_IMAGE_ACCEPT,
} from "./draft-image-client.ts";
import { useDraftImageUpload } from "./use-draft-image-upload.ts";
import type { DraftImageUploadStatus } from "./use-draft-image-upload.ts";

interface DraftImageUploadProps {
  readonly draftId: string;
}

const STATUS_MESSAGES: Readonly<Record<DraftImageUploadStatus, string>> = {
  idle: "",
  uploading: "Đang tải ảnh lên…",
  uploaded: "Đã đính kèm ảnh.",
  draft_not_found: "Không tìm thấy bản nháp này. Tải lại trang rồi thử lại.",
  unsupported_type: "Chỉ nhận ảnh JPEG hoặc PNG.",
  // Used only when the file size is unknown; see readStatusMessage.
  too_large: "Ảnh quá lớn, tối đa 10 MB.",
  image_already_attached: "Bản nháp này đã có ảnh.",
  unavailable: "Chưa lưu được ảnh lúc này. Thử lại sau.",
  unauthenticated: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tải ảnh.",
  uncertain:
    "Chưa xác nhận được ảnh đã lưu. Chọn lại ảnh: nếu ảnh đã có, hệ thống sẽ báo.",
};

function readStatusMessage(
  status: DraftImageUploadStatus,
  fileBytes: number | null,
): string {
  if (status === "too_large" && fileBytes !== null) {
    return describeTooLargeImage(fileBytes);
  }

  return STATUS_MESSAGES[status];
}

export function DraftImageUpload({
  draftId,
}: DraftImageUploadProps): ReactElement {
  const inputId = useId();
  const { status, fileBytes, uploadImage } = useDraftImageUpload(draftId);
  const isUploading = status === "uploading";
  const isProblem = status !== "idle" && status !== "uploaded" && !isUploading;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    // Clearing the value lets the same file be chosen again after a failure.
    event.target.value = "";
    if (file) {
      void uploadImage(file);
    }
  }

  return (
    <div className="draft-image-upload">
      <input
        id={inputId}
        type="file"
        accept={DRAFT_IMAGE_ACCEPT}
        disabled={isUploading}
        onChange={handleFileChange}
      />
      <label htmlFor={inputId} className="draft-image-button">
        Thêm ảnh
      </label>
      <span
        role={isProblem ? "alert" : "status"}
        className={isProblem ? "draft-error" : undefined}
      >
        {readStatusMessage(status, fileBytes)}
      </span>
    </div>
  );
}
