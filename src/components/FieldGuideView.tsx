import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { DetectionSkill, DomainKind } from "../types";
import { AnimalEmblemIcon, CropEmblemIcon } from "./AgroIcons";
import {
  AlertTriangleIcon,
  CameraIcon,
  ChevronRightIcon,
  PillIcon,
  RefreshIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SpinnerIcon,
  SunIcon,
  ZoomInIcon,
} from "./UiIcons";

interface FieldGuideViewProps {
  onStartCheck: () => void;
}

const PHOTO_TIPS = [
  {
    title: "Use Open Daylight, Avoid Harsh Shadows",
    detail:
      "Step slightly out of blinding direct noon glare or use your body to cast gentle open shade so leaf spots and skin marks show true colors.",
    icon: SunIcon,
  },
  {
    title: "Get Close to the Affected Part",
    detail:
      "Hold the phone steady about one hand-span away from the sick leaf, stem, eye, or hoof so small spots and textures stay sharp.",
    icon: ZoomInIcon,
  },
  {
    title: "Show Both Sick and Healthy Areas",
    detail:
      "Including a bit of healthy green leaf or normal skin beside the damaged spot helps AgroCares compare color changes accurately.",
    icon: CameraIcon,
  },
  {
    title: "Keep Yourself and Animals Safe",
    detail:
      "Wash hands and tools with soap and water after touching sick plants or livestock, and keep sick animals separated while waiting for a vet.",
    icon: ShieldCheckIcon,
  },
];

