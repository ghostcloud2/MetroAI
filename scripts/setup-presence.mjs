import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'

const source = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite'
const expectedHash = '0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb'
const target = new URL('../public/presence/', import.meta.url)
const wasm = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url)

async function downloadModel() {
  const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`The upstream model returned HTTP ${response.status}`)
  return new Uint8Array(await response.arrayBuffer())
}

try {
  const localPath = process.argv[2]
  const model = localPath ? await readFile(localPath) : await downloadModel()
  if (createHash('sha256').update(model).digest('hex') !== expectedHash) {
    throw new Error('Model checksum differs from the approved version.')
  }
  await mkdir(target, { recursive: true })
  await cp(wasm, new URL('wasm/', target), { recursive: true })
  await cp(new URL('./mediapipe-license.txt', import.meta.url), new URL('LICENSE.txt', target))
  await writeFile(new URL('NOTICE.txt', target), [
    'MediaPipe Tasks runtime and EfficientDet-Lite0 object detection model',
    'Copyright Google LLC. Licensed under the Apache License, Version 2.0.',
    'https://github.com/google-ai-edge/mediapipe',
    'https://huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite0',
    '',
  ].join('\n'))
  await writeFile(new URL('person-detector.tflite', target), model)
  console.log('Same-origin presence assets installed in public/presence.')
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
