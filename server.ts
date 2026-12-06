import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  buildSkillPromptContext,
  getDetectionSkills,
  getInspectionGuidance,
  matchDetectionSkills,
} from "./server/skills/diseaseDetectionSkills";
import {
  addAdminRecord,
  DatabaseConfigurationError,
  deleteDiagnosisRecord,
  getFarmerProfileByUid,
  isNeonDatabaseConfigured,
  isUserAdmin,
  listAdminDashboardData,
  listFarmerDiagnoses,
  saveDiagnosisRecord,
  updateDiagnosisReview,
  upsertFarmerProfileRecord,
} from "./server/db/neon";
import {
  type AuthenticatedRequest,
  createGoogleAuthUrl,
  exchangeGoogleAuthCode,
  getRequestOrigin,
  isAllowedRedirectUri,
  isGoogleAuthConfigured,
  requireAdmin,
  requireAuth,
  signSessionToken,
  verifyGoogleIdTokenForState,
} from "./server/auth/googleOAuth";
import type {
  AuthUser,
  ConfidenceLabel,
  DiagnosisStatus,
  DomainKind,
  FarmerType,
  SeverityLevel,
} from "./src/types";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const OPENAI_SPEECH_URL = "https://api.openai.com/v1/audio/speech";
const OPENAI_DIAGNOSIS_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const OPENAI_TTS_MODEL = process.env.OPENAI_TTS_MODEL || "tts-1";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function getOpenAiApiKey(): string | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_OPENAI_API_KEY") {
    return null;
  }
  return apiKey;
}

const OPENAI_DIAGNOSIS_FALLBACK_MODELS = Array.from(
  new Set([
    OPENAI_DIAGNOSIS_MODEL,
    "gpt-4o-mini",
    "gpt-4.1-mini",
    "gpt-4.1-nano",
    "gpt-4o",
  ])
);

class OpenAiHttpError extends Error {
  status: number;
  code?: string;
  errorType?: string;
  retryAfterMs?: number;

  constructor(
    status: number,
    message: string,
    code?: string,
    errorType?: string,
    retryAfterMs?: number
  ) {
    super(message);
    this.name = "OpenAiHttpError";
    this.status = status;
    this.code = code;
    this.errorType = errorType;
    this.retryAfterMs = retryAfterMs;
  }
}

function getErrorStatus(err: unknown): number | undefined {
  if (err instanceof OpenAiHttpError) return err.status;
  if (typeof err === "object" && err !== null && "status" in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number") return status;
  }
  return undefined;
}

function isQuotaExhaustedError(err: unknown): boolean {
  if (err instanceof OpenAiHttpError) {
    const msg = err.message.toLowerCase();
    return (
      err.code === "insufficient_quota" ||
      err.errorType === "insufficient_quota" ||
      msg.includes("exceeded your current quota") ||
      msg.includes("billing details")
    );
  }
  return false;
}

function isTransientError(err: unknown): boolean {
  if (isQuotaExhaustedError(err)) return false;
  if (err instanceof OpenAiHttpError) {
    return err.status === 429 || err.status >= 500;
  }
  const msg = err instanceof Error ? err.message : "";
  return (
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("fetch failed") ||
    msg.includes("network")
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !isTransientError(err)) {
        throw err;
      }
      const retryHint =
        err instanceof OpenAiHttpError && err.retryAfterMs
          ? Math.min(err.retryAfterMs, 5000)
          : 0;
      const delayMs = Math.max(retryHint, 600 * Math.pow(2, attempt - 1));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error("Invalid JSON returned by OpenAI diagnosis model");
  }
}

interface DiagnoseBody {
  domain?: "crop" | "animal";
  subjectType?: string;
  symptoms?: string[];
  notes?: string;
  imageBase64?: string;
  imageMimeType?: string;
}

function parseRetryAfterMs(headers: Headers): number | undefined {
  const msHeader = headers.get("retry-after-ms");
  if (msHeader && !Number.isNaN(Number(msHeader))) {
    return Math.max(0, Number(msHeader));
  }
  const secHeader = headers.get("retry-after");
  if (secHeader && !Number.isNaN(Number(secHeader))) {
    return Math.max(0, Number(secHeader) * 1000);
  }
  return undefined;
}

