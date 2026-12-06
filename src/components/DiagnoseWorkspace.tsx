import React, { useEffect, useRef, useState } from "react";
import { getSpeciesForDomain, getSymptomsForDomain } from "../data/catalog";
import type {
  DetectionSkill,
  DiagnosisResponse,
  DomainKind,
  SavedCase,
  SpeciesInspectionTip,
} from "../types";
import { compressFieldImage, type CompressedImageResult } from "../utils/imageCompression";
import {
  AnimalEmblemIcon,
  AgroCaresLogo,
  CropEmblemIcon,
  SpeciesVectorIcon,
  SymptomVectorIcon,
} from "./AgroIcons";
import { DiagnosisResultView } from "./DiagnosisResultView";
import {
  ArrowLeftIcon,
  CameraIcon,
  CheckMarkIcon,
  GalleryAddIcon,
  RefreshIcon,
  SearchDiagnoseIcon,
  SignalOffIcon,
  SpinnerIcon,
  StopIcon,
  TrashIcon,
  VolumeIcon,
} from "./UiIcons";

const PHOTO_GUIDE_RW =
  "Muraho neza muhinzi cyangwa mworozi. Kugira ngo AgroCares igufashe gusuzuma indwara neza, kurikiza aya mabwiriza yo gufotora: Icya mbere, jya ahantu hari urumuri rwiza rw'umunsi, wirinde igicucu cyijimye. Icya kabiri, egereza telefone hafi y'ikibabi kirwaye, uruti, cyangwa igice cy'itungo kirwaye nk'uruhu, amaso, cyangwa ibirenge. Icya gatatu, fata telefone neza idatigita kugira ngo ifoto igaragare neza kandi werekane igice kirwaye hamwe n'igice kizima.";

const PHOTO_GUIDE_EN =
  "Step one: take the photo in bright open daylight and avoid dark shadows. Step two: hold your phone steady one hand-span from the sick leaf, stem, skin, eye, or hoof. Step three: keep the camera still so spots look sharp, and show both sick and healthy areas.";

interface DiagnoseWorkspaceProps {
  savedCount: number;
  onCaseSaved: (saved: SavedCase) => void;
  onGoToSaved: () => void;
  resetSignal: number;
}

type WizardStep = "select-domain" | "capture-symptoms" | "analyzing" | "result";

