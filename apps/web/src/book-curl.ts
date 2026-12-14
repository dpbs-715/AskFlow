import { gsap } from 'gsap'
import { prefersReducedMotion } from './motion.ts'

interface Rgb {
  r: number
  g: number
  b: number
}

function parseCssColor(value: string, fallback: Rgb): Rgb {
  const match = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (match) {
    return {
      r: Number(match[1]) / 255,
      g: Number(match[2]) / 255,
      b: Number(match[3]) / 255,
    }
  }
  const hex = value.trim().replace(/^#/, '')
  if (hex.length === 6) {
    return {
      r: parseInt(hex.slice(0, 2), 16) / 255,
      g: parseInt(hex.slice(2, 4), 16) / 255,
      b: parseInt(hex.slice(4, 6), 16) / 255,
    }
  }
  return fallback
}

function isTransparent(color: string): boolean {
  if (!color || color === 'transparent') return true
  const rgba = color.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/i)
  return rgba ? Number(rgba[1]) <= 0.001 : false
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  if (r <= 0.5) {
    ctx.rect(x, y, w, h)
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function setCanvasLetterSpacing(ctx: CanvasRenderingContext2D, value: string) {
  const target = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in target) {
    target.letterSpacing = value === 'normal' ? '0px' : value
  }
}

function drawTextNode(
  ctx: CanvasRenderingContext2D,
  node: Text,
  style: CSSStyleDeclaration,
  offsetX: number,
  offsetY: number,
  range: Range,
) {
  const raw = node.data
  if (!raw || !raw.trim()) return

  const len = raw.length
  const lines: { text: string; left: number; top: number; height: number }[] = []
  let lineText = ''
  let lineLeft = 0
  let lineTop = 0
  let lineHeight = 0
  let currentY = Number.NaN

  for (let i = 0; i < len; i++) {
    const ch = raw[i]!
    if (ch === '\n' || ch === '\r') continue
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    const rect = range.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) continue

    const yKey = Math.round(rect.top)
    if (Number.isNaN(currentY) || Math.abs(yKey - currentY) > 3) {
      if (lineText) {
        lines.push({ text: lineText, left: lineLeft, top: lineTop, height: lineHeight })
      }
      currentY = yKey
      lineText = ch
      lineLeft = rect.left
      lineTop = rect.top
      lineHeight = rect.height
    } else {
      lineText += ch
      if (rect.height > lineHeight) lineHeight = rect.height
    }
  }
  if (lineText) {
    lines.push({ text: lineText, left: lineLeft, top: lineTop, height: lineHeight })
  }
  if (!lines.length) return

  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  ctx.fillStyle = style.color
  ctx.textBaseline = 'alphabetic'
  setCanvasLetterSpacing(ctx, style.letterSpacing)

  const upper = style.textTransform === 'uppercase'
  for (const line of lines) {
    const drawn = upper ? line.text.toUpperCase() : line.text
    const metrics = ctx.measureText(drawn)
    const ascent = metrics.fontBoundingBoxAscent
    const descent = metrics.fontBoundingBoxDescent
    const y =
      typeof ascent === 'number' && typeof descent === 'number' && ascent + descent > 0
        ? line.top - offsetY + (line.height - (ascent + descent)) / 2 + ascent
        : line.top - offsetY + line.height * 0.78
    ctx.fillText(drawn, line.left - offsetX, y)
  }
}

