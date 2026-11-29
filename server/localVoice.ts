import { setTimeout as delay } from 'node:timers/promises';
import { normalizeLanguage, type VoiceServerMessage, type VoiceStatus } from '../src/voice/protocol';
import { createLocalAssistant, type LocalAssistantOptions } from './localAssistant';
import { createLocalSpeechEngine } from './localSpeech';

const bytesPerMillisecond = 32;
const preRollBytes = 240 * bytesPerMillisecond;
const minimumSpeechBytes = 120 * bytesPerMillisecond;
const trailingSilenceBytes = 640 * bytesPerMillisecond;
const maxUtteranceBytes = 12_000 * bytesPerMillisecond;
const playbackChunkBytes = 4_800;
const maxSimultaneousTurns = 2;

type SessionOptions = {
  microphone: boolean;
  language: string;
  stationId?: string;
  send: (message: VoiceServerMessage) => void;
  sendAudio: (audio: Buffer) => void;
  onActivity: () => void;
};

export type LocalVoiceSession = {
  consumeAudio(pcm: Buffer): void;
  consumeText(text: string): void;
  close(): void;
};

export type LocalVoiceProvider = {
  status: VoiceStatus;
  start(options: SessionOptions): LocalVoiceSession;
};

function audioLevel(pcm: Buffer): number {
  let sum = 0;
  for (let offset = 0; offset < pcm.length; offset += 2) {
    const sample = pcm.readInt16LE(offset) / 32768;
    sum += sample * sample;
  }
  return Math.sqrt(sum / (pcm.length / 2));
}

export function createLocalVoiceProvider(options: LocalAssistantOptions = {}): LocalVoiceProvider {
  const speech = createLocalSpeechEngine();
  let activeTurns = 0;
  return {
    status: {
      provider: 'local',
      microphone: Boolean(speech.recognition),
      text: true,
      spokenLanguages: speech.recognition ? ['en', 'ar'] : [],
      outputLanguages: speech.synthesis ? ['en'] : [],
      recognition: speech.recognition,
      synthesis: speech.synthesis,
    },
    start({ microphone, language, stationId, send, sendAudio, onActivity }) {
      const selectedLanguage = normalizeLanguage(language);
      const assistant = createLocalAssistant({ ...options, stationId: stationId ?? options.stationId });
      let preRoll: Buffer[] = [];
      let preRollLength = 0;
      let speakingLength = 0;
      let silentLength = 0;
      let utterance: Buffer[] | undefined;
      let utteranceLength = 0;
      let floor = 0.005;
      let turn: AbortController | undefined;
      let playbackUntil = 0;
      let closed = false;

      const emitCaption = (speaker: 'passenger' | 'assistant', text: string) => {
        send({ type: 'caption', speaker, text, finished: true });
      };

      function interrupt() {
        if (!turn && playbackUntil <= Date.now()) return;
        turn?.abort();
        turn = undefined;
        playbackUntil = 0;
        send({ type: 'interrupted' });
      }

      async function handleTurn(input: { text: string } | { audio: Buffer }) {
        if (closed) return;
        interrupt();
        onActivity();
        if (activeTurns >= maxSimultaneousTurns) {
          emitCaption('assistant', 'The local assistant is busy. Try again shortly or use the touch controls.');
          send({ type: 'turn-complete' });
          return;
        }
        const current = new AbortController();
        turn = current;
        const signal = current.signal;
        activeTurns++;
        send({ type: 'thinking' });
        let processing = true;
        try {
          if (selectedLanguage !== 'auto' && selectedLanguage !== 'ar' && selectedLanguage !== 'en') {
            emitCaption('assistant', 'The local assistant supports English and Arabic. Choose English or Arabic for this session.');
            return;
          }
          const recognized = 'audio' in input ? await speech.transcribe(input.audio, selectedLanguage, signal) : undefined;
          if (signal.aborted) return;
          const text = 'text' in input ? input.text : recognized?.text;
          if (!text?.trim()) {
            emitCaption('assistant', 'I could not hear a question clearly. Please try again or use the touch controls.');
            return;
          }
          if (recognized) emitCaption('passenger', text);
          const answerLanguage = selectedLanguage === 'ar' || (selectedLanguage === 'auto' && /\p{Script=Arabic}/u.test(text))
            ? 'ar'
            : 'en';
          const answer = await assistant.answer(text, answerLanguage, signal);
          if (signal.aborted) return;
          if (answer.action) send(answer.action);
          emitCaption('assistant', answer.text);
          if (microphone && answerLanguage === 'en' && speech.synthesis) {
            const pcm = await speech.synthesize(answer.text, signal).catch(() => Buffer.alloc(0));
            activeTurns--;
            processing = false;
            for (let offset = 0; offset < pcm.length && !signal.aborted; offset += playbackChunkBytes) {
              const chunk = pcm.subarray(offset, offset + playbackChunkBytes);
              sendAudio(chunk);
              playbackUntil = Math.max(Date.now(), playbackUntil) + chunk.length / 48;
              // Keep a small playback lead and leave time for a passenger to interrupt the response.
              if (offset >= playbackChunkBytes * 2) await delay(95, undefined, { signal });
            }
          }
        } catch {
          if (!signal.aborted) emitCaption('assistant', 'Local speech is temporarily unavailable. Please use the touch controls.');
        } finally {
          if (processing) activeTurns--;
          if (turn === current) {
            turn = undefined;
            send({ type: 'turn-complete' });
          }
        }
      }

      return {
        consumeAudio(pcm) {
          if (!microphone || !speech.recognition || closed) return;
          const level = audioLevel(pcm);
          const aboveFloor = level > Math.max(0.013, floor * 2.8);
          if (!aboveFloor && !utterance) floor = Math.max(0.002, floor * 0.96 + level * 0.04);
          if (!utterance) {
            preRoll.push(pcm);
            preRollLength += pcm.length;
            while (preRollLength > preRollBytes) preRollLength -= preRoll.shift()!.length;
            speakingLength = aboveFloor ? speakingLength + pcm.length : 0;
            if (speakingLength < minimumSpeechBytes) return;
            interrupt();
            onActivity();
            utterance = preRoll;
            utteranceLength = preRollLength;
            preRoll = [];
            preRollLength = 0;
            silentLength = 0;
            return;
          }
          utterance.push(pcm);
          utteranceLength += pcm.length;
          silentLength = aboveFloor ? 0 : silentLength + pcm.length;
          if (silentLength >= trailingSilenceBytes || utteranceLength >= maxUtteranceBytes) {
            const audio = Buffer.concat(utterance, utteranceLength);
            utterance = undefined;
            utteranceLength = 0;
            speakingLength = 0;
            void handleTurn({ audio });
          }
        },
        consumeText(text) {
          void handleTurn({ text });
        },
        close() {
          closed = true;
          turn?.abort();
          turn = undefined;
          preRoll = [];
          utterance = undefined;
        },
      };
    },
  };
}
