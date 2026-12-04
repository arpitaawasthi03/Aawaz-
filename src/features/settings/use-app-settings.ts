"use client";

import { useEffect, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";
export type TextSizeMode = "standard" | "large" | "extra";
export type SpeechSpeed = 0.75 | 0.9 | 1.1;
export type VoicePitch = 0.88 | 1.02 | 1.15;

export interface AppSettings {
  theme: ThemeMode;
  textSize: TextSizeMode;
  speechSpeed: SpeechSpeed;
  voiceName: string;
  voicePitch: VoicePitch;
}

const SETTINGS_KEY = "awaaz-settings";
const SETTINGS_EVENT = "awaaz-settings-change";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  textSize: "standard",
  speechSpeed: 0.9,
  voiceName: "auto",
  voicePitch: 1.02,
};

let cachedRaw = "";
let cachedSettings: AppSettings = DEFAULT_SETTINGS;

function parseSettings(raw: string | null): AppSettings {
  if (!raw) {
    return DEFAULT_SETTINGS;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const theme: ThemeMode = parsed.theme === "dark" ? "dark" : "light";
    const textSize: TextSizeMode =
      parsed.textSize === "large" || parsed.textSize === "extra"
        ? parsed.textSize
        : "standard";
    const speechSpeed: SpeechSpeed =
      parsed.speechSpeed === 0.75 || parsed.speechSpeed === 1.1
        ? parsed.speechSpeed
        : 0.9;
    const voiceName =
      typeof parsed.voiceName === "string" && parsed.voiceName.trim()
        ? parsed.voiceName
        : "auto";
    const voicePitch: VoicePitch =
      parsed.voicePitch === 0.88 || parsed.voicePitch === 1.15 ? parsed.voicePitch : 1.02;
    return { theme, textSize, speechSpeed, voiceName, voicePitch };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getSettingsSnapshot(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY) ?? "";
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSettings = parseSettings(raw);
    }
    return cachedSettings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getServerSettingsSnapshot(): AppSettings {
  return DEFAULT_SETTINGS;
}

function subscribeSettings(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(SETTINGS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SETTINGS_EVENT, onChange);
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): void {
  const next: AppSettings = {
    ...getSettingsSnapshot(),
    ...patch,
  };
  try {
    const serialized = JSON.stringify(next);
    cachedRaw = serialized;
    cachedSettings = next;
    window.localStorage.setItem(SETTINGS_KEY, serialized);
  } catch {
    cachedSettings = next;
  }
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

export function useAppSettings(): AppSettings {
  const settings = useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
    getServerSettingsSnapshot,
  );

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.textSize = settings.textSize;
  }, [settings.theme, settings.textSize]);

  return settings;
}