function drawFormFieldText(
  ctx: CanvasRenderingContext2D,
  el: HTMLInputElement | HTMLTextAreaElement,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  offsetX: number,
  offsetY: number,
  mutedColor: string,
) {
  const value = el.value
  const text = value || el.placeholder
  if (!text) return

  const padLeft = parseFloat(style.paddingLeft) || 0
  const padRight = parseFloat(style.paddingRight) || 0
  const borderLeft = parseFloat(style.borderLeftWidth) || 0
  const borderRight = parseFloat(style.borderRightWidth) || 0
  const x = rect.left - offsetX + borderLeft + padLeft
  const y = rect.top - offsetY
  const innerW = Math.max(0, rect.width - borderLeft - borderRight - padLeft - padRight)

  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, innerW, rect.height)
  ctx.clip()
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  ctx.fillStyle = value ? style.color : mutedColor
  ctx.textBaseline = 'alphabetic'
  setCanvasLetterSpacing(ctx, style.letterSpacing)
  const metrics = ctx.measureText(text)
  const ascent = metrics.fontBoundingBoxAscent
  const descent = metrics.fontBoundingBoxDescent
  const baselineY =
    typeof ascent === 'number' && typeof descent === 'number' && ascent + descent > 0
      ? y + (rect.height - (ascent + descent)) / 2 + ascent
      : y + rect.height * 0.65
  ctx.fillText(text, x, baselineY)
  ctx.restore()
}

function drawElementBorders(
  ctx: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const bt = parseFloat(style.borderTopWidth) || 0
  const br = parseFloat(style.borderRightWidth) || 0
  const bb = parseFloat(style.borderBottomWidth) || 0
  const bl = parseFloat(style.borderLeftWidth) || 0

  if (bt > 0 && style.borderTopStyle !== 'none' && !isTransparent(style.borderTopColor)) {
    ctx.fillStyle = style.borderTopColor
    ctx.fillRect(x, y, w, bt)
  }
  if (bb > 0 && style.borderBottomStyle !== 'none' && !isTransparent(style.borderBottomColor)) {
    ctx.fillStyle = style.borderBottomColor
    ctx.fillRect(x, y + h - bb, w, bb)
  }
  if (bl > 0 && style.borderLeftStyle !== 'none' && !isTransparent(style.borderLeftColor)) {
    ctx.fillStyle = style.borderLeftColor
    ctx.fillRect(x, y, bl, h)
  }
  if (br > 0 && style.borderRightStyle !== 'none' && !isTransparent(style.borderRightColor)) {
    ctx.fillStyle = style.borderRightColor
    ctx.fillRect(x + w - br, y, br, h)
  }
}

export interface CoverSnapshot {
  canvas: HTMLCanvasElement
  width: number
  height: number
  topOffset: number
  versoColor: Rgb
  shadowColor: Rgb
  isDark: boolean
}

export function captureCoverSnapshot(coverContainer: HTMLElement): CoverSnapshot | null {
  if (typeof window === 'undefined') return null
  const sheet = coverContainer.querySelector<HTMLElement>('.cover-sheet') ?? coverContainer
  const headerBottom = document
    .querySelector<HTMLElement>('.top-bar')
    ?.getBoundingClientRect().bottom
  const topOffset = Math.max(0, Math.round(headerBottom ?? sheet.getBoundingClientRect().top))
  const width = Math.max(1, Math.round(document.documentElement.clientWidth || window.innerWidth))
  const height = Math.max(1, Math.round(window.innerHeight - topOffset))
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.scale(dpr, dpr)

  const rootStyle = getComputedStyle(document.documentElement)
  const isDark = document.documentElement.dataset.theme === 'dark'
  const mutedColor = rootStyle.getPropertyValue('--muted').trim() || '#616770'
  const coverBg =
    getComputedStyle(sheet).backgroundColor ||
    rootStyle.getPropertyValue('--cover-bg').trim() ||
    '#f3f2ee'

  ctx.fillStyle = coverBg
  ctx.fillRect(0, 0, width, height)

  const range = document.createRange()

  function paintNode(el: HTMLElement, inheritedAlpha: number) {
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') return
    const alpha = inheritedAlpha * (parseFloat(style.opacity) || 0)
    if (alpha <= 0.005) return

    const rect = el.getBoundingClientRect()
    const x = rect.left
    const y = rect.top - topOffset
    const w = rect.width
    const h = rect.height

    if (w > 0 && h > 0 && y + h >= -20 && y <= height + 20) {
      ctx!.save()
      ctx!.globalAlpha = alpha

      if (el !== sheet && !isTransparent(style.backgroundColor)) {
        const radius = parseFloat(style.borderTopLeftRadius) || 0
        drawRoundedRectPath(ctx!, x, y, w, h, radius)
        ctx!.fillStyle = style.backgroundColor
        ctx!.fill()
      }

      drawElementBorders(ctx!, style, x, y, w, h)

      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        drawFormFieldText(ctx!, el, style, rect, 0, topOffset, mutedColor)
      }

      for (const child of el.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          drawTextNode(ctx!, child as Text, style, 0, topOffset, range)
        }
      }

      ctx!.restore()
    }

    for (const child of el.children) {
      if (child instanceof HTMLElement) {
        paintNode(child, alpha)
      }
    }
  }

  paintNode(sheet, 1)

  const versoRaw = rootStyle.getPropertyValue('--cover-verso-bg').trim()
  const shadowRaw = rootStyle.getPropertyValue('--book-shadow-ink').trim()

  return {
    canvas,
    width,
    height,
    topOffset,
    versoColor: parseCssColor(
      versoRaw,
      isDark ? { r: 0.098, g: 0.118, b: 0.149 } : { r: 0.918, g: 0.91, b: 0.886 },
    ),
    shadowColor: parseCssColor(
      shadowRaw,
      isDark ? { r: 0, g: 0, b: 0 } : { r: 0.047, g: 0.067, b: 0.094 },
    ),
    isDark,
  }
}

