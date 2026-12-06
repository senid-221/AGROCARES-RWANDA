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

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "agrocares",
      provider: "openai",
      aiConfigured: Boolean(getOpenAiApiKey()),
    });
  });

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
