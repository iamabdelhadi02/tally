import { createHmac, timingSafeEqual } from "node:crypto";

const FOURTEEN_DAYS_SECONDS = 60 * 60 * 24 * 14;

function secret() {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    if (configured.length < 32) {
      throw new Error("SESSION_SECRET must be at least 32 characters.");
    }
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  // Local development and the Playwright suite only. Never used in production.
  return "handed-over-dev-secret";
}

export function createSession(accountId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + FOURTEEN_DAYS_SECONDS;
  const body = `${accountId}.${expiresAt}`;
  const signature = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function readSession(token: string | undefined) {
  if (!token) return null;

  const signatureDot = token.lastIndexOf(".");
  if (signatureDot <= 0) return null;

  const body = token.slice(0, signatureDot);
  const signature = token.slice(signatureDot + 1);
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }

  const expiryDot = body.lastIndexOf(".");
  if (expiryDot <= 0) return null;

  const accountId = body.slice(0, expiryDot);
  const expiresAt = Number(body.slice(expiryDot + 1));
  if (!accountId || !Number.isFinite(expiresAt) || expiresAt < Date.now() / 1000) return null;
  return accountId;
}

export const sessionCookie = {
  name: "session",
  maxAge: FOURTEEN_DAYS_SECONDS,
};

export function redirectTo(request: Request, pathname: string, search = "") {
  const url = new URL(request.url);
  // Next's server can report request.url as localhost:3000 when the app runs
  // inside a container. The public Host header is what the browser used.
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = forwardedHost || request.headers.get("host");
  if (hostHeader) url.host = hostHeader;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedProto === "http" || forwardedProto === "https") {
    url.protocol = `${forwardedProto}:`;
  }
  url.pathname = pathname;
  url.search = search;
  return url;
}

// Successful mutations redirect with ?saved=1 so the editor can confirm the
// save, and with an anchor so a save deep in the page does not jump to the top.
export function savedTo(request: Request, pathname: string, anchor?: string) {
  const url = redirectTo(request, pathname, "?saved=1");
  if (anchor) url.hash = anchor;
  return url;
}

// A refused edit returns the reader to the section that needs attention.
export function refusedTo(
  request: Request,
  pathname: string,
  reason: string,
  anchor?: string,
) {
  const url = redirectTo(request, pathname, `?refused=${reason}`);
  if (anchor) url.hash = anchor;
  return url;
}