const SHADOW_VS = `#version 300 es
precision highp float;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aUv.x * 2.0 - 1.0, 1.0 - aUv.y * 2.0, 0.0, 1.0);
}
`

const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uSize;
uniform vec2 uDir;
uniform float uFold;
uniform float uRadius;
uniform float uLift;
uniform vec3 uShadowColor;
uniform float uShadowStrength;
out vec4 outColor;

void main() {
  vec2 p = vUv * uSize;
  float s = dot(p, uDir);
  float u = s - uFold;

  // Soft cast shadow falling onto the real worksheet page underneath the rolling curl
  float edgeIn = smoothstep(-0.22 * uRadius, 0.28 * uRadius, u);
  float core = exp(-max(u, 0.0) / max(uRadius * 1.05, 1.0));
  float wide = exp(-max(u, 0.0) / max(uRadius * 2.65, 1.0)) * 0.36;
  float alpha = clamp((core + wide) * edgeIn * uShadowStrength * uLift, 0.0, 0.82);

  outColor = vec4(uShadowColor * alpha, alpha);
}
`

const PAGE_VS = `#version 300 es
precision highp float;
in vec2 aUv;
uniform vec2 uSize;
uniform vec2 uDir;
uniform float uFold;
uniform float uRadius;
uniform float uFocal;
out vec2 vUv;
out float vU;

const float PI = 3.14159265359;

