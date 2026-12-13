import { NextRequest } from "next/server.js";
import { forwardAuth } from "./auth-api.ts";

const DEFAULT_WEB_AUTH_ORIGIN = "http://127.0.0.1:3000";
const LOOPBACK_HOSTNAMES = ["127.0.0.1", "localhost", "[::1]"];
const FORWARDED_HEADER_NAMES = ["origin", "cookie"];

interface LocalLoginCredentials {
  readonly email: string;
  readonly password: string;
}

// The shortcut is gated by its own runtime flag rather than NODE_ENV, and also
// refuses to work when the web app is configured for a non-loopback origin.
export function readLocalLoginCredentials(
  environment: Readonly<Record<string, string | undefined>>,
): LocalLoginCredentials | null {
  const webOrigin = environment.WEB_AUTH_ORIGIN ?? DEFAULT_WEB_AUTH_ORIGIN;
  const isEnabled = environment.LOCAL_LOGIN_ENABLED === "true";
  const isLoopback =
    URL.canParse(webOrigin) &&
    LOOPBACK_HOSTNAMES.includes(new URL(webOrigin).hostname);
  const email = environment.LOCAL_AUTH_EMAIL;
  const password = environment.LOCAL_AUTH_PASSWORD;

  if (!isEnabled || !isLoopback || !email || !password) {
    return null;
  }

  return { email, password };
}

// Signs in through the normal login path, so the API still checks the password
// and issues an ordinary session. forwardAuth also checks the request Origin.
export async function forwardLocalLogin(
  request: NextRequest,
): Promise<Response> {
  const credentials = readLocalLoginCredentials(process.env);
  if (!credentials) {
    return Response.json(
      { error: { code: "local_login_disabled" } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const headers = new Headers({ "Content-Type": "application/json" });
  for (const name of FORWARDED_HEADER_NAMES) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }

  const loginRequest = new NextRequest(request.url, {
    method: "POST",
    headers,
    body: JSON.stringify(credentials),
  });

  return forwardAuth(loginRequest, "login");
}
