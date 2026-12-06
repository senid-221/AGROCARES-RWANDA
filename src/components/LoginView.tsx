import React, { useEffect, useState } from "react";
import {
  type AuthSessionResult,
  signInWithGooglePopup,
  signOutSession,
  upsertFarmerProfileApi,
} from "../services/apiClient";
import type { AuthUser, FarmerProfile, FarmerType } from "../types";
import { AgroCaresLogo, AnimalEmblemIcon, CropEmblemIcon } from "./AgroIcons";
import {
  ArrowRightIcon,
  CheckMarkIcon,
  GoogleLogoIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SignOutIcon,
  SpinnerIcon,
  UserCheckIcon,
} from "./UiIcons";

export interface PendingSignupDraft {
  displayName: string;
  farmerType: FarmerType;
  district: string;
}

interface LoginViewProps {
  mode: "farmer" | "admin";
  user: AuthUser | null;
  needsProfileSetup?: boolean;
  isAdminDenied?: boolean;
  onNavigateRoute: (path: "/" | "/admin") => void;
  onAuthSuccess?: (
    session: AuthSessionResult,
    signupDraft: PendingSignupDraft | null
  ) => void;
  onProfileSaved?: (profile: FarmerProfile) => void;
}

export function LoginView({
  mode,
  user,
  needsProfileSetup = false,
  isAdminDenied = false,
  onNavigateRoute,
  onAuthSuccess,
  onProfileSaved,
}: LoginViewProps) {
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [displayName, setDisplayName] = useState(
    user?.displayName?.trim() || ""
  );
  const [farmerType, setFarmerType] = useState<FarmerType>("both");
  const [district, setDistrict] = useState("");

  useEffect(() => {
    setErrorMsg("");
    const googleName = user?.displayName?.trim() || "";
    if (googleName) {
      setDisplayName((prev) => (prev.trim() ? prev : googleName));
    }
  }, [user?.uid, user?.displayName, needsProfileSetup, mode]);

  const handleGoogleLogin = async () => {
    setBusy(true);
    setErrorMsg("");
    const draft: PendingSignupDraft | null =
      mode === "farmer" && authTab === "signup"
        ? {
            displayName: displayName.trim(),
            farmerType,
            district: district.trim(),
          }
        : null;

    try {
      const session = await signInWithGooglePopup();
      onAuthSuccess?.(session, draft);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not complete Google sign-in. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    setBusy(true);
    setErrorMsg("");
    try {
      signOutSession();
      const session = await signInWithGooglePopup();
      onAuthSuccess?.(session, null);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not switch Google account. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = displayName.trim();
    if (!cleanName) {
      setErrorMsg("Please enter your name to finish signing up.");
      return;
    }

    setBusy(true);
    setErrorMsg("");
    try {
      const saved = await upsertFarmerProfileApi({
        displayName: cleanName,
        farmerType,
        district,
      });
      onProfileSaved?.(saved);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not save your profile right now. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  if (mode === "admin" && user && isAdminDenied) {
    return (
      <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-ivory border border-sand-border rounded-3xl p-5 sm:p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2">
              <AgroCaresLogo className="w-8 h-8 shrink-0" />
              <span className="font-display font-bold text-lg text-ink">
                AgroCares Admin
              </span>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#FDE8E8] border border-[#E8A5A5] text-[#8B1A1A] text-xs font-bold">
              /admin
            </span>
          </div>

          <div className="rounded-2xl bg-[#FDE8E8] border border-[#E8A5A5] p-4 flex items-start gap-3 text-[#8B1A1A]">
            <ShieldAlertIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-display font-bold text-base">
                Admin Access Required
              </p>
              <p className="text-sm leading-snug">
                The account <span className="font-semibold">{user.email}</span> is registered as a user, not an administrator.
              </p>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-sm font-medium text-[#8B1A1A]">
              {errorMsg}
            </p>
          )}

          <div className="space-y-3 pt-1">
            <div className="flex justify-center py-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleSwitchAccount}
                className="inline-flex items-center justify-center gap-2.5 bg-transparent border-0 p-1 text-ink hover:text-forest font-display font-bold text-[15px] sm:text-base transition-colors cursor-pointer disabled:opacity-70"
              >
                {busy ? (
                  <SpinnerIcon className="w-5 h-5 animate-spin text-forest" />
                ) : (
                  <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                )}
                <span>Sign in with Admin Google Account</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigateRoute("/")}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[48px] px-5 py-2.5 rounded-full bg-forest text-white font-semibold text-[15px] sm:text-base hover:bg-moss transition-colors cursor-pointer"
            >
              <span>Go to UMUHINZI N&apos; UMWOROZI</span>
              <ArrowRightIcon className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "farmer" && user && needsProfileSetup) {
    return (
      <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-4 sm:p-6">
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg w-full bg-ivory border border-sand-border rounded-3xl p-5 sm:p-7 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AgroCaresLogo className="w-8 h-8 shrink-0" />
              <div>
                <p className="font-display font-bold text-base sm:text-lg text-ink leading-tight">
                  Complete Sign Up
                </p>
                <p className="text-xs text-ink-muted">
                  Signed in as {user.email || "Google user"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => signOutSession()}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-forest text-white font-semibold text-sm hover:bg-moss transition-colors cursor-pointer shrink-0"
            >
              <SignOutIcon className="w-4 h-4 text-white" />
              <span>Sign Out</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="farmer-name"
              className="block font-display font-bold text-sm sm:text-base text-ink"
            >
              Your Name
            </label>
            <input
              id="farmer-name"
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full rounded-2xl bg-cream border border-sand-border px-4 py-2.5 text-[15px] sm:text-base text-ink focus:border-forest focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <span className="block font-display font-bold text-sm sm:text-base text-ink">
              What do you farm?
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    key: "crop" as const,
                    title: "Umuhinzi",
                    subtitle: "Crops",
                  },
                  {
                    key: "animal" as const,
                    title: "Umworozi",
                    subtitle: "Livestock",
                  },
                  {
                    key: "both" as const,
                    title: "Byombi",
                    subtitle: "Crops & Livestock",
                  },
                ]
              ).map((option) => {
                const selected = farmerType === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFarmerType(option.key)}
                    className={`rounded-2xl border p-3 text-left flex items-center justify-between sm:flex-col sm:items-start gap-2 transition-colors cursor-pointer ${
                      selected
                        ? "bg-forest border-forest text-white"
                        : "bg-cream border-sand-border text-ink hover:bg-oat"
                    }`}
                  >
                    <div>
                      <p className="font-display font-bold text-[15px] leading-tight">
                        {option.title}
                      </p>
                      <p
                        className={`text-xs mt-0.5 ${
                          selected ? "text-white/85" : "text-ink-muted"
                        }`}
                      >
                        {option.subtitle}
                      </p>
                    </div>
                    {selected && (
                      <CheckMarkIcon className="w-4 h-4 text-white shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="farmer-district"
              className="block font-display font-bold text-sm sm:text-base text-ink"
            >
              District / Sector (Optional)
            </label>
            <input
              id="farmer-district"
              type="text"
              maxLength={80}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="Enter district or sector"
              className="w-full rounded-2xl bg-cream border border-sand-border px-4 py-2.5 text-[15px] sm:text-base text-ink focus:border-forest focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-sm font-medium text-[#8B1A1A]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[50px] px-6 py-2.5 rounded-full bg-forest text-white font-display font-bold text-base hover:bg-moss transition-colors cursor-pointer disabled:opacity-70"
          >
            {busy ? (
              <SpinnerIcon className="w-4 h-4 animate-spin text-white" />
            ) : (
              <UserCheckIcon className="w-4 h-4 text-white" />
            )}
            <span>Save &amp; Continue</span>
          </button>
        </form>
      </div>
    );
  }

  const isAdminMode = mode === "admin";

  return (
    <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full bg-ivory border border-sand-border rounded-3xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-br from-[#0B0E14] via-[#102E6B] to-[#1453B8] text-white px-5 py-5 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-white mx-auto flex items-center justify-center shadow-sm">
            {isAdminMode ? (
              <ShieldCheckIcon className="w-7 h-7 text-forest" />
            ) : (
              <AgroCaresLogo className="w-8 h-8" />
            )}
          </div>

          <h1 className="font-display font-extrabold text-xl sm:text-2xl leading-tight text-white">
            {isAdminMode ? "AgroCares Admin" : "UMUHINZI N' UMWOROZI"}
          </h1>
          <p className="text-sm text-white/90 leading-snug">
            {isAdminMode
              ? "Sign in to review farmer cases, urgent alerts, and livestock reports."
              : "Log in or sign up to check crop and animal diseases."}
          </p>
        </div>

        <div className="p-5 space-y-4">
          {!isAdminMode && (
            <div
              role="tablist"
              aria-label="Account mode"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-oat border border-sand-border"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "login"}
                onClick={() => {
                  setAuthTab("login");
                  setErrorMsg("");
                }}
                className={`min-h-[38px] rounded-full font-display font-bold text-sm transition-colors cursor-pointer ${
                  authTab === "login"
                    ? "bg-forest text-white shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "signup"}
                onClick={() => {
                  setAuthTab("signup");
                  setErrorMsg("");
                }}
                className={`min-h-[38px] rounded-full font-display font-bold text-sm transition-colors cursor-pointer ${
                  authTab === "signup"
                    ? "bg-forest text-white shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {!isAdminMode && authTab === "login" && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-oat/70 border border-sand-border p-3 flex items-center gap-2.5">
                <CropEmblemIcon className="w-7 h-7 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-ink truncate">
                    Umuhinzi
                  </p>
                  <p className="text-xs text-ink-muted truncate">Crop Check</p>
                </div>
              </div>
              <div className="rounded-2xl bg-oat/70 border border-sand-border p-3 flex items-center gap-2.5">
                <AnimalEmblemIcon className="w-7 h-7 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-ink truncate">
                    Umworozi
                  </p>
                  <p className="text-xs text-ink-muted truncate">Animal Check</p>
                </div>
              </div>
            </div>
          )}

          {!isAdminMode && authTab === "signup" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="signup-name"
                  className="block font-display font-bold text-xs sm:text-sm text-ink"
                >
                  Your Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-2xl bg-cream border border-sand-border px-3.5 py-2 text-sm sm:text-[15px] text-ink focus:border-forest focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block font-display font-bold text-xs sm:text-sm text-ink">
                  What do you farm?
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "crop" as const, label: "Umuhinzi" },
                      { key: "animal" as const, label: "Umworozi" },
                      { key: "both" as const, label: "Byombi" },
                    ]
                  ).map((option) => {
                    const selected = farmerType === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setFarmerType(option.key)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-xs sm:text-sm font-display font-bold transition-colors cursor-pointer ${
                          selected
                            ? "bg-forest border-forest text-white"
                            : "bg-cream border-sand-border text-ink hover:bg-oat"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="signup-district"
                  className="block font-display font-bold text-xs sm:text-sm text-ink"
                >
                  District / Sector (Optional)
                </label>
                <input
                  id="signup-district"
                  type="text"
                  maxLength={80}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Enter district or sector"
                  className="w-full rounded-2xl bg-cream border border-sand-border px-3.5 py-2 text-sm sm:text-[15px] text-ink focus:border-forest focus:outline-none"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-[#FDE8E8] border border-[#E8A5A5] px-4 py-3 text-sm font-medium text-[#8B1A1A]"
            >
              {errorMsg}
            </div>
          )}

          <div className="pt-1 flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="inline-flex items-center justify-center gap-2.5 bg-transparent border-0 px-2 py-1.5 text-ink hover:text-forest font-display font-bold text-base transition-colors cursor-pointer disabled:opacity-70"
            >
              {busy ? (
                <SpinnerIcon className="w-5 h-5 animate-spin text-forest" />
              ) : (
                <GoogleLogoIcon className="w-5 h-5 shrink-0" />
              )}
              <span>
                {isAdminMode ? "Sign in with Google" : "Continue with Google"}
              </span>
            </button>

            {!isAdminMode && (
              <p className="text-xs text-ink-muted text-center">
                {authTab === "login"
                  ? "New farmer? Switch to Sign Up above to create your profile."
                  : "Continue with Google to finish creating your AgroCares account."}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
