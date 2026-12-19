import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { CAMERA_PRESETS, DEVICES, DEVICE_MAP, intruderPosition } from '../config'
import { formatClock } from '../simulation/analytics'
import type { CameraPreset, Snapshot, Vec3, ViewMode } from '../simulation/types'
import { Site } from './Site'
import { Devices } from './Devices'
import { BarrierArm, CoverageFx, Intruder, KioskAntenna, LinksFx, PipesFx, RainFx, WaterFx } from './fx'
import { CCTV_RES, cctvBridge } from './cctv'
import { readingFor } from '../utils/deviceValue'

export interface LayerState {
  labels: 'key' | 'all' | 'off'
  links: boolean
  pipes: boolean
  coverage: boolean
}

export interface SceneProps {
  snap: Snapshot
  selectedId: string | null
  onSelect: (id: string | null) => void
  layers: LayerState
  viewMode: ViewMode
  preset: CameraPreset
  presetNonce: number
  focus: { target: Vec3; nonce: number } | null
  zoom: { dir: 1 | -1; nonce: number } | null
  suspended: boolean
}

// ------------------------------------------------------------- environment

function EnvLight() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = env.texture
    scene.environmentIntensity = 0.32
    return () => {
      scene.environment = null
      env.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

function AlarmLight({ snap }: { snap: Snapshot }) {
  const ref = useRef<THREE.PointLight>(null)
  const lv = snap.actuators.lightLevel
  useFrame(({ clock }) => {
    const l = ref.current
    if (!l) return
    const t = clock.elapsedTime
    if (lv === 0) l.intensity = 0
    else if (lv === 1) l.intensity = 10 + Math.sin(t * 2.4) * 4
    else if (lv === 2) l.intensity = 22
    else l.intensity = t % 0.5 < 0.25 ? 46 : 3
    l.color.set(lv >= 2 ? '#ff5b4e' : '#ffc45c')
  })
  return <pointLight ref={ref} position={[35.05, 3.7, 16.6]} distance={26} decay={1.7} intensity={0} color="#ff5b4e" />
}

// ------------------------------------------------------------- camera rig

interface Anim {
  fp: THREE.Vector3
  tp: THREE.Vector3
  ft: THREE.Vector3
  tt: THREE.Vector3
  t: number
  dur: number
}

function CameraRig({
  preset,
  presetNonce,
  viewMode,
  focus,
  zoom,
}: {
  preset: CameraPreset
  presetNonce: number
  viewMode: ViewMode
  focus: { target: Vec3; nonce: number } | null
  zoom: { dir: 1 | -1; nonce: number } | null
}) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
  const anim = useRef<Anim | null>(null)
  const presetRef = useRef(preset)
  presetRef.current = preset

  const fly = (pos: Vec3, tgt: Vec3, dur: number) => {
    const c = controls.current
    if (!c) return
    anim.current = {
      fp: camera.position.clone(),
      tp: new THREE.Vector3(...pos),
      ft: c.target.clone(),
      tt: new THREE.Vector3(...tgt),
      t: 0,
      dur,
    }
  }

  const firstPreset = useRef(true)
  useEffect(() => {
    if (firstPreset.current) {
      firstPreset.current = false
      return
    }
    const p = CAMERA_PRESETS[preset]
    if (viewMode === '2D') {
      fly([p.target[0], 60, p.target[2] + 5.4], p.target, 1.1)
    } else {
      fly(p.position, p.target, 1.1)
    }
  }, [presetNonce]) // eslint-disable-line react-hooks/exhaustive-deps

  const firstMode = useRef(true)
  useEffect(() => {
    if (firstMode.current) {
      firstMode.current = false
      return
    }
    const c = controls.current
    if (!c) return
    if (viewMode === '2D') {
      fly([c.target.x, 60, c.target.z + 5.4], [c.target.x, 0, c.target.z], 0.95)
    } else {
      const p = CAMERA_PRESETS[presetRef.current]
      fly(p.position, p.target, 0.95)
    }
  }, [viewMode])

  const focusNonce = focus?.nonce ?? 0
  useEffect(() => {
    if (!focus) return
    const c = controls.current
    if (!c) return
    const tgt = new THREE.Vector3(focus.target[0], focus.target[1], focus.target[2])
    const dir = camera.position.clone().sub(c.target)
    if (dir.lengthSq() < 0.01) dir.set(-0.6, 0.5, 0.7)
    dir.y = Math.max(dir.y, 2.5)
    dir.normalize()
    const dist = 12.5
    const pos = tgt.clone().addScaledVector(dir, dist)
    pos.y = Math.max(4.2, pos.y)
    fly(pos.toArray() as Vec3, tgt.toArray() as Vec3, 0.95)
  }, [focusNonce]) // eslint-disable-line react-hooks/exhaustive-deps

  const zoomNonce = zoom?.nonce ?? 0
  useEffect(() => {
    if (!zoom) return
    const c = controls.current
    if (!c) return
    const tgt = c.target.clone()
    const off = camera.position.clone().sub(tgt)
    const f = zoom.dir > 0 ? 0.78 : 1.28
    off.multiplyScalar(f)
    const len = off.length()
    if (len < 6.8) off.setLength(6.8)
    if (len > 132) off.setLength(132)
    const pos = tgt.clone().add(off)
    pos.y = Math.max(1.4, pos.y)
    fly(pos.toArray() as Vec3, tgt.toArray() as Vec3, 0.38)
  }, [zoomNonce]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt) => {
    const c = controls.current
    const a = anim.current
    if (!c || !a) return
    a.t += Math.min(dt, 0.1) / a.dur
    const k = Math.min(1, a.t)
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
    camera.position.lerpVectors(a.fp, a.tp, e)
    c.target.lerpVectors(a.ft, a.tt, e)
    c.update()
    if (a.t >= 1) anim.current = null
  })

  const mouseButtons = useMemo(
    () => ({
      LEFT: viewMode === '2D' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    }),
    [viewMode],
  )

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={CAMERA_PRESETS.overview.target}
      enableDamping
      dampingFactor={0.085}
      enableRotate={viewMode === '3D'}
      enablePan
      screenSpacePanning={viewMode === '3D'}
      minDistance={6.5}
      maxDistance={138}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI / 2 - 0.045}
      zoomSpeed={0.9}
      rotateSpeed={0.62}
      panSpeed={0.85}
      mouseButtons={mouseButtons}
      onStart={() => {
        anim.current = null
      }}
    />
  )
}

