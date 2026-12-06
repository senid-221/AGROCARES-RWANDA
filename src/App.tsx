import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { AgroCaresLogo } from "./components/AgroIcons";
import {
  BookGuideIcon,
  BookmarkIcon,
  CloseIcon,
  MenuIcon,
  PlusCircleIcon,
  RefreshIcon,
  ShieldAlertIcon,
  SignOutIcon,
  SpinnerIcon,
  StethoscopeIcon,
} from "./components/UiIcons";
import { AdminDashboardView } from "./components/AdminDashboardView";
import { DiagnoseWorkspace } from "./components/DiagnoseWorkspace";
import { FieldGuideView } from "./components/FieldGuideView";
import { LoginView, type PendingSignupDraft } from "./components/LoginView";
import { SavedCasesView } from "./components/SavedCasesView";
import { SplashScreen } from "./components/SplashScreen";
import {
  type AuthSessionResult,
  deleteDiagnosisApi,
  fetchSessionState,
  loadFarmerDiagnosesApi,
  saveDiagnosisApi,
  signOutSession,
  subscribeSignOut,
  upsertFarmerProfileApi,
} from "./services/apiClient";
import type { AuthUser, FarmerProfile, SavedCase, TabKey } from "./types";
import {
  deleteCaseFromHistory,
  loadSavedCases,
  saveCaseToHistory,
} from "./utils/storage";

type AppRoute = "/" | "/admin";

