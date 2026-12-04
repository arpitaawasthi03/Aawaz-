import type {
  AppLanguage,
  ListenCallbacks,
  SttProvider,
  TtsProvider,
  TtsSpeakOptions,
  VoiceErrorCode,
} from "@/features/voice/types";

interface SpeechAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechResult {
  readonly length: number;
  readonly isFinal: boolean;
  readonly [index: number]: SpeechAlternative;
}

interface SpeechResultEvent {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    readonly [index: number]: SpeechResult;
  };
}

interface SpeechErrorEvent {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

export class BrowserVoiceProvider implements SttProvider, TtsProvider {
  private recognition: SpeechRecognitionLike | null = null;
  private completed = false;
  private listenToken = 0;
  private speechToken = 0;

  isSupported(): boolean {
    if (typeof window === "undefined") {
      return false;
    }
    const speechWindow = window as SpeechWindow;
    return Boolean(
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition,
    );
  }

  listen(language: AppLanguage, callbacks: ListenCallbacks): void {
    if (typeof window === "undefined") {
      callbacks.onError("not-supported");
      return;
    }

    // Automatic TTS barge-in: stop speaking as soon as user starts voice input.
    this.cancelSpeech();

    const speechWindow = window as SpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      callbacks.onError("not-supported");
      return;
    }

    const token = ++this.listenToken;
    if (this.recognition) {
      const previous = this.recognition;
      previous.onstart = null;
      previous.onresult = null;
      previous.onerror = null;
      previous.onend = null;
      try {
        previous.abort();
      } catch {
        // Ignore abort errors on inactive recognition.
      }
      this.recognition = null;
    }

    this.completed = false;
    let latestInterim = "";
    const recognition = new Recognition();
    this.recognition = recognition;
    recognition.lang = language === "hi" ? "hi-IN" : "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      if (token !== this.listenToken) return;
      callbacks.onStart();
    };
    recognition.onresult = (event) => {
      if (token !== this.listenToken) return;
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const alternative = result?.[0];
        if (!alternative) continue;
        if (result.isFinal) {
          const finalText = alternative.transcript.trim();
          if (finalText) {
            this.completed = true;
            latestInterim = "";
            callbacks.onInterim?.("");
            try {
              recognition.stop();
            } catch {
              // Ignore stop failure after final result.
            }
            callbacks.onTranscript({
              text: finalText,
              confidence:
                Number.isFinite(alternative.confidence) && alternative.confidence > 0
                  ? alternative.confidence
                  : null,
            });
            return;
          }
        } else {
          interimText += `${alternative.transcript} `;
        }
      }
      const cleanedInterim = interimText.trim();
      if (cleanedInterim) {
        latestInterim = cleanedInterim;
        callbacks.onInterim?.(cleanedInterim);
      }
    };
    recognition.onerror = (event) => {
      if (token !== this.listenToken) return;
      if (event.error === "aborted") {
        return;
      }
      this.completed = true;
      callbacks.onInterim?.("");
      callbacks.onError(this.toVoiceError(event.error));
    };
    recognition.onend = () => {
      if (token !== this.listenToken) return;
      this.recognition = null;
      callbacks.onInterim?.("");
      if (!this.completed) {
        const fallbackText = latestInterim.trim();
        if (fallbackText) {
          this.completed = true;
          callbacks.onTranscript({ text: fallbackText, confidence: null });
          return;
        }
        callbacks.onSilence();
      }
    };

    try {
      recognition.start();
    } catch {
      this.recognition = null;
      this.completed = true;
      callbacks.onError("unknown");
    }
  }

  stopListening(): void {
    this.listenToken += 1;
    if (this.recognition) {
      this.completed = true;
      const active = this.recognition;
      active.onstart = null;
      active.onresult = null;
      active.onerror = null;
      active.onend = null;
      try {
        active.stop();
      } catch {
        // Ignore stop errors.
      }
      this.recognition = null;
    }
  }

  speak(
    text: string,
    language: AppLanguage,
    onEnd: () => void,
    rateOrOptions: number | TtsSpeakOptions = 0.9,
  ): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onEnd();
      return;
    }
    window.speechSynthesis.cancel();
    const token = ++this.speechToken;
    const chunks = splitSpeechChunks(text);
    if (chunks.length === 0) {
      onEnd();
      return;
    }

    const rate =
      typeof rateOrOptions === "number" ? rateOrOptions : (rateOrOptions.rate ?? 0.9);
    const requestedVoiceName =
      typeof rateOrOptions === "object" ? rateOrOptions.voiceName : undefined;
    const pitch =
      typeof rateOrOptions === "object" && typeof rateOrOptions.pitch === "number"
        ? rateOrOptions.pitch
        : 1.02;

    const targetLang = language === "hi" ? "hi-IN" : "en-IN";
    const voices = window.speechSynthesis.getVoices();
    const explicitVoice =
      requestedVoiceName && requestedVoiceName !== "auto"
        ? voices.find((voice) => voice.name === requestedVoiceName)
        : undefined;
    const preferred =
      explicitVoice ??
      voices
        .filter((voice) =>
          language === "hi"
            ? voice.lang.toLowerCase().startsWith("hi")
            : voice.lang.toLowerCase().includes("in") ||
              voice.lang.toLowerCase().startsWith("en"),
        )
        .sort((a, b) => scoreVoice(b, targetLang) - scoreVoice(a, targetLang))[0];

    const speakChunk = (index: number) => {
      if (token !== this.speechToken) {
        return;
      }
      if (index >= chunks.length) {
        onEnd();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = explicitVoice?.lang || targetLang;
      utterance.rate = Math.min(1.5, Math.max(0.6, rate));
      utterance.pitch = Math.min(1.4, Math.max(0.7, pitch));
      if (preferred) {
        utterance.voice = preferred;
      }
      utterance.onend = () => speakChunk(index + 1);
      utterance.onerror = () => speakChunk(index + 1);
      window.speechSynthesis.speak(utterance);
    };

    speakChunk(0);
  }

  cancelSpeech(): void {
    this.speechToken += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  private toVoiceError(error: string): VoiceErrorCode {
    if (error === "not-allowed" || error === "service-not-allowed") {
      return "permission-denied";
    }
    if (error === "no-speech") {
      return "no-speech";
    }
    if (error === "network") {
      return "network";
    }
    return "unknown";
  }
}