// ---------------------------------------------------------- label projector

interface LabelAnchor {
  id: string
  pos: Vec3
}

function LabelProjector({
  anchors,
  els,
}: {
  anchors: LabelAnchor[]
  els: React.RefObject<Map<string, HTMLButtonElement>>
}) {
  const size = useThree((s) => s.size)
  const camera = useThree((s) => s.camera)
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const map = els.current
    if (!map) return
    for (const a of anchors) {
      const el = map.get(a.id)
      if (!el) continue
      v.set(a.pos[0], a.pos[1], a.pos[2]).project(camera)
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.12 || Math.abs(v.y) > 1.15) {
        el.style.opacity = '0'
        el.style.pointerEvents = 'none'
      } else {
        const x = (v.x * 0.5 + 0.5) * size.width
        const y = (-v.y * 0.5 + 0.5) * size.height
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`
        el.style.opacity = '1'
        el.style.pointerEvents = 'auto'
      }
    }
  })
  return null
}

// ------------------------------------------------------------ CCTV renderer

function cctvRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function OffscreenCctv({ suspended }: { suspended: boolean }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const W = CCTV_RES.w
  const H = CCTV_RES.h
  const cam = useMemo(() => new THREE.PerspectiveCamera(50, W / H, 0.6, 260), [W, H])
  const rt = useMemo(() => {
    const t = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true })
    t.texture.colorSpace = THREE.SRGBColorSpace
    t.texture.minFilter = THREE.LinearFilter
    t.texture.magFilter = THREE.LinearFilter
    t.texture.generateMipmaps = false
    return t
  }, [W, H])
  const buf = useMemo(() => new Uint8Array(W * H * 4), [W, H])
  const flip = useMemo(() => new Uint8Array(W * H * 4), [W, H])
  const counter = useRef(0)
  const fpsTick = useRef({ t: performance.now(), n: 0 })
  // 预生成细颗粒噪点贴图（160×90 灰度随机像素，绘制时放大并随机偏移）
  const grain = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 90
    const g = c.getContext('2d')
    if (!g) return c
    const img = g.createImageData(160, 90)
    const rnd = cctvRng(0x51f15e)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 150 + rnd() * 90
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = rnd() * 255
    }
    g.putImageData(img, 0, 0)
    return c
  }, [])
  useEffect(() => () => rt.dispose(), [rt])

  useFrame(() => {
    counter.current++
    if (suspended) return
    // 每 3 帧回读一次离屏渲染（约 10–20 fps）
    if (counter.current % 3 !== 1) return
    const canvas = cctvBridge.canvas
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const id = cctvBridge.cameraId
    const def = DEVICE_MAP[id]
    if (!def) return
    const [px, py, pz] = def.position
    const tg = def.target ?? [0, 0, 0]
    // 立杆风摆 / 云台微小抖动：让画面具有真实监控的呼吸感
    const tms = performance.now()
    cam.position.set(
      px + Math.sin(tms * 0.0007) * 0.045,
      py + Math.sin(tms * 0.0011 + 1.3) * 0.03,
      pz + Math.cos(tms * 0.0006) * 0.045,
    )
    cam.lookAt(
      tg[0] + Math.sin(tms * 0.0009) * 0.12,
      tg[1] + Math.cos(tms * 0.0013) * 0.07,
      tg[2],
    )
    cam.updateMatrixWorld()

    // 投影闯入者检测框
    const osd = cctvBridge.osd
    let box: { x: number; y: number; w: number; h: number } | null = null
    const intruderVisible = osd.intruderTicks > 0 || osd.intruderLeaving > 0
    if (intruderVisible) {
      const fp = intruderPosition(osd.intruderTicks, osd.intruderLeaving)
      const foot = new THREE.Vector3(fp[0], fp[1] + 0.05, fp[2]).project(cam)
      const head = new THREE.Vector3(fp[0], fp[1] + 1.95, fp[2]).project(cam)
      const mid = new THREE.Vector3(fp[0], fp[1] + 1.0, fp[2]).project(cam)
      if (foot.z < 1 && head.z < 1 && mid.z < 1 && foot.z > -1) {
        const fx = (foot.x * 0.5 + 0.5) * W
        const fy = (-foot.y * 0.5 + 0.5) * H
        const hx = (head.x * 0.5 + 0.5) * W
        const hy = (-head.y * 0.5 + 0.5) * H
        const mx = (mid.x * 0.5 + 0.5) * W
        const cx = mx
        const halfW = Math.max(10, Math.abs(fy - hy) * 0.24)
        const x = Math.max(2, Math.min(W - 4, cx - halfW))
        const y = Math.max(2, Math.min(H - 4, Math.min(fy, hy)))
        const x2 = Math.max(2, Math.min(W - 2, cx + halfW))
        const y2 = Math.max(2, Math.min(H - 2, Math.max(fy, hy)))
        box = { x, y, w: Math.max(6, x2 - x), h: Math.max(6, y2 - y) }
      }
    }
    cctvBridge.box = box

    const prevColor = gl.getRenderTarget()
    gl.setRenderTarget(rt)
    gl.render(scene, cam)
    gl.setRenderTarget(prevColor)
    gl.readRenderTargetPixels(rt, 0, 0, W, H, buf)

    // 垂直翻转
    const rowBytes = W * 4
    for (let y = 0; y < H; y++) {
      flip.set(buf.subarray((H - 1 - y) * rowBytes, (H - y) * rowBytes), y * rowBytes)
    }
    ctx.putImageData(new ImageData(new Uint8ClampedArray(flip.buffer.slice(0)), W, H), 0, 0)

    // ------------------------------------------------------------ 成像质感（叠加在与三维场景同源的画面之上）
    const rainN = Math.max(0, Math.min(1, osd.rain / 20))
    const rnd = cctvRng(Math.imul(counter.current, 2654435761) >>> 0)
    // 传感器噪点（每帧随机偏移的细颗粒）
    ctx.save()
    ctx.globalAlpha = 0.07 + rainN * 0.035
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(grain, -rnd() * 40, -rnd() * 24, W + 40, H + 24)
    ctx.restore()
    // 滚动曝光亮带
    const band = ((performance.now() * 0.026) % (H + 70)) - 35
    const bg = ctx.createLinearGradient(0, band, 0, band + 22)
    bg.addColorStop(0, 'rgba(180,230,240,0)')
    bg.addColorStop(0.5, 'rgba(180,230,240,.055)')
    bg.addColorStop(1, 'rgba(180,230,240,0)')
    ctx.fillStyle = bg
    ctx.fillRect(0, band, W, 22)
    // 雨丝（雨强 > 0.5 mm/h 时出现，密度随雨强增加）
    if (osd.rain > 0.5) {
      const drops = Math.min(56, Math.round(10 + osd.rain * 1.8))
      ctx.lineCap = 'round'
      for (let i = 0; i < drops; i++) {
        const x0 = rnd() * (W + 60) - 30
        const y0 = rnd() * H
        const len = 11 + rnd() * 13 + rainN * 8
        ctx.strokeStyle = `rgba(200,232,242,${(0.08 + rnd() * 0.16 + rainN * 0.05).toFixed(3)})`
        ctx.lineWidth = rnd() > 0.72 ? 1.4 : 1
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x0 - len * 0.24, y0 + len)
        ctx.stroke()
      }
    }

    // ------------------------------------------------------------ OSD
    const confirmed = osd.intruderState === 'confirmed'
    const suspected = osd.intruderState === 'suspected'
    const accentCol = confirmed ? '#ff7a6e' : suspected ? '#ffd27a' : '#8fe6a8'

    // 暗角
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.9)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,.42)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)

    // 扫描线
    ctx.fillStyle = 'rgba(0,0,0,.06)'
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1)

    // 取景框角标
    ctx.strokeStyle = 'rgba(170,235,244,.75)'
    ctx.lineWidth = 2
    const m = 9
    const cl = 14
    const corners: [number, number, number, number][] = [
      [m, m, 1, 1],
      [W - m, m, -1, 1],
      [m, H - m, 1, -1],
      [W - m, H - m, -1, -1],
    ]
    for (const [cx0, cy0, sx, sy] of corners) {
      ctx.beginPath()
      ctx.moveTo(cx0 + sx * cl, cy0)
      ctx.lineTo(cx0, cy0)
      ctx.lineTo(cx0, cy0 + sy * cl)
      ctx.stroke()
    }
    // 中心十字
    ctx.strokeStyle = 'rgba(190,235,244,.28)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(W / 2 - 8, H / 2)
    ctx.lineTo(W / 2 + 8, H / 2)
    ctx.moveTo(W / 2, H / 2 - 8)
    ctx.lineTo(W / 2, H / 2 + 8)
    ctx.stroke()

    // 顶栏
    ctx.fillStyle = 'rgba(4,12,18,.68)'
    ctx.fillRect(0, 0, W, 24)
    ctx.fillStyle = 'rgba(4,12,18,.44)'
    ctx.fillRect(0, 24, W, 17)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#e2f4f6'
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'
    ctx.fillText(`${id} · ${def.name.replace('AI 视频 · ', '')}`, 10, 12.5)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#9fd8de'
    ctx.font = '11px "Microsoft YaHei", sans-serif'
    ctx.fillText(osd.time, W - 10, 12.5)
    ctx.fillStyle = '#b7c9cf'
    ctx.fillText('REC', W - 68, 12.5)
    if (Math.floor(performance.now() / 550) % 2 === 0) {
      ctx.fillStyle = '#ff5b4e'
      ctx.beginPath()
      ctx.arc(W - 47, 12.5, 3.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(232,194,122,.95)'
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(`EDGE AI · SYNC #${cctvBridge.frames}`, 10, 33)
    ctx.textAlign = 'right'
    ctx.fillStyle = osd.paused ? '#ffd27a' : 'rgba(190,235,244,.9)'
    const runTag = `${osd.demoActive && osd.stageLabel ? `演练 · ${osd.stageLabel} · ` : ''}${osd.paused ? '已暂停 · ' : ''}×${osd.speed}`
    ctx.fillText(runTag, W - 10, 33)

    // 检测框
    if (box) {
      const b = box
      const col = confirmed ? '#ff6a5e' : '#ffd27a'
      ctx.strokeStyle = col
      ctx.lineWidth = 2
      const L = Math.min(12, b.w * 0.28)
      const bc: [number, number, number, number][] = [
        [b.x, b.y, 1, 1],
        [b.x + b.w, b.y, -1, 1],
        [b.x, b.y + b.h, 1, -1],
        [b.x + b.w, b.y + b.h, -1, -1],
      ]
      for (const [cx0, cy0, sx, sy] of bc) {
        ctx.beginPath()
        ctx.moveTo(cx0 + sx * L, cy0)
        ctx.lineTo(cx0, cy0)
        ctx.lineTo(cx0, cy0 + sy * L)
        ctx.stroke()
      }
      const tag = confirmed ? `人员闯入 ${(osd.confidence * 100).toFixed(0)}%` : `疑似人员 ${(osd.confidence * 100).toFixed(0)}%`
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'
      const tw = ctx.measureText(tag).width + 12
      const ty = b.y > 22 ? b.y - 17 : b.y + 2
      ctx.fillStyle = confirmed ? 'rgba(150,32,28,.92)' : 'rgba(120,84,20,.92)'
      ctx.fillRect(b.x, ty, tw, 16)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.fillText(tag, b.x + 6, ty + 8.5)
    }

    // 底部状态栏
    ctx.fillStyle = 'rgba(4,12,18,.72)'
    ctx.fillRect(0, H - 24, W, 24)
    ctx.fillStyle = accentCol
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    const stText = confirmed
      ? `检出人员闯入 · 置信度 ${(osd.confidence * 100).toFixed(0)}%`
      : suspected
        ? `疑似目标 · AI 复核中 ${(osd.confidence * 100).toFixed(0)}%`
        : 'AI 巡检中 · 未发现异常'
    ctx.fillText((confirmed ? '● ' : suspected ? '◐ ' : '○ ') + stText, 10, H - 12)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#9fd8de'
    ctx.font = '11px "Microsoft YaHei", sans-serif'
    ctx.fillText(
      `抓拍 ${osd.captures} 帧 · 对射 ${osd.beamBlocked ? '遮挡' : '通光'} · 雨 ${osd.rain.toFixed(1)} mm/h`,
      W - 10,
      H - 12,
    )

    // 水印
    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(160,220,230,.5)'
    ctx.font = '10px "Microsoft YaHei", sans-serif'
    ctx.fillText('PITGUARD AI 复核 · 仿真画面', W - 10, H - 33)

    const now = performance.now()
    fpsTick.current.n++
    if (now - fpsTick.current.t > 1000) {
      cctvBridge.fps = Math.round((fpsTick.current.n * 1000) / (now - fpsTick.current.t))
      fpsTick.current = { t: now, n: 0 }
    }
    cctvBridge.frames++
  })

  return null
}

