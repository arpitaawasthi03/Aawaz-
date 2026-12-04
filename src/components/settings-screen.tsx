"use client";

import { useEffect, useState } from "react";
import type { AppLanguage } from "@/features/voice/types";
import type { UserProfile } from "@/types/agent";
import { languageCopy, languageOptions } from "@/features/voice/language";
import {
  type FreeVoiceOption,
  listFreeSpeechVoices,
} from "@/features/voice/browser-voice";
import {
  type SpeechSpeed,
  type TextSizeMode,
  type ThemeMode,
  type VoicePitch,
  updateAppSettings,
  useAppSettings,
} from "@/features/settings/use-app-settings";

interface CapabilitiesInfo {
  ai: {
    engine: string;
    model: string;
    geminiConfigured: boolean;
    anthropicConfigured: boolean;
  };
  providers: {
    mode: string;
    ondcConfigured: boolean;
  };
  geocoding: {
    onlineNominatimEnabled: boolean;
  };
}

interface SettingsScreenProps {
  language: AppLanguage;
  activeUserId?: string;
  profiles?: UserProfile[];
  onSwitchProfile?: (userId: string) => void;
  onCreateProfile?: (name: string) => Promise<void>;
  onChangeLanguage: (language: AppLanguage) => void;
  onTestVoice: (
    speed?: SpeechSpeed,
    voiceOverride?: { voiceName?: string; pitch?: VoicePitch },
  ) => void;
}

