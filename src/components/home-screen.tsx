"use client";

import Link from "next/link";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { BrowserVoiceProvider } from "@/features/voice/browser-voice";
import { languageCopy, languageOptions } from "@/features/voice/language";
import type { AppLanguage, VoiceErrorCode } from "@/features/voice/types";
import type {
  AgentAction,
  AgentResponse,
  ConversationTurn,
  Coordinates,
  Domain,
  NavigationTarget,
  Order,
  ProviderOption,
  StatusEvent,
  UserProfile,
} from "@/types/agent";
import { RideFlowPanel } from "@/components/ride-flow-panel";
import { HistoryScreen } from "@/components/history-screen";
import { SettingsScreen } from "@/components/settings-screen";
import { SaathiGoApp } from "@/components/roadrider/RoadRiderApp";
import { type SpeechSpeed, useAppSettings } from "@/features/settings/use-app-settings";

type VoiceStatus = "idle" | "listening" | "speaking";
type ActiveScreen = "home" | "roadrider" | "history" | "settings";

interface ActivityItem {
  id: string;
  kind: Domain;
  title: string;
  subtitle: string;
  createdAt: string;
  orderId?: string;
}

const LANGUAGE_KEY = "awaaz-language";
const SESSION_KEY = "awaaz-session";
const LANGUAGE_EVENT = "awaaz-language-change";

function isAppLanguage(value: string | null): value is AppLanguage {
  return value === "hi" || value === "en" || value === "hinglish";
}

function subscribeLanguage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(LANGUAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LANGUAGE_EVENT, onChange);
  };
}

function getLanguageSnapshot(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    return isAppLanguage(saved) ? saved : "hinglish";
  } catch {
    return "hinglish";
  }
}

function getServerLanguageSnapshot(): AppLanguage {
  return "hinglish";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAgentResponse(value: unknown): value is AgentResponse {
  return (
    isRecord(value) &&
    typeof value.sessionId === "string" &&
    typeof value.phase === "string" &&
    typeof value.assistantText === "string" &&
    Array.isArray(value.options)
  );
}

function getOrCreateSessionId(): string {
  try {
    const stored = window.localStorage.getItem(SESSION_KEY);
    if (stored && /^[a-zA-Z0-9-]{8,100}$/u.test(stored)) {
      return stored;
    }
    const created = window.crypto.randomUUID();
    window.localStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return window.crypto.randomUUID();
  }
}

function asksForCurrentLocation(text: string): boolean {
  return /\b(here|yahin|yaha|my\s+(?:live\s+)?location|my\s+current\s+location|current\s+(?:gps\s+)?location|use\s+my\s+location|from\s+here)\b|यहाँ|यहीं|मेरी\s*(?:लोकेशन|जगह)|अभी\s*की\s*लोकेशन/iu.test(
    text,
  );
}

function getCurrentLocation(): Promise<Coordinates | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      () => resolve(null),
      { maximumAge: 60_000, timeout: 3_500, enableHighAccuracy: false },
    );
  });
}

function formatShortTime(iso: string): string {
  const diffMin = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 60_000),
  );
  if (diffMin < 1) {
    return "Just now";
  }
  if (diffMin < 60) {
    return `${diffMin} min ago`;
  }
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) {
    return `${diffHr} hr ago`;
  }
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "short" }).format(new Date(iso));
}

function ActivityGlyph({ kind }: { kind: ActivityItem["kind"] }) {
  if (kind === "food") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M7 4v7a2 2 0 0 0 4 0V4M9 4v16M16 4v16M16 4c2 0 3 2 3 5h-3" />
      </svg>
    );
  }
  if (kind === "grocery") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M4 5h2l2.2 9.5h9.8l2-7H7.5M9 19a1 1 0 1 0 0 .01M17 19a1 1 0 1 0 0 .01" />
      </svg>
    );
  }
  if (kind === "courier") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M5 13l2-5h10l2 5M4 13h16v4H4zM7 17v2M17 17v2" />
    </svg>
  );
}

async function fetchRecentActivity(userId = "demo-user"): Promise<ActivityItem[]> {
  try {
    const ordersRes = await fetch(`/api/orders?userId=${encodeURIComponent(userId)}`, {
      cache: "no-store",
    });
    const items: ActivityItem[] = [];
    if (ordersRes.ok) {
      const data = (await ordersRes.json()) as { orders?: Order[] };
      for (const order of (data.orders ?? []).slice(0, 3)) {
        items.push({
          id: order.id,
          kind: order.domain,
          title:
            order.domain === "ride"
              ? "Ride booked"
              : order.domain === "food"
                ? "Food order placed"
                : order.domain === "courier"
                  ? "Courier parcel booked"
                  : "Grocery order placed",
          subtitle: `${order.option.provider} · ₹${order.option.price}`,
          createdAt: order.createdAt,
          orderId: order.id,
        });
      }
    }
    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return items.slice(0, 3);
  } catch {
    return [];
  }
}