export function DiagnoseWorkspace({
  savedCount,
  onCaseSaved,
  onGoToSaved,
  resetSignal,
}: DiagnoseWorkspaceProps) {
  const [step, setStep] = useState<WizardStep>("select-domain");
  const [domain, setDomain] = useState<DomainKind>("crop");
  const [subjectType, setSubjectType] = useState<string>("");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [notes, setNotes] = useState<string>("");
  const [imageData, setImageData] = useState<CompressedImageResult | null>(null);
  const [imageProcessing, setImageProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isConnectionError, setIsConnectionError] = useState<boolean>(false);
  const [latestResult, setLatestResult] = useState<SavedCase | null>(null);
  const [guideAudioStatus, setGuideAudioStatus] = useState<"idle" | "loading" | "playing">("idle");
  const [guideText, setGuideText] = useState<{ rw: string; en: string } | null>(null);
  const [inspectionTip, setInspectionTip] = useState<SpeciesInspectionTip | null>(null);
  const [matchedSkills, setMatchedSkills] = useState<DetectionSkill[]>([]);
  const [showSkillMatches, setShowSkillMatches] = useState<boolean>(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const isFirstMount = useRef<boolean>(true);
  const requestAbortRef = useRef<AbortController | null>(null);
  const guideAudioRef = useRef<HTMLAudioElement | null>(null);
  const guideAudioUrlRef = useRef<string | null>(null);

  const stopInstructionsAudio = () => {
    if (guideAudioRef.current) {
      guideAudioRef.current.pause();
      guideAudioRef.current.currentTime = 0;
      guideAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setGuideAudioStatus("idle");
  };

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    stopInstructionsAudio();
    setStep("select-domain");
    setSubjectType("");
    setSelectedSymptoms([]);
    setNotes("");
    setImageData(null);
    setErrorMessage("");
    setIsConnectionError(false);
    setLatestResult(null);
  }, [resetSignal]);

  useEffect(() => {
    return () => {
      requestAbortRef.current?.abort();
      stopInstructionsAudio();
      if (guideAudioUrlRef.current) {
        URL.revokeObjectURL(guideAudioUrlRef.current);
        guideAudioUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (step !== "capture-symptoms") {
      setInspectionTip(null);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({
      domain,
      species: subjectType,
    });
    fetch(`/api/skills/inspection?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { tip: null }))
      .then((data: { tip?: SpeciesInspectionTip | null }) => {
        setInspectionTip(data.tip ?? null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setInspectionTip(null);
      });
    return () => controller.abort();
  }, [step, domain, subjectType]);

  useEffect(() => {
    if (step !== "capture-symptoms" || !errorMessage) {
      setMatchedSkills([]);
      return;
    }
    const controller = new AbortController();
    fetch("/api/skills/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        domain,
        subjectType,
        symptoms: selectedSymptoms,
      }),
    })
      .then((res) => (res.ok ? res.json() : { matchedSkills: [] }))
      .then((data: { matchedSkills?: DetectionSkill[] }) => {
        setMatchedSkills(Array.isArray(data.matchedSkills) ? data.matchedSkills : []);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setMatchedSkills([]);
      });
    return () => controller.abort();
  }, [step, errorMessage, domain, subjectType, selectedSymptoms]);

  const playSlowBrowserInstructions = (rwScript: string, enScript: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setGuideAudioStatus("idle");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const voices = window.speechSynthesis.getVoices();
      const rwVoice = voices.find((v) => v.lang.toLowerCase().startsWith("rw"));

      const rwUtterance = new SpeechSynthesisUtterance(rwScript);
      rwUtterance.lang = rwVoice?.lang || "rw-RW";
      if (rwVoice) rwUtterance.voice = rwVoice;
      rwUtterance.rate = 0.76;
      rwUtterance.pitch = 1;

      const enUtterance = new SpeechSynthesisUtterance(enScript);
      enUtterance.lang = "en-US";
      enUtterance.rate = 0.78;
      enUtterance.pitch = 1;
      enUtterance.onend = () => setGuideAudioStatus("idle");
      enUtterance.onerror = () => setGuideAudioStatus("idle");

      rwUtterance.onerror = () => setGuideAudioStatus("idle");

      setGuideAudioStatus("playing");
      window.speechSynthesis.speak(rwUtterance);
      window.speechSynthesis.speak(enUtterance);
    } catch {
      setGuideAudioStatus("idle");
    }
  };

  const handleToggleInstructionsAudio = async () => {
    if (guideAudioStatus === "playing") {
      stopInstructionsAudio();
      return;
    }
    if (guideAudioStatus === "loading") {
      return;
    }

    const activeGuide = guideText || { rw: PHOTO_GUIDE_RW, en: PHOTO_GUIDE_EN };
    setGuideText(activeGuide);

    if (guideAudioUrlRef.current) {
      const audio = new Audio(guideAudioUrlRef.current);
      audio.playbackRate = 0.92;
      guideAudioRef.current = audio;
      audio.onended = () => setGuideAudioStatus("idle");
      audio.onerror = () => playSlowBrowserInstructions(activeGuide.rw, activeGuide.en);
      setGuideAudioStatus("playing");
      try {
        await audio.play();
      } catch {
        playSlowBrowserInstructions(activeGuide.rw, activeGuide.en);
      }
      return;
    }

    setGuideAudioStatus("loading");
    try {
      const res = await fetch("/api/instructions-audio");
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string | null;
        mimeType?: string;
        scriptRw?: string;
        scriptEn?: string;
      };
      const rw = data.scriptRw || PHOTO_GUIDE_RW;
      const en = data.scriptEn || PHOTO_GUIDE_EN;
      setGuideText({ rw, en });

      if (res.ok && data.audioBase64) {
        const byteChars = atob(data.audioBase64);
        const byteNumbers = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          byteNumbers[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([byteNumbers], { type: data.mimeType || "audio/wav" });
        const blobUrl = URL.createObjectURL(blob);
        guideAudioUrlRef.current = blobUrl;

        const audio = new Audio(blobUrl);
        audio.playbackRate = 0.92;
        guideAudioRef.current = audio;
        audio.onended = () => setGuideAudioStatus("idle");
        audio.onerror = () => playSlowBrowserInstructions(rw, en);
        setGuideAudioStatus("playing");
        await audio.play();
        return;
      }

      playSlowBrowserInstructions(rw, en);
    } catch {
      playSlowBrowserInstructions(activeGuide.rw, activeGuide.en);
    }
  };

  const resetAll = () => {
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    stopInstructionsAudio();
    setStep("select-domain");
    setSubjectType("");
    setSelectedSymptoms([]);
    setNotes("");
    setImageData(null);
    setErrorMessage("");
    setIsConnectionError(false);
    setLatestResult(null);
  };

  const handleChooseDomain = (chosen: DomainKind) => {
    setDomain(chosen);
    const defaultSpecies = getSpeciesForDomain(chosen)[0]?.label || "";
    setSubjectType(defaultSpecies);
    setSelectedSymptoms([]);
    setNotes("");
    setImageData(null);
    setErrorMessage("");
    setIsConnectionError(false);
    setShowSkillMatches(false);
    setStep("capture-symptoms");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImageProcessing(true);
    setErrorMessage("");
    try {
      const compressed = await compressFieldImage(file);
      setImageData(compressed);
    } catch {
      setErrorMessage("Could not open that photo. Please try another picture.");
    } finally {
      setImageProcessing(false);
    }
  };

  const toggleSymptom = (label: string) => {
    setErrorMessage("");
    setSelectedSymptoms((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleCancelDiagnosis = () => {
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    setStep("capture-symptoms");
  };

  const handleSubmitDiagnosis = async () => {
    setErrorMessage("");
    setIsConnectionError(false);

    if (!imageData && selectedSymptoms.length === 0) {
      setErrorMessage("Please take a photo or tap at least one sign you see before continuing.");
      return;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setIsConnectionError(true);
      setErrorMessage(
        "No internet connection detected. Move to an area with mobile signal and tap Try Again."
      );
      return;
    }

    requestAbortRef.current?.abort();
    const controller = new AbortController();
    requestAbortRef.current = controller;
    setStep("analyzing");

    try {
      const response = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          domain,
          subjectType,
          symptoms: selectedSymptoms,
          notes: notes.trim(),
          imageBase64: imageData?.base64,
          imageMimeType: imageData?.mimeType,
        }),
      });

      const rawText = await response.text();
      let payload: Record<string, unknown> = {};
      if (rawText) {
        try {
          payload = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          payload = {};
        }
      }

      if (!response.ok) {
        const msg =
          typeof payload.error === "string" && payload.error.trim().length > 0
            ? payload.error
            : `Diagnosis request failed (status ${response.status}). Please tap Try Again.`;
        setStep("capture-symptoms");
        setIsConnectionError(response.status === 408 || response.status === 429 || response.status >= 500);
        setErrorMessage(msg);
        return;
      }

      if (!payload || typeof payload.conditionName !== "string") {
        setStep("capture-symptoms");
        setIsConnectionError(true);
        setErrorMessage("The diagnosis service returned an incomplete result. Please tap Try Again.");
        return;
      }

      const diagnosisData = payload as unknown as DiagnosisResponse;
      const savedEntry: SavedCase = {
        ...diagnosisData,
        id: `case_${Date.now()}`,
        createdAt: new Date().toISOString(),
        domain,
        subjectType: subjectType || (domain === "crop" ? "Crop Plant" : "Farm Animal"),
        symptoms: selectedSymptoms,
        notes: notes.trim() || undefined,
        thumbnailDataUrl: imageData?.thumbnailDataUrl,
      };

      onCaseSaved(savedEntry);
      setLatestResult(savedEntry);
      setStep("result");
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setStep("capture-symptoms");
      setIsConnectionError(true);
      setErrorMessage(
        "Signal dropped while sending your check. Your photo and signs are still saved here—tap Try Again when ready."
      );
    } finally {
      if (requestAbortRef.current === controller) {
        requestAbortRef.current = null;
      }
    }
  };

  if (step === "result" && latestResult) {
    return (
      <DiagnosisResultView
        diagnosis={latestResult}
        onStartAnother={resetAll}
        onOpenSaved={onGoToSaved}
      />
    );
  }

  if (step === "analyzing") {
    return (
      <section className="bg-ivory border border-sand-border rounded-3xl p-6 sm:p-10 text-center shadow-sm max-w-2xl mx-auto space-y-5">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-sage mx-auto flex items-center justify-center">
          <AgroCaresLogo className="w-10 h-10 sm:w-12 sm:h-12 motion-safe:animate-pulse" />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-bold text-xl sm:text-2xl text-forest text-balance">
            Checking your {domain === "crop" ? "crop" : "animal"} health...
          </h1>
          <p className="text-[15px] sm:text-base text-ink-muted max-w-md mx-auto">
            {imageData
              ? `Sending lightweight photo (${imageData.sizeKb} KB) and your selected signs.`
              : "Reviewing your selected signs and species details."}
          </p>
        </div>

        {imageData && (
          <div className="w-28 h-28 sm:w-32 sm:h-32 mx-auto rounded-2xl overflow-hidden border border-sand-border bg-oat">
            <img
              src={imageData.previewUrl}
              alt="Photo being checked"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex items-center justify-center gap-2.5 text-forest font-semibold text-sm sm:text-base">
          <SpinnerIcon className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
          <span>Please wait a few seconds</span>
        </div>

        <div>
          <button
            type="button"
            onClick={handleCancelDiagnosis}
            className="w-full sm:w-auto sm:min-w-[180px] inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-full bg-forest text-white font-semibold text-[15px] sm:text-base hover:bg-moss transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </section>
    );
  }

  if (step === "select-domain") {
    return (
      <div className="space-y-2.5 sm:space-y-4">
        {/* Clean Centered Portal Hero Banner */}
        <section className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0B0E14] via-[#102E6B] to-[#1453B8] text-white px-4 py-3 sm:px-6 sm:py-5 shadow-sm border border-[#0B0E14]">
          <div className="max-w-xl mx-auto text-center space-y-2">
            <h1 className="font-display font-extrabold text-xl sm:text-3xl leading-tight text-white text-balance">
              Check Disease
            </h1>

            <p className="text-[13px] sm:text-base text-white/90 leading-snug">
              Take a clear photo for checking disease and medicine.
            </p>

            <div className="pt-0.5 flex justify-center">
              <button
                type="button"
                onClick={handleToggleInstructionsAudio}
                disabled={guideAudioStatus === "loading"}
                className="inline-flex items-center justify-center gap-2 min-h-[38px] sm:min-h-[42px] px-4 sm:px-5 py-1.5 rounded-full bg-white text-forest font-display font-bold text-xs sm:text-sm hover:bg-sage transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer disabled:opacity-80"
              >
                {guideAudioStatus === "loading" ? (
                  <>
                    <SpinnerIcon className="w-4 h-4 animate-spin text-forest" />
                    <span>Preparing Audio...</span>
                  </>
                ) : guideAudioStatus === "playing" ? (
                  <>
                    <StopIcon className="w-4 h-4 text-forest" />
                    <span>Stop Instructions</span>
                  </>
                ) : (
                  <>
                    <VolumeIcon className="w-4 h-4 text-forest" />
                    <span>Listen to instructions</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {guideText && (
          <section
            aria-live="polite"
            className="bg-ivory border border-[#B5C6E0] rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-forest font-display font-bold text-sm sm:text-base">
                <VolumeIcon className="w-4 h-4 shrink-0" />
                <span>Amabwiriza yo Gufotora / Photo Guide</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopInstructionsAudio();
                  setGuideText(null);
                }}
                className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
              >
                Hide
              </button>
            </div>
            <p className="text-xs sm:text-sm text-ink leading-relaxed">
              <span className="font-bold text-forest">Kinyarwanda: </span>
              {guideText.rw}
            </p>
            <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
              <span className="font-bold text-ink">English: </span>
              {guideText.en}
            </p>
          </section>
        )}

        {/* Two Equal-Height Selection Cards with Full-Width Edge-to-Edge Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-4 items-stretch">
          {/* Crop Health Card */}
          <article className="bg-ivory border border-sand-border rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm flex flex-col">
            <div className="relative h-24 sm:h-36 md:h-44 w-full bg-gradient-to-br from-[#E6EFFC] to-[#CFE0FA] overflow-hidden shrink-0">
              <img
                src="/src/assets/images/crop_health_card_1796541041737.jpg"
                alt="Healthy green maize and tomato leaves in morning sunlight"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CropEmblemIcon className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
                  <h2 className="font-display font-bold text-base sm:text-xl text-ink">
                    Crop Health
                  </h2>
                </div>
                <p className="text-[13px] sm:text-[15px] text-ink-muted leading-snug">
                  Leaf spots, wilting, or pests.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleChooseDomain("crop")}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[48px] px-5 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <CameraIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                <span>Check Crop</span>
              </button>
            </div>
          </article>

          {/* Animal Health Card */}
          <article className="bg-ivory border border-sand-border rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm flex flex-col">
            <div className="relative h-24 sm:h-36 md:h-44 w-full bg-gradient-to-br from-[#EEF3FA] to-[#D9E5F7] overflow-hidden shrink-0">
              <img
                src="/src/assets/images/livestock_health_card_1796541042126.jpg"
                alt="Cattle and goats standing in a sunlit green pasture"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <AnimalEmblemIcon className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
                  <h2 className="font-display font-bold text-base sm:text-xl text-ink">
                    Animal Health
                  </h2>
                </div>
                <p className="text-[13px] sm:text-[15px] text-ink-muted leading-snug">
                  Sores, limping, fever, or cough.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleChooseDomain("animal")}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[48px] px-5 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <CameraIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                <span>Check Animal</span>
              </button>
            </div>
          </article>
        </div>

        {savedCount > 0 && (
          <div className="bg-oat/80 border border-sand-border rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3">
            <p className="text-[14px] sm:text-[15px] text-ink font-medium truncate">
              <span className="font-bold tabular-nums">{savedCount}</span> saved{" "}
              {savedCount === 1 ? "case" : "cases"} on device
            </p>
            <button
              type="button"
              onClick={onGoToSaved}
              className="inline-flex items-center justify-center min-h-[40px] sm:min-h-[44px] px-4 py-2 rounded-full bg-forest text-white font-bold text-sm hover:bg-moss transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Saved
            </button>
          </div>
        )}
      </div>
    );
  }

  // Step: capture-symptoms
  const speciesOptions = getSpeciesForDomain(domain);
  const symptomOptions = getSymptomsForDomain(domain);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Step Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-4 py-2 rounded-full bg-forest text-white font-bold text-sm sm:text-[15px] hover:bg-moss transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeftIcon className="w-4 h-4 text-white" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2 text-sm sm:text-base font-medium text-ink-muted">
          <span>Step 2 of 2</span>
          <span aria-hidden="true">·</span>
          <span className="text-forest font-bold">
            {domain === "crop" ? "Crop Health Check" : "Animal Health Check"}
          </span>
        </div>
      </div>

      {/* Main 2-Column Capture + Symptom Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Left Column: Photo Capture + Optional Notes */}
        <section className="lg:col-span-5 bg-ivory border border-sand-border rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display font-bold text-xl sm:text-2xl text-forest">
                1. Add a Photo
              </h1>
              <button
                type="button"
                onClick={handleToggleInstructionsAudio}
                disabled={guideAudioStatus === "loading"}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1 rounded-full bg-sage text-forest border border-[#B5C6E0] font-display font-bold text-xs sm:text-sm hover:bg-oat transition-colors whitespace-nowrap cursor-pointer disabled:opacity-75"
              >
                {guideAudioStatus === "loading" ? (
                  <>
                    <SpinnerIcon className="w-3.5 h-3.5 animate-spin text-forest" />
                    <span>Loading...</span>
                  </>
                ) : guideAudioStatus === "playing" ? (
                  <>
                    <StopIcon className="w-3.5 h-3.5 text-forest" />
                    <span>Stop Guide</span>
                  </>
                ) : (
                  <>
                    <VolumeIcon className="w-3.5 h-3.5 text-forest" />
                    <span>Listen to instructions</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[14px] sm:text-[15px] text-ink-muted">
              {domain === "crop"
                ? "Show the damaged leaf, stem, or fruit in bright daylight."
                : "Show the affected skin, hoof, eye, or full posture."}
            </p>
            {inspectionTip && (
              <div className="rounded-2xl bg-sage/80 border border-[#B5C6E0] px-3 py-2 text-xs text-ink space-y-0.5">
                <p className="font-display font-bold text-forest">
                  {subjectType} Detection Skill:
                </p>
                <p className="leading-snug">{inspectionTip.tipRw}</p>
                <p className="text-ink-muted leading-snug">{inspectionTip.tipEn}</p>
              </div>
            )}
          </div>

          {guideText && (
            <div className="rounded-2xl bg-oat/70 border border-[#B5C6E0] p-3 space-y-1.5 text-xs sm:text-sm">
              <p className="text-ink leading-relaxed">
                <span className="font-bold text-forest">Kinyarwanda: </span>
                {guideText.rw}
              </p>
              <p className="text-ink-muted leading-relaxed">
                <span className="font-bold text-ink">English: </span>
                {guideText.en}
              </p>
            </div>
          )}

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Take a photo with camera"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Choose a photo from device"
          />

          {imageData ? (
            <div className="space-y-3">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden border border-sand-border bg-oat">
                <img
                  src={imageData.previewUrl}
                  alt="Selected field photo preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <p className="text-xs sm:text-sm font-medium text-moss tabular-nums">
                Photo ready · Compressed to {imageData.sizeKb} KB for fast upload
              </p>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-full bg-forest text-white font-bold text-sm sm:text-[15px] hover:bg-moss transition-colors cursor-pointer"
                >
                  <GalleryAddIcon className="w-4 h-4 text-white" />
                  <span>Change Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageData(null)}
                  className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-full bg-forest text-white font-semibold text-sm sm:text-[15px] hover:bg-moss transition-colors cursor-pointer"
                >
                  <TrashIcon className="w-4 h-4 text-white" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-oat/60 border-2 border-dashed border-[#B5C6E0] rounded-2xl p-4 space-y-3 text-center">
              <div className="w-12 h-12 rounded-full bg-sage mx-auto flex items-center justify-center text-forest">
                {imageProcessing ? (
                  <SpinnerIcon className="w-6 h-6 animate-spin" />
                ) : (
                  <CameraIcon className="w-6 h-6" />
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={imageProcessing}
                  className="w-full inline-flex min-h-[46px] sm:min-h-[50px] px-5 py-2.5 rounded-full bg-forest text-white font-display font-bold text-[15px] sm:text-base hover:bg-moss transition-colors active:scale-[0.98] items-center justify-center gap-2 cursor-pointer"
                >
                  <CameraIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  <span>Take Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={imageProcessing}
                  className="w-full inline-flex min-h-[44px] sm:min-h-[48px] px-5 py-2.5 rounded-full bg-forest text-white font-bold text-sm sm:text-[15px] hover:bg-moss transition-colors active:scale-[0.98] items-center justify-center gap-2 cursor-pointer"
                >
                  <GalleryAddIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  <span>Choose from Phone</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional Short Note */}
          <div className="space-y-1.5 pt-1">
            <label
              htmlFor="farmer-notes"
              className="block font-display font-bold text-sm sm:text-base text-forest"
            >
              Extra Note (Optional)
            </label>
            <textarea
              id="farmer-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                domain === "crop"
                  ? "Describe when the spots or wilting started..."
                  : "Describe when the signs started or appetite changes..."
              }
              className="w-full rounded-2xl bg-cream border border-sand-border px-3.5 py-2.5 text-[15px] sm:text-base text-ink placeholder:text-ink-muted/70 focus:border-forest focus:outline-none"
            />
          </div>
        </section>

        {/* Right Column: Species Pills + Symptom Cards + Diagnose CTA */}
        <section className="lg:col-span-7 bg-ivory border border-sand-border rounded-3xl p-4 sm:p-5 shadow-sm space-y-5">
          {/* Species Picker */}
          <div className="space-y-2.5">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-forest">
              {domain === "crop" ? "2. Which Crop Is This?" : "2. Which Animal Is This?"}
            </h2>

            <div className="flex flex-wrap gap-2">
              {speciesOptions.map((item) => {
                const isSelected = subjectType === item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSubjectType(item.label)}
                    className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full border font-semibold text-sm sm:text-[15px] transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? "bg-forest border-forest text-white"
                        : "bg-cream border-sand-border text-ink hover:bg-oat"
                    }`}
                  >
                    <SpeciesVectorIcon iconKey={item.iconKey} className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Guided Symptom Cards */}
          <div className="space-y-2.5 pt-2 border-t border-sand-border/80">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display font-bold text-xl sm:text-2xl text-forest">
                3. Tap Any Signs You See
              </h2>
              <span className="text-xs sm:text-sm font-semibold text-ink-muted tabular-nums">
                {selectedSymptoms.length} selected
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              {symptomOptions.map((symptom) => {
                const isSelected = selectedSymptoms.includes(symptom.label);
                return (
                  <button
                    key={symptom.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleSymptom(symptom.label)}
                    className={`text-left min-h-[68px] rounded-2xl border p-3.5 flex items-center gap-3 transition-colors active:scale-[0.98] cursor-pointer ${
                      isSelected
                        ? "bg-sage border-forest text-forest ring-2 ring-forest/20"
                        : "bg-cream border-sand-border text-ink hover:bg-oat/70"
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isSelected ? "bg-forest text-white" : "bg-oat text-forest"
                      }`}
                    >
                      <SymptomVectorIcon iconKey={symptom.iconKey} className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-display font-bold text-[15px] sm:text-base leading-snug">
                        {symptom.label}
                      </p>
                      <p className="text-xs sm:text-sm text-ink-muted leading-snug mt-0.5">
                        {symptom.hint}
                      </p>
                    </div>

                    <div
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-forest border-forest text-white"
                          : "border-[#B5C6E0] bg-ivory"
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <CheckMarkIcon className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Error / Connectivity Drop Recovery */}
          {errorMessage && (
            <div className="space-y-3">
              <div
                role="alert"
                className="rounded-2xl border border-[#E7C675] bg-[#FEF3D6] p-3.5 flex flex-col gap-3 text-[#7A4304]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <SignalOffIcon className="w-5 h-5 shrink-0 mt-0.5" />
                    <p className="text-sm sm:text-[15px] font-medium leading-snug">
                      {errorMessage}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isConnectionError && (
                      <button
                        type="button"
                        onClick={handleSubmitDiagnosis}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-forest text-white font-bold text-xs sm:text-sm hover:bg-moss transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <RefreshIcon className="w-4 h-4 text-white" />
                        <span>Try Again</span>
                      </button>
                    )}
                    {matchedSkills.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowSkillMatches((prev) => !prev)}
                        className="inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 rounded-full bg-white text-forest border border-[#B5C6E0] font-bold text-xs sm:text-sm hover:bg-sage transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {showSkillMatches
                          ? "Hide Clinical Skills"
                          : `View Clinical Skills (${matchedSkills.length})`}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {showSkillMatches && matchedSkills.length > 0 && (
                <div className="rounded-2xl border border-[#B5C6E0] bg-cream p-3.5 space-y-2.5">
                  <p className="font-display font-bold text-sm text-forest">
                    Detection Skill Reference · {subjectType}
                  </p>
                  <div className="space-y-2">
                    {matchedSkills.map((skill) => (
                      <div
                        key={skill.id}
                        className="rounded-xl bg-ivory border border-sand-border p-3 space-y-1 text-xs sm:text-sm"
                      >
                        <p className="font-display font-bold text-ink">
                          {skill.titleRw} / {skill.titleEn}
                        </p>
                        <p className="text-ink leading-snug">{skill.visualMarkersRw}</p>
                        <p className="text-ink-muted leading-snug">{skill.immediateActions[0]}</p>
                        <p className="text-[#7A4304] font-medium leading-snug">
                          {skill.whenToSeekHelp}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Primary Diagnose CTA Pill */}
          <div className="pt-1">
            <button
              type="button"
              onClick={handleSubmitDiagnosis}
              className="w-full inline-flex min-h-[48px] sm:min-h-[52px] px-6 py-3 rounded-full bg-forest text-white font-display font-bold text-base sm:text-lg hover:bg-moss transition-colors active:scale-[0.98] items-center justify-center gap-2.5 shadow-sm cursor-pointer"
            >
              <SearchDiagnoseIcon className="w-5 h-5 text-white" />
              <span>Diagnose Now</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
