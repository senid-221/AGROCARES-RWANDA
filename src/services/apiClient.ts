import type {
  AdminRecord,
  AuthUser,
  DiagnosisStatus,
  FarmerProfile,
  FarmerType,
  SavedCase,
} from "../types";

export interface AuthSessionResult {
  token: string;
  user: AuthUser;
  profile: FarmerProfile | null;
  isAdmin: boolean;
}

// Keep Bearer session token strictly in JS memory (never localStorage or sessionStorage)
let memoryAuthToken: string | null = null;

type SignOutListener = () => void;
const signOutListeners = new Set<SignOutListener>();

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function subscribeSignOut(listener: SignOutListener): () => void {
  signOutListeners.add(listener);
  return () => {
    signOutListeners.delete(listener);
  };
}

export function signOutSession(): void {
  memoryAuthToken = null;
  signOutListeners.forEach((listener) => listener());
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  requireToken = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (
    options.body &&
    !headers.has("Content-Type") &&
    typeof options.body === "string"
  ) {
    headers.set("Content-Type", "application/json");
  }

  if (requireToken) {
    if (!memoryAuthToken) {
      throw new Error("Please sign in with Google to continue.");
    }
    headers.set("Authorization", `Bearer ${memoryAuthToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & T;

  if (!response.ok) {
    if (response.status === 401 && requireToken) {
      signOutSession();
    }
    throw new Error(
      data?.error || `Request failed (${response.status}). Please try again.`
    );
  }

  return data;
}

export async function signInWithGooglePopup(): Promise<AuthSessionResult> {
  if (typeof window === "undefined") {
    throw new Error("Google sign-in is only available in the browser.");
  }

  // Open popup synchronously on click to avoid browser popup blockers
  const width = 520;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    "about:blank",
    "agrocares_google_auth",
    `width=${width},height=${height},left=${left},top=${top},popup=yes,noopener=no`
  );

  if (!popup) {
    throw new Error(
      "Your browser blocked the Google login popup. Please allow popups for this site and tap Continue with Google again."
    );
  }

  try {
    const redirectUri = `${window.location.origin}/auth/callback`;
    const authUrlResp = await apiFetch<{ url: string; mode: string }>(
      `/api/auth/google/url?redirectUri=${encodeURIComponent(redirectUri)}`,
      { method: "GET" },
      false
    );

    popup.location.href = authUrlResp.url;

    return await new Promise<AuthSessionResult>((resolve, reject) => {
      let settled = false;
      let pollId: number | null = null;
      let closeGraceId: number | null = null;

      const cleanup = () => {
        window.removeEventListener("message", handleMessage);
        if (pollId !== null) window.clearInterval(pollId);
        if (closeGraceId !== null) window.clearTimeout(closeGraceId);
      };

      const finishResolve = (session: AuthSessionResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        setAuthToken(session.token);
        resolve(session);
      };

      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          if (!popup.closed) popup.close();
        } catch {
          // Ignore cross-origin window close errors
        }
        reject(err);
      };

      const handleMessage = async (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        const payload = event.data as
          | {
              type?: string;
              token?: string;
              user?: AuthUser;
              profile?: FarmerProfile | null;
              isAdmin?: boolean;
              idToken?: string;
              state?: string;
              error?: string;
            }
          | null
          | undefined;

        if (!payload || typeof payload !== "object") return;

        if (payload.type === "OAUTH_AUTH_ERROR") {
          finishReject(
            new Error(payload.error || "Google sign-in did not complete.")
          );
          return;
        }

        if (
          payload.type === "OAUTH_AUTH_SUCCESS" &&
          payload.token &&
          payload.user
        ) {
          finishResolve({
            token: payload.token,
            user: payload.user,
            profile: payload.profile ?? null,
            isAdmin: Boolean(payload.isAdmin),
          });
          return;
        }

        if (
          payload.type === "OAUTH_GOOGLE_ID_TOKEN" &&
          payload.idToken &&
          payload.state
        ) {
          if (closeGraceId !== null) {
            window.clearTimeout(closeGraceId);
            closeGraceId = null;
          }
          try {
            const session = await apiFetch<AuthSessionResult>(
              "/api/auth/google/token",
              {
                method: "POST",
                body: JSON.stringify({
                  idToken: payload.idToken,
                  state: payload.state,
                }),
              },
              false
            );
            finishResolve(session);
          } catch (err) {
            finishReject(
              err instanceof Error
                ? err
                : new Error("Could not verify your Google account.")
            );
          }
        }
      };

      window.addEventListener("message", handleMessage);

      pollId = window.setInterval(() => {
        if (popup.closed && !settled && closeGraceId === null) {
          closeGraceId = window.setTimeout(() => {
            finishReject(
              new Error("Google sign-in window was closed before completing.")
            );
          }, 800);
        }
      }, 400);
    });
  } catch (err) {
    try {
      if (!popup.closed) popup.close();
    } catch {
      // Ignore close error
    }
    throw err;
  }
}

export async function fetchSessionState(): Promise<{
  user: AuthUser;
  profile: FarmerProfile | null;
  isAdmin: boolean;
}> {
  return apiFetch("/api/auth/session", { method: "GET" }, true);
}

export async function upsertFarmerProfileApi(input: {
  displayName: string;
  farmerType: FarmerType;
  district: string;
}): Promise<FarmerProfile> {
  const data = await apiFetch<{ profile: FarmerProfile }>("/api/profile", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.profile;
}

export async function loadFarmerDiagnosesApi(): Promise<SavedCase[]> {
  const data = await apiFetch<{ cases: SavedCase[] }>("/api/diagnoses", {
    method: "GET",
  });
  return data.cases || [];
}

export async function saveDiagnosisApi(
  savedCase: SavedCase,
  hasPhoto: boolean
): Promise<SavedCase> {
  const data = await apiFetch<{ savedCase: SavedCase }>("/api/diagnoses", {
    method: "POST",
    body: JSON.stringify({
      ...savedCase,
      hasPhoto,
      thumbnailDataUrl: undefined,
    }),
  });
  return data.savedCase;
}

export async function deleteDiagnosisApi(caseId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/diagnoses/${encodeURIComponent(caseId)}`,
    { method: "DELETE" }
  );
}

export async function loadAdminDashboardDataApi(): Promise<{
  diagnoses: SavedCase[];
  farmers: FarmerProfile[];
  admins: AdminRecord[];
}> {
  return apiFetch("/api/admin/dashboard", { method: "GET" });
}

export async function reviewDiagnosisAsAdminApi(
  diagnosisId: string,
  status: DiagnosisStatus,
  adminNote: string
): Promise<SavedCase> {
  const data = await apiFetch<{ updated: SavedCase }>(
    `/api/admin/diagnoses/${encodeURIComponent(diagnosisId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ status, adminNote }),
    }
  );
  return data.updated;
}

export async function addAdminRecordApi(
  targetUid: string,
  targetEmail: string
): Promise<AdminRecord> {
  const data = await apiFetch<{ admin: AdminRecord }>("/api/admin/admins", {
    method: "POST",
    body: JSON.stringify({
      uid: targetUid.trim(),
      email: targetEmail.trim().toLowerCase(),
    }),
  });
  return data.admin;
}
