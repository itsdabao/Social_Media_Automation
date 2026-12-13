import type { NextRequest } from "next/server.js";
import { forwardLocalLogin } from "../../../../features/auth/server/local-login.ts";

export function POST(request: NextRequest): Promise<Response> {
  return forwardLocalLogin(request);
}
