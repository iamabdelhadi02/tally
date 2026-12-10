import { createHmac, timingSafeEqual } from "node:crypto";

const FOURTEEN_DAYS_SECONDS = 60 * 60 * 24 * 14;

function secret() {
  return process.env.SESSION_SECRET ?? "handed-over-dev-secret";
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

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function redirectTo(request: Request, pathname: string, search = "") {
  const url = new URL(request.url);
  const hostHeader = request.headers.get("host");
  if (hostHeader && localHosts.has(url.hostname)) {
    const hostname = hostHeader.split(":")[0] ?? "";
    if (localHosts.has(hostname)) url.host = hostHeader;
  }
  url.pathname = pathname;
  url.search = search;
  return url;
}