async function callOpenAiDiagnosis(apiKey: string, payload: Record<string, unknown>) {
  const response = await fetch(OPENAI_CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) {
    const errorJson = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; code?: string; type?: string };
    };
    const msg = errorJson?.error?.message || `OpenAI API error (${response.status})`;
    const code = errorJson?.error?.code;
    const errorType = errorJson?.error?.type;
    const retryAfterMs = parseRetryAfterMs(response.headers);
    throw new OpenAiHttpError(response.status, msg, code, errorType, retryAfterMs);
  }

  return (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null; refusal?: string | null } }>;
  };
}

async function callOpenAiSpeech(
  apiKey: string,
  text: string,
  speed = 0.88
): Promise<string> {
  const response = await fetch(OPENAI_SPEECH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_TTS_MODEL,
      voice: "nova",
      input: text,
      speed,
      response_format: "wav",
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    const errorJson = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; code?: string; type?: string };
    };
    const msg = errorJson?.error?.message || `OpenAI speech error (${response.status})`;
    const code = errorJson?.error?.code;
    const errorType = errorJson?.error?.type;
    const retryAfterMs = parseRetryAfterMs(response.headers);
    throw new OpenAiHttpError(response.status, msg, code, errorType, retryAfterMs);
  }

  const audioBuffer = Buffer.from(await response.arrayBuffer());
  return audioBuffer.toString("base64");
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // Ensure malformed or oversized JSON payloads return JSON instead of Express HTML errors
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && req.path.startsWith("/api/")) {
        const status = getErrorStatus(err) || 400;
        if (status === 413) {
          res.status(413).json({
            error: "The uploaded photo is too large. Please try a smaller or closer photo.",
          });
          return;
        }
        res.status(400).json({
          error: "Could not read the diagnosis request data. Please try again.",
        });
        return;
      }
      next(err);
    }
  );

  function handleDbRouteError(
    res: express.Response,
    err: unknown,
    fallbackMsg: string
  ) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error(
      "AgroCares Neon DB route error:",
      err instanceof Error ? err.message : err
    );
    res.status(500).json({ error: fallbackMsg });
  }

  async function buildAuthSessionPayload(user: AuthUser) {
    const [profile, isAdmin] = await Promise.all([
      getFarmerProfileByUid(user.uid),
      isUserAdmin(user.uid, user.email, user.emailVerified),
    ]);
    const token = signSessionToken(user);
    return { token, user, profile, isAdmin };
  }

  function renderOAuthCallbackHtml(initialPayload: Record<string, unknown> | null) {
    const safeJson = initialPayload
      ? JSON.stringify(initialPayload).replace(/</g, "\\u003c")
      : "null";
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>AgroCares Google Sign-In</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #FFFDF8; color: #1A1F1B; display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; padding: 24px; }
    .card { max-width: 380px; text-align: center; background: #F7F4EC; border: 1px solid #E2DDD0; border-radius: 20px; padding: 24px; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #525B54; margin: 0; line-height: 1.4; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="status-title">Finishing Google Sign-In...</h1>
    <p id="status-body">You can return to AgroCares now.</p>
  </div>
  <script>
    (function () {
      var titleEl = document.getElementById("status-title");
      var bodyEl = document.getElementById("status-body");
      var serverPayload = ${safeJson};

      function postToOpener(msg) {
        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(msg, window.location.origin);
          } catch (e) {
            // Fallback for cross-window checks handled by caller
          }
        }
      }

      if (serverPayload) {
        if (serverPayload.type === "OAUTH_AUTH_ERROR") {
          titleEl.textContent = "Sign-In Issue";
          bodyEl.textContent = serverPayload.error || "Could not finish Google sign-in.";
        } else {
          titleEl.textContent = "Signed In";
          bodyEl.textContent = "Returning you to AgroCares...";
        }
        postToOpener(serverPayload);
        setTimeout(function () { window.close(); }, 300);
        return;
      }

      var hash = window.location.hash ? window.location.hash.slice(1) : "";
      var params = new URLSearchParams(hash);
      var idToken = params.get("id_token");
      var state = params.get("state");
      var error = params.get("error_description") || params.get("error");

      if (error) {
        titleEl.textContent = "Sign-In Cancelled";
        bodyEl.textContent = "Returning you to AgroCares...";
        postToOpener({ type: "OAUTH_AUTH_ERROR", error: error });
        setTimeout(function () { window.close(); }, 300);
        return;
      }

      if (idToken && state) {
        titleEl.textContent = "Verifying Account...";
        bodyEl.textContent = "Returning you to AgroCares...";
        postToOpener({ type: "OAUTH_GOOGLE_ID_TOKEN", idToken: idToken, state: state });
        setTimeout(function () { window.close(); }, 300);
        return;
      }

      titleEl.textContent = "Sign-In Incomplete";
      bodyEl.textContent = "Please close this window and tap Continue with Google again.";
      postToOpener({ type: "OAUTH_AUTH_ERROR", error: "Google did not return a sign-in response." });
    })();
  </script>
