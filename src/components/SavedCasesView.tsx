import React, { useState } from "react";
import type { SavedCase } from "../types";
import { AnimalEmblemIcon, CropEmblemIcon } from "./AgroIcons";
import { DiagnosisResultView } from "./DiagnosisResultView";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  PlusCircleIcon,
  ShieldAlertIcon,
  TrashIcon,
} from "./UiIcons";

interface SavedCasesViewProps {
  cases: SavedCase[];
  onDeleteCase: (id: string) => void;
  onStartNewCheck: () => void;
}

type FilterKind = "all" | "crop" | "animal";

export function SavedCasesView({
  cases,
  onDeleteCase,
  onStartNewCheck,
}: SavedCasesViewProps) {
  const [filter, setFilter] = useState<FilterKind>("all");
  const [selectedCase, setSelectedCase] = useState<SavedCase | null>(null);

  if (selectedCase) {
    return (
      <DiagnosisResultView
        diagnosis={selectedCase}
        onStartAnother={onStartNewCheck}
        onOpenSaved={() => setSelectedCase(null)}
        backLabel="All Saved Cases"
      />
    );
  }

  const cropCount = cases.filter((c) => c.domain === "crop").length;
  const animalCount = cases.filter((c) => c.domain === "animal").length;
  const reviewedCount = cases.filter((c) => c.status === "reviewed").length;

  const filtered = cases.filter((item) =>
    filter === "all" ? true : item.domain === filter
  );

  const renderSeverityLabel = (severity: SavedCase["severity"]) => {
    if (severity === "urgent") {
      return (
        <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#9E2A2B]">
          <ShieldAlertIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>Urgent</span>
        </span>
      );
    }
    if (severity === "moderate") {
      return (
        <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#9A5204]">
          <AlertTriangleIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>Monitor</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#156934]">
        <CheckCircleIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        <span>Routine</span>
      </span>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink">
            Farm Health Dashboard
          </h1>
          <p className="text-sm sm:text-base text-ink-muted">
            Saved crop and livestock checks with treatment steps and specialist feedback.
          </p>
        </div>

        {/* Interactive Filter Pills */}
        <div className="flex items-center gap-2">
          {(
            [
              { key: "all", label: "All" },
              { key: "crop", label: "Crops" },
              { key: "animal", label: "Animals" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full font-bold text-sm transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.key
                  ? "bg-forest text-white"
                  : "bg-oat border border-sand-border text-ink hover:bg-sage"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Farmer KPI Dashboard Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="bg-ivory border border-sand-border rounded-2xl p-3 sm:p-4 shadow-sm flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Total Checks</p>
            <p className="font-display font-extrabold text-xl sm:text-2xl text-ink tabular-nums mt-0.5">
              {cases.length}
            </p>
          </div>
          <div className="w-8 h-8 rounded-xl bg-sage text-forest flex items-center justify-center shrink-0">
            <ClipboardCheckIcon className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-ivory border border-sand-border rounded-2xl p-3 sm:p-4 shadow-sm flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Crops</p>
            <p className="font-display font-extrabold text-xl sm:text-2xl text-forest tabular-nums mt-0.5">
              {cropCount}
            </p>
          </div>
          <CropEmblemIcon className="w-8 h-8 shrink-0" />
        </div>

        <div className="bg-ivory border border-sand-border rounded-2xl p-3 sm:p-4 shadow-sm flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Livestock</p>
            <p className="font-display font-extrabold text-xl sm:text-2xl text-ink tabular-nums mt-0.5">
              {animalCount}
            </p>
          </div>
          <AnimalEmblemIcon className="w-8 h-8 shrink-0" />
        </div>

        <div className="bg-ivory border border-sand-border rounded-2xl p-3 sm:p-4 shadow-sm flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Reviewed</p>
            <p className="font-display font-extrabold text-xl sm:text-2xl text-forest tabular-nums mt-0.5">
              {reviewedCount}
            </p>
          </div>
          <div className="w-8 h-8 rounded-xl bg-[#E4F3E8] text-[#156934] flex items-center justify-center shrink-0">
            <CheckCircleIcon className="w-4 h-4" />
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="bg-ivory border border-sand-border rounded-3xl p-6 sm:p-10 text-center space-y-4 shadow-sm">
          <CropEmblemIcon className="w-14 h-14 mx-auto" />
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-forest">
              {cases.length === 0 ? "No saved checks yet" : "No cases in this category"}
            </h2>
            <p className="text-sm sm:text-base text-ink-muted">
              Every crop or animal check you complete is saved here automatically for easy reference.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartNewCheck}
            className="w-full sm:w-auto sm:min-w-[220px] inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[50px] px-6 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors cursor-pointer"
          >
            <PlusCircleIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            <span>Start First Check</span>
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const dateStr = new Date(item.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            });
            return (
              <article
                key={item.id}
                className="bg-ivory border border-sand-border rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 sm:gap-4 shadow-sm hover:border-forest/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCase(item)}
                  className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0 text-left cursor-pointer"
                >
                  {item.thumbnailDataUrl ? (
                    <img
                      src={item.thumbnailDataUrl}
                      alt={item.subjectType}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-sand-border shrink-0 bg-oat"
                    />
                  ) : (
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-oat border border-sand-border flex items-center justify-center shrink-0">
                      {item.domain === "crop" ? (
                        <CropEmblemIcon className="w-8 h-8 sm:w-9 sm:h-9" />
                      ) : (
                        <AnimalEmblemIcon className="w-8 h-8 sm:w-9 sm:h-9" />
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {renderSeverityLabel(item.severity)}
                      <span aria-hidden="true" className="text-ink-muted">·</span>
                      <span className="text-xs sm:text-sm font-medium text-ink-muted tabular-nums">
                        {dateStr}
                      </span>
                      {item.status === "reviewed" && (
                        <>
                          <span aria-hidden="true" className="text-ink-muted">·</span>
                          <span className="text-xs font-bold text-forest bg-sage px-2 py-0.5 rounded-full">
                            Reviewed
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display font-bold text-base sm:text-lg text-ink truncate">
                      {item.conditionName}
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-muted truncate">
                      {item.subjectType} · {item.confidenceLabel}
                    </p>
                    {item.adminNote && (
                      <p className="text-xs text-forest font-medium truncate">
                        Specialist note: {item.adminNote}
                      </p>
                    )}
                  </div>

                  <ChevronRightIcon className="w-5 h-5 text-ink-muted shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteCase(item.id)}
                  aria-label={`Delete saved case ${item.conditionName}`}
                  className="min-w-[40px] min-h-[40px] rounded-full bg-forest text-white hover:bg-moss flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <TrashIcon className="w-4 h-4 text-white" />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