export function SettingsScreen({
  language,
  activeUserId = "demo-user",
  profiles = [],
  onSwitchProfile,
  onCreateProfile,
  onChangeLanguage,
  onTestVoice,
}: SettingsScreenProps) {
  const copy = languageCopy[language];
  const settings = useAppSettings();
  const [capabilities, setCapabilities] = useState<CapabilitiesInfo | null>(null);
  const [newProfileName, setNewProfileName] = useState("");
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<FreeVoiceOption[]>([]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    let active = true;
    const refreshVoices = () => {
      if (!active) return;
      setAvailableVoices(listFreeSpeechVoices(language));
    };
    void Promise.resolve().then(refreshVoices);
    window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
    return () => {
      active = false;
      window.speechSynthesis.removeEventListener("voiceschanged", refreshVoices);
    };
  }, [language]);

  useEffect(() => {
    let active = true;
    fetch("/api/capabilities", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<CapabilitiesInfo>) : null))
      .then((data) => {
        if (active && data) {
          setCapabilities(data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeUserId) ?? {
    id: activeUserId,
    name: "Ramesh Ji",
    preferredLanguage: language,
    defaultAddress: "Home, Indira Nagar, Lucknow",
  };

  const initials = activeProfile.name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const themes: { value: ThemeMode; label: string }[] = [
    { value: "dark", label: copy.themeDark },
    { value: "light", label: copy.themeLight },
  ];

  const textSizes: { value: TextSizeMode; label: string }[] = [
    { value: "standard", label: copy.textStandard },
    { value: "large", label: copy.textLarge },
    { value: "extra", label: copy.textExtraLarge },
  ];

  const speeds: { value: SpeechSpeed; label: string }[] = [
    { value: 0.75, label: copy.speedSlow },
    { value: 0.9, label: copy.speedNormal },
    { value: 1.1, label: copy.speedFast },
  ];

  const pitches: { value: VoicePitch; label: string }[] = [
    {
      value: 0.88,
      label: language === "hi" ? "गहरी आवाज़" : "Deep",
    },
    {
      value: 1.02,
      label: language === "hi" ? "सामान्य" : "Natural",
    },
    {
      value: 1.15,
      label: language === "hi" ? "ऊंची / मीठी" : "Bright",
    },
  ];

  const handleAddProfile = async () => {
    const trimmed = newProfileName.trim();
    if (!trimmed || !onCreateProfile || creatingProfile) return;
    setCreatingProfile(true);
    try {
      await onCreateProfile(trimmed);
      setNewProfileName("");
    } finally {
      setCreatingProfile(false);
    }
  };

  return (
    <section className="subscreen-card" aria-labelledby="settings-heading">
      <h1 id="settings-heading" className="subscreen-title">
        {copy.settingsHeading}
      </h1>

      <div className="profile-banner-card">
        <span className="avatar-circle is-large" aria-hidden="true">
          {initials || "RJ"}
        </span>
        <div>
          <strong>{activeProfile.name}</strong>
          <span>
            {copy.eyebrow} · {activeProfile.defaultAddress}
          </span>
        </div>
      </div>

      {onSwitchProfile ? (
        <div className="settings-group">
          <h2>
            {language === "hi"
              ? "सदस्य प्रोफ़ाइल (बिना लॉगिन)"
              : language === "hinglish"
                ? "User Profiles (No Login Needed)"
                : "Local Profiles"}
          </h2>
          <div className="settings-options" role="group" aria-label="Local profiles">
            {profiles.map((profile) => (
              <button
                aria-pressed={profile.id === activeUserId}
                className={
                  "settings-option " + (profile.id === activeUserId ? "is-selected" : "")
                }
                key={profile.id}
                onClick={() => onSwitchProfile(profile.id)}
                type="button"
              >
                {profile.name}
              </button>
            ))}
          </div>
          {onCreateProfile ? (
            <div className="profile-create-row">
              <input
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder={
                  language === "hi"
                    ? "नया नाम जोड़ें (जैसे सुनीता जी)"
                    : "Add profile name (e.g. Sunita Ji)"
                }
                type="text"
                value={newProfileName}
              />
              <button
                className="settings-option is-selected"
                disabled={creatingProfile || !newProfileName.trim()}
                onClick={() => void handleAddProfile()}
                type="button"
              >
                {creatingProfile ? "..." : "+ Add"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {capabilities ? (
        <div className="settings-group">
          <h2>{language === "hi" ? "AI और लाइव क्षमताएँ" : "Live AI & System Status"}</h2>
          <div className="capabilities-grid">
            <div className="cap-chip">
              <span>AI Engine</span>
              <strong>{capabilities.ai.model}</strong>
            </div>
            <div className="cap-chip">
              <span>Gemini Key</span>
              <strong>
                {capabilities.ai.geminiConfigured
                  ? "Connected"
                  : "Fallback mode (.env.local)"}
              </strong>
            </div>
            <div className="cap-chip">
              <span>Providers</span>
              <strong>{capabilities.providers.mode.toUpperCase()}</strong>
            </div>
            <div className="cap-chip">
              <span>Geocoding</span>
              <strong>
                {capabilities.geocoding.onlineNominatimEnabled
                  ? "Local + OpenStreetMap"
                  : "Local Lucknow"}
              </strong>
            </div>
          </div>
        </div>
      ) : null}

      <div className="settings-group">
        <h2>{copy.languageSelection}</h2>
        <div
          className="settings-options"
          role="group"
          aria-label={copy.languageSelection}
        >
          {languageOptions.map((option) => (
            <button
              aria-pressed={language === option.value}
              className={
                "settings-option " + (language === option.value ? "is-selected" : "")
              }
              key={option.value}
              onClick={() => onChangeLanguage(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-group">
        <h2>{copy.themeLabel}</h2>
        <div className="settings-options" role="group" aria-label={copy.themeLabel}>
          {themes.map((option) => (
            <button
              aria-pressed={settings.theme === option.value}
              className={
                "settings-option " +
                (settings.theme === option.value ? "is-selected" : "")
              }
              key={option.value}
              onClick={() => updateAppSettings({ theme: option.value })}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-group">
        <h2>{copy.textSizeLabel}</h2>
        <div className="settings-options" role="group" aria-label={copy.textSizeLabel}>
          {textSizes.map((option) => (
            <button
              aria-pressed={settings.textSize === option.value}
              className={
                "settings-option " +
                (settings.textSize === option.value ? "is-selected" : "")
              }
              key={option.value}
              onClick={() => updateAppSettings({ textSize: option.value })}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-group">
        <h2>{copy.speechSpeedLabel}</h2>
        <div className="settings-options" role="group" aria-label={copy.speechSpeedLabel}>
          {speeds.map((option) => (
            <button
              aria-pressed={settings.speechSpeed === option.value}
              className={
                "settings-option " +
                (settings.speechSpeed === option.value ? "is-selected" : "")
              }
              key={option.value}
              onClick={() => {
                updateAppSettings({ speechSpeed: option.value });
                onTestVoice(option.value);
              }}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-group">
        <h2>
          {language === "hi"
            ? "आवाज़ बदलें"
            : language === "hinglish"
              ? "Awaaz Ki Voice Badlein"
              : "Voice & Tone"}
        </h2>
        <p className="voice-helper-text">
          {language === "hi"
            ? "अपनी पसंद की आवाज़ और टोन चुनें।"
            : language === "hinglish"
              ? "Apni pasand ki voice aur tone chunein."
              : "Choose a voice and tone below."}
        </p>
        <div className="voice-picker-row">
          <select
            aria-label="Assistant voice"
            className="voice-select"
            onChange={(event) => {
              const voiceName = event.target.value;
              updateAppSettings({ voiceName });
              onTestVoice(settings.speechSpeed, { voiceName });
            }}
            value={settings.voiceName}
          >
            <option value="auto">
              {language === "hi"
                ? "Auto (सबसे साफ़ हिंदी / भारतीय आवाज़)"
                : "Auto (Best Hindi / Indian English)"}
            </option>
            {availableVoices.map((voice) => (
              <option key={voice.name} value={voice.name}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          <button
            className="settings-option is-selected"
            onClick={() => onTestVoice(settings.speechSpeed)}
            type="button"
          >
            {language === "hi" ? "आवाज़ सुनें" : "Test Voice"}
          </button>
        </div>
        <div className="settings-options" role="group" aria-label="Voice pitch">
          {pitches.map((option) => (
            <button
              aria-pressed={settings.voicePitch === option.value}
              className={
                "settings-option " +
                (settings.voicePitch === option.value ? "is-selected" : "")
              }
              key={option.value}
              onClick={() => {
                updateAppSettings({ voicePitch: option.value });
                onTestVoice(settings.speechSpeed, { pitch: option.value });
              }}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
