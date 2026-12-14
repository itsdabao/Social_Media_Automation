import { isIP } from "node:net";

// Reads the browser's address from the x-forwarded-for header that Next.js
// hands to route handlers. Next.js fills the header from the connection only
// when the request has none, so a value the browser wrote itself is kept.
//
// The last entry is written by the nearest hop: Next.js itself in local
// development, or the reverse proxy that must front this server in
// production. Earlier entries may be anything the client chose.
export function readClientAddress(forwardedFor: string | null): string | null {
  if (forwardedFor === null) {
    return null;
  }

  const lastEntry = forwardedFor.split(",").at(-1)?.trim();
  if (lastEntry === undefined || isIP(lastEntry) === 0) {
    return null;
  }

  return lastEntry;
}