void main() {
  vUv = aUv;
  vec2 p = aUv * uSize;
  float s = dot(p, uDir);
  float u = s - uFold;
  vU = u;

  vec3 pos;
  if (u <= 0.0) {
    // Flat front page resting on the book
    pos = vec3(p, 0.0);
  } else if (u <= PI * uRadius) {
    // Smoothly wrapping around a 3D cylinder of radius uRadius
    float theta = u / max(uRadius, 0.001);
    float ds = uRadius * sin(theta) - u;
    pos = vec3(p + uDir * ds, uRadius * (1.0 - cos(theta)));
  } else {
    // Rolled past 180 deg onto the lifted trailing back flap (C1 continuous)
    float tail = u - PI * uRadius;
    float ds = -(u + tail);
    pos = vec3(p + uDir * ds, 2.0 * uRadius + tail * 0.025);
  }

  float denom = max(uFocal - pos.z, uFocal * 0.25);
  float scale = uFocal / denom;
  vec2 centered = (pos.xy - 0.5 * uSize) * scale;
  vec2 ndc = vec2(centered.x / (0.5 * uSize.x), -centered.y / (0.5 * uSize.y));
  float depth = clamp(0.65 - (pos.z / uFocal) * 1.4, -0.95, 0.95);

  gl_Position = vec4(ndc, depth, 1.0);
}
`

const PAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in float vU;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uRadius;
uniform float uLift;
uniform vec3 uVersoColor;
uniform vec3 uShadowColor;
uniform float uIsDark;
out vec4 outColor;

const float PI = 3.14159265359;

void main() {
  vec3 texColor = texture(uTex, vUv).rgb;
  float r = max(uRadius, 1.0);
  vec3 color;

  if (gl_FrontFacing) {
    color = texColor;

    // Continuous front-face lighting driven by linear per-pixel vU (zero mesh seams)
    float theta = clamp(vU / r, 0.0, PI * 0.5);
    float selfAmt = mix(0.14, 0.30, uIsDark) * uLift;
    float flatShadow = exp(min(vU, 0.0) / (r * 0.72)) * selfAmt;
    float curveShade = mix(selfAmt, mix(0.18, 0.34, uIsDark), pow(sin(theta), 1.25));
    float frontShade = mix(flatShadow, curveShade, smoothstep(-r * 0.04, r * 0.06, vU));
    color = mix(color, uShadowColor, clamp(frontShade, 0.0, 0.52));

    float sheen = pow(sin(clamp(theta * 1.45, 0.0, PI)), 3.2) * mix(0.075, 0.045, uIsDark) * uLift;
    color += vec3(sheen);
  } else {
    // Matte archival paper verso with subtle cotton-paper print bleed-through
    vec3 verso = mix(uVersoColor, texColor, 0.055);

    // Single smooth continuous shading curve from cylinder crest into flat trailing back flap
    float pastCrest = max(vU - 0.5 * PI * r, 0.0);
    float rollShade = exp(-pastCrest / (r * 1.35)) * mix(0.24, 0.42, uIsDark);
    float ambientBack = mix(0.03, 0.07, uIsDark);
    verso = mix(verso, uShadowColor, clamp(rollShade + ambientBack, 0.0, 0.55));

    // Delicate paper highlight hugging the rolling silhouette crest
    float crestRim = exp(-pow((vU - 0.62 * PI * r) / (r * 0.28), 2.0)) * mix(0.085, 0.055, uIsDark);
    verso += vec3(crestRim);

    // Subtle hairline edge along the physical sheet perimeter
    vec2 pxDist = min(vUv, 1.0 - vUv) * uSize;
    float edgeDist = min(pxDist.x, pxDist.y);
    float edgeLine = (1.0 - smoothstep(0.0, 1.4, edgeDist)) * mix(0.11, 0.20, uIsDark);
    verso = mix(verso, uShadowColor, edgeLine);

    color = verso;
  }

  // Clean edge anti-aliasing along the sheet perimeter
  vec2 edgePx = min(vUv, 1.0 - vUv) * uSize;
  float alpha = smoothstep(0.0, 1.2, min(edgePx.x, edgePx.y));

  outColor = vec4(color * alpha, alpha);
}
`

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Could not create WebGL shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Shader compile error'
    gl.deleteShader(shader)
    throw new Error(info)
  }
  return shader
}

function createProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource)
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    throw new Error('Could not create WebGL program')
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'Program link error'
    gl.deleteProgram(program)
    throw new Error(info)
  }
  return program
}

function createGridGeometry(segX: number, segY: number) {
  const vertices = new Float32Array((segX + 1) * (segY + 1) * 2)
  let ptr = 0
  for (let y = 0; y <= segY; y++) {
    const v = y / segY
    for (let x = 0; x <= segX; x++) {
      vertices[ptr++] = x / segX
      vertices[ptr++] = v
    }
  }

  const indices = new Uint32Array(segX * segY * 6)
  let idx = 0
  const stride = segX + 1
  for (let y = 0; y < segY; y++) {
    for (let x = 0; x < segX; x++) {
      const tl = y * stride + x
      const tr = tl + 1
      const bl = tl + stride
      const br = bl + 1
      // Counter-clockwise in Y-up clip space => front-facing
      indices[idx++] = tl
      indices[idx++] = bl
      indices[idx++] = tr
      indices[idx++] = tr
      indices[idx++] = bl
      indices[idx++] = br
    }
  }
  return { vertices, indices }
}

export interface BookCurlHandle {
  tween: gsap.core.Tween
  cleanup: () => void
}