function getRouteFromLocation(): AppRoute {
  if (typeof window === "undefined") return "/";
  return window.location.pathname.startsWith("/admin") ? "/admin" : "/";
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => getRouteFromLocation());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [farmerProfile, setFarmerProfile] = useState<FarmerProfile | null>(null);
  const [profileLoadError, setProfileLoadError] = useState<string>("");

  const [activeTab, setActiveTab] = useState<TabKey>("diagnose");
  const [savedCases, setSavedCases] = useState<SavedCase[]>(() => loadSavedCases());
  const [diagnoseResetSignal, setDiagnoseResetSignal] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const authSeqRef = useRef<number>(0);

  const navigateTo = useCallback((nextPath: AppRoute) => {
    if (typeof window !== "undefined" && window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setRoute(nextPath);
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(getRouteFromLocation());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const syncFarmerCasesFromNeon = useCallback(async (seq: number) => {
    const remoteCases = await loadFarmerDiagnosesApi().catch(() => []);
    if (authSeqRef.current !== seq) return;
    if (remoteCases.length > 0) {
      const localMap = new Map(loadSavedCases().map((c) => [c.id, c]));
      const merged = remoteCases.map((rc) => ({
        ...rc,
        thumbnailDataUrl: localMap.get(rc.id)?.thumbnailDataUrl,
      }));
      setSavedCases(merged);
    }
  }, []);

  const handleAuthSuccess = useCallback(
    async (
      session: AuthSessionResult,
      signupDraft: PendingSignupDraft | null
    ) => {
      const seq = ++authSeqRef.current;
      setUser(session.user);
      setIsAdmin(session.isAdmin);
      setProfileLoadError("");
      setRoleLoading(true);

      try {
        let activeProfile = session.profile;

        if (!activeProfile && signupDraft) {
          activeProfile = await upsertFarmerProfileApi({
            displayName:
              signupDraft.displayName.trim() ||
              session.user.displayName?.trim() ||
              "Umuhinzi",
            farmerType: signupDraft.farmerType,
            district: signupDraft.district,
          });
        }

        if (authSeqRef.current !== seq) return;
        setFarmerProfile(activeProfile);

        if (activeProfile) {
          await syncFarmerCasesFromNeon(seq);
        }
      } catch (err: unknown) {
        if (authSeqRef.current !== seq) return;
        setFarmerProfile(null);
        setProfileLoadError(
          err instanceof Error
            ? err.message
            : "Could not load your farmer profile."
        );
      } finally {
        if (authSeqRef.current === seq) {
          setRoleLoading(false);
        }
      }
    },
    [syncFarmerCasesFromNeon]
  );

  const retrySessionHydration = useCallback(async () => {
    const seq = ++authSeqRef.current;
    setRoleLoading(true);
    setProfileLoadError("");

    try {
      const session = await fetchSessionState();
      if (authSeqRef.current !== seq) return;
      setUser(session.user);
      setIsAdmin(session.isAdmin);
      setFarmerProfile(session.profile);
      if (session.profile) {
        await syncFarmerCasesFromNeon(seq);
      }
    } catch (err: unknown) {
      if (authSeqRef.current !== seq) return;
      setProfileLoadError(
        err instanceof Error
          ? err.message
          : "Could not connect to your AgroCares account."
      );
    } finally {
      if (authSeqRef.current === seq) {
        setRoleLoading(false);
      }
    }
  }, [syncFarmerCasesFromNeon]);

  useEffect(() => {
    return subscribeSignOut(() => {
      authSeqRef.current += 1;
      setUser(null);
      setIsAdmin(false);
      setFarmerProfile(null);
      setProfileLoadError("");
      setRoleLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const handleStartNewScan = () => {
    setDiagnoseResetSignal((n) => n + 1);
    setActiveTab("diagnose");
    setMobileMenuOpen(false);
  };

  const handleSelectTab = (tab: TabKey) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleCaseSaved = (entry: SavedCase) => {
    const updated = saveCaseToHistory(entry);
    setSavedCases(updated);

    if (user && farmerProfile) {
      void saveDiagnosisApi(entry, Boolean(entry.thumbnailDataUrl)).catch(
        (err) => {
          console.error("Failed to sync case to Neon:", err);
        }
      );
    }
  };

  const handleDeleteCase = (id: string) => {
    const updated = deleteCaseFromHistory(id);
    setSavedCases(updated);

    if (user) {
      void deleteDiagnosisApi(id).catch((err) => {
        console.error("Failed to delete case from Neon:", err);
      });
    }
  };

  const handleSignOut = () => {
    setMobileMenuOpen(false);
    signOutSession();
  };

  const renderMainContent = () => {
    if (roleLoading) {
      return (
        <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-6">
          <div className="text-center space-y-3">
            <AgroCaresLogo className="w-12 h-12 mx-auto" />
            <div className="inline-flex items-center gap-2 text-forest font-display font-bold text-lg">
              <SpinnerIcon className="w-5 h-5 animate-spin" />
              <span>Loading AgroCares...</span>
            </div>
          </div>
        </div>
      );
    }

    if (route === "/admin") {
      if (!user) {
        return (
          <LoginView
            mode="admin"
            user={null}
            onNavigateRoute={navigateTo}
            onAuthSuccess={handleAuthSuccess}
          />
        );
      }

      if (!isAdmin) {
        return (
          <LoginView
            mode="admin"
            user={user}
            isAdminDenied
            onNavigateRoute={navigateTo}
            onAuthSuccess={handleAuthSuccess}
          />
        );
      }

      return (
        <AdminDashboardView
          user={user}
          onGoToFarmerApp={() => navigateTo("/")}
        />
      );
    }

    if (!user) {
      return (
        <LoginView
          key="farmer-anon"
          mode="farmer"
          user={null}
          onNavigateRoute={navigateTo}
          onAuthSuccess={handleAuthSuccess}
        />
      );
    }

    if (profileLoadError) {
      return (
        <div className="min-h-dvh bg-cream text-ink flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-ivory border border-sand-border rounded-3xl p-5 sm:p-7 shadow-sm space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#FDE8E8] text-[#8B1A1A] mx-auto flex items-center justify-center">
              <ShieldAlertIcon className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display font-bold text-xl text-ink">
                Account Connection Issue
              </h1>
              <p className="text-sm text-ink-muted leading-snug">
                {profileLoadError}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void retrySessionHydration()}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-forest text-white font-display font-bold text-sm hover:bg-moss transition-colors cursor-pointer"
              >
                <RefreshIcon className="w-4 h-4 text-white" />
                <span>Try Again</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-oat border border-sand-border text-ink font-display font-bold text-sm hover:bg-sage transition-colors cursor-pointer"
              >
                <SignOutIcon className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!farmerProfile) {
      return (
        <LoginView
          key={`farmer-setup-${user.uid}`}
          mode="farmer"
          user={user}
          needsProfileSetup
          onNavigateRoute={navigateTo}
          onProfileSaved={(saved) => setFarmerProfile(saved)}
        />
      );
    }

    const farmerBadgeLabel =
      farmerProfile.farmerType === "crop"
        ? "Umuhinzi"
        : farmerProfile.farmerType === "animal"
          ? "Umworozi"
          : "Umuhinzi n' Umworozi";

    return (
      <div className="h-dvh overflow-hidden bg-cream text-ink flex flex-col">
        {/* Clean 3-Zone Top Navigation Bar */}
        <header className="shrink-0 z-30 bg-ivory/95 backdrop-blur-md border-b border-sand-border">
          <div className="max-w-5xl mx-auto px-5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 md:gap-8">
            {/* Zone 1: Single-line Brand Logo + Wordmark */}
            <button
              type="button"
              onClick={handleStartNewScan}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AgroCaresLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
              <span className="font-display font-bold text-base sm:text-lg tracking-tight text-ink whitespace-nowrap">
                AgroCares
              </span>
            </button>

            {/* Zone 2: Desktop Navigation Links */}
            <nav
              aria-label="Main navigation"
              className="hidden md:flex items-center gap-6 text-base font-semibold"
            >
              <button
                type="button"
                onClick={() => handleSelectTab("diagnose")}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === "diagnose"
                    ? "text-forest border-b-2 border-forest"
                    : "text-ink-muted hover:text-forest"
                }`}
              >
                Diagnose
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab("saved")}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === "saved"
                    ? "text-forest border-b-2 border-forest"
                    : "text-ink-muted hover:text-forest"
                }`}
              >
                Saved Cases ({savedCases.length})
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab("guide")}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === "guide"
                    ? "text-forest border-b-2 border-forest"
                    : "text-ink-muted hover:text-forest"
                }`}
              >
                Photo Guide
              </button>
            </nav>

            {/* Zone 3: New Check Pill + Icon-only Menu on Mobile / Sign Out on Desktop */}
            <div className="flex items-center gap-2 mr-1 md:mr-0 shrink-0">
              <button
                type="button"
                onClick={handleStartNewScan}
                className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3.5 sm:px-4 py-1.5 rounded-full bg-forest text-white font-display font-semibold text-sm hover:bg-moss transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlusCircleIcon className="w-4 h-4 text-white" />
                <span>New Check</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="hidden md:inline-flex items-center gap-1.5 min-h-[42px] px-4 py-1.5 rounded-full bg-forest text-white font-semibold text-sm hover:bg-moss transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SignOutIcon className="w-4 h-4 text-white" />
                <span>Sign Out</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((open) => !open)}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-menu-drawer"
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full text-ink hover:text-forest transition-colors active:scale-[0.95] shrink-0 cursor-pointer"
              >
                {mobileMenuOpen ? (
                  <CloseIcon className="w-6 h-6" />
                ) : (
                  <MenuIcon className="w-6 h-6" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div
            className="md:hidden fixed inset-0 z-50 bg-ink/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              id="mobile-menu-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile menu"
              onClick={(e) => e.stopPropagation()}
              className="bg-ivory border-b border-sand-border rounded-b-3xl px-5 pt-4 pb-5 shadow-lg space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AgroCaresLogo className="w-8 h-8 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-display font-bold text-base text-ink truncate">
                      {farmerProfile.displayName}
                    </p>
                    <p className="text-xs font-semibold text-forest truncate">
                      {farmerBadgeLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full text-ink hover:text-forest transition-colors cursor-pointer"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              <nav aria-label="Mobile menu links" className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleSelectTab("diagnose")}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-full border font-display font-bold text-[15px] flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === "diagnose"
                      ? "bg-forest border-forest text-white"
                      : "bg-cream border-sand-border text-ink hover:bg-oat"
                  }`}
                >
                  <StethoscopeIcon className="w-4 h-4 shrink-0" />
                  <span>Check Disease</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab("saved")}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-full border font-display font-bold text-[15px] flex items-center justify-between transition-colors cursor-pointer ${
                    activeTab === "saved"
                      ? "bg-forest border-forest text-white"
                      : "bg-cream border-sand-border text-ink hover:bg-oat"
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <BookmarkIcon className="w-4 h-4 shrink-0" />
                    <span>Saved Cases</span>
                  </span>
                  <span className="text-sm tabular-nums opacity-90">
                    {savedCases.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab("guide")}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-full border font-display font-bold text-[15px] flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === "guide"
                      ? "bg-forest border-forest text-white"
                      : "bg-cream border-sand-border text-ink hover:bg-oat"
                  }`}
                >
                  <BookGuideIcon className="w-4 h-4 shrink-0" />
                  <span>Photo Guide</span>
                </button>
              </nav>

              <div className="pt-2 border-t border-sand-border grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleStartNewScan}
                  className="w-full inline-flex min-h-[44px] px-4 py-2 rounded-full bg-forest text-white font-display font-bold text-sm hover:bg-moss transition-colors items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PlusCircleIcon className="w-4 h-4 text-white" />
                  <span>New Check</span>
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex min-h-[44px] px-4 py-2 rounded-full bg-forest text-white font-display font-bold text-sm hover:bg-moss transition-colors items-center justify-center gap-1.5 cursor-pointer"
                >
                  <SignOutIcon className="w-4 h-4 text-white" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 min-h-0 overflow-y-auto w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-6">
          {activeTab === "diagnose" && (
            <DiagnoseWorkspace
              savedCount={savedCases.length}
              onCaseSaved={handleCaseSaved}
              onGoToSaved={() => setActiveTab("saved")}
              resetSignal={diagnoseResetSignal}
            />
          )}

          {activeTab === "saved" && (
            <SavedCasesView
              cases={savedCases}
              onDeleteCase={handleDeleteCase}
              onStartNewCheck={handleStartNewScan}
            />
          )}

          {activeTab === "guide" && (
            <FieldGuideView onStartCheck={handleStartNewScan} />
          )}
        </main>

        {/* Quiet Desktop Footer */}
        <footer className="hidden md:block shrink-0 border-t border-sand-border bg-oat/50">
          <div className="max-w-5xl mx-auto px-6 lg:px-8 py-3.5 flex items-center justify-between text-sm text-ink-muted">
            <span>
              AgroCares · {farmerProfile.displayName} ({farmerBadgeLabel})
            </span>
            <span>
              Always consult a local veterinarian or agronomist for severe outbreaks.
            </span>
          </div>
        </footer>

        {/* Ergonomic Mobile Thumb-Zone Bottom Tab Bar */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden shrink-0 z-40 bg-ivory/95 backdrop-blur-md border-t border-sand-border"
        >
          <div className="grid grid-cols-3 h-14 items-center px-2">
            <button
              type="button"
              onClick={() => setActiveTab("diagnose")}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-colors cursor-pointer ${
                activeTab === "diagnose" ? "text-forest font-bold" : "text-ink-muted"
              }`}
            >
              <StethoscopeIcon className="w-5 h-5" />
              <span className="text-xs leading-none">Diagnose</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("saved")}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-colors cursor-pointer ${
                activeTab === "saved" ? "text-forest font-bold" : "text-ink-muted"
              }`}
            >
              <BookmarkIcon className="w-5 h-5" />
              <span className="text-xs leading-none tabular-nums">
                Saved ({savedCases.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("guide")}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-colors cursor-pointer ${
                activeTab === "guide" ? "text-forest font-bold" : "text-ink-muted"
              }`}
            >
              <BookGuideIcon className="w-5 h-5" />
              <span className="text-xs leading-none">Guide</span>
            </button>
          </div>
        </nav>
      </div>
    );
  };

  return (
    <>
      <AnimatePresence>
        {showSplash && (
          <SplashScreen onComplete={() => setShowSplash(false)} />
        )}
      </AnimatePresence>
      {renderMainContent()}
    </>
  );
}
