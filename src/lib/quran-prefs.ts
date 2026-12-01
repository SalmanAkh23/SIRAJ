"use client";

export type ScaleKey = 1 | 2 | 3;

export const SCALE_CLASS: Record<ScaleKey, string> = {
  1: "quran-arabic--sm",
  2: "quran-arabic--md",
  3: "quran-arabic--lg",
};

export const TRANSLATION_SCALE: Record<ScaleKey, string> = {
  1: "0.9375rem",
  2: "1.03125rem",
  3: "1.15rem",
};

const KEY_TRANSLATION = "siraj-quran-show-translation";
const KEY_SCALE = "siraj-quran-arabic-scale";
const KEY_TRANSLATION_SCALE = "siraj-quran-translation-scale";

export const EVENT_QURAN_PREFS_UPDATED = "siraj-quran-prefs-updated";

function dispatchPrefsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(EVENT_QURAN_PREFS_UPDATED));
  }
}

export function readShowTranslation(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const value = localStorage.getItem(KEY_TRANSLATION);
    if (value !== null) return value === "1";
  } catch {
    // localStorage unavailable
  }
  return true;
}

export function saveShowTranslation(value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY_TRANSLATION, value ? "1" : "0");
    dispatchPrefsUpdated();
  } catch {
    // Ignore storage error
  }
}

export function readArabicScale(): ScaleKey {
  if (typeof window === "undefined") return 2;
  try {
    const value = localStorage.getItem(KEY_SCALE);
    if (value === "1" || value === "2" || value === "3") {
      return Number(value) as ScaleKey;
    }
  } catch {
    // localStorage unavailable
  }
  return 2;
}

export function saveArabicScale(scale: ScaleKey): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY_SCALE, String(scale));
    dispatchPrefsUpdated();
  } catch {
    // Ignore storage error
  }
}

export function readTranslationScale(): ScaleKey {
  if (typeof window === "undefined") return 2;
  try {
    const value = localStorage.getItem(KEY_TRANSLATION_SCALE);
    if (value === "1" || value === "2" || value === "3") {
      return Number(value) as ScaleKey;
    }
  } catch {
    // localStorage unavailable
  }
  return 2;
}

export function saveTranslationScale(scale: ScaleKey): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY_TRANSLATION_SCALE, String(scale));
    dispatchPrefsUpdated();
  } catch {
    // Ignore storage error
  }
}