</body>
</html>`;
  }

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "agrocares",
      provider: "openai",
      database: "neon",
      aiConfigured: Boolean(getOpenAiApiKey()),
      databaseConfigured: isNeonDatabaseConfigured(),
      googleAuthConfigured: isGoogleAuthConfigured(),
    });
  });

  app.get("/api/auth/google/url", (req, res) => {
    if (!isGoogleAuthConfigured()) {
      res.status(503).json({
        error:
          "Google login is not configured yet. Please add GOOGLE_CLIENT_ID in Settings > Secrets.",
        code: "MISSING_GOOGLE_CLIENT_ID",
      });
      return;
    }

    const requestOrigin = getRequestOrigin(req);
    const defaultRedirectUri = `${
      (process.env.APP_URL?.trim() || requestOrigin).replace(/\/+$/, "")
    }/auth/callback`;
    const requestedRedirectUri =
      typeof req.query.redirectUri === "string" && req.query.redirectUri.trim()
        ? req.query.redirectUri.trim()
        : defaultRedirectUri;

    if (!isAllowedRedirectUri(requestedRedirectUri, requestOrigin)) {
      res.status(400).json({
        error: "Invalid redirect URL for Google authentication.",
      });
      return;
    }

    try {
      const { url, mode } = createGoogleAuthUrl(requestedRedirectUri);
      res.json({ url, mode });
    } catch (err) {
      res.status(503).json({
        error:
          err instanceof Error
            ? err.message
            : "Could not start Google sign-in.",
      });
    }
  });

  app.get(["/auth/callback", "/auth/callback/"], async (req, res) => {
    const errorParam =
      typeof req.query.error_description === "string"
        ? req.query.error_description
        : typeof req.query.error === "string"
          ? req.query.error
          : "";

    if (errorParam) {
      res
        .status(200)
        .type("html")
        .send(
          renderOAuthCallbackHtml({
            type: "OAUTH_AUTH_ERROR",
            error: "Google sign-in was cancelled or denied.",
          })
        );
      return;
    }

    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";

    if (code && state) {
      try {
        const user = await exchangeGoogleAuthCode(code, state);
        const sessionPayload = await buildAuthSessionPayload(user);
        res
          .status(200)
          .type("html")
          .send(
            renderOAuthCallbackHtml({
              type: "OAUTH_AUTH_SUCCESS",
              ...sessionPayload,
            })
          );
      } catch (err) {
        const msg =
          err instanceof DatabaseConfigurationError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Could not complete Google sign-in.";
        res
          .status(200)
          .type("html")
          .send(
            renderOAuthCallbackHtml({
              type: "OAUTH_AUTH_ERROR",
              error: msg,
            })
          );
      }
      return;
    }

    // No query code -> likely OIDC implicit #id_token fragment handled in callback HTML script
    res.status(200).type("html").send(renderOAuthCallbackHtml(null));
  });

  app.post("/api/auth/google/token", async (req, res) => {
    try {
      const idToken =
        typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "";
      const state =
        typeof req.body?.state === "string" ? req.body.state.trim() : "";

      if (!idToken || !state) {
        res.status(400).json({
          error: "Missing Google sign-in verification token.",
        });
        return;
      }

      const user = await verifyGoogleIdTokenForState(idToken, state);
      const sessionPayload = await buildAuthSessionPayload(user);
      res.json(sessionPayload);
    } catch (err) {
      if (err instanceof DatabaseConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      res.status(401).json({
        error:
          err instanceof Error
            ? err.message
            : "Could not verify your Google account.",
      });
    }
  });

  app.get(
    "/api/auth/session",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const user = req.authUser!;
        const [profile, isAdmin] = await Promise.all([
          getFarmerProfileByUid(user.uid),
          isUserAdmin(user.uid, user.email, user.emailVerified),
        ]);
        res.json({ user, profile, isAdmin });
      } catch (err) {
        handleDbRouteError(
          res,
          err,
          "Could not load your AgroCares account profile."
        );
      }
    }
  );

  app.post("/api/profile", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.authUser!;
      const body = (req.body || {}) as {
        displayName?: unknown;
        farmerType?: unknown;
        district?: unknown;
      };
      const displayName =
        typeof body.displayName === "string" && body.displayName.trim()
          ? body.displayName.trim().slice(0, 100)
          : user.displayName;
      const farmerType: FarmerType =
        body.farmerType === "crop" ||
        body.farmerType === "animal" ||
        body.farmerType === "both"
          ? body.farmerType
          : "both";
      const district =
        typeof body.district === "string" ? body.district.trim().slice(0, 80) : "";

      const profile = await upsertFarmerProfileRecord({
        uid: user.uid,
        email: user.email,
        displayName,
        farmerType,
        district,
      });
      res.json({ profile });
    } catch (err) {
      handleDbRouteError(res, err, "Could not save your farmer profile.");
    }
  });

  app.get("/api/diagnoses", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cases = await listFarmerDiagnoses(req.authUser!.uid);
      res.json({ cases });
    } catch (err) {
      handleDbRouteError(res, err, "Could not load your saved diagnoses.");
    }
  });

  app.post(
    "/api/diagnoses",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const user = req.authUser!;
        const body = (req.body || {}) as Record<string, unknown>;
        const id =
          typeof body.id === "string" && body.id.trim()
            ? body.id.trim().slice(0, 120)
            : `case-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const domain: DomainKind = body.domain === "animal" ? "animal" : "crop";
        const subjectType =
          typeof body.subjectType === "string" && body.subjectType.trim()
            ? body.subjectType.trim().slice(0, 100)
            : domain === "animal"
              ? "Farm animal"
              : "Crop plant";
        const symptoms = Array.isArray(body.symptoms)
          ? body.symptoms
              .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              .map((s) => s.trim().slice(0, 100))
              .slice(0, 20)
          : [];
        const notes =
          typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";
        const conditionName =
          typeof body.conditionName === "string" && body.conditionName.trim()
            ? body.conditionName.trim().slice(0, 200)
            : "Field Assessment";
        const scientificName =
          typeof body.scientificName === "string"
            ? body.scientificName.trim().slice(0, 200)
            : "";
        const severity: SeverityLevel =
          body.severity === "urgent" ||
          body.severity === "moderate" ||
          body.severity === "low"
            ? body.severity
            : "moderate";
        const confidenceLabel: ConfidenceLabel =
          body.confidenceLabel === "High Match" ||
          body.confidenceLabel === "Likely Match" ||
          body.confidenceLabel === "Possible Match"
            ? body.confidenceLabel
            : "Likely Match";

        const toList = (val: unknown, max: number) =>
          Array.isArray(val)
            ? val
                .filter((item): item is string => typeof item === "string")
                .map((item) => item.trim())
                .filter(Boolean)
                .slice(0, max)
            : [];

        const profile = await getFarmerProfileByUid(user.uid);
        const ownerName = profile?.displayName || user.displayName || "Farmer";

        const savedCase = await saveDiagnosisRecord({
          id,
          ownerId: user.uid,
          ownerName,
          domain,
          subjectType,
          symptoms,
          notes,
          conditionName,
          scientificName,
          severity,
          confidenceLabel,
          plainSummary:
            typeof body.plainSummary === "string" ? body.plainSummary.trim() : "",
          immediateActions: toList(body.immediateActions, 8),
          medicineAndTreatment: toList(body.medicineAndTreatment, 6),
          isolationAndPrevention: toList(body.isolationAndPrevention, 6),
          whenToSeekHelp:
            typeof body.whenToSeekHelp === "string"
              ? body.whenToSeekHelp.trim()
              : "",
          spokenScript:
            typeof body.spokenScript === "string" ? body.spokenScript.trim() : "",
          hasPhoto: Boolean(body.hasPhoto),
          createdAt:
            typeof body.createdAt === "string" ? body.createdAt : undefined,
        });

        res.status(201).json({ savedCase });
      } catch (err) {
        handleDbRouteError(res, err, "Could not save diagnosis record.");
      }
    }
  );

  app.delete(
    "/api/diagnoses/:id",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const deleted = await deleteDiagnosisRecord(
          req.params.id,
          req.authUser!.uid
        );
        res.json({ ok: true, deleted });
      } catch (err) {
        handleDbRouteError(res, err, "Could not delete diagnosis record.");
      }
    }
  );

  app.get(
    "/api/admin/dashboard",
    requireAuth,
    requireAdmin,
    async (_req, res) => {
      try {
        const data = await listAdminDashboardData();
        res.json(data);
      } catch (err) {
        handleDbRouteError(res, err, "Could not load admin dashboard records.");
      }
    }
  );

  app.patch(
    "/api/admin/diagnoses/:id",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const status: DiagnosisStatus =
          req.body?.status === "reviewed" ? "reviewed" : "open";
        const adminNote =
          typeof req.body?.adminNote === "string" ? req.body.adminNote : "";
        const updated = await updateDiagnosisReview(
          req.params.id,
          status,
          adminNote
        );
        if (!updated) {
          res.status(404).json({ error: "Diagnosis record not found." });
          return;
        }
        res.json({ updated });
      } catch (err) {
        handleDbRouteError(res, err, "Could not update diagnosis review.");
      }
    }
  );

  app.post(
    "/api/admin/admins",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const uid = typeof req.body?.uid === "string" ? req.body.uid : "";
        const email =
          typeof req.body?.email === "string" ? req.body.email : "";
        const admin = await addAdminRecord({
          uid,
          email,
          addedBy: req.authUser!.uid,
        });
        res.status(201).json({ admin });
      } catch (err) {
        if (err instanceof DatabaseConfigurationError) {
          res.status(503).json({ error: err.message, code: err.code });
          return;
        }
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : "Could not add administrator.",
        });
      }
    }
  );

  app.get("/api/skills", (req, res) => {
    const rawDomain = typeof req.query.domain === "string" ? req.query.domain : undefined;
    const domain = rawDomain === "crop" || rawDomain === "animal" ? rawDomain : undefined;
    const species =
      typeof req.query.species === "string" && req.query.species.trim().length > 0
        ? req.query.species.trim().slice(0, 100)
        : undefined;
    const skills = getDetectionSkills(domain, species);
    res.json({ skills, total: skills.length });
  });

  app.get("/api/skills/inspection", (req, res) => {
    const domain = req.query.domain === "animal" ? "animal" : "crop";
    const species =
      typeof req.query.species === "string" && req.query.species.trim().length > 0
        ? req.query.species.trim().slice(0, 100)
        : "";
    const tip = getInspectionGuidance(domain, species);
    res.json({ tip });
  });

  app.post("/api/skills/match", (req, res) => {
    const body = (req.body || {}) as {
      domain?: unknown;
      subjectType?: unknown;
      symptoms?: unknown;
    };
    const domain = body.domain === "animal" ? "animal" : "crop";
    const subjectType =
      typeof body.subjectType === "string" && body.subjectType.trim().length > 0
        ? body.subjectType.trim().slice(0, 100)
        : "";
    const symptoms = Array.isArray(body.symptoms)
      ? body.symptoms
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 100))
          .slice(0, 20)
      : [];

    const matchedSkills = matchDetectionSkills(domain, subjectType, symptoms);
    res.json({ matchedSkills });
  });

  app.post("/api/diagnose", async (req, res) => {
    try {
      const apiKey = getOpenAiApiKey();
      if (!apiKey) {
        res.status(503).json({
          error:
            "AI diagnosis service is not configured yet. Please add your OPENAI_API_KEY in Settings > Secrets.",
          code: "MISSING_API_KEY",
        });
        return;
      }

      const body = (req.body || {}) as DiagnoseBody;
      const domain = body.domain === "animal" ? "animal" : "crop";
      const subjectType =
        typeof body.subjectType === "string" && body.subjectType.trim().length > 0
          ? body.subjectType.trim().slice(0, 100)
          : domain === "crop"
            ? "Crop plant"
            : "Farm animal";
      const symptoms = Array.isArray(body.symptoms)
        ? body.symptoms
            .filter((s) => typeof s === "string" && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 100))
            .slice(0, 20)
        : [];
      const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";

      let imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      let imageMimeType =
        typeof body.imageMimeType === "string" && ALLOWED_IMAGE_MIMES.has(body.imageMimeType)
          ? body.imageMimeType
          : "image/jpeg";

      // Strip accidental data URL prefix if present
      const dataUrlMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
      if (dataUrlMatch) {
        if (ALLOWED_IMAGE_MIMES.has(dataUrlMatch[1])) {
          imageMimeType = dataUrlMatch[1];
        }
        imageBase64 = dataUrlMatch[2].trim();
      }

      if (imageBase64 && (!/^[A-Za-z0-9+/=\s]+$/.test(imageBase64) || imageBase64.length > 10_000_000)) {
        res.status(400).json({
          error: "The uploaded photo format is not valid. Please choose a JPEG or PNG photo.",
          code: "INVALID_IMAGE",
        });
        return;
      }

      if (!imageBase64 && symptoms.length === 0) {
        res.status(400).json({
          error: "Please add a photo or select at least one symptom card before diagnosing.",
        });
        return;
      }

      const systemInstruction = [
        "You are AgroCares, a trusted rural agricultural and veterinary triage assistant helping Rwandan and East African smallholder farmers (Abahinzi n'Aborozi).",
        "Analyze the provided photo (if present) and the farmer's selected symptoms carefully.",
        "Always write every explanation, action step, treatment option, and spoken summary clearly in BOTH Kinyarwanda and English so the farmer understands in Kinyarwanda while English readers also understand.",
        "Format each bilingual field cleanly with Kinyarwanda first followed by a slash or clear label and English (for example: 'Kirabiranya y'Ibihingwa / Late Blight' or 'Kinyarwanda: ... English: ...').",
        "Use simple, warm, everyday Kinyarwanda and plain English words. Avoid dense academic jargon.",
        "Never use emojis, markdown formatting, asterisks, or bullet symbols inside JSON text fields.",
        "Give practical, safe, low-cost, actionable guidance tailored to rural farming conditions.",
        "If the photo is unclear or symptoms match multiple conditions, be honest about the confidence level ('High Match', 'Likely Match', or 'Possible Match') and explain what to check next.",
        "For livestock with contagious or severe signs (high fever, sudden collapse, bleeding, trouble breathing, mouth/hoof blisters), set severity to 'urgent' and strongly advise contacting a local veterinarian (Muganga w'amatungo / Veterineri) right away.",
        "For medicineAndTreatment: list 2 to 3 practical, safe treatment or medicine options commonly available at rural agro-vet shops (such as copper fungicide, neem oil, oral rehydration salts, dewormers, or safe wound antiseptics) in Kinyarwanda and English, reminding the farmer to verify exact dosage with a local vet or agro-dealer.",
        "For spokenScript: write a clear, slow-friendly bilingual spoken summary (3 warm sentences in Kinyarwanda followed by 2 clear sentences in English, about 75 to 115 words total) summarizing what the problem likely is, the top immediate action and medicine option, and when to seek local expert help. Write numbers as words so text-to-speech reads smoothly.",
      ].join(" ");

      const skillContext = buildSkillPromptContext(domain, subjectType, symptoms);
      const promptText = [
        `Category: ${domain === "crop" ? "Crop / Plant Health" : "Livestock / Animal Health"}`,
        `Species or Crop Type: ${subjectType}`,
        `Observed Symptoms: ${symptoms.length > 0 ? symptoms.join(", ") : "None selected (rely on photo)"}`,
        notes ? `Farmer Notes: ${notes}` : "",
        skillContext,
        imageBase64
          ? "A field photo is attached. Examine visual signs closely alongside the reported symptoms."
          : "No photo was provided; base the triage assessment carefully on the reported symptoms and species.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const userContent: Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string; detail: "auto" } }
      > = [];

      if (imageBase64) {
        userContent.push({
          type: "image_url",
          image_url: {
            url: `data:${imageMimeType};base64,${imageBase64.replace(/\s+/g, "")}`,
            detail: "auto",
          },
        });
      }
      userContent.push({ type: "text", text: promptText });

      const requestBody = {
        model: OPENAI_DIAGNOSIS_MODEL,
        temperature: 0.3,
        max_tokens: 1300,
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: userContent },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "agrocares_diagnosis",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                conditionName: {
                  type: "string",
                  description:
                    "Short bilingual name in Kinyarwanda and English (e.g., 'Kirabiranya / Late Blight').",
                },
                scientificName: {
                  type: "string",
                  description:
                    "Short botanical, pathogen, or veterinary name if known, or 'General Field Triage'.",
                },
                severity: {
                  type: "string",
                  enum: ["low", "moderate", "urgent"],
                },
                confidenceLabel: {
                  type: "string",
                  enum: ["High Match", "Likely Match", "Possible Match"],
                },
                plainSummary: {
                  type: "string",
                  description:
                    "Clear explanation in Kinyarwanda followed by English stating what is happening and why these signs appear.",
                },
                immediateActions: {
                  type: "array",
                  items: { type: "string" },
                  description:
                    "3 to 4 simple action steps written in Kinyarwanda and English ('Kinyarwanda / English').",
                },
                medicineAndTreatment: {
                  type: "array",
                  items: { type: "string" },
                  description:
                    "2 to 3 practical medicine or organic treatment options written in Kinyarwanda and English with safe dosing reminder.",
                },
                isolationAndPrevention: {
                  type: "array",
                  items: { type: "string" },
                  description:
                    "2 to 3 simple prevention steps written in Kinyarwanda and English to stop spread.",
                },
                whenToSeekHelp: {
                  type: "string",
                  description:
                    "Clear warning signs in both Kinyarwanda and English advising when to call a local vet or agronomist.",
                },
                spokenScript: {
                  type: "string",
                  description:
                    "Natural 75-115 word bilingual spoken summary in Kinyarwanda and English with zero markdown or symbols for audio playback.",
                },
              },
              required: [
                "conditionName",
                "scientificName",
                "severity",
                "confidenceLabel",
                "plainSummary",
                "immediateActions",
                "medicineAndTreatment",
                "isolationAndPrevention",
                "whenToSeekHelp",
                "spokenScript",
              ],
            },
          },
        },
      };

      let data: Awaited<ReturnType<typeof callOpenAiDiagnosis>> | null = null;
      let lastModelErr: unknown = null;
      for (const candidateModel of OPENAI_DIAGNOSIS_FALLBACK_MODELS) {
        try {
          data = await withRetry(
            () =>
              callOpenAiDiagnosis(apiKey, {
                ...requestBody,
                model: candidateModel,
              }),
            2
          );
          break;
        } catch (modelErr: unknown) {
          lastModelErr = modelErr;
          if (isQuotaExhaustedError(modelErr)) {
            throw modelErr;
          }
          const modelStatus = getErrorStatus(modelErr);
          const modelCode = modelErr instanceof OpenAiHttpError ? modelErr.code : undefined;
          // Try next fallback model on rate limit (429) or unavailable/unsupported model (404/403)
          if (
            modelStatus === 429 ||
            modelStatus === 404 ||
            modelCode === "model_not_found"
          ) {
            continue;
          }
          throw modelErr;
        }
      }

      if (!data) {
        throw lastModelErr || new Error("All OpenAI diagnosis models failed");
      }

      const choice = data.choices?.[0]?.message;
      const rawText = (choice?.content || "").trim();

      if (!rawText) {
        res.status(502).json({
          error:
            choice?.refusal ||
            "The diagnosis service returned an empty response. Please try again.",
        });
        return;
      }

      const parsed = extractJsonObject(rawText);
      const normalizedSeverity =
        parsed.severity === "urgent" || parsed.severity === "moderate" || parsed.severity === "low"
          ? parsed.severity
          : "moderate";
      const normalizedConfidence =
        parsed.confidenceLabel === "High Match" ||
        parsed.confidenceLabel === "Likely Match" ||
        parsed.confidenceLabel === "Possible Match"
          ? parsed.confidenceLabel
          : "Likely Match";

      res.json({
        conditionName: String(parsed.conditionName || "Field Health Assessment"),
        scientificName: String(parsed.scientificName || "Visual Triage"),
        severity: normalizedSeverity,
        confidenceLabel: normalizedConfidence,
        plainSummary: String(parsed.plainSummary || ""),
        immediateActions: Array.isArray(parsed.immediateActions)
          ? parsed.immediateActions.map(String).slice(0, 5)
          : [],
        medicineAndTreatment: Array.isArray(parsed.medicineAndTreatment)
          ? parsed.medicineAndTreatment.map(String).slice(0, 4)
          : [],
        isolationAndPrevention: Array.isArray(parsed.isolationAndPrevention)
          ? parsed.isolationAndPrevention.map(String).slice(0, 4)
          : [],
        whenToSeekHelp: String(parsed.whenToSeekHelp || ""),
        spokenScript: String(parsed.spokenScript || ""),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown diagnosis error";
      const status = getErrorStatus(err);
      const code = err instanceof OpenAiHttpError ? err.code : undefined;
      const errorType = err instanceof OpenAiHttpError ? err.errorType : undefined;
      console.error("AgroCares OpenAI /api/diagnose error:", status, code, errorType, message);

      if (status === 401 || code === "invalid_api_key") {
        res.status(401).json({
          error: "Your OpenAI API key could not be verified. Please check OPENAI_API_KEY in Settings > Secrets.",
          code: "INVALID_API_KEY",
        });
        return;
      }
      if (isQuotaExhaustedError(err)) {
        res.status(402).json({
          error:
            "Your OpenAI API key has no active quota or credits remaining. Please add billing/credits on platform.openai.com.",
          code: "INSUFFICIENT_QUOTA",
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error: "OpenAI rate limit reached right now. Wait a few seconds and tap Try Again.",
          code: "RATE_LIMITED",
        });
        return;
      }
      if (status === 400) {
        res.status(400).json({
          error:
            "The photo or notes could not be processed. Try taking a clearer photo or adjusting the signs.",
          code: "INVALID_INPUT",
        });
        return;
      }
      res.status(502).json({
        error: "Could not reach the OpenAI diagnosis service. Check your connection and tap Try Again.",
        code: "UPSTREAM_ERROR",
      });
    }
  });

  app.post("/api/speak", async (req, res) => {
    try {
      const apiKey = getOpenAiApiKey();
      if (!apiKey) {
        res.status(503).json({
          error: "Audio speech service requires OPENAI_API_KEY in Settings > Secrets.",
        });
        return;
      }

      const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 1800) : "";
      if (!text) {
        res.status(400).json({ error: "Missing text to speak." });
        return;
      }

      const base64Audio = await withRetry(() => callOpenAiSpeech(apiKey, text, 0.88));
      if (!base64Audio) {
        res.status(502).json({ error: "No audio returned by speech service." });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown speech error";
      const status = getErrorStatus(err);
      const code = err instanceof OpenAiHttpError ? err.code : undefined;
      console.error("AgroCares OpenAI /api/speak error:", status, code, message);

      if (status === 401 || code === "invalid_api_key") {
        res.status(401).json({ error: "Speech service requires a valid OpenAI API key." });
        return;
      }
      if (status === 429 || code === "insufficient_quota") {
        res.status(429).json({ error: "OpenAI speech service is busy or over quota right now." });
        return;
      }
      res.status(502).json({ error: "Could not generate spoken audio right now." });
    }
  });

  app.get("/api/instructions-audio", async (_req, res) => {
    const scriptRw =
      "Muraho neza muhinzi cyangwa mworozi. Kugira ngo AgroCares igufashe gusuzuma indwara neza, kurikiza aya mabwiriza yo gufotora: Icya mbere, jya ahantu hari urumuri rwiza rw'umunsi, wirinde igicucu cyijimye. Icya kabiri, egereza telefone hafi y'ikibabi kirwaye, uruti, cyangwa igice cy'itungo kirwaye nk'uruhu, amaso, cyangwa ibirenge. Icya gatatu, fata telefone neza idatigita kugira ngo ifoto igaragare neza kandi werekane igice kirwaye hamwe n'igice kizima.";
    const scriptEn =
      "Step one: take the photo in bright open daylight and avoid dark shadows. Step two: hold your phone steady one hand-span from the sick leaf, stem, skin, eye, or hoof. Step three: keep the camera still so spots look sharp, and show both sick and healthy areas.";

    const cachedAudioDir = path.resolve(__dirname, "public", "audio");
    const cachedAudioFile = path.join(cachedAudioDir, "photo-instructions-rw.wav");

    try {
      if (fs.existsSync(cachedAudioFile)) {
        const audioBase64 = fs.readFileSync(cachedAudioFile).toString("base64");
        res.json({
          audioBase64,
          mimeType: "audio/wav",
          cached: true,
          scriptRw,
          scriptEn,
        });
        return;
      }

      const apiKey = getOpenAiApiKey();
      if (!apiKey) {
        res.json({
          audioBase64: null,
          mimeType: "audio/wav",
          cached: false,
          scriptRw,
          scriptEn,
        });
        return;
      }

      const combinedScript = `${scriptRw} In English: ${scriptEn}`;
      const audioBase64 = await withRetry(() => callOpenAiSpeech(apiKey, combinedScript, 0.78));
      if (audioBase64) {
        try {
          fs.mkdirSync(cachedAudioDir, { recursive: true });
          fs.writeFileSync(cachedAudioFile, Buffer.from(audioBase64, "base64"));
        } catch (writeErr) {
          console.warn("Could not cache pre-recorded instruction audio:", writeErr);
        }
      }

      res.json({
        audioBase64: audioBase64 || null,
        mimeType: "audio/wav",
        cached: Boolean(audioBase64),
        scriptRw,
        scriptEn,
      });
    } catch (err: unknown) {
      console.warn("Pre-recorded instructions audio generation fallback:", err);
      res.json({
        audioBase64: null,
        mimeType: "audio/wav",
        cached: false,
        scriptRw,
        scriptEn,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Not built yet.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AgroCares server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