// ------------------------------------------------------------- error guard

class SceneBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="pg-canvas-fallback" role="alert">
          <strong>3D 数字孪生场景初始化失败</strong>
          <p>{String(this.state.error.message || this.state.error)}</p>
          <p>请使用支持 WebGL 2 的现代浏览器并刷新页面重试；其余数据面板与预警功能不受影响。</p>
        </div>
      )
    }
    return this.props.children
  }
}

// ------------------------------------------------------------------- scene

export function Scene({ snap, selectedId, onSelect, layers, viewMode, preset, presetNonce, focus, zoom, suspended }: SceneProps) {
  const labelEls = useRef<Map<string, HTMLButtonElement>>(new Map())

  // 将仿真快照同步到 CCTV 桥
  useEffect(() => {
    const t = snap.telemetry
    cctvBridge.osd = {
      time: formatClock(snap.time),
      intruderState: t.intruderState,
      aiConfirmed: t.aiConfirmed,
      confidence: t.aiConfidence,
      beamBlocked: t.beamBlocked,
      captures: snap.actuators.aiCaptures,
      intruderTicks: t.intruderTicks,
      intruderLeaving: t.intruderLeaving,
      rain: t.rain,
      speed: snap.speed,
      paused: snap.paused || snap.backgroundPaused,
      demoActive: snap.demo.active,
      stageLabel: snap.demo.active ? snap.demo.stageLabel : '',
    }
  }, [snap])

  const labelDefs = useMemo(() => {
    return DEVICES.filter((d) => {
      if (layers.labels === 'off') return d.id === selectedId
      if (d.tier === 'reserved') return layers.labels === 'all' && snap.extensions[reservedKey(d.id)]
      if (layers.labels === 'key') return d.keyLabel || d.id === selectedId
      return true
    })
  }, [layers.labels, selectedId, snap.extensions])

  const anchors = useMemo<LabelAnchor[]>(
    () =>
      labelDefs.map((d) => ({
        id: d.id,
        pos: [d.position[0], d.position[1] + (d.labelHeight ?? 0.6) + 0.55, d.position[2]] as Vec3,
      })),
    [labelDefs],
  )

  const setLabelEl = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) labelEls.current.set(id, el)
    else labelEls.current.delete(id)
  }

  const select = (id: string | null) => onSelect(id)

  return (
    <div className="pg-scene">
      <SceneBoundary>
        <Canvas
          shadows
          dpr={[1, 1.75]}
          gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
          camera={{ fov: 42, near: 0.4, far: 420, position: CAMERA_PRESETS.overview.position }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping
            gl.toneMappingExposure = 1.05
          }}
          onPointerMissed={() => select(null)}
          fallback={
            <div className="pg-canvas-fallback" role="alert">
              <strong>当前环境不支持 WebGL</strong>
              <p>3D 数字孪生需要 WebGL 2。数据面板、预警与台账功能仍可正常使用。</p>
            </div>
          }
        >
          <color attach="background" args={['#0a1419']} />
          <fog attach="fog" args={['#0a1419', 85, 250]} />
          <EnvLight />
          <ambientLight intensity={0.52} color="#cfe0e8" />
          <hemisphereLight args={['#a8c9d8', '#1d1a16', 0.6]} />
          <directionalLight
            position={[42, 56, 30]}
            intensity={1.65}
            color="#ffe0b8"
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-left={-78}
            shadow-camera-right={78}
            shadow-camera-top={78}
            shadow-camera-bottom={-78}
            shadow-camera-near={5}
            shadow-camera-far={200}
            shadow-bias={-0.0005}
            shadow-normalBias={0.035}
          />
          <directionalLight position={[-42, 34, -30]} intensity={0.42} color="#74b4d0" />
          <AlarmLight snap={snap} />

          <Site paused={snap.paused || snap.backgroundPaused} speed={snap.speed} />
          <Devices snap={snap} selectedId={selectedId} onSelect={select} />
          <RainFx rain={snap.telemetry.rain} />
          <BarrierArm closed={snap.actuators.gateClosed} />
          <Intruder snap={snap} />
          <WaterFx snap={snap} />
          <KioskAntenna snap={snap} />
          <LinksFx snap={snap} visible={layers.links} />
          <CoverageFx snap={snap} visible={layers.coverage} />
          <PipesFx visible={layers.pipes} />

          <CameraRig preset={preset} presetNonce={presetNonce} viewMode={viewMode} focus={focus} zoom={zoom} />
          <LabelProjector anchors={anchors} els={labelEls} />
          <OffscreenCctv suspended={suspended} />
        </Canvas>
      </SceneBoundary>

      {/* HTML 设备标签层（由 Canvas 内 LabelProjector 每帧投影） */}
      <div className="pg-scene-labels" aria-hidden={layers.labels === 'off' && !selectedId}>
        {labelDefs.map((d) => {
          const r = readingFor(d.id, snap)
          const cls = [
            'pg-label',
            `pg-dom-${d.domain}`,
            `is-${r.state}`,
            selectedId === d.id ? 'is-selected' : '',
            d.keyLabel ? 'is-key' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={d.id}
              type="button"
              className={cls}
              ref={setLabelEl(d.id)}
              style={{ opacity: 0 }}
              title={`${d.id} · ${d.name} · ${r.text}`}
              onClick={(e) => {
                e.stopPropagation()
                onSelect(d.id)
              }}
            >
              <span className="pg-label-pin" />
              <span className="pg-label-id">{d.alias ?? d.id}</span>
              <span className="pg-label-val">{r.text}</span>
              <span className="pg-label-code">{d.id}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function reservedKey(id: string): 'thermistor' | 'photoresistor' | 'vibration' | 'irRedundant' {
  if (id === 'EXT-TH') return 'thermistor'
  if (id === 'EXT-LDR') return 'photoresistor'
  if (id === 'EXT-VIB') return 'vibration'
  return 'irRedundant'
}
