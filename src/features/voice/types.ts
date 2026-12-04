export type AppLanguage = "hi" | "en" | "hinglish";

export type VoiceErrorCode =
  "not-supported" | "permission-denied" | "no-speech" | "network" | "unknown";

export interface SpeechTranscript {
  text: string;
  confidence: number | null;
}

export interface ListenCallbacks {
  onStart: () => void;
  onInterim?: (text: string) => void;
  onTranscript: (transcript: SpeechTranscript) => void;
  onSilence: () => void;
  onError: (error: VoiceErrorCode) => void;
}

export interface SttProvider {
  isSupported(): boolean;
  listen(language: AppLanguage, callbacks: ListenCallbacks): void;
  stopListening(): void;
}

export interface TtsSpeakOptions {
  rate?: number;
  voiceName?: string;
  pitch?: number;
}

export interface TtsProvider {
  speak(
    text: string,
    language: AppLanguage,
    onEnd: () => void,
    rateOrOptions?: number | TtsSpeakOptions,
  ): void;
  cancelSpeech(): void;
}