export function FieldGuideView({ onStartCheck }: FieldGuideViewProps) {
  const [skills, setSkills] = useState<DetectionSkill[]>([]);
  const [skillsLoading, setSkillsLoading] = useState<boolean>(true);
  const [skillsError, setSkillsError] = useState<string>("");
  const [skillFilter, setSkillFilter] = useState<"all" | DomainKind>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadSkills = useCallback(async (signal?: AbortSignal) => {
    setSkillsLoading(true);
    setSkillsError("");
    try {
      const response = await fetch("/api/skills", { signal });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      const data = (await response.json()) as { skills?: DetectionSkill[] };
      const fetched = Array.isArray(data.skills) ? data.skills : [];
      setSkills(fetched);
      setExpandedId((prev) => prev ?? fetched[0]?.id ?? null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setSkillsError("Could not load backend disease detection skills right now.");
    } finally {
      if (!signal?.aborted) {
        setSkillsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadSkills(controller.signal);
    return () => controller.abort();
  }, [loadSkills]);

  const visibleSkills = useMemo(() => {
    if (skillFilter === "all") return skills;
    return skills.filter((s) => s.domain === skillFilter);
  }, [skillFilter, skills]);

  const cropCount = useMemo(
    () => skills.filter((s) => s.domain === "crop").length,
    [skills]
  );
  const animalCount = useMemo(
    () => skills.filter((s) => s.domain === "animal").length,
    [skills]
  );

  const renderSeverityPill = (skill: DetectionSkill) => {
    if (skill.severity === "urgent") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDE8E8] border border-[#E8A5A5] text-[#8B1A1A] text-xs font-bold shrink-0">
          <ShieldAlertIcon className="w-3.5 h-3.5" />
          <span>Urgent</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3D6] border border-[#E7C675] text-[#7A4304] text-xs font-bold shrink-0">
        <AlertTriangleIcon className="w-3.5 h-3.5" />
        <span>Moderate</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 max-w-2xl">
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink text-balance">
          Photo Guide &amp; Disease Detection Skills
        </h1>
        <p className="text-sm sm:text-base text-ink-muted leading-snug">
          Clear daylight photos and regional crop &amp; livestock detection guides in Kinyarwanda and English.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div className="lg:col-span-5 bg-ivory border border-sand-border rounded-3xl overflow-hidden shadow-sm flex flex-col">
          <div className="h-36 sm:h-44 w-full bg-gradient-to-br from-[#E6EFFC] to-[#CFE0FA] overflow-hidden shrink-0">
            <img
              src="/src/assets/images/field_photo_guide_1796541041807.jpg"
              alt="Farmer holding a crop leaf steadily in open daylight for clear inspection"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-lg sm:text-xl text-ink">
                Steady &amp; Well-Lit
              </h2>
              <p className="text-sm sm:text-[15px] text-ink-muted leading-snug">
                Hold the leaf gently flat against a calm background in open daylight.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartCheck}
              className="w-full inline-flex items-center justify-center min-h-[44px] sm:min-h-[48px] px-6 py-2 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors cursor-pointer"
            >
              Start a Health Check
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PHOTO_TIPS.map((tip, idx) => {
            const Icon = tip.icon;
            return (
              <article
                key={tip.title}
                className="bg-ivory border border-sand-border rounded-2xl sm:rounded-3xl p-4 shadow-sm space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-sage text-forest flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-display font-bold text-sm sm:text-base text-ink-muted tabular-nums">
                    0{idx + 1}
                  </span>
                </div>
                <h3 className="font-display font-bold text-base sm:text-lg text-ink leading-snug">
                  {tip.title}
                </h3>
                <p className="text-sm text-ink-muted leading-snug">{tip.detail}</p>
              </article>
            );
          })}
        </div>
      </div>

      {/* Crop & Animal Disease Detection Skills Library */}
      <section className="space-y-3.5 pt-2 border-t border-sand-border">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-ink">
              Crop &amp; Animal Disease Detection Skills
            </h2>
            <p className="text-sm text-ink-muted">
              Verified field signs, treatment notes, and urgent warnings used by AgroCares.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "all" as const, label: `All (${skills.length})` },
                { key: "crop" as const, label: `Crop (${cropCount})` },
                { key: "animal" as const, label: `Animal (${animalCount})` },
              ]
            ).map((tab) => {
              const active = skillFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSkillFilter(tab.key)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-full border font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer ${
                    active
                      ? "bg-forest border-forest text-white"
                      : "bg-ivory border-sand-border text-ink hover:bg-oat"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {skillsLoading && (
          <div className="bg-ivory border border-sand-border rounded-2xl p-6 flex items-center justify-center gap-2.5 text-forest font-semibold text-sm">
            <SpinnerIcon className="w-4 h-4 animate-spin" />
            <span>Loading crop &amp; animal detection skills...</span>
          </div>
        )}

        {!skillsLoading && skillsError && (
          <div
            role="alert"
            className="bg-[#FEF3D6] border border-[#E7C675] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[#7A4304]"
          >
            <p className="font-medium">{skillsError}</p>
            <button
              type="button"
              onClick={() => loadSkills()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-full bg-forest text-white font-bold text-xs sm:text-sm hover:bg-moss transition-colors cursor-pointer"
            >
              <RefreshIcon className="w-4 h-4 text-white" />
              <span>Try Again</span>
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          {!skillsLoading && visibleSkills.map((skill) => {
            const isExpanded = expandedId === skill.id;
            return (
              <article
                key={skill.id}
                className="bg-ivory border border-sand-border rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? null : skill.id)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-oat/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-sage flex items-center justify-center shrink-0">
                      {skill.domain === "crop" ? (
                        <CropEmblemIcon className="w-6 h-6" />
                      ) : (
                        <AnimalEmblemIcon className="w-6 h-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-[15px] sm:text-base text-ink leading-snug">
                          {skill.titleRw} / {skill.titleEn}
                        </h3>
                        {renderSeverityPill(skill)}
                      </div>
                      <p className="text-xs sm:text-sm text-ink-muted truncate mt-0.5">
                        {skill.speciesLabels.join(" · ")} · {skill.scientificName}
                      </p>
                    </div>
                  </div>
                  <ChevronRightIcon
                    className={`w-5 h-5 text-ink-muted shrink-0 transition-transform ${
                      isExpanded ? "rotate-90 text-forest" : ""
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-sand-border/80 space-y-3 text-sm">
                    <div className="rounded-2xl bg-oat/70 border border-sand-border p-3 space-y-1">
                      <p className="font-display font-bold text-xs uppercase tracking-wide text-forest">
                        Visual Detection Signs / Ibyo Urebera mu Ifoto
                      </p>
                      <p className="text-ink leading-relaxed">{skill.visualMarkersRw}</p>
                      <p className="text-ink-muted leading-relaxed">{skill.visualMarkersEn}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {skill.symptomKeys.map((sym) => (
                        <span
                          key={sym}
                          className="px-2.5 py-1 rounded-full bg-cream border border-sand-border text-xs font-semibold text-ink"
                        >
                          {sym}
                        </span>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-display font-bold text-forest text-sm">
                        Immediate Actions / Icyo Wakora Vuba
                      </p>
                      <ul className="space-y-1.5">
                        {skill.immediateActions.map((step, i) => (
                          <li
                            key={i}
                            className="bg-cream border border-sand-border rounded-xl p-2.5 text-xs sm:text-sm text-ink leading-relaxed"
                          >
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-display font-bold text-ink text-sm inline-flex items-center gap-1.5">
                        <PillIcon className="w-4 h-4 text-forest" />
                        <span>Treatment Guidance / Ubuvuzi</span>
                      </p>
                      <ul className="space-y-1.5">
                        {skill.medicineAndTreatment.map((med, i) => (
                          <li
                            key={i}
                            className="bg-oat/60 border border-sand-border rounded-xl p-2.5 text-xs sm:text-sm text-ink leading-relaxed"
                          >
                            {med}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-2xl bg-[#FEF3D6] border border-[#E7C675] p-3 text-xs sm:text-sm text-[#7A4304] leading-relaxed">
                      <span className="font-bold">When to Call Expert: </span>
                      {skill.whenToSeekHelp}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
