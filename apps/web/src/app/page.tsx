import { SESSION_COOKIE_NAME } from "@social-media/contracts/auth";
import { cookies } from "next/headers.js";
import { redirect } from "next/navigation.js";
import type { ReactElement } from "react";
import { ApiConnectionPanel } from "../features/api-connection/api-connection-panel.tsx";
import { LogoutButton } from "../features/auth/logout-button.tsx";
import { readCurrentUser } from "../features/auth/server/auth-api.ts";
import { DraftComposer } from "../features/post-drafts/draft-composer.tsx";
import { DraftList } from "../features/post-drafts/draft-list.tsx";
import { readPostDrafts } from "../features/post-drafts/server/draft-api.ts";

export default async function HomePage(): Promise<ReactElement> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentUser = await readCurrentUser(sessionToken);
  if (currentUser.status === "unauthenticated") {
    redirect("/login");
  }

  if (currentUser.status === "unavailable") {
    return (
      <div className="app-shell post-workspace">
        <header className="app-header">Social Media</header>
        <main>
          <section className="session-panel" aria-label="Trạng thái đăng nhập">
            <p>Chưa kiểm tra được phiên đăng nhập.</p>
            <a href="/login">Về trang đăng nhập</a>
          </section>
          <h1>Kết nối API</h1>
          <ApiConnectionPanel />
        </main>
      </div>
    );
  }

  const draftList = await readPostDrafts(sessionToken);
  if (draftList.status === "unauthenticated") {
    redirect("/login");
  }

  return (
    <div className="post-workspace drafts-shell">
      <aside className="drafts-rail" aria-label="Không gian làm việc">
        <div className="workspace-mark" aria-hidden="true">
          S
        </div>
        <a
          className="drafts-nav-item"
          href="#draft-list-heading"
          aria-current="page"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="5" y="3" width="14" height="18" rx="2" />
            <path d="M9 8h6M9 12h6M9 16h3" />
          </svg>
          <span>Bản nháp</span>
        </a>
      </aside>
      <div className="drafts-frame">
        <header className="drafts-header">
          <span>Social Media</span>
          <div className="drafts-account">
            <span>{currentUser.user.email}</span>
            <LogoutButton />
          </div>
        </header>
        <main className="drafts-main">
          <div className="drafts-toolbar">
            <h1>Bản nháp</h1>
            <DraftComposer />
          </div>
          <DraftList
            firstPage={draftList.status === "loaded" ? draftList.page : null}
          />
          <details className="drafts-diagnostics">
            <summary>Kết nối API</summary>
            <ApiConnectionPanel />
          </details>
        </main>
      </div>
    </div>
  );
}
