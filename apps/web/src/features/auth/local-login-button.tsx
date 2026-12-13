"use client";

import { useState } from "react";
import type { ReactElement } from "react";

export function LocalLoginButton(): ReactElement {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function signIn(): Promise<void> {
    setIsSubmitting(true);
    setHasError(false);

    try {
      const response = await fetch("/api/auth/local-session", {
        method: "POST",
      });
      if (response.ok) {
        window.location.replace("/");
        return;
      }
      setHasError(true);
    } catch {
      setHasError(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-form">
      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => void signIn()}
      >
        {isSubmitting ? "Đang đăng nhập…" : "Đăng nhập local"}
      </button>
      {hasError && (
        <p role="alert" className="auth-error">
          Chưa đăng nhập được. Kiểm tra API và tài khoản local đã seed.
        </p>
      )}
    </div>
  );
}