export function HomeScreen() {
  const language = useSyncExternalStore(
    subscribeLanguage,
    getLanguageSnapshot,
    getServerLanguageSnapshot,
  );
  const [sessionId] = useState(() =>
    typeof window === "undefined" ? "" : getOrCreateSessionId(),
  );
  const settings = useAppSettings();
  const [isOffline, setIsOffline] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>("home");
  const [busy, setBusy] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [caption, setCaption] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [agentState, setAgentState] = useState<AgentResponse | null>(null);
  const [chatMessages, setChatMessages] = useState<ConversationTurn[]>([]);
  const [liveVoice, setLiveVoice] = useState(false);
  const [activeUserId, setActiveUserId] = useState("demo-user");
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [gpsPlaceLabel, setGpsPlaceLabel] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<Coordinates | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [saathiGoNavTarget, setSaathiGoNavTarget] = useState<NavigationTarget | null>(
    null,
  );
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const providerRef = useRef<BrowserVoiceProvider | null>(null);
  const lastSpokenStatus = useRef<string | null>(null);
  const liveVoiceRef = useRef(false);
  const activeScreenRef = useRef<ActiveScreen>("home");
  const autoListenTimerRef = useRef<number | null>(null);
  const silentRetryRef = useRef(0);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const threadRef = useRef<HTMLElement | null>(null);
  const copy = useMemo(() => languageCopy[language], [language]);

  const refreshRecentActivity = useCallback(
    async (userIdOverride?: string) => {
      const items = await fetchRecentActivity(userIdOverride ?? activeUserId);
      setRecentActivity(items);
    },
    [activeUserId],
  );

  useEffect(() => {
    let active = true;
    providerRef.current = new BrowserVoiceProvider();
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const updateOnlineStatus = () => setIsOffline(!navigator.onLine);
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);
    void fetchRecentActivity().then((items) => {
      if (active) {
        setRecentActivity(items);
      }
    });
    void fetch("/api/profiles", { cache: "no-store" })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ profiles?: UserProfile[] }>) : null,
      )
      .then((data) => {
        if (active && data?.profiles) {
          setProfiles(data.profiles);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (autoListenTimerRef.current !== null) {
        window.clearTimeout(autoListenTimerRef.current);
      }
      window.removeEventListener("online", updateOnlineStatus);
      window.removeEventListener("offline", updateOnlineStatus);
      providerRef.current?.stopListening();
      providerRef.current?.cancelSpeech();
    };
  }, []);

  useEffect(() => {
    activeScreenRef.current = activeScreen;
  }, [activeScreen]);

  useEffect(() => {
    document.documentElement.lang = language === "hi" ? "hi" : "en";
  }, [language]);

  const orderId = agentState?.phase === "status" ? agentState.order?.id : undefined;
  useEffect(() => {
    if (!orderId) {
      return;
    }
    const interval = window.setInterval(async () => {
      try {
        const result = await fetch(
          "/api/orders/" +
            encodeURIComponent(orderId) +
            "?language=" +
            encodeURIComponent(language),
          { cache: "no-store" },
        );
        if (!result.ok) {
          return;
        }
        const payload: unknown = await result.json();
        if (!isRecord(payload) || !Array.isArray(payload.events)) {
          return;
        }
        const events = payload.events as StatusEvent[];
        const currentEvent = events.find((event) => event.isCurrent);
        setAgentState((current) =>
          current?.order?.id === orderId ? { ...current, events } : current,
        );
        if (currentEvent && currentEvent.status !== lastSpokenStatus.current) {
          lastSpokenStatus.current = currentEvent.status;
          setCaption(currentEvent.detail);
          setStatus("speaking");
          providerRef.current?.speak(
            currentEvent.detail,
            language,
            () => setStatus("idle"),
            {
              rate: settings.speechSpeed,
              voiceName: settings.voiceName,
              pitch: settings.voicePitch,
            },
          );
        }
      } catch {
        // Keep last visible status if polling fails.
      }
    }, 5_000);
    return () => window.clearInterval(interval);
  }, [language, orderId, settings.speechSpeed, settings.voiceName, settings.voicePitch]);

  function changeLanguage(nextLanguage: AppLanguage) {
    try {
      window.localStorage.setItem(LANGUAGE_KEY, nextLanguage);
    } catch {
      // Storage unavailable fallback.
    }
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
    if (!transcript && !agentState) {
      setCaption(null);
    }
    setErrorMessage(null);
  }

  function speakReply(
    reply: string,
    rateOverride?: SpeechSpeed,
    allowAutoContinue = false,
    voiceOverride?: { voiceName?: string; pitch?: number },
  ) {
    setCaption(reply);
    setErrorMessage(null);
    setStatus("speaking");
    const onSpeechFinish = () => {
      setStatus("idle");
      if (
        allowAutoContinue &&
        liveVoiceRef.current &&
        activeScreenRef.current === "home"
      ) {
        if (autoListenTimerRef.current !== null) {
          window.clearTimeout(autoListenTimerRef.current);
        }
        autoListenTimerRef.current = window.setTimeout(() => {
          if (liveVoiceRef.current && activeScreenRef.current === "home") {
            startListening();
          }
        }, 350);
      }
    };
    providerRef.current?.speak(reply, language, onSpeechFinish, {
      rate: rateOverride ?? settings.speechSpeed,
      voiceName: voiceOverride?.voiceName ?? settings.voiceName,
      pitch: voiceOverride?.pitch ?? settings.voicePitch,
    });
    if (!providerRef.current) {
      onSpeechFinish();
    }
  }

  async function sendToAgent(text: string, action?: AgentAction) {
    providerRef.current?.cancelSpeech();
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      speakReply(copy.offlineBanner);
      setErrorMessage(copy.offlineBanner);
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatus("idle");
    try {
      const activeSessionId = sessionId || getOrCreateSessionId();
      const shouldGetLocation =
        action?.type === "share_location" || asksForCurrentLocation(text);
      let currentLocation = shouldGetLocation ? gpsCoords : null;
      if (shouldGetLocation && !currentLocation) {
        currentLocation = await getCurrentLocation();
        if (currentLocation) {
          setGpsCoords(currentLocation);
        }
      }
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSessionId,
          userId: activeUserId,
          text,
          language,
          action,
          currentLocation: currentLocation ?? undefined,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !isAgentResponse(result)) {
        throw new Error("agent request failed");
      }
      setAgentState(result);
      if (result.navigationTarget?.tab === "saathigo") {
        setSaathiGoNavTarget(result.navigationTarget);
        window.setTimeout(() => setActiveScreen("roadrider"), 450);
      }
      if (Array.isArray(result.messages) && result.messages.length > 0) {
        setChatMessages(result.messages);
      } else {
        setChatMessages((prev) => [
          ...prev,
          { role: "user", text },
          { role: "assistant", text: result.assistantText },
        ]);
      }
      const currentEvent = result.events?.find((event) => event.isCurrent);
      if (result.phase === "status" || /\b(?:delete|remove|hata)\b/iu.test(text)) {
        if (currentEvent) {
          lastSpokenStatus.current = currentEvent.status;
        }
        void refreshRecentActivity();
      }
      const shouldContinueLive = liveVoiceRef.current && result.phase !== "status";
      speakReply(result.assistantText, undefined, shouldContinueLive);
    } catch {
      speakReply(copy.serviceError);
      setErrorMessage(copy.serviceError);
    } finally {
      setBusy(false);
    }
  }

  function handleTranscript(text: string, confidence: number | null) {
    const cleanedText = text.trim();
    if (!cleanedText) {
      setStatus("idle");
      setErrorMessage(languageCopy[language].errors["no-speech"]);
      return;
    }
    setTranscript(cleanedText);
    if (confidence !== null && confidence < 0.35) {
      speakReply(copy.repeatReply, undefined, liveVoiceRef.current);
      return;
    }
    void sendToAgent(cleanedText);
  }

  function startListening() {
    providerRef.current?.cancelSpeech();
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    const provider = providerRef.current;
    if (!provider || !provider.isSupported()) {
      liveVoiceRef.current = false;
      setLiveVoice(false);
      setErrorMessage(copy.voiceUnavailable);
      textInputRef.current?.focus();
      return;
    }
    setErrorMessage(null);
    setInterimTranscript("");
    provider.listen(language, {
      onStart: () => setStatus("listening"),
      onInterim: (partial) => {
        silentRetryRef.current = 0;
        setInterimTranscript(partial);
      },
      onTranscript: ({ text, confidence }) => {
        silentRetryRef.current = 0;
        setInterimTranscript("");
        handleTranscript(text, confidence);
      },
      onSilence: () => {
        setInterimTranscript("");
        if (
          liveVoiceRef.current &&
          silentRetryRef.current < 3 &&
          activeScreenRef.current === "home"
        ) {
          silentRetryRef.current += 1;
          autoListenTimerRef.current = window.setTimeout(() => {
            if (liveVoiceRef.current && activeScreenRef.current === "home") {
              startListening();
            }
          }, 220);
          return;
        }
        setStatus("idle");
        setErrorMessage(languageCopy[language].errors["no-speech"]);
      },
      onError: (error: VoiceErrorCode) => {
        setInterimTranscript("");
        if (
          error === "no-speech" &&
          liveVoiceRef.current &&
          silentRetryRef.current < 3 &&
          activeScreenRef.current === "home"
        ) {
          silentRetryRef.current += 1;
          autoListenTimerRef.current = window.setTimeout(() => {
            if (liveVoiceRef.current && activeScreenRef.current === "home") {
              startListening();
            }
          }, 220);
          return;
        }
        setStatus("idle");
        if (error === "permission-denied" || error === "not-supported") {
          liveVoiceRef.current = false;
          setLiveVoice(false);
        }
        setErrorMessage(languageCopy[language].errors[error]);
      },
    });
  }

  function toggleLiveVoice() {
    silentRetryRef.current = 0;
    const next = !liveVoiceRef.current;
    liveVoiceRef.current = next;
    setLiveVoice(next);
    if (!next) {
      if (autoListenTimerRef.current !== null) {
        window.clearTimeout(autoListenTimerRef.current);
        autoListenTimerRef.current = null;
      }
      providerRef.current?.stopListening();
      providerRef.current?.cancelSpeech();
      setStatus("idle");
    } else if (status === "idle" && !busy) {
      startListening();
    }
  }

  function onMicClick() {
    silentRetryRef.current = 0;
    if (status === "listening") {
      liveVoiceRef.current = false;
      setLiveVoice(false);
      providerRef.current?.stopListening();
      setStatus("idle");
      return;
    }
    if (status === "speaking") {
      liveVoiceRef.current = false;
      setLiveVoice(false);
      providerRef.current?.cancelSpeech();
      setStatus("idle");
      return;
    }
    liveVoiceRef.current = true;
    setLiveVoice(true);
    startListening();
  }

  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedText = textInput.trim();
    if (!cleanedText || busy) {
      return;
    }
    setTextInput("");
    setTranscript(cleanedText);
    void sendToAgent(cleanedText);
  }

  function startQuickAction(prompt: string, action?: AgentAction) {
    if (busy) {
      return;
    }
    setTranscript(prompt);
    window.scrollTo({ top: 0, behavior: "smooth" });
    void sendToAgent(prompt, action);
  }

  function selectOption(option: ProviderOption) {
    setTranscript(option.provider);
    void sendToAgent("I choose this option.", {
      type: "select_option",
      optionId: option.id,
    });
  }

  function confirmRide(confirmed: boolean) {
    const action: AgentAction = confirmed
      ? { type: "confirm_yes" }
      : { type: "confirm_no" };
    const answer = confirmed ? "yes" : "no";
    setTranscript(answer);
    void sendToAgent(answer, action);
  }

  function repeatOrder(orderIdToRepeat: string) {
    setActiveScreen("home");
    setTranscript(copy.repeatOrderLabel);
    void sendToAgent("repeat order", {
      type: "repeat_order",
      orderId: orderIdToRepeat,
    });
  }

  function shareLocation() {
    const text =
      language === "hi"
        ? "मेरी मौजूदा जगह इस्तेमाल करें"
        : language === "hinglish"
          ? "Meri current location use karein"
          : "Use my current location";
    void sendToAgent(text, { type: "share_location" });
  }

  function bookAnotherRide() {
    const text =
      language === "hi"
        ? "नया ऑर्डर शुरू करें"
        : language === "hinglish"
          ? "Naya order shuru karein"
          : "Start a new order";
    setTranscript("");
    setCaption(null);
    void sendToAgent(text, { type: "new_order" });
  }

  async function detectGpsLocation() {
    if (locatingGps || busy) return;
    setLocatingGps(true);
    try {
      const coords = await getCurrentLocation();
      if (!coords) {
        setErrorMessage(copy.locationUnavailable);
        return;
      }
      setGpsCoords(coords);
      const res = await fetch(
        `/api/geocode?lat=${encodeURIComponent(coords.latitude)}&lon=${encodeURIComponent(coords.longitude)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const data = (await res.json()) as { canonical?: string };
        const label = data.canonical ?? "Current GPS location";
        setGpsPlaceLabel(label);
        setCaption(
          language === "hi"
            ? `आपकी लोकेशन मिली: ${label}`
            : language === "hinglish"
              ? `Aapki GPS location mil gayi: ${label}`
              : `GPS location detected: ${label}`,
        );
      }
    } catch {
      setErrorMessage(copy.locationUnavailable);
    } finally {
      setLocatingGps(false);
    }
  }

  async function deleteRecentOrder(orderIdToDelete: string) {
    setRecentActivity((prev) => prev.filter((item) => item.orderId !== orderIdToDelete));
    await fetch(`/api/orders/${encodeURIComponent(orderIdToDelete)}`, {
      method: "DELETE",
    }).catch(() => undefined);
    void refreshRecentActivity();
  }

  function handleSwitchProfile(nextUserId: string) {
    setActiveUserId(nextUserId);
    setAgentState(null);
    setChatMessages([]);
    setCaption(null);
    setTranscript("");
    void refreshRecentActivity(nextUserId);
  }

  async function handleCreateProfile(name: string) {
    const res = await fetch("/api/profiles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, preferredLanguage: language }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        profile: UserProfile;
        profiles: UserProfile[];
      };
      setProfiles(data.profiles);
      handleSwitchProfile(data.profile.id);
    }
  }

  const activeProfile = profiles.find((p) => p.id === activeUserId) ?? {
    id: activeUserId,
    name: "Ramesh Ji",
    preferredLanguage: language,
    defaultAddress: "Home, Indira Nagar, Lucknow",
  };
  const profileInitials =
    activeProfile.name
      .split(/\s+/)
      .map((part) => part[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase() || "RJ";

  function resetToHomeWelcome() {
    providerRef.current?.stopListening();
    providerRef.current?.cancelSpeech();
    liveVoiceRef.current = false;
    setLiveVoice(false);
    setStatus("idle");
    setAgentState(null);
    setChatMessages([]);
    setTranscript("");
    setInterimTranscript("");
    setCaption(null);
    setErrorMessage(null);
  }

  const isListening = status === "listening";
  const isSpeaking = status === "speaking";
  const micLabel = isListening
    ? copy.listening
    : isSpeaking
      ? copy.stopReplyLabel
      : copy.tapToSpeak;
  const hasConversation = Boolean(
    agentState || transcript || caption || chatMessages.length > 0,
  );

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [chatMessages.length, caption, transcript, isListening]);

  return (
    <div className="dash-shell">
      <div className="ambient-glow" aria-hidden="true" />
      <div className="ambient-waves" aria-hidden="true" />

      <aside className="dash-sidebar" aria-label="Sidebar navigation">
        <Link
          className="brand dash-brand"
          href="/"
          onClick={() => setActiveScreen("home")}
          aria-label="Awaaz home"
        >
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" role="img">
              <path
                d="M20 6v28M11 13v14M29 13v14M4 18v4M36 18v4"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="3.6"
              />
            </svg>
          </span>
          <span className="brand-name">Awaaz</span>
        </Link>

        <nav className="dash-nav" aria-label="Main sections">
          <button
            aria-current={activeScreen === "home" ? "page" : undefined}
            className={"dash-nav-item " + (activeScreen === "home" ? "is-active" : "")}
            onClick={() => setActiveScreen("home")}
            type="button"
          >
            <span className="dash-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4 11l8-7 8 7v9h-5v-5H9v5H4z" />
              </svg>
            </span>
            <span>{copy.navHome}</span>
          </button>

          <button
            aria-current={activeScreen === "roadrider" ? "page" : undefined}
            className={
              "dash-nav-item " + (activeScreen === "roadrider" ? "is-active" : "")
            }
            onClick={() => setActiveScreen("roadrider")}
            type="button"
          >
            <span className="dash-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="4" y="5" width="16" height="14" rx="3" />
                <path d="M8 10h8M8 14h5" />
              </svg>
            </span>
            <span>SaathiGo</span>
          </button>

          <button
            aria-current={activeScreen === "history" ? "page" : undefined}
            className={"dash-nav-item " + (activeScreen === "history" ? "is-active" : "")}
            onClick={() => setActiveScreen("history")}
            type="button"
          >
            <span className="dash-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" />
                <path d="M12 8v4l3 2" />
              </svg>
            </span>
            <span>{copy.navHistory}</span>
          </button>

          <button
            aria-current={activeScreen === "settings" ? "page" : undefined}
            className={
              "dash-nav-item " + (activeScreen === "settings" ? "is-active" : "")
            }
            onClick={() => setActiveScreen("settings")}
            type="button"
          >
            <span className="dash-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4" />
              </svg>
            </span>
            <span>{copy.navSettings}</span>
          </button>
        </nav>
      </aside>

      <div className="dash-workspace">
        <header className="dash-topbar">
          <div className="dash-mobile-brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 40 40" role="img">
                <path
                  d="M20 6v28M11 13v14M29 13v14M4 18v4M36 18v4"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="3.6"
                />
              </svg>
            </span>
            <span className="brand-name">Awaaz</span>
          </div>

          <div className="dash-topbar-pills">
            <label className="lang-select-pill">
              <span className="sr-only">{copy.languageSelection}</span>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
              </svg>
              <select
                aria-label={copy.languageSelection}
                onChange={(event) => changeLanguage(event.target.value as AppLanguage)}
                value={language}
              >
                {languageOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              aria-label={copy.navSettings}
              className="profile-orb-btn"
              onClick={() => setActiveScreen("settings")}
              type="button"
            >
              <i className="online-dot" aria-hidden="true" />
              <span>{profileInitials}</span>
              <span className="profile-caret" aria-hidden="true">
                ⌄
              </span>
            </button>
          </div>
        </header>

        {isOffline ? (
          <p className="offline-banner" role="alert">
            {copy.offlineBanner}
          </p>
        ) : null}

        <main className="dash-main">
          {activeScreen === "roadrider" ? (
            <section className="subscreen-card" aria-label="SaathiGo services">
              <SaathiGoApp
                initialOverlayId={saathiGoNavTarget?.overlayId}
                initialScreen={saathiGoNavTarget?.saathiGoScreen ?? "home"}
                initialService={saathiGoNavTarget?.saathiGoService ?? "food"}
                key={`${activeUserId}-${saathiGoNavTarget?.saathiGoScreen ?? "home"}-${saathiGoNavTarget?.overlayId ?? ""}`}
                userId={activeUserId}
                variant="embedded"
              />
            </section>
          ) : null}

          {activeScreen === "history" ? (
            <HistoryScreen busy={busy} language={language} onRepeatOrder={repeatOrder} />
          ) : null}

          {activeScreen === "settings" ? (
            <SettingsScreen
              activeUserId={activeUserId}
              language={language}
              onChangeLanguage={changeLanguage}
              onCreateProfile={handleCreateProfile}
              onSwitchProfile={handleSwitchProfile}
              onTestVoice={(speed, voiceOverride) =>
                speakReply(copy.speedSampleText, speed, false, voiceOverride)
              }
              profiles={profiles}
            />
          ) : null}

          {activeScreen === "home" ? (
            !hasConversation ? (
              <div className="ref-landing-shell">
                <section className="hero-stage" aria-labelledby="welcome-heading">
                  <div className="hero-copy-col">
                    <h1 id="welcome-heading" className="hero-headline">
                      {copy.heroTopLine}
                      <br />
                      {copy.heroBottomPrefix}
                      <span className="hero-accent">Awaaz</span>
                      {copy.heroBottomSuffix}
                    </h1>
                    <p className="hero-sub">{copy.introduction}</p>
                  </div>

                  <div className="hero-orb-col">
                    <div className="hero-orb-wave-row">
                      <span className="hero-wave" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                      <button
                        aria-label={micLabel}
                        aria-pressed={isListening}
                        className={
                          "mic-button is-hero-orb " +
                          (isListening ? "is-listening" : isSpeaking ? "is-speaking" : "")
                        }
                        disabled={busy}
                        onClick={onMicClick}
                        type="button"
                      >
                        <span className="mic-ring mic-ring-one" aria-hidden="true" />
                        <span className="mic-ring mic-ring-two" aria-hidden="true" />
                        <svg aria-hidden="true" className="mic-icon" viewBox="0 0 48 48">
                          <rect x="18" y="7" width="12" height="23" rx="6" />
                          <path d="M11 23a13 13 0 0 0 26 0M24 36v7m-7 0h14" />
                        </svg>
                      </button>
                      <span className="hero-wave" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    </div>

                    <div className="hero-orb-actions">
                      <button
                        className="tap-speak-pill"
                        disabled={busy}
                        onClick={onMicClick}
                        type="button"
                      >
                        <span className="live-emerald-dot" aria-hidden="true" />
                        <span>{micLabel}</span>
                      </button>

                      <button
                        aria-pressed={liveVoice}
                        className={"live-chat-toggle " + (liveVoice ? "is-on" : "")}
                        disabled={busy}
                        onClick={toggleLiveVoice}
                        type="button"
                      >
                        {liveVoice ? copy.liveChatOnLabel : copy.liveChatOffLabel}
                      </button>
                    </div>
                  </div>
                </section>

                <section
                  className="ref-service-cards"
                  aria-label={copy.quickActionsLabel}
                >
                  <button
                    className="ref-service-card"
                    disabled={busy}
                    onClick={() =>
                      startQuickAction(copy.quickRidePrompt, { type: "new_ride" })
                    }
                    type="button"
                  >
                    <span className="ref-card-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M5 13l2-5h10l2 5M4 13h16v4H4zM7 17v2M17 17v2" />
                      </svg>
                    </span>
                    <span className="ref-card-copy">
                      <strong>{copy.quickRideTitle}</strong>
                      <small>{copy.quickRideSub}</small>
                    </span>
                    <span className="ref-card-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>

                  <button
                    className="ref-service-card"
                    disabled={busy}
                    onClick={() =>
                      startQuickAction(copy.quickFoodPrompt, { type: "new_order" })
                    }
                    type="button"
                  >
                    <span className="ref-card-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M7 4v7a2 2 0 0 0 4 0V4M9 4v16M16 4v16M16 4c2 0 3 2 3 5h-3" />
                      </svg>
                    </span>
                    <span className="ref-card-copy">
                      <strong>{copy.quickFoodTitle}</strong>
                      <small>{copy.quickFoodSub}</small>
                    </span>
                    <span className="ref-card-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>

                  <button
                    className="ref-service-card"
                    disabled={busy}
                    onClick={() =>
                      startQuickAction(copy.quickGroceryPrompt, { type: "new_order" })
                    }
                    type="button"
                  >
                    <span className="ref-card-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M4 5h2l2.2 9.5h9.8l2-7H7.5M9 19a1 1 0 1 0 0 .01M17 19a1 1 0 1 0 0 .01" />
                      </svg>
                    </span>
                    <span className="ref-card-copy">
                      <strong>{copy.quickGroceryTitle}</strong>
                      <small>{copy.quickGrocerySub}</small>
                    </span>
                    <span className="ref-card-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>

                  <button
                    className="ref-service-card"
                    disabled={busy}
                    onClick={() =>
                      startQuickAction(copy.quickCourierPrompt, { type: "new_courier" })
                    }
                    type="button"
                  >
                    <span className="ref-card-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10" />
                      </svg>
                    </span>
                    <span className="ref-card-copy">
                      <strong>{copy.quickCourierTitle}</strong>
                      <small>{copy.quickCourierSub}</small>
                    </span>
                    <span className="ref-card-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                </section>

                <section
                  className="ref-recent-card"
                  aria-labelledby="recent-activity-heading"
                >
                  <div className="panel-header-row">
                    <h2 id="recent-activity-heading">
                      <span aria-hidden="true">🕒</span> {copy.recentActivityLabel}
                    </h2>
                    <button
                      className="see-all-link is-coral"
                      onClick={() => setActiveScreen("history")}
                      type="button"
                    >
                      {copy.seeAllLabel} →
                    </button>
                  </div>

                  {recentActivity.length === 0 ? (
                    <p className="subscreen-empty">{copy.noRecentActivity}</p>
                  ) : (
                    <ul className="activity-list">
                      {recentActivity.slice(0, 1).map((item) => (
                        <li className="activity-row-wrap" key={item.id}>
                          <button
                            className="activity-row-btn"
                            onClick={() =>
                              item.orderId
                                ? repeatOrder(item.orderId)
                                : setActiveScreen("history")
                            }
                            type="button"
                          >
                            <span className="activity-icon" aria-hidden="true">
                              <ActivityGlyph kind={item.kind} />
                            </span>
                            <span className="activity-copy">
                              <strong>{item.title}</strong>
                              <span>
                                {item.subtitle} · {formatShortTime(item.createdAt)}
                              </span>
                            </span>
                            <span aria-hidden="true">›</span>
                          </button>
                          {item.orderId ? (
                            <button
                              aria-label={`Delete ${item.title}`}
                              className="activity-delete-btn"
                              onClick={() => void deleteRecentOrder(item.orderId!)}
                              title="Delete order"
                              type="button"
                            >
                              ×
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {errorMessage ? (
                  <p className="error-message" role="status">
                    {errorMessage}
                  </p>
                ) : null}

                <section
                  className={
                    "ref-bottom-dock " +
                    (isListening ? "is-listening" : isSpeaking ? "is-speaking" : "")
                  }
                  aria-live="polite"
                >
                  <div className="ref-dock-status">
                    <span className="dock-sparkle" aria-hidden="true">
                      ✦
                    </span>
                    <div>
                      <strong>
                        {isListening
                          ? copy.listening
                          : isSpeaking
                            ? copy.speakingLabel
                            : copy.awaazReadyTitle}
                      </strong>
                      <p>
                        {isListening
                          ? interimTranscript
                            ? `"${interimTranscript}"`
                            : copy.listeningSub
                          : (caption ?? copy.awaazReadySub)}
                      </p>
                    </div>
                  </div>

                  <form className="ref-dock-form" onSubmit={submitText}>
                    <label className="sr-only" htmlFor="message">
                      {copy.textPlaceholder}
                    </label>
                    <input
                      autoComplete="off"
                      disabled={busy}
                      id="message"
                      onChange={(event) => setTextInput(event.target.value)}
                      placeholder={copy.textPlaceholder}
                      ref={textInputRef}
                      value={textInput}
                    />
                    <button
                      className="dock-gps-chip"
                      disabled={busy || locatingGps}
                      onClick={() => void detectGpsLocation()}
                      type="button"
                    >
                      {locatingGps
                        ? "GPS..."
                        : gpsPlaceLabel
                          ? gpsPlaceLabel.split(",")[0]
                          : "GPS"}
                    </button>
                    <button
                      aria-label={micLabel}
                      aria-pressed={isListening}
                      className={
                        "prompt-mic-mini is-coral-orb " +
                        (isListening ? "is-listening" : "")
                      }
                      disabled={busy}
                      onClick={onMicClick}
                      type="button"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24">
                        <rect x="9" y="3" width="6" height="11" rx="3" />
                        <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
                      </svg>
                    </button>
                    <button
                      aria-label={copy.sendLabel}
                      className="prompt-send-mini"
                      disabled={busy}
                      type="submit"
                    >
                      <span>{busy ? "..." : copy.sendLabel}</span>
                    </button>
                  </form>
                </section>
              </div>
            ) : (
              <>
                <section className="active-chat-topbar" aria-label="Active workspace">
                  <div className="active-chat-meta">
                    <span
                      className={
                        "active-orb-dot " +
                        (isListening ? "is-listening" : isSpeaking ? "is-speaking" : "")
                      }
                      aria-hidden="true"
                    />
                    <div>
                      <strong>
                        {isListening
                          ? copy.listening
                          : isSpeaking
                            ? copy.speakingLabel
                            : "Awaaz Live Workspace"}
                      </strong>
                      <span>
                        {interimTranscript
                          ? `"${interimTranscript}"`
                          : gpsPlaceLabel
                            ? `GPS: ${gpsPlaceLabel}`
                            : "Chat and live tracking stay focused below"}
                      </span>
                    </div>
                  </div>
                  <div className="active-chat-controls">
                    <button
                      className="intent-pill gps-pill-btn"
                      disabled={busy || locatingGps}
                      onClick={() => void detectGpsLocation()}
                      type="button"
                    >
                      {locatingGps
                        ? "GPS..."
                        : gpsPlaceLabel
                          ? gpsPlaceLabel.split(",")[0]
                          : "GPS"}
                    </button>
                    <button
                      aria-pressed={liveVoice}
                      className={"live-chat-toggle " + (liveVoice ? "is-on" : "")}
                      disabled={busy}
                      onClick={toggleLiveVoice}
                      type="button"
                    >
                      {liveVoice ? copy.liveChatOnLabel : copy.liveChatOffLabel}
                    </button>
                    <button
                      className="secondary-flow-button compact-reset-btn"
                      disabled={busy}
                      onClick={resetToHomeWelcome}
                      type="button"
                    >
                      + New chat
                    </button>
                  </div>
                </section>

                <div className="dash-content-grid">
                  <div className="dash-main-col">
                    {hasConversation || errorMessage ? (
                      <section
                        aria-live="polite"
                        aria-atomic="false"
                        className="conversation-thread"
                        ref={threadRef}
                      >
                        {chatMessages.length > 0 ? (
                          chatMessages.slice(-8).map((entry, idx) =>
                            entry.role === "user" ? (
                              <div
                                className="user-chat-row"
                                key={`u-${idx}-${entry.text.slice(0, 12)}`}
                              >
                                <div className="user-chat-bubble">
                                  <span
                                    className="chat-avatar user-avatar"
                                    aria-hidden="true"
                                  >
                                    <svg viewBox="0 0 24 24">
                                      <circle cx="12" cy="8" r="4" />
                                      <path d="M5 20a7 7 0 0 1 14 0" />
                                    </svg>
                                  </span>
                                  <div className="chat-copy">
                                    <span className="chat-sender">{copy.youSaid}</span>
                                    <p>{entry.text}</p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div
                                className={
                                  "assistant-chat-bubble " +
                                  (isSpeaking && idx === chatMessages.slice(-8).length - 1
                                    ? "is-speaking"
                                    : "")
                                }
                                key={`a-${idx}-${entry.text.slice(0, 12)}`}
                              >
                                <span
                                  className="chat-avatar assistant-avatar"
                                  aria-hidden="true"
                                >
                                  <svg viewBox="0 0 40 40">
                                    <path
                                      d="M20 8v24M12 14v12M28 14v12M5 18v4M35 18v4"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeLinecap="round"
                                      strokeWidth="3.6"
                                    />
                                  </svg>
                                </span>
                                <div className="chat-copy">
                                  <span className="chat-sender">
                                    {isSpeaking &&
                                    idx === chatMessages.slice(-8).length - 1
                                      ? copy.speakingLabel
                                      : copy.latestCaption}
                                  </span>
                                  <p className="caption-text">{entry.text}</p>
                                </div>
                              </div>
                            ),
                          )
                        ) : (
                          <>
                            {transcript ? (
                              <div className="user-chat-row">
                                <div className="user-chat-bubble">
                                  <span
                                    className="chat-avatar user-avatar"
                                    aria-hidden="true"
                                  >
                                    <svg viewBox="0 0 24 24">
                                      <circle cx="12" cy="8" r="4" />
                                      <path d="M5 20a7 7 0 0 1 14 0" />
                                    </svg>
                                  </span>
                                  <div className="chat-copy">
                                    <span className="chat-sender">{copy.youSaid}</span>
                                    <p>{transcript}</p>
                                  </div>
                                </div>
                              </div>
                            ) : null}

                            {caption ? (
                              <div
                                className={
                                  "assistant-chat-bubble " +
                                  (isSpeaking ? "is-speaking" : "")
                                }
                              >
                                <span
                                  className="chat-avatar assistant-avatar"
                                  aria-hidden="true"
                                >
                                  <svg viewBox="0 0 40 40">
                                    <path
                                      d="M20 8v24M12 14v12M28 14v12M5 18v4M35 18v4"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeLinecap="round"
                                      strokeWidth="3.6"
                                    />
                                  </svg>
                                </span>
                                <div className="chat-copy">
                                  <span className="chat-sender">
                                    {isSpeaking ? copy.speakingLabel : copy.latestCaption}
                                  </span>
                                  <p className="caption-text">{caption}</p>
                                </div>
                              </div>
                            ) : null}
                          </>
                        )}

                        {isListening ? (
                          <div className="inline-listening-row" aria-live="polite">
                            <span className="side-wave-mini" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                              <i />
                            </span>
                            <span>
                              {interimTranscript
                                ? `${copy.listening}: "${interimTranscript}"`
                                : copy.listeningSub}
                            </span>
                          </div>
                        ) : null}

                        {errorMessage ? (
                          <p className="error-message" role="status">
                            {errorMessage}
                          </p>
                        ) : null}
                      </section>
                    ) : null}

                    <RideFlowPanel
                      busy={busy}
                      language={language}
                      onConfirm={confirmRide}
                      onNewRide={bookAnotherRide}
                      onSelect={selectOption}
                      onShareLocation={shareLocation}
                      state={agentState}
                    />

                    <form className="prompt-bar-pill" onSubmit={submitText}>
                      <span className="prompt-kbd-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <rect x="3" y="6" width="18" height="12" rx="2" />
                          <path d="M7 10h2M11 10h2M15 10h2M8 14h8" />
                        </svg>
                      </span>
                      <label className="sr-only" htmlFor="message">
                        {copy.textPlaceholder}
                      </label>
                      <input
                        autoComplete="off"
                        disabled={busy}
                        id="message"
                        onChange={(event) => setTextInput(event.target.value)}
                        placeholder={copy.textPlaceholder}
                        ref={textInputRef}
                        value={textInput}
                      />
                      <button
                        aria-label={micLabel}
                        aria-pressed={isListening}
                        className={
                          "prompt-mic-mini " + (isListening ? "is-listening" : "")
                        }
                        disabled={busy}
                        onClick={onMicClick}
                        type="button"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                          <rect x="9" y="3" width="6" height="11" rx="3" />
                          <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
                        </svg>
                      </button>
                      <button
                        aria-label={copy.sendLabel}
                        className="prompt-send-mini"
                        disabled={busy}
                        type="submit"
                      >
                        <span>{busy ? "..." : copy.sendLabel}</span>
                      </button>
                    </form>
                  </div>

                  <aside className="dash-right-col">
                    <section
                      className={
                        "awaaz-ready-card side-voice-dock " +
                        (isListening ? "is-listening" : isSpeaking ? "is-speaking" : "")
                      }
                      aria-live="polite"
                    >
                      <div className="side-voice-top">
                        <div className="ready-copy">
                          <strong>
                            <span aria-hidden="true">✦</span>{" "}
                            {isListening
                              ? copy.listening
                              : isSpeaking
                                ? copy.speakingLabel
                                : copy.awaazReadyTitle}
                          </strong>
                          <p>
                            {isListening
                              ? interimTranscript
                                ? `"${interimTranscript}"`
                                : copy.listeningSub
                              : (caption ?? copy.awaazReadySub)}
                          </p>
                        </div>
                        <button
                          aria-label={micLabel}
                          aria-pressed={isListening}
                          className={
                            "ready-face-orb side-mic-btn " +
                            (isListening
                              ? "is-listening"
                              : isSpeaking
                                ? "is-speaking"
                                : "")
                          }
                          disabled={busy}
                          onClick={onMicClick}
                          type="button"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="9" y="3" width="6" height="11" rx="3" />
                            <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
                          </svg>
                        </button>
                      </div>
                      {isListening ? (
                        <div className="side-listening-bar">
                          <span className="side-wave-mini" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                            <i />
                          </span>
                          <button
                            className="side-stop-btn"
                            onClick={onMicClick}
                            type="button"
                          >
                            {copy.tapToStop}
                          </button>
                        </div>
                      ) : null}
                    </section>

                    {hasConversation ? (
                      <section
                        className="recent-activity-card side-quick-panel"
                        aria-label={copy.quickActionsLabel}
                      >
                        <div className="panel-header-row">
                          <h2>
                            <span aria-hidden="true">⚡</span> {copy.quickActionsLabel}
                          </h2>
                        </div>
                        <div className="side-quick-buttons">
                          <button
                            className="side-quick-chip"
                            disabled={busy}
                            onClick={() =>
                              startQuickAction(copy.quickRidePrompt, { type: "new_ride" })
                            }
                            type="button"
                          >
                            <span className="side-chip-icon" aria-hidden="true">
                              <svg viewBox="0 0 24 24">
                                <path d="M5 13l2-5h10l2 5M4 13h16v4H4zM7 17v2M17 17v2" />
                              </svg>
                            </span>
                            <span>{copy.quickRideTitle}</span>
                          </button>
                          <button
                            className="side-quick-chip"
                            disabled={busy}
                            onClick={() =>
                              startQuickAction(copy.quickFoodPrompt, {
                                type: "new_order",
                              })
                            }
                            type="button"
                          >
                            <span className="side-chip-icon" aria-hidden="true">
                              <svg viewBox="0 0 24 24">
                                <path d="M7 4v7a2 2 0 0 0 4 0V4M9 4v16M16 4v16M16 4c2 0 3 2 3 5h-3" />
                              </svg>
                            </span>
                            <span>{copy.quickFoodTitle}</span>
                          </button>
                          <button
                            className="side-quick-chip"
                            disabled={busy}
                            onClick={() =>
                              startQuickAction(copy.quickGroceryPrompt, {
                                type: "new_order",
                              })
                            }
                            type="button"
                          >
                            <span className="side-chip-icon" aria-hidden="true">
                              <svg viewBox="0 0 24 24">
                                <path d="M4 5h2l2.2 9.5h9.8l2-7H7.5M9 19a1 1 0 1 0 0 .01M17 19a1 1 0 1 0 0 .01" />
                              </svg>
                            </span>
                            <span>{copy.quickGroceryTitle}</span>
                          </button>
                          <button
                            className="side-quick-chip"
                            disabled={busy}
                            onClick={() =>
                              startQuickAction(copy.quickCourierPrompt, {
                                type: "new_courier",
                              })
                            }
                            type="button"
                          >
                            <span className="side-chip-icon" aria-hidden="true">
                              <svg viewBox="0 0 24 24">
                                <path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10" />
                              </svg>
                            </span>
                            <span>{copy.quickCourierTitle}</span>
                          </button>
                        </div>
                      </section>
                    ) : null}
                    <section
                      className="recent-activity-card"
                      aria-labelledby="recent-activity-heading"
                    >
                      <div className="panel-header-row">
                        <h2 id="recent-activity-heading">
                          <span aria-hidden="true">🕒</span> {copy.recentActivityLabel}
                        </h2>
                      </div>

                      {recentActivity.length === 0 ? (
                        <p className="subscreen-empty">{copy.noRecentActivity}</p>
                      ) : (
                        <ul className="activity-list">
                          {recentActivity.map((item) => (
                            <li className="activity-row-wrap" key={item.id}>
                              <button
                                className="activity-row-btn"
                                onClick={() =>
                                  item.orderId
                                    ? repeatOrder(item.orderId)
                                    : setActiveScreen("history")
                                }
                                type="button"
                              >
                                <span className="activity-icon" aria-hidden="true">
                                  <ActivityGlyph kind={item.kind} />
                                </span>
                                <span className="activity-copy">
                                  <strong>{item.title}</strong>
                                  <span>
                                    {item.subtitle} · {formatShortTime(item.createdAt)}
                                  </span>
                                </span>
                                <span aria-hidden="true">›</span>
                              </button>
                              {item.orderId ? (
                                <button
                                  aria-label={`Delete ${item.title}`}
                                  className="activity-delete-btn"
                                  onClick={() => void deleteRecentOrder(item.orderId!)}
                                  title="Delete order"
                                  type="button"
                                >
                                  ×
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </aside>
                </div>
              </>
            )
          ) : null}
        </main>

        <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
          <button
            aria-current={activeScreen === "home" ? "page" : undefined}
            className={"mobile-nav-tab " + (activeScreen === "home" ? "is-active" : "")}
            onClick={() => setActiveScreen("home")}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M4 11l8-7 8 7v9h-5v-5H9v5H4z" />
            </svg>
            <span>{copy.navHome}</span>
          </button>

          <button
            aria-current={activeScreen === "roadrider" ? "page" : undefined}
            className={
              "mobile-nav-tab " + (activeScreen === "roadrider" ? "is-active" : "")
            }
            onClick={() => setActiveScreen("roadrider")}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <rect x="4" y="5" width="16" height="14" rx="3" />
              <path d="M8 10h8M8 14h5" />
            </svg>
            <span>SaathiGo</span>
          </button>

          <button
            aria-current={activeScreen === "history" ? "page" : undefined}
            className={
              "mobile-nav-tab " + (activeScreen === "history" ? "is-active" : "")
            }
            onClick={() => setActiveScreen("history")}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 8v4l3 2" />
            </svg>
            <span>{copy.navHistory}</span>
          </button>

          <button
            aria-current={activeScreen === "settings" ? "page" : undefined}
            className={
              "mobile-nav-tab " + (activeScreen === "settings" ? "is-active" : "")
            }
            onClick={() => setActiveScreen("settings")}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4" />
            </svg>
            <span>{copy.navSettings}</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
