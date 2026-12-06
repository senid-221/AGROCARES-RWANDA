import React, { useEffect } from "react";
import { motion } from "motion/react";
import { ArrowRightIcon } from "./UiIcons";

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const durationMs = prefersReduced ? 1200 : 4000;
    const timer = window.setTimeout(onComplete, durationMs);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      key="agrocares-splash"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#FFFFFF] via-[#F4F8FF] to-[#E6EFFC] px-6 select-none"
      role="dialog"
      aria-label="AgroCares AI loading"
    >
      <div className="relative flex flex-col items-center text-center max-w-sm w-full">
        {/* Soft expanding blue halo ring behind GIF */}
        <motion.div
          aria-hidden="true"
          animate={{ scale: [0.95, 1.12, 0.95], opacity: [0.35, 0.14, 0.35] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-4 w-44 h-44 sm:w-48 sm:h-48 rounded-full bg-[#1453B8]/20 pointer-events-none"
        />

        {/* GIF Container Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.86, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-white border border-[#D2DCEB] shadow-md flex items-center justify-center p-3"
        >
          <img
            src="/assets/aistudio/splash_602a46cb.gif"
            alt="AgroCares AI animated emblem"
            className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
          />
        </motion.div>

        {/* AI Brand Name & Subtitle */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="mt-7 space-y-1.5"
        >
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-ink">
            AgroCares <span className="text-forest">AI</span>
          </h1>
          <p className="text-[17px] text-ink-muted font-medium">
            Crop &amp; Animal Disease Check
          </p>
        </motion.div>

        {/* Smooth GPU-composited progress bar */}
        <div className="mt-7 w-48 h-1.5 rounded-full bg-[#D2DCEB] overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 3.75, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: "left center" }}
            className="h-full w-full rounded-full bg-forest"
          />
        </div>

        {/* Compact Blue Pill Skip Button */}
        <motion.button
          type="button"
          onClick={onComplete}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.35, duration: 0.3 }}
          className="mt-7 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 rounded-full bg-forest text-white font-display font-bold text-sm hover:bg-moss transition-colors active:scale-[0.98] cursor-pointer"
        >
          <span>Skip</span>
          <ArrowRightIcon className="w-4 h-4 text-white" />
        </motion.button>
      </div>
    </motion.div>
  );
}
