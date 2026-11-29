import { useCallback, useEffect, useRef, useState } from 'react';
import {
  maxVoiceTextLength, normalizeLanguage, voicePath,
  type VoiceClientMessage, type VoicePanel, type VoiceServerMessage, type VoiceState,
} from './protocol';

type Captions = { passenger: string; assistant: string };

type VoiceOptions = {
  getToken?: () => Promise<string | undefined>;
  onMapStation?: (stationId: string) => void;
  onJourney?: (originId: string, destinationId: string) => void;
  onPanel?: (panel: VoicePanel, stationId?: string) => void;
};

type VoiceSession = {
  sendText: (text: string) => boolean;
  close: () => void;
};

const emptyCaptions: Captions = { passenger: '', assistant: '' };
const maxOutgoingBuffer = 64 * 1024;
const startTimeoutMs = 30_000;
const maxAudioQueueSeconds = 20;
const playbackRate = 24_000;
const maxCaptionLength = 1_800;
const genericError = 'Cloud voice is unavailable. Use the kiosk controls.';

function socketUrl(): string {
  const url = new URL(voicePath, window.location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

function voiceFailure(error: unknown): string {
  if (error instanceof DOMException && ['NotAllowedError', 'NotFoundError', 'NotReadableError'].includes(error.name)) {
    return 'Microphone unavailable. Type your question or use the kiosk controls.';
  }
  return genericError;
}

export function useVoice(options: VoiceOptions = {}) {
  const [state, setState] = useState<VoiceState>('idle');
  const [captions, setCaptions] = useState<Captions>(emptyCaptions);
  const [mouthLevel, setMouthLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<VoiceSession | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => { optionsRef.current = options; }, [options]);

  const stop = useCallback(() => {
    sessionRef.current?.close();
    sessionRef.current = null;
    setCaptions(emptyCaptions);
    setMouthLevel(0);
    setError(null);
    setState('idle');
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      sessionRef.current?.close();
      sessionRef.current = null;
    };
  }, [stop]);

  const start = useCallback((language: string, microphone = true): Promise<boolean> => {
    stop();
    setState('connecting');

    return new Promise<boolean>(resolve => {
      let socket: WebSocket | undefined;
      let audio: AudioContext | undefined;
      let analyser: AnalyserNode | undefined;
      let stream: MediaStream | undefined;
      let micSource: MediaStreamAudioSourceNode | undefined;
      let worklet: AudioWorkletNode | undefined;
      let muted: GainNode | undefined;
      let endTimer: number | undefined;
      let animationFrame: number | undefined;
      let nextAudioTime = 0;
      let connected = false;
      let closed = false;
      let settled = false;
      let serverTurnComplete = true;
      const playback = new Set<AudioBufferSourceNode>();
      const seenCaptions: Captions = { ...emptyCaptions };
      const captionFinished = { passenger: true, assistant: true };

      function settle(success: boolean): void {
        if (settled) return;
        settled = true;
        resolve(success);
      }

      function clearPlayback(): void {
        window.clearTimeout(endTimer);
        if (animationFrame !== undefined) window.cancelAnimationFrame(animationFrame);
        animationFrame = undefined;
        for (const source of playback) source.stop();
        playback.clear();
        nextAudioTime = 0;
      }

      function close(): void {
        if (closed) return;
        closed = true;
        connected = false;
        window.clearTimeout(startTimer);
        clearPlayback();
        if (worklet) worklet.port.onmessage = null;
        stream?.getTracks().forEach(track => track.stop());
        micSource?.disconnect();
        worklet?.disconnect();
        muted?.disconnect();
        analyser?.disconnect();
        if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
        if (socket && socket.readyState < WebSocket.CLOSING) {
          socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
          socket.close();
        }
        settle(false);
      }

      function fail(message: string): void {
        if (closed) return;
        close();
        if (sessionRef.current === controller) sessionRef.current = null;
        setCaptions(emptyCaptions);
        setMouthLevel(0);
        setError(message);
        setState('unavailable');
      }

      function send(message: VoiceClientMessage): boolean {
        if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount >= maxOutgoingBuffer) return false;
        try {
          socket.send(JSON.stringify(message));
          return true;
        } catch {
          return false;
        }
      }

      const controller: VoiceSession = {
        close,
        sendText(text) {
          const value = text.trim();
          if (!connected || !value || value.length > maxVoiceTextLength || !send({ type: 'text', text: value })) return false;
          seenCaptions.passenger = value;
          captionFinished.passenger = true;
          captionFinished.assistant = true;
          setCaptions({ passenger: value, assistant: '' });
          if (!playback.size) setState('thinking');
          return true;
        },
      };

      function readMouth(): void {
        if (!analyser || !playback.size || closed) {
          animationFrame = undefined;
          setMouthLevel(0);
          return;
        }
        const levels = new Float32Array(analyser.fftSize);
        const sample = () => {
          if (!analyser || !playback.size || closed) {
            animationFrame = undefined;
            setMouthLevel(0);
            return;
          }
          analyser.getFloatTimeDomainData(levels);
          let sum = 0;
          for (const level of levels) sum += level * level;
          setMouthLevel(Math.min(1, Math.sqrt(sum / levels.length) * 5));
          animationFrame = window.requestAnimationFrame(sample);
        };
        sample();
      }

      function afterPlayback(): void {
        if (closed || playback.size) return;
        setMouthLevel(0);
        if (serverTurnComplete) setState('listening');
        else {
          // Short pauses between PCM chunks belong to the same utterance.
          window.clearTimeout(endTimer);
          endTimer = window.setTimeout(() => {
            if (connected && !playback.size) setState(serverTurnComplete ? 'listening' : 'thinking');
          }, 260);
        }
      }

      function play(buffer: ArrayBuffer): void {
        if (!audio || !analyser || !buffer.byteLength || buffer.byteLength % 2 !== 0) return;
        if (nextAudioTime - audio.currentTime > maxAudioQueueSeconds || buffer.byteLength > 2 * playbackRate * 2) {
          fail('Audio playback could not keep up. Try starting voice again.');
          return;
        }
        const data = new DataView(buffer);
        const clip = audio.createBuffer(1, data.byteLength / 2, playbackRate);
        const channel = clip.getChannelData(0);
        for (let i = 0; i < channel.length; i++) channel[i] = data.getInt16(i * 2, true) / 32_768;
        const source = audio.createBufferSource();
        source.buffer = clip;
        source.connect(analyser);
        source.onended = () => {
          source.disconnect();
          if (!playback.delete(source)) return;
          afterPlayback();
        };
        const at = Math.max(nextAudioTime, audio.currentTime);
        source.start(at);
        nextAudioTime = at + clip.duration;
        playback.add(source);
        serverTurnComplete = false;
        setState('speaking');
        if (animationFrame === undefined) readMouth();
      }

      function handleMessage(message: VoiceServerMessage): void {
        switch (message.type) {
          case 'ready':
            connected = true;
            window.clearTimeout(startTimer);
            setState('listening');
            settle(true);
            break;
          case 'reconnecting':
            connected = false;
            clearPlayback();
            setMouthLevel(0);
            setState('connecting');
            break;
          case 'error':
            fail(message.message);
            break;
          case 'interrupted':
            clearPlayback();
            serverTurnComplete = true;
            captionFinished.assistant = true;
            setMouthLevel(0);
            setState('listening');
            break;
          case 'thinking':
            if (!playback.size) setState('thinking');
            break;
          case 'turn-complete':
            serverTurnComplete = true;
            captionFinished.passenger = true;
            captionFinished.assistant = true;
            afterPlayback();
            break;
          case 'caption': {
            const { speaker, text, finished } = message;
            // Some transcription engines replace the partial result, while others append a delta.
            const previous = seenCaptions[speaker];
            const replace = captionFinished[speaker] || text.startsWith(previous);
            const current = (replace ? text : previous + text).slice(-maxCaptionLength);
            seenCaptions[speaker] = current;
            captionFinished[speaker] = finished;
            setCaptions(last => ({ ...last, [speaker]: current }));
            if (!playback.size) setState(speaker === 'passenger' && !finished ? 'listening' : 'thinking');
            break;
          }
          case 'station':
            optionsRef.current.onMapStation?.(message.stationId);
            break;
          case 'panel':
            optionsRef.current.onPanel?.(message.panel, message.stationId);
            break;
          case 'journey':
            optionsRef.current.onJourney?.(message.originId, message.destinationId);
            break;
        }
      }

      async function connect(): Promise<void> {
        if (microphone) {
          if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
            fail('Microphone is unavailable on this browser. Type your question or use the kiosk controls.');
            return;
          }
          audio = new AudioContext();
          const resuming = audio.resume();
          // Ask for permission from the user's microphone action.
          const capture = navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false,
          }).then(media => {
            if (closed) media.getTracks().forEach(track => track.stop());
            else stream = media;
            return media;
          });
          await Promise.all([resuming, capture, audio.audioWorklet.addModule(`${import.meta.env.BASE_URL}audio/pcm-capture.js`)]);
          if (closed || !stream) return;
          for (const track of stream.getAudioTracks()) {
            track.addEventListener('ended', () => fail('Microphone disconnected. Type your question or use the kiosk controls.'), { once: true });
          }
          analyser = audio.createAnalyser();
          analyser.fftSize = 256;
          analyser.connect(audio.destination);
          worklet = new AudioWorkletNode(audio, 'metroai-pcm-capture', { channelCount: 1, outputChannelCount: [1] });
          worklet.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
            if (!connected || socket?.readyState !== WebSocket.OPEN) return;
            if (socket.bufferedAmount >= maxOutgoingBuffer) {
              fail('Microphone connection is too slow. Try starting voice again.');
              return;
            }
            socket.send(data);
          };
          muted = audio.createGain();
          muted.gain.value = 0;
          worklet.connect(muted).connect(audio.destination);
          micSource = audio.createMediaStreamSource(stream);
          micSource.connect(worklet);
        }

        const token = await optionsRef.current.getToken?.();
        if (closed) return;
        socket = new WebSocket(socketUrl());
        socket.binaryType = 'arraybuffer';
        socket.onopen = () => {
          if (!send({ type: 'start', token, language: normalizeLanguage(language), microphone })) fail(genericError);
        };
        socket.onmessage = event => {
          if (closed) return;
          try {
            if (typeof event.data === 'string') handleMessage(JSON.parse(event.data) as VoiceServerMessage);
            else if (event.data instanceof ArrayBuffer) play(event.data);
          } catch {
            fail(genericError);
          }
        };
        socket.onerror = () => fail(genericError);
        socket.onclose = () => fail('Voice connection ended. Try again or use the kiosk controls.');
      }

      sessionRef.current = controller;
      const startTimer = window.setTimeout(() => fail('Voice startup timed out. Try again or use the kiosk controls.'), startTimeoutMs);
      void connect().catch((err: unknown) => fail(voiceFailure(err)));
    });
  }, [stop]);

  const sendText = useCallback((text: string) => sessionRef.current?.sendText(text) ?? false, []);

  return { state, error, captions, mouthLevel, start, sendText, stop };
}