export interface FreeVoiceOption {
  name: string;
  lang: string;
  localService: boolean;
}

/** Lists deduplicated browser/OS speech synthesis voices sorted with Hindi & Indian-English first. */
export function listFreeSpeechVoices(
  language: AppLanguage = "hinglish",
): FreeVoiceOption[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return [];
  }
  const targetLang = language === "hi" ? "hi-IN" : "en-IN";
  const seen = new Set<string>();
  return window.speechSynthesis
    .getVoices()
    .filter((voice) => {
      if (!voice.name || seen.has(voice.name)) {
        return false;
      }
      seen.add(voice.name);
      const lang = voice.lang.toLowerCase();
      return lang.startsWith("hi") || lang.startsWith("en");
    })
    .sort((a, b) => scoreVoice(b, targetLang) - scoreVoice(a, targetLang))
    .map((voice) => ({
      name: voice.name,
      lang: voice.lang,
      localService: voice.localService,
    }));
}

function scoreVoice(voice: SpeechSynthesisVoice, targetLang: string): number {
  let score = 0;
  const name = voice.name.toLowerCase();
  if (voice.lang.toLowerCase() === targetLang.toLowerCase()) score += 4;
  if (name.includes("google")) score += 5;
  if (name.includes("natural") || name.includes("enhanced") || name.includes("premium"))
    score += 4;
  if (
    name.includes("lekha") ||
    name.includes("rishi") ||
    name.includes("veena") ||
    name.includes("sangeeta")
  ) {
    score += 3;
  }
  return score;
}

function splitSpeechChunks(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const rawSentences = normalized
    .split(/(?<=[.!?।])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawSentences.length <= 1 && normalized.length <= 160) {
    return [normalized];
  }
  const chunks: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= 180) {
      chunks.push(sentence);
    } else {
      const clauses = sentence.split(/,\s+/);
      for (const clause of clauses) {
        if (clause.trim()) chunks.push(clause.trim());
      }
    }
  }
  return chunks;
}
