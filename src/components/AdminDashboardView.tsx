import React, { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  addAdminRecord,
  loadAdminDashboardData,
  reviewDiagnosisAsAdmin,
  signOutAccount,
} from "../firebase";
import type { AdminRecord, DiagnosisStatus, FarmerProfile, SavedCase } from "../types";
import { AgroCaresLogo, AnimalEmblemIcon, CropEmblemIcon } from "./AgroIcons";
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  MapPinIcon,
  RefreshIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SignOutIcon,
  SpinnerIcon,
  UserPlusIcon,
  UsersGroupIcon,
} from "./UiIcons";

interface AdminDashboardViewProps {
  user: User;
  onGoToFarmerApp: () => void;
}

type AdminTab = "cases" | "farmers" | "admins";
type CaseFilter = "all" | "urgent" | "open" | "reviewed" | "crop" | "animal";

export function AdminDashboardView({
  user,
  onGoToFarmerApp,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("cases");
  const [caseFilter, setCaseFilter] = useState<CaseFilter>("all");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [diagnoses, setDiagnoses] = useState<SavedCase[]>([]);
  const [farmers, setFarmers] = useState<FarmerProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingCaseId, setSavingCaseId] = useState<string | null>(null);

  const [newAdminUid, setNewAdminUid] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [adminActionMsg, setAdminActionMsg] = useState("");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const data = await loadAdminDashboardData();
      setDiagnoses(data.diagnoses);
      setFarmers(data.farmers);
      setAdmins(data.admins);
      const initialNotes: Record<string, string> = {};
      data.diagnoses.forEach((d) => {
        initialNotes[d.id] = d.adminNote || "";
      });
      setDraftNotes(initialNotes);
    } catch {
      setErrorMsg("Could not load admin dashboard records. Tap Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const handleSaveReview = async (item: SavedCase, nextStatus: DiagnosisStatus) => {
    setSavingCaseId(item.id);
    setErrorMsg("");
    const note = draftNotes[item.id] ?? item.adminNote ?? "";
    try {
      await reviewDiagnosisAsAdmin(item.id, nextStatus, note);
      setDiagnoses((prev) =>
        prev.map((d) =>
          d.id === item.id ? { ...d, status: nextStatus, adminNote: note } : d
        )
      );
    } catch {
      setErrorMsg("Failed to save review update. Please try again.");
    } finally {
      setSavingCaseId(null);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingAdmin(true);
    setAdminActionMsg("");
    try {
      await addAdminRecord(user.uid, newAdminUid, newAdminEmail);
      setNewAdminUid("");
      setNewAdminEmail("");
      setAdminActionMsg("Administrator added successfully.");
      await fetchDashboard();
    } catch (err: unknown) {
      setAdminActionMsg(
        err instanceof Error ? err.message : "Could not add administrator."
      );
    } finally {
      setAddingAdmin(false);
    }
  };

  const filteredDiagnoses = diagnoses.filter((item) => {
    if (caseFilter === "urgent") return item.severity === "urgent";
    if (caseFilter === "open") return item.status !== "reviewed";
    if (caseFilter === "reviewed") return item.status === "reviewed";
    if (caseFilter === "crop") return item.domain === "crop";
    if (caseFilter === "animal") return item.domain === "animal";
    return true;
  });

  const urgentCount = diagnoses.filter((d) => d.severity === "urgent").length;
  const reviewedCount = diagnoses.filter((d) => d.status === "reviewed").length;

  const formatFarmerType = (type: FarmerProfile["farmerType"]) => {
    if (type === "crop") return "Umuhinzi (Crops)";
    if (type === "animal") return "Umworozi (Livestock)";
    return "Umuhinzi n' Umworozi";
  };

  return (
    <div className="min-h-dvh bg-cream text-ink flex flex-col">
      {/* Admin Top Header */}
      <header className="shrink-0 bg-ivory border-b border-sand-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <AgroCaresLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-display font-bold text-base sm:text-lg text-ink truncate">
                  AgroCares Admin
                </p>
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-sage text-forest text-xs font-bold">
                  /admin
                </span>
              </div>
              <p className="text-xs text-ink-muted truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToFarmerApp}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-forest text-white font-semibold text-xs sm:text-sm hover:bg-moss transition-colors cursor-pointer"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5 text-white" />
              <span>Farmer App</span>
            </button>

            <button
              type="button"
              onClick={() => signOutAccount()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-forest text-white font-semibold text-xs sm:text-sm hover:bg-moss transition-colors cursor-pointer"
            >
              <SignOutIcon className="w-3.5 h-3.5 text-white" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* KPI Overview Dashboard Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-ivory border border-sand-border rounded-2xl p-3.5 sm:p-4 shadow-sm flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Total Reports</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-ink tabular-nums mt-0.5">
                {diagnoses.length}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">Crop &amp; livestock</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-sage text-forest flex items-center justify-center shrink-0">
              <ClipboardCheckIcon className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-ivory border border-sand-border rounded-2xl p-3.5 sm:p-4 shadow-sm flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Urgent Alerts</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#B42323] tabular-nums mt-0.5">
                {urgentCount}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">Needs attention</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#FDE8E8] text-[#B42323] flex items-center justify-center shrink-0">
              <ShieldAlertIcon className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-ivory border border-sand-border rounded-2xl p-3.5 sm:p-4 shadow-sm flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Reviewed</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-forest tabular-nums mt-0.5">
                {reviewedCount}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">Verified cases</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#E4F3E8] text-[#156934] flex items-center justify-center shrink-0">
              <CheckCircleIcon className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-ivory border border-sand-border rounded-2xl p-3.5 sm:p-4 shadow-sm flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Farmers</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-ink tabular-nums mt-0.5">
                {farmers.length}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">Umuhinzi &amp; Umworozi</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-oat text-ink flex items-center justify-center shrink-0">
              <UsersGroupIcon className="w-5 h-5" />
            </div>
          </div>
        </section>

        {/* Dashboard Tabs + Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  key: "cases" as const,
                  label: `Reports (${diagnoses.length})`,
                  icon: ClipboardCheckIcon,
                },
                {
                  key: "farmers" as const,
                  label: `Farmers (${farmers.length})`,
                  icon: UsersGroupIcon,
                },
                {
                  key: "admins" as const,
                  label: "Admins",
                  icon: ShieldCheckIcon,
                },
              ]
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-full font-display font-bold text-sm transition-colors cursor-pointer ${
                    active
                      ? "bg-forest text-white"
                      : "bg-ivory border border-sand-border text-ink hover:bg-oat"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${active ? "text-white" : "text-forest"}`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => fetchDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-full bg-forest text-white font-semibold text-sm hover:bg-moss transition-colors cursor-pointer disabled:opacity-70"
          >
            <RefreshIcon
              className={`w-4 h-4 text-white ${loading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FDE8E8] border border-[#E8A5A5] px-4 py-3 text-sm font-medium text-[#8B1A1A]"
          >
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="bg-ivory border border-sand-border rounded-3xl p-10 text-center space-y-3">
            <SpinnerIcon className="w-7 h-7 animate-spin text-forest mx-auto" />
            <p className="text-sm sm:text-base font-medium text-ink-muted">
              Loading AgroCares dashboard...
            </p>
          </div>
        ) : activeTab === "cases" ? (
          <div className="space-y-3.5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: "all" as const, label: "All" },
                  { key: "urgent" as const, label: "Urgent" },
                  { key: "open" as const, label: "Open" },
                  { key: "reviewed" as const, label: "Reviewed" },
                  { key: "crop" as const, label: "Crops" },
                  { key: "animal" as const, label: "Animals" },
                ]
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setCaseFilter(f.key)}
                  className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    caseFilter === f.key
                      ? "bg-forest text-white"
                      : "bg-ivory border border-sand-border text-ink hover:bg-oat"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredDiagnoses.length === 0 ? (
              <div className="bg-ivory border border-sand-border rounded-3xl p-8 text-center text-sm sm:text-base text-ink-muted">
                No disease check records match this filter yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5">
                {filteredDiagnoses.map((item) => {
                  const isSaving = savingCaseId === item.id;
                  const dateStr = new Date(item.createdAt).toLocaleDateString(
                    undefined,
                    { month: "short", day: "numeric" }
                  );
                  return (
                    <article
                      key={item.id}
                      className="bg-ivory border border-sand-border rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm space-y-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-oat border border-sand-border flex items-center justify-center shrink-0">
                            {item.domain === "crop" ? (
                              <CropEmblemIcon className="w-6 h-6" />
                            ) : (
                              <AnimalEmblemIcon className="w-6 h-6" />
                            )}
                          </div>
                          <div>
                            <h2 className="font-display font-bold text-base sm:text-lg text-ink leading-snug">
                              {item.conditionName}
                            </h2>
                            <p className="text-xs sm:text-sm text-ink-muted">
                              {item.subjectType} · Farmer:{" "}
                              <span className="font-semibold text-ink">
                                {item.ownerName || "Farmer"}
                              </span>{" "}
                              · <span className="tabular-nums">{dateStr}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              item.severity === "urgent"
                                ? "bg-[#FDE8E8] border-[#E8A5A5] text-[#8B1A1A]"
                                : item.severity === "moderate"
                                  ? "bg-[#FEF3D6] border-[#E7C675] text-[#7A4304]"
                                  : "bg-[#E4F3E8] border-[#B2D8BC] text-[#124B27]"
                            }`}
                          >
                            {item.severity === "urgent" ? (
                              <ShieldAlertIcon className="w-3.5 h-3.5" />
                            ) : item.severity === "moderate" ? (
                              <AlertTriangleIcon className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircleIcon className="w-3.5 h-3.5" />
                            )}
                            <span>{item.severity.toUpperCase()}</span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              item.status === "reviewed"
                                ? "bg-sage border-[#B5C6E0] text-forest"
                                : "bg-oat border-sand-border text-ink"
                            }`}
                          >
                            {item.status === "reviewed" ? "Reviewed" : "Open"}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm sm:text-[15px] text-ink leading-relaxed">
                        {item.plainSummary}
                      </p>

                      {item.symptoms.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.symptoms.map((sym) => (
                            <span
                              key={sym}
                              className="px-2.5 py-1 rounded-full bg-cream border border-sand-border text-xs font-medium text-ink-muted"
                            >
                              {sym}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-3 border-t border-sand-border flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                        <input
                          type="text"
                          maxLength={500}
                          value={draftNotes[item.id] ?? ""}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Write specialist follow-up note..."
                          className="flex-1 rounded-full bg-cream border border-sand-border px-4 py-2 text-sm text-ink focus:border-forest focus:outline-none"
                        />

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            handleSaveReview(
                              item,
                              item.status === "reviewed" ? "open" : "reviewed"
                            )
                          }
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[42px] px-5 py-2 rounded-full bg-forest text-white font-display font-bold text-sm hover:bg-moss transition-colors whitespace-nowrap cursor-pointer disabled:opacity-70"
                        >
                          {isSaving ? (
                            <SpinnerIcon className="w-4 h-4 animate-spin text-white" />
                          ) : (
                            <CheckCircleIcon className="w-4 h-4 text-white" />
                          )}
                          <span>
                            {item.status === "reviewed"
                              ? "Update / Reopen"
                              : "Mark Reviewed"}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === "farmers" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {farmers.length === 0 ? (
              <div className="md:col-span-2 bg-ivory border border-sand-border rounded-3xl p-8 text-center text-sm sm:text-base text-ink-muted">
                No registered UMUHINZI N&apos; UMWOROZI accounts yet.
              </div>
            ) : (
              farmers.map((farmer) => {
                const joinedDate = farmer.createdAt
                  ? new Date(farmer.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                  : "";
                return (
                  <div
                    key={farmer.uid}
                    className="bg-ivory border border-sand-border rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-sage text-forest flex items-center justify-center shrink-0">
                        {farmer.farmerType === "animal" ? (
                          <AnimalEmblemIcon className="w-7 h-7" />
                        ) : (
                          <CropEmblemIcon className="w-7 h-7" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-base text-ink truncate">
                          {farmer.displayName}
                        </p>
                        <p className="text-xs sm:text-sm font-medium text-forest truncate">
                          {formatFarmerType(farmer.farmerType)}
                        </p>
                        {farmer.district && (
                          <p className="text-xs text-ink-muted inline-flex items-center gap-1 mt-0.5">
                            <MapPinIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{farmer.district}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {joinedDate && (
                      <span className="text-xs font-medium text-ink-muted tabular-nums shrink-0">
                        {joinedDate}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <form
              onSubmit={handleAddAdmin}
              className="lg:col-span-5 bg-ivory border border-sand-border rounded-3xl p-5 shadow-sm space-y-3.5"
            >
              <h2 className="font-display font-bold text-lg text-ink">
                Add Administrator
              </h2>
              <div className="space-y-1">
                <label
                  htmlFor="admin-uid"
                  className="block text-sm font-bold text-ink"
                >
                  User Auth UID
                </label>
                <input
                  id="admin-uid"
                  type="text"
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Paste Firebase Auth UID"
                  className="w-full rounded-2xl bg-cream border border-sand-border px-4 py-2 text-sm sm:text-base text-ink focus:border-forest focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="admin-email"
                  className="block text-sm font-bold text-ink"
                >
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Enter administrator email"
                  className="w-full rounded-2xl bg-cream border border-sand-border px-4 py-2 text-sm sm:text-base text-ink focus:border-forest focus:outline-none"
                />
              </div>

              {adminActionMsg && (
                <p className="text-sm font-medium text-forest">{adminActionMsg}</p>
              )}

              <button
                type="submit"
                disabled={addingAdmin}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-forest text-white font-display font-bold text-sm sm:text-base hover:bg-moss transition-colors cursor-pointer disabled:opacity-70"
              >
                {addingAdmin ? (
                  <SpinnerIcon className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <UserPlusIcon className="w-4 h-4 text-white" />
                )}
                <span>Grant Admin Access</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-ivory border border-sand-border rounded-3xl p-5 shadow-sm space-y-3">
              <h2 className="font-display font-bold text-lg text-ink">
                Authorized Administrators
              </h2>
              <div className="rounded-2xl bg-sage border border-[#B5C6E0] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-display font-bold text-sm sm:text-base text-ink">
                    Primary Owner Admin
                  </p>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    terangaeats221@gmail.com
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-forest text-white text-xs font-bold">
                  Active
                </span>
              </div>

              {admins.map((adm) => (
                <div
                  key={adm.uid}
                  className="rounded-2xl bg-cream border border-sand-border p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm sm:text-base text-ink truncate">
                      {adm.email}
                    </p>
                    <p className="text-xs font-mono text-ink-muted truncate">
                      UID: {adm.uid}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-forest text-white text-xs font-bold shrink-0">
                    Admin
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
