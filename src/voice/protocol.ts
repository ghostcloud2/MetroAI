export const voicePath = '/api/voice';
export const voiceStatusPath = '/api/voice/status';

export type VoiceStatus = {
  provider: 'local' | 'gemini' | 'unavailable';
  microphone: boolean;
  text: boolean;
  spokenLanguages: readonly string[];
  outputLanguages: readonly string[];
  recognition?: string;
  synthesis?: string;
};

const languages = {
  auto: 'the language used by the passenger',
  en: 'English',
  ar: 'Arabic',
  hi: 'Hindi',
  ur: 'Urdu',
  ml: 'Malayalam',
  ta: 'Tamil',
  ne: 'Nepali',
  bn: 'Bengali',
  fil: 'Filipino (Tagalog)',
  sw: 'Swahili',
  fr: 'French',
} as const;

type Language = keyof typeof languages;

export function normalizeLanguage(language: string): Language {
  const base = language.toLowerCase().split('-')[0];
  if (base === 'tl') return 'fil';
  return Object.hasOwn(languages, base) ? base as Language : 'auto';
}

export function languageName(language: string): string {
  return languages[normalizeLanguage(language)];
}

export const maxVoiceTextLength = 600;

export type VoicePanel = 'times' | 'tickets' | 'help' | 'bus';

export type VoiceClientMessage =
  | { type: 'start'; token?: string; language: string; microphone: boolean }
  | { type: 'text'; text: string };

export type VoiceServerMessage =
  | { type: 'ready' | 'reconnecting' | 'thinking' | 'interrupted' | 'turn-complete' }
  | { type: 'error'; message: string }
  | { type: 'caption'; speaker: 'passenger' | 'assistant'; text: string; finished: boolean }
  | { type: 'panel'; panel: VoicePanel; stationId?: string }
  | { type: 'station'; stationId: string }
  | { type: 'journey'; originId: string; destinationId: string };

export type VoiceState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'unavailable';
