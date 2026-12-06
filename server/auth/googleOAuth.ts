import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import type { AuthUser } from "../../src/types";
import { isUserAdmin } from "../db/neon";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_TOKENINFO_ENDPOINT = "https://oauth2.googleapis.com/tokeninfo";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 500;

const RUNTIME_SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");

interface PendingOAuthState {
  nonce: string;
  mode: "code" | "id_token";
  redirectUri: string;
  expiresAt: number;
}

const pendingStates = new Map<string, PendingOAuthState>();

function prunePendingStates() {
  const now = Date.now();
  for (const [key, value] of pendingStates.entries()) {
    if (value.expiresAt <= now) {
      pendingStates.delete(key);
    }
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
}

export function getGoogleClientId(): string {
  return process.env.GOOGLE_CLIENT_ID?.trim() || "";
}

export function getGoogleClientSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(getGoogleClientId());
}

export function isAllowedRedirectUri(
  redirectUri: string,
  requestOrigin?: string
): boolean {
  try {
    const parsed = new URL(redirectUri);
    if (parsed.pathname !== "/auth/callback") {
      return false;
    }

    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    ) {
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    }

    if (parsed.protocol !== "https:") {
      return false;
    }

    const appUrl = process.env.APP_URL?.trim();
    if (appUrl) {
      try {
        const expected = new URL(appUrl);
        if (parsed.origin === expected.origin) {
          return true;
        }
      } catch {
        // Ignore malformed APP_URL
      }
    }

    if (requestOrigin && parsed.origin === requestOrigin) {
      return true;
    }

    return parsed.hostname.endsWith(".run.app");
  } catch {
    return false;
  }
}

export function getRequestOrigin(req: Request): string {
  const protoHeader = req.headers["x-forwarded-proto"];
  const hostHeader = req.headers["x-forwarded-host"] || req.headers.host;
  const proto =
    typeof protoHeader === "string"
      ? protoHeader.split(",")[0].trim()
      : req.protocol || "http";
  const host =
    typeof hostHeader === "string"
      ? hostHeader.split(",")[0].trim()
      : "localhost:3000";
  return `${proto}://${host}`;
}

export function createGoogleAuthUrl(redirectUri: string): {
  url: string;
  mode: "code" | "id_token";
} {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error(
      "Google sign-in is not configured yet. Please add GOOGLE_CLIENT_ID in Settings > Secrets."
    );
  }

  prunePendingStates();
  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const mode: "code" | "id_token" = getGoogleClientSecret() ? "code" : "id_token";

  pendingStates.set(state, {
    nonce,
    mode,
    redirectUri,
    expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  if (mode === "code") {
    params.set("response_type", "code");
    params.set("access_type", "online");
  } else {
    params.set("response_type", "id_token");
    params.set("nonce", nonce);
  }

  return {
    url: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
    mode,
  };
}

interface GoogleTokenInfoPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  nonce?: string;
  exp?: string | number;
  error_description?: string;
}

async function verifyIdTokenWithGoogle(
  idToken: string,
  expectedNonce?: string
): Promise<AuthUser> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const response = await fetch(
    `${GOOGLE_TOKENINFO_ENDPOINT}?id_token=${encodeURIComponent(idToken)}`,
    {
      method: "GET",
      signal: AbortSignal.timeout(15_000),
    }
  );

  const payload = (await response.json().catch(() => ({}))) as GoogleTokenInfoPayload;
  if (!response.ok) {
    throw new Error(
      payload.error_description || "Google could not verify your sign-in token."
    );
  }

  if (payload.aud !== clientId) {
    throw new Error("Google token client ID does not match GOOGLE_CLIENT_ID.");
  }

  const validIssuers = new Set([
    "https://accounts.google.com",
    "accounts.google.com",
  ]);
  if (!payload.iss || !validIssuers.has(payload.iss)) {
    throw new Error("Invalid Google token issuer.");
  }

  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new Error("Google sign-in security check (nonce) did not match.");
  }

  const expMs = Number(payload.exp || 0) * 1000;
  if (!expMs || expMs <= Date.now()) {
    throw new Error("Google sign-in token expired. Please try again.");
  }

  const emailVerified =
    payload.email_verified === true || payload.email_verified === "true";
  if (!emailVerified || !payload.email || !payload.sub) {
    throw new Error("A verified Google email address is required.");
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    displayName:
      payload.name?.trim() || payload.email.split("@")[0] || "Umuhinzi",
    emailVerified: true,
  };
}

export async function exchangeGoogleAuthCode(
  code: string,
  state: string
): Promise<AuthUser> {
  prunePendingStates();
  const pending = pendingStates.get(state);
  if (!pending || pending.mode !== "code") {
    throw new Error("Sign-in session expired. Please try continuing with Google again.");
  }
  pendingStates.delete(state);

  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error("Google authorization code exchange is not configured.");
  }

  const tokenResp = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: pending.redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const tokenData = (await tokenResp.json().catch(() => ({}))) as {
    id_token?: string;
    error_description?: string;
    error?: string;
  };

  if (!tokenResp.ok || !tokenData.id_token) {
    throw new Error(
      tokenData.error_description ||
        tokenData.error ||
        "Could not complete Google login."
    );
  }

  return verifyIdTokenWithGoogle(tokenData.id_token);
}

export async function verifyGoogleIdTokenForState(
  idToken: string,
  state: string
): Promise<AuthUser> {
  prunePendingStates();
  const pending = pendingStates.get(state);
  if (!pending || pending.mode !== "id_token") {
    throw new Error("Sign-in session expired. Please tap Continue with Google again.");
  }
  pendingStates.delete(state);

  return verifyIdTokenWithGoogle(idToken, pending.nonce);
}

interface SessionPayload extends AuthUser {
  iat: number;
  exp: number;
}

export function signSessionToken(user: AuthUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      emailVerified: user.emailVerified,
      iat: nowSec,
      exp: nowSec + SESSION_TTL_SECONDS,
    } satisfies SessionPayload)
  ).toString("base64url");

  const data = `${header}.${payload}`;
  const sig = crypto
    .createHmac("sha256", RUNTIME_SESSION_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): AuthUser | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payloadB64, providedSig] = parts;
  if (!header || !payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", RUNTIME_SESSION_SECRET)
    .update(`${header}.${payloadB64}`)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as Partial<SessionPayload>;

    if (
      !parsed.uid ||
      !parsed.email ||
      !parsed.emailVerified ||
      !parsed.exp ||
      parsed.exp * 1000 <= Date.now()
    ) {
      return null;
    }

    return {
      uid: String(parsed.uid),
      email: String(parsed.email),
      displayName: String(parsed.displayName || "Umuhinzi"),
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: "Please sign in with Google to access your AgroCares account.",
      code: "UNAUTHENTICATED",
    });
    return;
  }

  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({
      error: "Your session expired. Please sign in with Google again.",
      code: "INVALID_SESSION",
    });
    return;
  }

  req.authUser = user;
  next();
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }

  try {
    const allowed = await isUserAdmin(user.uid, user.email, user.emailVerified);
    if (!allowed) {
      res.status(403).json({ error: "Administrator access required." });
      return;
    }
    next();
  } catch (err) {
    console.error("Admin check failed:", err);
    res.status(503).json({
      error: "Could not verify administrator permissions right now.",
    });
  }
}