export function playWebGLBookCurl(
  canvas: HTMLCanvasElement,
  snapshot: CoverSnapshot,
  onComplete: () => void,
): BookCurlHandle | null {
  if (prefersReducedMotion()) {
    onComplete()
    return null
  }

  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  })
  if (!gl) {
    onComplete()
    return null
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(snapshot.width * dpr)
  canvas.height = Math.round(snapshot.height * dpr)

  let shadowProgram: WebGLProgram | null = null
  let pageProgram: WebGLProgram | null = null
  let texture: WebGLTexture | null = null
  let shadowVao: WebGLVertexArrayObject | null = null
  let shadowVbo: WebGLBuffer | null = null
  let pageVao: WebGLVertexArrayObject | null = null
  let pageVbo: WebGLBuffer | null = null
  let pageIbo: WebGLBuffer | null = null

  const dispose = () => {
    if (texture) gl.deleteTexture(texture)
    if (shadowVao) gl.deleteVertexArray(shadowVao)
    if (shadowVbo) gl.deleteBuffer(shadowVbo)
    if (pageVao) gl.deleteVertexArray(pageVao)
    if (pageVbo) gl.deleteBuffer(pageVbo)
    if (pageIbo) gl.deleteBuffer(pageIbo)
    if (shadowProgram) gl.deleteProgram(shadowProgram)
    if (pageProgram) gl.deleteProgram(pageProgram)
    texture = null
    shadowVao = null
    shadowVbo = null
    pageVao = null
    pageVbo = null
    pageIbo = null
    shadowProgram = null
    pageProgram = null
  }

  try {
    shadowProgram = createProgram(gl, SHADOW_VS, SHADOW_FS)
    pageProgram = createProgram(gl, PAGE_VS, PAGE_FS)

    // Upload Retina cover snapshot texture
    texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshot.canvas)

    // Full-screen quad for underneath cast shadow pass
    shadowVao = gl.createVertexArray()
    gl.bindVertexArray(shadowVao)
    shadowVbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, shadowVbo)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1]),
      gl.STATIC_DRAW,
    )
    const shadowPosLoc = gl.getAttribLocation(shadowProgram, 'aUv')
    gl.enableVertexAttribArray(shadowPosLoc)
    gl.vertexAttribPointer(shadowPosLoc, 2, gl.FLOAT, false, 0, 0)

    // Subdivided 128x80 mesh for curved page-curl pass
    const grid = createGridGeometry(128, 80)
    pageVao = gl.createVertexArray()
    gl.bindVertexArray(pageVao)
    pageVbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, pageVbo)
    gl.bufferData(gl.ARRAY_BUFFER, grid.vertices, gl.STATIC_DRAW)
    const pagePosLoc = gl.getAttribLocation(pageProgram, 'aUv')
    gl.enableVertexAttribArray(pagePosLoc)
    gl.vertexAttribPointer(pagePosLoc, 2, gl.FLOAT, false, 0, 0)

    pageIbo = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pageIbo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.indices, gl.STATIC_DRAW)

    const sLoc = {
      size: gl.getUniformLocation(shadowProgram, 'uSize'),
      dir: gl.getUniformLocation(shadowProgram, 'uDir'),
      fold: gl.getUniformLocation(shadowProgram, 'uFold'),
      radius: gl.getUniformLocation(shadowProgram, 'uRadius'),
      lift: gl.getUniformLocation(shadowProgram, 'uLift'),
      shadowColor: gl.getUniformLocation(shadowProgram, 'uShadowColor'),
      shadowStrength: gl.getUniformLocation(shadowProgram, 'uShadowStrength'),
    }

    const pLoc = {
      tex: gl.getUniformLocation(pageProgram, 'uTex'),
      size: gl.getUniformLocation(pageProgram, 'uSize'),
      dir: gl.getUniformLocation(pageProgram, 'uDir'),
      fold: gl.getUniformLocation(pageProgram, 'uFold'),
      radius: gl.getUniformLocation(pageProgram, 'uRadius'),
      focal: gl.getUniformLocation(pageProgram, 'uFocal'),
      lift: gl.getUniformLocation(pageProgram, 'uLift'),
      versoColor: gl.getUniformLocation(pageProgram, 'uVersoColor'),
      shadowColor: gl.getUniformLocation(pageProgram, 'uShadowColor'),
      isDark: gl.getUniformLocation(pageProgram, 'uIsDark'),
    }

    const W = snapshot.width
    const H = snapshot.height
    // Slight natural diagonal book-turn angle (lifts from bottom-right sweeping left)
    const angle = W < 640 ? 0.21 : 0.16
    const dirX = Math.cos(angle)
    const dirY = Math.sin(angle)
    const sMax = W * dirX + H * dirY
    const maxRadius = Math.min(Math.max(W * 0.135, 68), 185)
    const focal = Math.max(1900, W * 1.85)
    const foldStart = sMax + 2
    const foldEnd = -Math.PI * maxRadius - 96

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    const renderFrame = (p: number) => {
      const clamped = Math.min(1, Math.max(0, p))
      const fold = foldStart + (foldEnd - foldStart) * clamped
      // Radius opens smoothly as the page lifts off the table, reaching a full natural paper arch
      const archProgress = Math.min(1, clamped / 0.24)
      const radius = maxRadius * (0.38 + 0.62 * Math.sin(archProgress * Math.PI * 0.5))
      // Shadow & lighting fade in cleanly on lift and dissolve as the page leaves the left edge
      const fadeIn = Math.min(1, clamped / 0.08)
      const fadeOut = clamped > 0.84 ? Math.max(0, (1 - clamped) / 0.16) : 1
      const lift = fadeIn * fadeOut

      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      // Pass 1: Cast shadow on the live Questionnaire page underneath
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(shadowProgram)
      gl.bindVertexArray(shadowVao)
      gl.uniform2f(sLoc.size, W, H)
      gl.uniform2f(sLoc.dir, dirX, dirY)
      gl.uniform1f(sLoc.fold, fold)
      gl.uniform1f(sLoc.radius, radius)
      gl.uniform1f(sLoc.lift, lift)
      gl.uniform3f(
        sLoc.shadowColor,
        snapshot.shadowColor.r,
        snapshot.shadowColor.g,
        snapshot.shadowColor.b,
      )
      gl.uniform1f(sLoc.shadowStrength, snapshot.isDark ? 0.54 : 0.26)
      gl.drawArrays(gl.TRIANGLES, 0, 6)

      // Pass 2: 3D curved paper leaf (front recto + matte curved verso)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.useProgram(pageProgram)
      gl.bindVertexArray(pageVao)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(pLoc.tex, 0)
      gl.uniform2f(pLoc.size, W, H)
      gl.uniform2f(pLoc.dir, dirX, dirY)
      gl.uniform1f(pLoc.fold, fold)
      gl.uniform1f(pLoc.radius, radius)
      gl.uniform1f(pLoc.focal, focal)
      gl.uniform1f(pLoc.lift, lift)
      gl.uniform3f(
        pLoc.versoColor,
        snapshot.versoColor.r,
        snapshot.versoColor.g,
        snapshot.versoColor.b,
      )
      gl.uniform3f(
        pLoc.shadowColor,
        snapshot.shadowColor.r,
        snapshot.shadowColor.g,
        snapshot.shadowColor.b,
      )
      gl.uniform1f(pLoc.isDark, snapshot.isDark ? 1.0 : 0.0)
      gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_INT, 0)
    }

    // Paint initial flat frame synchronously so there is zero flash when DOM cover hides
    renderFrame(0)

    let finished = false
    const state = { progress: 0 }

    const tween = gsap.to(state, {
      progress: 1,
      duration: 0.88,
      ease: 'power2.inOut',
      onUpdate: () => {
        if (!finished) renderFrame(state.progress)
      },
      onComplete: () => {
        if (finished) return
        finished = true
        dispose()
        onComplete()
      },
    })

    const cleanup = () => {
      if (finished) return
      finished = true
      tween.kill()
      dispose()
    }

    return { tween, cleanup }
  } catch {
    dispose()
    onComplete()
    return null
  }
}
