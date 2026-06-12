// Signed admin session cookie.
//
// The cookie value is `<expiry>.<hmac>` where the HMAC is computed from the
// expiry using a server-only secret. A client can read the cookie but cannot
// forge a valid signature without the secret, so a hand-set `admin_auth`
// cookie (the previous "=1" weakness) no longer grants access.
//
// Uses the Web Crypto API so the same code runs in the Edge middleware and
// the Node API route.

const SECRET = process.env.SESSION_SECRET ?? "dev-only-insecure-secret-change-me";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export const SESSION_COOKIE = "admin_auth";
export const SESSION_MAX_AGE = SESSION_TTL_MS / 1000; // seconds, for cookie maxAge

const encoder = new TextEncoder();

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Build a fresh signed session value to store in the cookie. */
export async function createSessionValue(): Promise<string> {
  const expires = String(Date.now() + SESSION_TTL_MS);
  const sig = await hmacHex(expires);
  return `${expires}.${sig}`;
}

/** Validate a cookie value: correct signature and not expired. */
export async function verifySessionValue(value: string | undefined | null): Promise<boolean> {
  if (!value) return false;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return false;

  const expiresStr = value.slice(0, dot);
  const sig = value.slice(dot + 1);

  const expires = Number(expiresStr);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;

  const expected = await hmacHex(expiresStr);
  // Constant-time comparison to avoid timing leaks.
  if (sig.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
