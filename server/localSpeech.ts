import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Recognition = { text: string; language: string };

const runtime = resolve(process.env.METROAI_LOCAL_SPEECH_DIR || '.metroai-local');
const python = process.env.METROAI_LOCAL_WHISPER_PYTHON || 'python3';
const model = resolve(process.env.METROAI_LOCAL_WHISPER_MODEL || runtime + '/model');
const recognizer = fileURLToPath(new URL('./localSpeech.py', import.meta.url));
const ffmpeg = process.env.METROAI_LOCAL_FFMPEG || 'ffmpeg';
const piperExecutable = process.platform === 'win32' ? 'Scripts/piper.exe' : 'bin/piper';
const piper = process.env.METROAI_LOCAL_PIPER || runtime + '/piper/venv/' + piperExecutable;
const piperModel = process.env.METROAI_LOCAL_PIPER_MODEL || runtime + '/piper/voices/en_US-kristin-medium.onnx';
const piperLabel = basename(piperModel) === 'en_US-kristin-medium.onnx' ? 'Piper Kristin' : 'Piper (local)';
const pcmOutputRate = 24_000;
const maxAudioSeconds = 18;
const speechEnv = {
  PATH: process.env.PATH,
  PYTHONPATH: runtime + '/python',
  PYTHONDONTWRITEBYTECODE: '1',
  HF_HUB_OFFLINE: '1',
  HF_DATASETS_OFFLINE: '1',
  TRANSFORMERS_OFFLINE: '1',
  ORT_DISABLE_TELEMETRY: '1',
};
const modelFiles = ['model.bin', 'tokenizer.json', 'config.json', 'vocabulary.txt'];

function run(command: string, args: string[], input: Buffer | string, maxOutput: number, signal: AbortSignal): Promise<Buffer> {
  return new Promise((finish, fail) => {
    if (signal.aborted) {
      fail(new Error('Local speech canceled'));
      return;
    }
    const subprocess = spawn(command, args, { env: speechEnv, stdio: ['pipe', 'pipe', 'ignore'], signal });
    const chunks: Buffer[] = [];
    let size = 0;
    let error: Error | undefined;
    const deadline = setTimeout(() => {
      error = new Error('Local speech timed out');
      subprocess.kill('SIGKILL');
    }, 20_000);
    subprocess.stdout.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxOutput) {
        error = new Error('Local speech response exceeded its limit');
        subprocess.kill('SIGKILL');
      } else {
        chunks.push(chunk);
      }
    });
    subprocess.stdin.on('error', () => {});
    subprocess.once('error', err => { error = err; });
    subprocess.once('close', (code) => {
      clearTimeout(deadline);
      if (error || code !== 0) fail(error ?? new Error('Local speech engine failed'));
      else finish(Buffer.concat(chunks));
    });
    subprocess.stdin.end(input);
  });
}

function readPiperSampleRate(): number | undefined {
  if (!existsSync(piperModel) || !existsSync(piper)) return;
  try {
    const config = JSON.parse(readFileSync(piperModel + '.json', 'utf8')) as { audio?: { sample_rate?: number } };
    const rate = config.audio?.sample_rate;
    if (rate && Number.isInteger(rate) && rate >= 16_000 && rate <= 48_000) {
      const probe = spawnSync(piper, ['--help'], { env: speechEnv, timeout: 5_000, stdio: 'ignore' });
      if (probe.status === 0) return rate;
    }
  } catch {
    return;
  }
}

function resamplePcm(raw: Buffer, sampleRate: number): Buffer {
  const samples = Math.floor(raw.length / 2);
  if (!samples) return Buffer.alloc(0);
  const length = Math.min(Math.floor(samples * pcmOutputRate / sampleRate), pcmOutputRate * maxAudioSeconds);
  if (sampleRate === pcmOutputRate) return raw.subarray(0, length * 2);
  const output = Buffer.alloc(length * 2);
  for (let index = 0; index < length; index++) {
    const position = index * sampleRate / pcmOutputRate;
    const left = Math.floor(position);
    const fraction = position - left;
    const first = raw.readInt16LE(left * 2);
    const second = raw.readInt16LE(Math.min(left + 1, samples - 1) * 2);
    output.writeInt16LE(Math.round(first * (1 - fraction) + second * fraction), index * 2);
  }
  return output;
}

export function createLocalSpeechEngine() {
  const whisper = modelFiles.every(file => existsSync(resolve(model, file))) && spawnSync(
    python, ['-c', 'import faster_whisper'], { env: speechEnv, timeout: 5_000, stdio: 'ignore' },
  ).status === 0;
  const piperSampleRate = readPiperSampleRate();
  const flite = !piperSampleRate && spawnSync(
    ffmpeg, ['-hide_banner', '-filters'], { env: speechEnv, timeout: 3_000, encoding: 'utf8' },
  ).stdout?.includes('Synthesize voice from text using libflite.');

  return {
    recognition: whisper ? 'Whisper Tiny (local CPU)' : undefined,
    synthesis: piperSampleRate ? piperLabel : flite ? 'Flite SLT' : undefined,
    async transcribe(pcm: Buffer, language: string, signal: AbortSignal): Promise<Recognition> {
      if (!whisper) throw new Error('Local speech recognition is unavailable');
      const output = await run(python, [recognizer, model, language], pcm, 8_000, signal);
      return JSON.parse(output.toString('utf8')) as Recognition;
    },
    async synthesize(text: string, signal: AbortSignal): Promise<Buffer> {
      const prompt = text.slice(0, 450);
      if (piperSampleRate) {
        const pcm = await run(piper, ['-m', piperModel, '--output-raw'], prompt + '\n',
          piperSampleRate * maxAudioSeconds * 2, signal);
        return resamplePcm(pcm, piperSampleRate);
      }
      if (!flite) return Buffer.alloc(0);
      // Constrain the filter argument to literal text for FFmpeg's filter grammar.
      const safeText = prompt.replace(/[^\w .!?-]/gu, ' ').replace(/_/gu, ' ');
      return run(ffmpeg, [
        '-nostdin', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `flite=text='${safeText}':voice=slt`,
        '-t', String(maxAudioSeconds), '-ac', '1', '-ar', String(pcmOutputRate), '-f', 's16le', 'pipe:1',
      ], '', pcmOutputRate * maxAudioSeconds * 2, signal);
    },
  };
}
