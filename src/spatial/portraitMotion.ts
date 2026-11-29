// Pixel landmarks for the 1536 × 1024 MetroAI portrait. Replace these when changing its composition.
export const portraitWidth = 1536
export const portraitHeight = 1024
const face = { x: 557, y: 0, width: 435, height: 572, centerX: 775, centerY: 245 }
const eyes = [
  { x: 726, y: 214, width: 55, height: 18 },
  { x: 822, y: 214, width: 55, height: 18 },
] as const
const mouth = { x: 778, y: 315, width: 88 } as const

export interface PortraitPose {
  blink: number
  mouth: number
  turn: number
  pitch: number
  breath: number
}

function drawStrip(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  width: number,
  top: number,
  bottom: number,
  targetTop: number,
  targetBottom: number,
) {
  context.drawImage(image, x, top, width, bottom - top, x, targetTop, width, targetBottom - targetTop)
}

function animateEyes(context: CanvasRenderingContext2D, image: HTMLImageElement, blink: number) {
  if (blink < 0.01) return
  for (const eye of eyes) {
    const columns = 18
    const width = eye.width / columns
    for (let index = 0; index < columns; index++) {
      const x = eye.x - eye.width / 2 + index * width
      const irisShape = Math.sin(Math.PI * (index + 0.5) / columns) ** 0.65
      const top = eye.y - 0.51 * eye.height * irisShape
      const bottom = eye.y + 0.49 * eye.height * irisShape
      const lidTop = top + 0.86 * blink * (bottom - top)
      const lidBottom = bottom - 0.11 * blink * (bottom - top)
      const patchTop = eye.y - 18 * irisShape
      const patchBottom = eye.y + 20 * irisShape
      drawStrip(context, image, x, width + 0.06, patchTop, top, patchTop, lidTop)
      drawStrip(context, image, x, width + 0.06, top, bottom, lidTop, lidBottom)
      drawStrip(context, image, x, width + 0.06, bottom, patchBottom, lidBottom, patchBottom)
    }
  }
}

function animateMouth(context: CanvasRenderingContext2D, image: HTMLImageElement, level: number) {
  if (level < 0.018) return
  const columns = 24
  const width = mouth.width / columns
  const aperture = level * 19
  const interior = context.createLinearGradient(0, mouth.y - 5, 0, mouth.y + aperture + 3)
  interior.addColorStop(0, '#32131a')
  interior.addColorStop(0.56, '#3a1721')
  interior.addColorStop(1, '#763642')
  const teeth = context.createLinearGradient(0, mouth.y - 4, 0, mouth.y + 7)
  teeth.addColorStop(0, '#b8a39c')
  teeth.addColorStop(1, '#f0d6c5')
  for (let index = 0; index < columns; index++) {
    const x = mouth.x - mouth.width / 2 + index * width
    const along = (index + 0.5) / columns
    const lens = Math.sin(Math.PI * along) ** 1.3
    const seam = mouth.y - ((along - 0.5) * 2) ** 2 * 8
    const above = seam - aperture * lens * 0.18
    const below = seam + aperture * lens * 0.82
    const patchTop = seam - 24 * lens
    const patchBottom = seam + 42 * lens
    const stripWidth = width + 0.08
    if (below - above > 1.5) {
      context.fillStyle = interior
      context.fillRect(x, above - 0.45, stripWidth, below - above + 0.9)
      if (index > 2 && index < columns - 3 && below - above > 5) {
        context.fillStyle = teeth
        context.fillRect(x, above + 0.5, stripWidth, Math.min(3.8 * lens, (below - above) * 0.23))
      }
    }
    drawStrip(context, image, x, stripWidth, patchTop, seam, patchTop, above)
    drawStrip(context, image, x, stripWidth, seam, patchBottom, below, patchBottom)
  }
}

export function createFaceRenderer(image: HTMLImageElement) {
  const patch = document.createElement('canvas')
  patch.width = face.width
  patch.height = face.height
  const context = patch.getContext('2d')
  if (!context) return null

  const mask = document.createElement('canvas')
  mask.width = face.width
  mask.height = face.height
  const maskContext = mask.getContext('2d')
  if (!maskContext) return null
  maskContext.translate(face.width / 2, face.height / 2)
  maskContext.scale(face.width / 2, face.height / 2)
  const feather = maskContext.createRadialGradient(0, 0, 0.62, 0, 0, 1)
  feather.addColorStop(0, '#fff')
  feather.addColorStop(1, '#fff0')
  maskContext.fillStyle = feather
  maskContext.fillRect(-1, -1, 2, 2)

  return function drawFace(target: CanvasRenderingContext2D, pose: PortraitPose) {
    context.clearRect(0, 0, patch.width, patch.height)
    context.drawImage(image, face.x, face.y, face.width, face.height, 0, 0, patch.width, patch.height)
    context.save()
    context.translate(-face.x, -face.y)
    animateEyes(context, image, pose.blink)
    animateMouth(context, image, pose.mouth)
    context.restore()
    context.globalCompositeOperation = 'destination-in'
    context.drawImage(mask, 0, 0)
    context.globalCompositeOperation = 'source-over'

    target.save()
    target.translate(face.centerX + pose.turn * 5.5, face.centerY + pose.pitch * 2.2 + pose.breath * 1.4)
    target.rotate(pose.turn * 0.013 + pose.pitch * 0.012)
    target.scale(1 - Math.abs(pose.turn) * 0.018, 1 + pose.breath * 0.004)
    target.drawImage(patch, face.x - face.centerX, face.y - face.centerY)
    target.restore()
  }
}

export function portraitFraming(width: number, height: number, rtl = false) {
  const wide = width / height >= 1.28
  const zoom = wide ? 1.26 : 1.06
  const scale = Math.max(width / portraitWidth, height / portraitHeight) * zoom
  const center = wide ? (rtl ? 0.39 : 0.61) : 0.5
  const x = Math.min(0, Math.max(width - portraitWidth * scale, width * center - 775 * scale))
  const y = Math.min(0, Math.max(height - portraitHeight * scale, height * (wide ? 0.265 : 0.235) - 214 * scale))
  return { scale, x, y }
}

export function portraitBlink(seconds: number) {
  const cycle = seconds % 12.3
  const first = Math.max(0, 1 - Math.abs(cycle - 3.45) / 0.17)
  const second = Math.max(0, 1 - Math.abs(cycle - 8.75) / 0.145)
  return Math.max(first, second) ** 0.72
}
