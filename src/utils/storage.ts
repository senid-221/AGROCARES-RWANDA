import type { SavedCase } from "../types";

const STORAGE_KEY = "agrocares_saved_cases_v1";
const MAX_CASES = 25;

export function loadSavedCases(): SavedCase[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedCase[];
  } catch {
    return [];
  }
}

export function saveCaseToHistory(entry: SavedCase): SavedCase[] {
  const existing = loadSavedCases().filter((c) => c.id !== entry.id);
  const next = [entry, ...existing].slice(0, MAX_CASES);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // If quota is tight, strip oldest thumbnails and retry
    const compact = next.map((item, idx) =>
      idx > 5 ? { ...item, thumbnailDataUrl: undefined } : item
    );
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage write failure gracefully
    }
  }
  return next;
}

export function deleteCaseFromHistory(id: string): SavedCase[] {
  const next = loadSavedCases().filter((c) => c.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write failure gracefully
  }
  return next;
}
