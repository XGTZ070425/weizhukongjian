import * as THREE from 'three'

const cache = new Map<string, THREE.CanvasTexture>()

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif'

function toTexture(key: string, canvas: HTMLCanvasElement, repeat?: [number, number]): THREE.CanvasTexture {
  const hit = cache.get(key)
  if (hit) return hit
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
  }
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function getStrataTexture(): THREE.CanvasTexture {
  const key = 'strata'
  const hit = cache.get(key)
  if (hit) return hit
  const [c, ctx] = makeCanvas(1024, 384)
  const rand = rng(7781)
  // 土层剖面：杂填土 → 粉质黏土 → 淤泥质土 → 强风化岩
  const bands: [number, number, string][] = [
    [0.0, 0.14, '#6b5943'],
    [0.14, 0.34, '#7a6146'],
    [0.34, 0.58, '#584a3c'],
    [0.58, 0.76, '#4c433a'],
    [0.76, 1.0, '#3d3c40'],
  ]
  for (const [a, b, col] of bands) {
    const g = ctx.createLinearGradient(0, a * 384, 0, b * 384)
    g.addColorStop(0, col)
    g.addColorStop(1, col)
    ctx.fillStyle = g
    ctx.fillRect(0, a * 384, 1024, (b - a) * 384 + 1)
  }
  // 层间起伏线与颗粒
  for (let k = 1; k < bands.length; k++) {
    const y0 = bands[k][0] * 384
    ctx.strokeStyle = 'rgba(20,14,10,.45)'
    ctx.lineWidth = 3
    ctx.beginPath()
    for (let x = 0; x <= 1024; x += 16) {
      const y = y0 + Math.sin(x * 0.018 + k * 2.1) * 5 + Math.sin(x * 0.05 + k) * 2
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  for (let i = 0; i < 5200; i++) {
    const x = rand() * 1024
    const y = rand() * 384
    const r = rand() * 1.9 + 0.3
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,235,205,${0.03 + rand() * 0.08})` : `rgba(0,0,0,${0.05 + rand() * 0.14})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 90; i++) {
    const x = rand() * 1024
    const y = rand() * 384
    ctx.fillStyle = `rgba(0,0,0,${0.06 + rand() * 0.1})`
    ctx.fillRect(x, y, 2 + rand() * 8, 1 + rand() * 3)
  }
  // 竖向水渍
  for (let i = 0; i < 26; i++) {
    const x = rand() * 1024
    const g = ctx.createLinearGradient(0, 0, 0, 384)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.5, `rgba(10,14,16,${0.08 + rand() * 0.08})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, 0, 6 + rand() * 22, 384)
  }
  // 顶部压顶暗线及深度刻度
  ctx.fillStyle = 'rgba(10,16,18,.55)'
  ctx.fillRect(0, 0, 1024, 10)
  ctx.fillStyle = 'rgba(230,236,230,.35)'
  ctx.font = `500 15px ${FONT}`
  for (let d = 2; d <= 10; d += 2) {
    const y = (d / 11.2) * 384
    ctx.fillRect(8, y, 26, 2)
    ctx.fillText(`${d}m`, 40, y + 5)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export interface FacadeOpts {
  cols: number
  rows: number
  wall: string
  accent?: string
  glass?: string
  frame?: string
  seed?: number
  litRatio?: number
  balcony?: boolean
  band?: string
}

export function getFacadeTexture(key: string, o: FacadeOpts): THREE.CanvasTexture {
  const hit = cache.get(key)
  if (hit) return hit
  const cw = 96
  const ch = 84
  const W = o.cols * cw
  const H = o.rows * ch
  const [c, ctx] = makeCanvas(W, H)
  const rand = rng(o.seed ?? 1234)
  // 墙面底色 + 风化污渍
  ctx.fillStyle = o.wall
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 70; i++) {
    const x = rand() * W
    const w = 4 + rand() * 22
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, `rgba(30,30,28,${0.04 + rand() * 0.09})`)
    g.addColorStop(1, 'rgba(30,30,28,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, 0, w, H * (0.3 + rand() * 0.7))
  }
  // 楼层带线
  for (let r = 0; r < o.rows; r++) {
    const y = r * ch
    ctx.fillStyle = o.band ?? 'rgba(255,255,255,.10)'
    ctx.fillRect(0, y + ch - 9, W, 6)
    ctx.fillStyle = 'rgba(0,0,0,.18)'
    ctx.fillRect(0, y + ch - 3, W, 3)
    for (let col = 0; col < o.cols; col++) {
      const x = col * cw
      const padX = 20
      const winW = cw - padX * 2
      const winH = ch - 34
      const wx = x + padX
      const wy = y + 14
      // 窗框
      ctx.fillStyle = o.frame ?? '#2c3439'
      ctx.fillRect(wx - 3, wy - 3, winW + 6, winH + 6)
      // 玻璃：部分亮灯
      const lit = rand() < (o.litRatio ?? 0.42)
      const g = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH)
      if (lit) {
        g.addColorStop(0, '#ffd489')
        g.addColorStop(1, '#d99a4e')
      } else {
        g.addColorStop(0, o.glass ?? '#31505f')
        g.addColorStop(1, '#16242d')
      }
      ctx.fillStyle = g
      ctx.fillRect(wx, wy, winW, winH)
      // 窗棂
      ctx.fillStyle = 'rgba(15,22,26,.75)'
      ctx.fillRect(wx + winW / 2 - 1, wy, 2, winH)
      ctx.fillRect(wx, wy + winH * 0.42, winW, 2)
      // 空调外机
      if (rand() < 0.3) {
        ctx.fillStyle = '#b9c0c2'
        ctx.fillRect(wx + winW - 16, wy + winH + 4, 22, 12)
        ctx.fillStyle = '#5d676c'
        ctx.fillRect(wx + winW - 12, wy + winH + 7, 14, 6)
      }
      // 阳台栏板
      if (o.balcony && rand() < 0.55) {
        ctx.fillStyle = 'rgba(230,232,226,.55)'
        ctx.fillRect(wx - 8, wy + winH * 0.55, winW + 16, winH * 0.45 + 2)
        ctx.fillStyle = 'rgba(40,46,50,.5)'
        for (let b = 0; b < 6; b++) ctx.fillRect(wx - 8 + b * ((winW + 16) / 6), wy + winH * 0.55, 2, winH * 0.45 + 2)
      }
      // 窗台投影
      ctx.fillStyle = 'rgba(0,0,0,.25)'
      ctx.fillRect(wx - 4, wy + winH + 3, winW + 8, 3)
    }
  }
  // 顶部压顶与底部基座
  ctx.fillStyle = o.accent ?? 'rgba(255,255,255,.16)'
  ctx.fillRect(0, 0, W, 8)
  ctx.fillStyle = 'rgba(12,16,18,.5)'
  ctx.fillRect(0, H - 12, W, 12)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export interface SignLine {
  text: string
  size: number
  color?: string
  weight?: number
  dy?: number
}

export function getSignTexture(
  key: string,
  width: number,
  height: number,
  bg: string,
  lines: SignLine[],
  border?: string,
): THREE.CanvasTexture {
  const hit = cache.get(key)
  if (hit) return hit
  const [c, ctx] = makeCanvas(width, height)
  if (bg === 'transparent') ctx.clearRect(0, 0, width, height)
  else {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }
  if (border) {
    ctx.strokeStyle = border
    ctx.lineWidth = Math.max(4, height * 0.035)
    ctx.strokeRect(ctx.lineWidth / 2 + 3, ctx.lineWidth / 2 + 3, width - ctx.lineWidth - 6, height - ctx.lineWidth - 6)
  }
  const total = lines.reduce((a, l) => a + l.size * 1.42 + (l.dy ?? 0), 0)
  let y = (height - total) / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const l of lines) {
    y += (l.dy ?? 0) + l.size * 0.71
    ctx.font = `${l.weight ?? 700} ${l.size}px ${FONT}`
    ctx.fillStyle = l.color ?? '#ffffff'
    ctx.fillText(l.text, width / 2, y)
    y += l.size * 0.71
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export function getGroundTexture(): THREE.CanvasTexture {
  const key = 'ground-gravel'
  const hit = cache.get(key)
  if (hit) return hit
  const [c, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#2a3634'
  ctx.fillRect(0, 0, 256, 256)
  const rand = rng(4411)
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256
    const y = rand() * 256
    const r = rand() * 6 + 1
    const v = rand()
    ctx.fillStyle = v > 0.55 ? `rgba(255,255,240,${0.015 + rand() * 0.03})` : `rgba(0,0,0,${0.05 + rand() * 0.12})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(20, 16)
  tex.anisotropy = 4
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export function getPaverTexture(): THREE.CanvasTexture {
  const key = 'paver'
  const hit = cache.get(key)
  if (hit) return hit
  const [c, ctx] = makeCanvas(128, 128)
  ctx.fillStyle = '#66757c'
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = 'rgba(20,28,32,.45)'
  ctx.lineWidth = 2
  for (let y = 0; y <= 128; y += 32) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(128, y)
    ctx.stroke()
  }
  for (let y = 0; y < 128; y += 32) {
    const off = (y / 32) % 2 === 0 ? 0 : 32
    for (let x = off; x <= 128; x += 64) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + 32)
      ctx.stroke()
    }
  }
  const rand = rng(331)
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.06})`
    ctx.fillRect(rand() * 128, rand() * 128, 2, 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 60)
  tex.anisotropy = 4
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export function getSpriteTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const hit = cache.get(key)
  if (hit) return hit
  const [c, ctx] = makeCanvas(width, height)
  draw(ctx, width, height)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export { FONT }
