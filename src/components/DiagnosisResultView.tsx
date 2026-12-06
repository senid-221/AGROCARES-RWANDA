import React, { useEffect, useRef, useState } from "react";
import type { SavedCase } from "../types";
import { AnimalEmblemIcon, CropEmblemIcon } from "./AgroIcons";
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  BookmarkIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  PillIcon,
  RestartIcon,
  ShieldAlertIcon,
  SpinnerIcon,
  StopIcon,
  VolumeIcon,
} from "./UiIcons";

interface DiagnosisResultViewProps {
  diagnosis: SavedCase;
  onStartAnother: () => void;
  onOpenSaved: () => void;
  backLabel?: string;
}

type AudioStatus = "idle" | "loading" | "playing";

export function DiagnosisResultView({
  diagnosis,
  onStartAnother,
  onOpenSaved,
  backLabel,
}: DiagnosisResultViewProps) {
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("idle");
  const [audioNotice, setAudioNotice] = useState<string>("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setAudioStatus("idle");
  };

  useEffect(() => {
    stopAudio();
    setAudioNotice("");
    return () => {
      stopAudio();
    };
  }, [diagnosis.id]);

  const buildReadoutText = () => {
    const stepsText = diagnosis.immediateActions
      .slice(0, 3)
      .map((step, i) => `Step ${i + 1}: ${step}`)
      .join(" ");
    if (diagnosis.spokenScript && diagnosis.spokenScript.trim().length > 20) {
      return `${diagnosis.conditionName}. ${diagnosis.spokenScript}`;
    }
    return `${diagnosis.conditionName}. ${diagnosis.plainSummary} ${stepsText} ${diagnosis.whenToSeekHelp}`;
  };

  const playBrowserSpeechFallback = (text: string): boolean => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.92;
      utterance.pitch = 1;
      utterance.onend = () => setAudioStatus("idle");
      utterance.onerror = () => {
        setAudioStatus("idle");
        setAudioNotice("Audio playback could not start on this device.");
      };
      setAudioStatus("playing");
      setAudioNotice("Playing with device voice.");
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleAudio = async () => {
    if (audioStatus === "playing") {
      stopAudio();
      return;
    }
    if (audioStatus === "loading") {
      return;
    }

    const readoutText = buildReadoutText();
    setAudioNotice("");

    const cachedUrl = audioCacheRef.current.get(diagnosis.id);
    if (cachedUrl) {
      const audio = new Audio(cachedUrl);
      audioRef.current = audio;
      audio.onended = () => setAudioStatus("idle");
      audio.onerror = () => {
        setAudioStatus("idle");
        playBrowserSpeechFallback(readoutText);
      };
      setAudioStatus("playing");
      try {
        await audio.play();
      } catch {
        playBrowserSpeechFallback(readoutText);
      }
      return;
    }

    setAudioStatus("loading");
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: readoutText }),
      });

      if (!res.ok) {
        throw new Error("Speech service unavailable");
      }

      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) {
        throw new Error("Empty audio");
      }

      const byteChars = atob(data.audioBase64);
      const byteNumbers = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNumbers[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([byteNumbers], { type: data.mimeType || "audio/wav" });
      const blobUrl = URL.createObjectURL(blob);
      audioCacheRef.current.set(diagnosis.id, blobUrl);

      const audio = new Audio(blobUrl);
      audioRef.current = audio;
      audio.onended = () => setAudioStatus("idle");
      audio.onerror = () => {
        setAudioStatus("idle");
        playBrowserSpeechFallback(readoutText);
      };
      setAudioStatus("playing");
      await audio.play();
    } catch {
      const usedFallback = playBrowserSpeechFallback(readoutText);
      if (!usedFallback) {
        setAudioStatus("idle");
        setAudioNotice("Could not play audio right now. Please read the steps below.");
      }
    }
  };

  const severityStyles = {
    low: {
      container: "bg-[#E4F3E8] border-[#B2D8BC] text-[#124B27]",
      icon: <CheckCircleIcon className="w-5 h-5 shrink-0 text-[#156934]" />,
      label: "Routine Care · Mild Issue",
    },
    moderate: {
      container: "bg-[#FEF3D6] border-[#E7C675] text-[#7A4304]",
      icon: <AlertTriangleIcon className="w-5 h-5 shrink-0 text-[#A85904]" />,
      label: "Monitor Closely · Treat Soon",
    },
    urgent: {
      container: "bg-[#FDE8E8] border-[#E8A5A5] text-[#8B1A1A]",
      icon: <ShieldAlertIcon className="w-5 h-5 shrink-0 text-[#B42323]" />,
      label: "Urgent Attention · Contact Expert",
    },
  }[diagnosis.severity];

  const formattedDate = new Date(diagnosis.createdAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

  return (
    <div className="space-y-4 sm:space-y-5">
      {backLabel && (
        <div>
          <button
            type="button"
            onClick={onOpenSaved}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-4 py-2 rounded-full bg-forest text-white font-semibold text-sm sm:text-[15px] hover:bg-moss transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftIcon className="w-4 h-4 text-white" />
            <span>{backLabel}</span>
          </button>
        </div>
      )}

      {/* Primary Diagnosis Card */}
      <section className="bg-ivory border border-sand-border rounded-3xl p-4 sm:p-6 shadow-sm space-y-5">
        {/* Explicit Icon + Text Severity Banner */}
        <div
          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border ${severityStyles.container}`}
          role="status"
        >
          {severityStyles.icon}
          <span className="font-display font-bold text-sm sm:text-base leading-snug">
            {severityStyles.label}
          </span>
        </div>

        {(diagnosis.status === "reviewed" || diagnosis.adminNote) && (
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-2xl bg-sage border border-[#B5C6E0] text-forest">
            <ClipboardCheckIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-display font-bold text-sm sm:text-base">
                Reviewed by AgroCares Specialist
              </p>
              {diagnosis.adminNote && (
                <p className="text-sm sm:text-[15px] text-ink leading-snug">
                  {diagnosis.adminNote}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Title + Unboxed Metadata + Thumbnail */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-ink-muted font-medium">
              <span>{diagnosis.subjectType}</span>
              <span aria-hidden="true">·</span>
              <span>{diagnosis.confidenceLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Checked {formattedDate}</span>
            </div>

            <h1 className="font-display font-bold text-[clamp(1.45rem,3vw,2.1rem)] leading-tight text-ink text-balance">
              {diagnosis.conditionName}
            </h1>

            {diagnosis.scientificName && (
              <p className="text-sm sm:text-base text-ink-muted">{diagnosis.scientificName}</p>
            )}
          </div>

          {diagnosis.thumbnailDataUrl ? (
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-sand-border shrink-0 bg-oat">
              <img
                src={diagnosis.thumbnailDataUrl}
                alt={`Scanned ${diagnosis.subjectType}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-oat border border-sand-border flex items-center justify-center shrink-0">
              {diagnosis.domain === "crop" ? (
                <CropEmblemIcon className="w-10 h-10 sm:w-12 sm:h-12" />
              ) : (
                <AnimalEmblemIcon className="w-10 h-10 sm:w-12 sm:h-12" />
              )}
            </div>
          )}
        </div>

        {/* Prominent One-Tap Audio Playback Pill Bar */}
        <div className="bg-oat/80 border border-sand-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-display font-bold text-base sm:text-lg text-forest">
              Audio Guidance
            </p>
            <p className="text-sm sm:text-[15px] text-ink-muted">
              {audioNotice || "Tap to hear this diagnosis and steps read aloud."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleAudio}
            disabled={audioStatus === "loading"}
            className={`w-full sm:w-auto sm:min-w-[210px] inline-flex items-center justify-center gap-2.5 min-h-[46px] sm:min-h-[50px] px-6 py-2.5 rounded-full font-display font-bold text-[15px] sm:text-base transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
              audioStatus === "playing"
                ? "bg-moss text-white hover:bg-forest"
                : "bg-forest text-white hover:bg-moss"
            } disabled:opacity-75`}
          >
            {audioStatus === "loading" ? (
              <>
                <SpinnerIcon className="w-5 h-5 animate-spin text-white" />
                <span>Preparing Voice...</span>
              </>
            ) : audioStatus === "playing" ? (
              <>
                <StopIcon className="w-4 h-4 text-white" />
                <span>Stop Audio</span>
              </>
            ) : (
              <>
                <VolumeIcon className="w-5 h-5 text-white" />
                <span>Listen to Result</span>
              </>
            )}
          </button>
        </div>

        {/* Plain Language Summary */}
        <div className="pt-2 border-t border-sand-border/80 space-y-1.5">
          <h2 className="font-display font-bold text-lg sm:text-xl text-forest">
            What This Looks Like
          </h2>
          <p className="text-[15px] sm:text-[17px] leading-relaxed text-ink">
            {diagnosis.plainSummary}
          </p>
        </div>

        {/* Immediate Action Steps */}
        <div className="pt-3 border-t border-sand-border/80 space-y-3">
          <h2 className="font-display font-bold text-lg sm:text-xl text-forest">
            What To Do Today
          </h2>
          <ol className="space-y-2.5">
            {diagnosis.immediateActions.map((action, index) => (
              <li
                key={index}
                className="flex items-start gap-3 bg-cream border border-sand-border rounded-2xl p-3.5"
              >
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-forest text-white font-display font-bold text-sm sm:text-base flex items-center justify-center shrink-0 tabular-nums">
                  {index + 1}
                </span>
                <p className="text-[15px] sm:text-[17px] leading-relaxed text-ink pt-0.5">
                  {action}
                </p>
              </li>
            ))}
          </ol>
        </div>

        {/* Recommended Medicine & Treatment */}
        {diagnosis.medicineAndTreatment && diagnosis.medicineAndTreatment.length > 0 && (
          <div className="pt-3 border-t border-sand-border/80 space-y-2.5">
            <h2 className="font-display font-bold text-lg sm:text-xl text-ink">
              Medicine &amp; Treatment Options
            </h2>
            <ul className="space-y-2">
              {diagnosis.medicineAndTreatment.map((med, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 bg-oat/70 border border-sand-border rounded-2xl p-3.5 text-[15px] sm:text-[16px] leading-relaxed text-ink"
                >
                  <PillIcon
                    className="w-5 h-5 text-forest shrink-0 mt-0.5"
                  />
                  <span>{med}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Isolation and Prevention */}
        {diagnosis.isolationAndPrevention.length > 0 && (
          <div className="pt-3 border-t border-sand-border/80 space-y-2.5">
            <h2 className="font-display font-bold text-lg sm:text-xl text-forest">
              {diagnosis.domain === "crop"
                ? "Protect Nearby Plants"
                : "Protect the Rest of Your Herd"}
            </h2>
            <ul className="space-y-2">
              {diagnosis.isolationAndPrevention.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-[15px] sm:text-[16px] leading-relaxed text-ink"
                >
                  <CheckCircleIcon
                    className="w-5 h-5 text-moss shrink-0 mt-0.5"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* When to Seek Local Expert */}
        {diagnosis.whenToSeekHelp && (
          <div className="pt-3 border-t border-sand-border/80 space-y-2">
            <h2 className="font-display font-bold text-lg sm:text-xl text-forest">
              {diagnosis.domain === "crop"
                ? "When to Call an Extension Officer"
                : "When to Call a Veterinarian"}
            </h2>
            <p className="text-[15px] sm:text-[17px] leading-relaxed text-ink bg-oat/70 border border-sand-border rounded-2xl p-3.5">
              {diagnosis.whenToSeekHelp}
            </p>
          </div>
        )}
      </section>

      {/* Bottom Action Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onStartAnother}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[50px] px-6 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer"
        >
          <RestartIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          <span>Check Another Case</span>
        </button>

        <button
          type="button"
          onClick={onOpenSaved}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[50px] px-6 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer"
        >
          <BookmarkIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          <span>View Saved Cases</span>
        </button>
      </div>
    </div>
  );
}
