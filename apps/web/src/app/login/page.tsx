import type { Metadata } from "next";
import type { ReactElement } from "react";
import { LocalLoginButton } from "../../features/auth/local-login-button.tsx";
import { LoginForm } from "../../features/auth/login-form.tsx";
import { readLocalLoginCredentials } from "../../features/auth/server/local-login.ts";

export const metadata: Metadata = { title: "Đăng nhập · Social Media" };
// Read the local login flag at request time instead of baking it into a build.
export const dynamic = "force-dynamic";

export default function LoginPage(): ReactElement {
  const hasLocalLogin = readLocalLoginCredentials(process.env) !== null;

  return (
    <div className="app-shell post-workspace">
      <header className="app-header">Social Media</header>
      <main className="login-main">
        <section className="connection-card" aria-labelledby="login-heading">
          <h1 id="login-heading">Đăng nhập</h1>
          <LoginForm />
          {hasLocalLogin && <LocalLoginButton />}
        </section>
      </main>
    </div>
  );
}
