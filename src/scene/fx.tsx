import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CAMERA_IDS, DEVICE_MAP, INTRUDER_PATH, SITE, intruderPosition } from '../config'
import type { Snapshot, Vec3 } from '../simulation/types'
import { getSpriteTexture } from './textures'

// ------------------------------------------------------------------ helpers

function quatFromTo(a: Vec3, b: Vec3) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const dir = vb.clone().sub(va)
  const len = dir.length()
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
  const mid = va.clone().add(vb).multiplyScalar(0.5).toArray() as Vec3
  return { mid, quat, len }
}

function BeamCyl({
  a,
  b,
  radius,
  color,
  opacity,
  depthTest = true,
}: {
  a: Vec3
  b: Vec3
  radius: number
  color: string
  opacity: number
  depthTest?: boolean
}) {
  const { mid, quat, len } = useMemo(() => quatFromTo(a, b), [a[0], a[1], a[2], b[0], b[1], b[2]]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh position={mid} quaternion={quat} renderOrder={depthTest ? 0 : 10}>
      <cylinderGeometry args={[radius, radius, len, 8]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} depthWrite={false} depthTest={depthTest} />
    </mesh>
  )
}

// ------------------------------------------------------------------- rain

const RAIN_COUNT = 760
const RAIN_AREA = { x1: -36, x2: 50, z1: -30, z2: 46, top: 26 }

export function RainFx({ rain }: { rain: number }) {
  const intensity = Math.max(0, Math.min(1, rain / 18))
  const ref = useRef<THREE.LineSegments>(null)
  const data = useMemo(() => {
    let s = 987654321
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
    const pos = new Float32Array(RAIN_COUNT * 6)
    const drops = new Float32Array(RAIN_COUNT * 4) // x, y, z, speed
    for (let i = 0; i < RAIN_COUNT; i++) {
      drops[i * 4] = RAIN_AREA.x1 + rand() * (RAIN_AREA.x2 - RAIN_AREA.x1)
      drops[i * 4 + 1] = rand() * RAIN_AREA.top
      drops[i * 4 + 2] = RAIN_AREA.z1 + rand() * (RAIN_AREA.z2 - RAIN_AREA.z1)
      drops[i * 4 + 3] = 20 + rand() * 9
    }
    return { pos, drops, active: Math.floor(RAIN_COUNT * 0.85) }
  }, [])
  const live = useRef(intensity)
  live.current = intensity

  useFrame((_, dt) => {
    const ls = ref.current
    if (!ls) return
    const inten = live.current
    if (inten < 0.02) {
      ls.visible = false
      return
    }
    ls.visible = true
    const d = Math.min(dt, 0.1)
    const n = data.active
    const drops = data.drops
    const pos = data.pos
    const lenK = 0.55 + inten * 0.9
    for (let i = 0; i < n; i++) {
      const o = i * 4
      let y = drops[o + 1] - drops[o + 3] * d
      if (y < 0) {
        y += RAIN_AREA.top
        drops[o] = RAIN_AREA.x1 + Math.random() * (RAIN_AREA.x2 - RAIN_AREA.x1)
        drops[o + 2] = RAIN_AREA.z1 + Math.random() * (RAIN_AREA.z2 - RAIN_AREA.z1)
      }
      drops[o + 1] = y
      const p = i * 6
      const x = drops[o]
      const z = drops[o + 2]
      pos[p] = x
      pos[p + 1] = y
      pos[p + 2] = z
      pos[p + 3] = x + 0.18 * lenK
      pos[p + 4] = y + 1.15 * lenK
      pos[p + 5] = z + 0.06 * lenK
    }
    const attr = ls.geometry.getAttribute('position') as THREE.BufferAttribute
    attr.needsUpdate = true
    ls.geometry.setDrawRange(0, n * 2)
    const mat = ls.material as THREE.LineBasicMaterial
    mat.opacity = 0.2 + inten * 0.4
  })

  return (
    <lineSegments ref={ref} frustumCulled={false} visible={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#a9d8e8" transparent opacity={0.45} depthWrite={false} />
    </lineSegments>
  )
}

// ------------------------------------------------------------- barrier arm

export function BarrierArm({ closed }: { closed: boolean }) {
  const pivot = useRef<THREE.Group>(null)
  const angle = useRef(closed ? 0 : -1.28)
  useFrame((_, dt) => {
    const g = pivot.current
    if (!g) return
    const target = closed ? 0 : -1.28
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 4.2)
    angle.current += (target - angle.current) * k
    g.rotation.x = angle.current
  })
  const segments = useMemo(() => {
    const arr: { z: number; color: string }[] = []
    const segLen = SITE.barrier.armLen / 8
    for (let i = 0; i < 8; i++) arr.push({ z: segLen * (i + 0.5), color: i % 2 === 0 ? '#f2f4f1' : '#e26056' })
    return arr
  }, [])
  return (
    <group position={[SITE.barrier.x, SITE.barrier.y + 0.06, SITE.barrier.z]}>
      <group ref={pivot}>
        {segments.map((s, i) => (
          <mesh key={i} position={[0, 0, s.z]} castShadow>
            <boxGeometry args={[0.09, 0.15, SITE.barrier.armLen / 8 + 0.01]} />
            <meshStandardMaterial color={s.color} roughness={0.55} metalness={0.1} emissive={s.color} emissiveIntensity={0.12} />
          </mesh>
        ))}
        <mesh position={[0, 0, SITE.barrier.armLen - 0.08]}>
          <boxGeometry args={[0.11, 0.17, 0.16]} />
          <meshStandardMaterial color="#ee7169" emissive="#ff4b3f" emissiveIntensity={1.4} />
        </mesh>
        <mesh position={[0, 0, -0.38]}>
          <boxGeometry args={[0.16, 0.2, 0.5]} />
          <meshStandardMaterial color="#3b474d" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.11, 0.11, 0.14, 14]} />
          <meshStandardMaterial color="#4d5c64" roughness={0.45} metalness={0.5} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- intruder

function tagTexture(kind: 'suspected' | 'confirmed' | 'leaving') {
  const conf = kind === 'confirmed'
  const leaving = kind === 'leaving'
  return getSpriteTexture(`tag-${kind}`, 512, 104, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    const bg = leaving ? 'rgba(40,52,60,.86)' : conf ? 'rgba(150,32,28,.9)' : 'rgba(120,84,20,.9)'
    const border = leaving ? '#9fb0ba' : conf ? '#ff8a7c' : '#ffd27a'
    roundRect(ctx, 6, 10, w - 12, h - 20, 14)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.strokeStyle = border
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 44px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(leaving ? '目标离开 · 解除中' : conf ? 'AI 确认 · 人员闯入' : 'AI 疑似目标 · 复核中', w / 2, h / 2 + 2)
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function Intruder({ snap }: { snap: Snapshot }) {
  const t = snap.telemetry
  const visible = t.intruderTicks > 0 || t.intruderLeaving > 0
  const group = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const box = useRef<THREE.LineSegments>(null)
  const target = useRef(new THREE.Vector3(0, 0, 0))
  const inited = useRef(false)
  const live = useRef({ visible, ticks: t.intruderTicks, leaving: t.intruderLeaving, state: t.intruderState })
  live.current = { visible, ticks: t.intruderTicks, leaving: t.intruderLeaving, state: t.intruderState }

  const state = t.intruderTicks > 0 ? (t.intruderState === 'confirmed' ? 'confirmed' : 'suspected') : 'leaving'
  const color = state === 'confirmed' ? '#ff5b4e' : state === 'suspected' ? '#ffc45c' : '#9fb0ba'
  const tagS = tagTexture('suspected')
  const tagC = tagTexture('confirmed')
  const tagL = tagTexture('leaving')

  useFrame(({ clock }, dt) => {
    const g = group.current
    const lv = live.current
    if (!g) return
    if (!lv.visible) {
      g.visible = false
      inited.current = false
      return
    }
    g.visible = true
    const p = intruderPosition(lv.ticks, lv.leaving)
    target.current.set(p[0], p[1], p[2])
    if (!inited.current) {
      g.position.copy(target.current)
      inited.current = true
    } else {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 4.5)
      g.position.lerp(target.current, k)
    }
    // 行走摆动
    const moving = g.position.distanceTo(target.current) > 0.08 || lv.ticks > 0
    const tt = clock.elapsedTime
    const sw = moving ? Math.sin(tt * 9) * 0.55 : 0
    if (legL.current) legL.current.rotation.x = sw
    if (legR.current) legR.current.rotation.x = -sw
    if (armL.current) armL.current.rotation.x = -sw * 0.7
    if (armR.current) armR.current.rotation.x = sw * 0.7
    g.position.y = p[1] + (moving ? Math.abs(Math.sin(tt * 9)) * 0.04 : 0)
    g.rotation.y = Math.atan2(INTRUDER_PATH[6][0] - INTRUDER_PATH[4][0], INTRUDER_PATH[6][2] - INTRUDER_PATH[4][2]) + Math.PI
    if (ring.current) {
      const s = 1 + Math.sin(tt * 5) * 0.16
      ring.current.scale.set(s, s, 1)
    }
    if (box.current) {
      const m = box.current.material as THREE.LineBasicMaterial
      m.opacity = 0.65 + Math.sin(tt * 7) * 0.3
    }
  })

  // 检测框 12 条棱
  const boxGeo = useMemo(() => {
    const w = 0.62
    const h = 2.05
    const d = 0.5
    const c: [number, number, number][] = [
      [-w, 0, -d], [w, 0, -d], [w, 0, d], [-w, 0, d],
      [-w, h, -d], [w, h, -d], [w, h, d], [-w, h, d],
    ]
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ]
    const arr = new Float32Array(edges.length * 6)
    edges.forEach(([a, b], i) => {
      arr.set(c[a], i * 6)
      arr.set(c[b], i * 6 + 3)
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return geo
  }, [])

  return (
    <group ref={group} visible={false}>
      {/* 人形（胶囊化搭接体 + 反光背心 + 安全帽） */}
      <group scale={1.04}>
        <group ref={legL} position={[-0.12, 0.86, 0]}>
          <mesh position={[0, -0.43, 0]} castShadow>
            <capsuleGeometry args={[0.095, 0.62, 4, 8]} />
            <meshStandardMaterial color="#27303a" roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.78, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.3]} />
            <meshStandardMaterial color="#161b1f" roughness={0.8} />
          </mesh>
        </group>
        <group ref={legR} position={[0.12, 0.86, 0]}>
          <mesh position={[0, -0.43, 0]} castShadow>
            <capsuleGeometry args={[0.095, 0.62, 4, 8]} />
            <meshStandardMaterial color="#27303a" roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.78, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.3]} />
            <meshStandardMaterial color="#161b1f" roughness={0.8} />
          </mesh>
        </group>
        {/* 躯干 + 背心 */}
        <mesh position={[0, 1.22, 0]} castShadow>
          <capsuleGeometry args={[0.2, 0.44, 4, 10]} />
          <meshStandardMaterial color="#38506a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.24, 0.03]} castShadow>
          <capsuleGeometry args={[0.212, 0.34, 4, 10]} />
          <meshStandardMaterial color="#f2b632" roughness={0.65} emissive="#7a5610" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[0, 1.26, 0.03]}>
          <boxGeometry args={[0.44, 0.05, 0.42]} />
          <meshStandardMaterial color="#dfe9ea" roughness={0.4} emissive="#aab9bb" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[0, 1.08, 0.03]}>
          <boxGeometry args={[0.44, 0.05, 0.42]} />
          <meshStandardMaterial color="#dfe9ea" roughness={0.4} emissive="#aab9bb" emissiveIntensity={0.4} />
        </mesh>
        {/* 手臂 */}
        <group ref={armL} position={[-0.27, 1.44, 0]}>
          <mesh position={[0, -0.3, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.5, 4, 8]} />
            <meshStandardMaterial color="#3c5878" roughness={0.8} />
          </mesh>
        </group>
        <group ref={armR} position={[0.27, 1.44, 0]}>
          <mesh position={[0, -0.3, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.5, 4, 8]} />
            <meshStandardMaterial color="#3c5878" roughness={0.8} />
          </mesh>
        </group>
        {/* 头部 + 安全帽 */}
        <mesh position={[0, 1.66, 0]} castShadow>
          <sphereGeometry args={[0.115, 14, 12]} />
          <meshStandardMaterial color="#d8a98a" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.74, 0]} scale={[1, 0.82, 1.08]} castShadow>
          <sphereGeometry args={[0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8]} />
          <meshStandardMaterial color="#f3f5f2" roughness={0.35} emissive="#8a9290" emissiveIntensity={0.2} />
        </mesh>
        <mesh position={[0, 1.73, 0.0]} rotation={[-0.08, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.02, 16]} />
          <meshStandardMaterial color="#f3f5f2" roughness={0.35} />
        </mesh>
      </group>
      {/* 脚下警戒光环 */}
      <mesh ref={ring} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.5, 0.66, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.5, 28]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      {/* AI 检测框 */}
      <lineSegments ref={box} geometry={boxGeo} position={[-0.31, 0.02, -0.25]} frustumCulled={false}>
        <lineBasicMaterial color={color} toneMapped={false} transparent opacity={0.9} depthWrite={false} />
      </lineSegments>
      {/* 检测标签 */}
      <sprite position={[0, 2.5, 0]} scale={[2.0, 0.41, 1]}>
        <spriteMaterial map={state === 'confirmed' ? tagC : state === 'suspected' ? tagS : tagL} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

// ------------------------------------------------------------------ water

export function WaterFx({ snap }: { snap: Snapshot }) {
  const s = SITE.sump
  const lvl = Math.max(0, Math.min(1, snap.telemetry.waterLevel))
  const pumpOn = snap.actuators.pumpOn
  const surfY = s.rimY + 0.1 + lvl * 0.82
  const surface = useRef<THREE.Mesh>(null)
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  const ripple1 = useRef<THREE.Mesh>(null)
  const ripple2 = useRef<THREE.Mesh>(null)
  const stream = useRef<THREE.Mesh>(null)
  const live = useRef({ pumpOn, lvl })
  live.current = { pumpOn, lvl }

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const lv = live.current
    if (surface.current) {
      surface.current.position.y = s.rimY + 0.1 + lv.lvl * 0.82 + Math.sin(t * 1.8) * 0.012
    }
    if (matRef.current) {
      matRef.current.opacity = 0.72 + Math.sin(t * 2.2) * 0.05
    }
    const r1 = ripple1.current
    const r2 = ripple2.current
    if (r1 && r2) {
      const vis = lv.pumpOn
      r1.visible = vis
      r2.visible = vis
      if (vis) {
        const p1 = (t * 0.6) % 1
        const p2 = (t * 0.6 + 0.5) % 1
        r1.scale.setScalar(0.4 + p1 * 1.6)
        r2.scale.setScalar(0.4 + p2 * 1.6)
        ;(r1.material as THREE.MeshBasicMaterial).opacity = (1 - p1) * 0.7
        ;(r2.material as THREE.MeshBasicMaterial).opacity = (1 - p2) * 0.7
      }
    }
    if (stream.current) {
      stream.current.visible = lv.pumpOn
      if (lv.pumpOn) {
        stream.current.scale.x = 1 + Math.sin(t * 22) * 0.15
        stream.current.scale.z = 1 + Math.cos(t * 19) * 0.15
      }
    }
    void dt
  })

  return (
    <group>
      {/* 积水水面 */}
      <mesh ref={surface} position={[s.x, surfY, s.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[s.w - 0.26, s.d - 0.26]} />
        <meshStandardMaterial
          ref={matRef}
          color="#2a7f97"
          roughness={0.15}
          metalness={0.25}
          transparent
          opacity={0.78}
          emissive="#164a5c"
          emissiveIntensity={0.55}
        />
      </mesh>
      {/* 泵吸口涟漪 */}
      <mesh ref={ripple1} position={[s.x, surfY + 0.03, s.z]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.36, 0.44, 26]} />
        <meshBasicMaterial color="#9be7f5" toneMapped={false} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <mesh ref={ripple2} position={[s.x, surfY + 0.03, s.z]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.36, 0.44, 26]} />
        <meshBasicMaterial color="#9be7f5" toneMapped={false} transparent opacity={0.5} depthWrite={false} />
      </mesh>
      {/* 排出水流（高处出水口 → 地面排水沟） */}
      <mesh ref={stream} position={[s.x + 4.85, 0.42, s.z - 1.2]} visible={false}>
        <cylinderGeometry args={[0.085, 0.12, 0.86, 10, 1, true]} />
        <meshBasicMaterial color="#8fe3f2" toneMapped={false} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <mesh position={[s.x + 4.85, 0.03, s.z - 1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[pumpOn ? 0.42 : 0.2, 24]} />
        <meshBasicMaterial color="#6fd2e6" toneMapped={false} transparent opacity={pumpOn ? 0.5 : 0.18} depthWrite={false} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------- network links

function LinkTube({
  start,
  ctrl,
  end,
  color,
  active,
  radius = 0.05,
  opacity = 0.5,
  speed = 0.32,
  offset = 0,
  pulses = 1,
}: {
  start: Vec3
  ctrl: Vec3
  end: Vec3
  color: string
  active: boolean
  radius?: number
  opacity?: number
  speed?: number
  offset?: number
  pulses?: number
}) {
  const { geo, curve } = useMemo(() => {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...start), new THREE.Vector3(...ctrl), new THREE.Vector3(...end))
    const g = new THREE.TubeGeometry(c, 48, radius, 6, false)
    return { geo: g, curve: c }
  }, [start[0], start[1], start[2], ctrl[0], ctrl[1], ctrl[2], end[0], end[1], end[2], radius]) // eslint-disable-line react-hooks/exhaustive-deps
  const pRefs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < pulses; i++) {
      const m = pRefs.current[i]
      if (!m) continue
      m.visible = active
      if (!active) continue
      const u = (t * speed + offset + i / pulses) % 1
      const p = curve.getPointAt(u)
      m.position.copy(p)
      const s = 0.75 + Math.sin(u * Math.PI) * 0.55
      m.scale.setScalar(s)
    }
  })
  return (
    <group>
      <mesh geometry={geo}>
        <meshBasicMaterial color={active ? color : '#7a4a48'} transparent opacity={active ? opacity : 0.22} depthWrite={false} toneMapped={false} />
      </mesh>
      {Array.from({ length: pulses }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            pRefs.current[i] = el
          }}
        >
          <sphereGeometry args={[radius * 2.3, 10, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.95} />
        </mesh>
      ))}
    </group>
  )
}

function cloudTexture() {
  return getSpriteTexture('cloud-4g', 512, 330, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    // 云体
    const drawCloud = (ox: number, oy: number, k: number) => {
      ctx.beginPath()
      ctx.arc(ox + 110 * k, oy + 150 * k, 62 * k, 0, Math.PI * 2)
      ctx.arc(ox + 190 * k, oy + 108 * k, 78 * k, 0, Math.PI * 2)
      ctx.arc(ox + 280 * k, oy + 104 * k, 68 * k, 0, Math.PI * 2)
      ctx.arc(ox + 350 * k, oy + 150 * k, 58 * k, 0, Math.PI * 2)
      ctx.rect(ox + 110 * k, oy + 140 * k, 240 * k, 72 * k)
      ctx.closePath()
    }
    const g = ctx.createLinearGradient(0, 40, 0, 230)
    g.addColorStop(0, 'rgba(130,214,228,.95)')
    g.addColorStop(1, 'rgba(52,118,140,.92)')
    ctx.fillStyle = g
    drawCloud(32, 8, 1.0)
    ctx.fill()
    ctx.strokeStyle = 'rgba(214,246,250,.9)'
    ctx.lineWidth = 5
    ctx.stroke()
    // 云内数据图标
    ctx.fillStyle = 'rgba(8,28,38,.85)'
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('4G Cat.1 · MQTT', 256, 148)
    // 文字
    ctx.fillStyle = '#e6f7fa'
    ctx.font = 'bold 40px "Microsoft YaHei", sans-serif'
    ctx.fillText('云端监测平台（仿真）', 256, 268)
    ctx.fillStyle = '#8fd9df'
    ctx.font = '26px "Microsoft YaHei", sans-serif'
    ctx.fillText('bim2027/pit · QoS 1', 256, 306)
  })
}

export function LinksFx({ snap, visible }: { snap: Snapshot; visible: boolean }) {
  if (!visible) return null
  const n = snap.network
  const gw: Vec3 = [35.25, 2.25, 16.46]
  const nodeA: Vec3 = [SITE.nodeMasts.A[0], 2.45, SITE.nodeMasts.A[2]]
  const nodeB: Vec3 = [SITE.nodeMasts.B[0], 2.4, SITE.nodeMasts.B[2]]
  const nodeC: Vec3 = [11, 2.5, 30.5]
  const up: Vec3 = [36.1, 4.35, 16.3]
  const cloudPos: Vec3 = [15, 27.5, 2.5]
  const g4 = n.fourGOnline && n.mqttOnline
  const cloud = cloudTexture()
  return (
    <group>
      <LinkTube start={nodeA} ctrl={[-4, 17, -6]} end={gw} color="#5cc7d4" active={n.nodes.A.online} offset={0.05} />
      <LinkTube start={nodeB} ctrl={[0, 13, 20]} end={gw} color="#5cc7d4" active={n.nodes.B.online} offset={0.4} />
      <LinkTube start={nodeC} ctrl={[25, 9, 27]} end={gw} color="#5cc7d4" active={n.nodes.C.online} offset={0.72} />
      {/* 4G 上行链路 */}
      <LinkTube
        start={up}
        ctrl={[37, 20, 14]}
        end={[cloudPos[0] + 1.5, cloudPos[1] - 2.0, cloudPos[2] + 1]}
        color="#7fe0ee"
        active={g4}
        radius={0.075}
        opacity={0.6}
        speed={0.42}
        pulses={2}
      />
      {/* 云端节点 */}
      <sprite position={cloudPos} scale={[13.5, 8.7, 1]}>
        <spriteMaterial map={cloud} transparent depthWrite={false} opacity={g4 ? 1 : 0.55} toneMapped={false} />
      </sprite>
      {/* 断链提示 */}
      {!g4 && (
        <sprite position={[up[0], up[1] + 2.6, up[2]]} scale={[3.4, 0.85, 1]}>
          <spriteMaterial map={offlineTag()} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      )}
    </group>
  )
}

function offlineTag() {
  return getSpriteTexture('tag-offline', 512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    roundRect(ctx, 6, 12, w - 12, h - 24, 16)
    ctx.fillStyle = 'rgba(110,30,26,.92)'
    ctx.fill()
    ctx.strokeStyle = '#ff8a7c'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 46px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('4G 断链 · 本地缓存中', w / 2, h / 2 + 2)
  })
}

// ---------------------------------------------------------- coverage layer

function Sector({
  x,
  z,
  thetaStart,
  thetaLength,
  radius,
  color,
  opacity,
  y = 0.07,
}: {
  x: number
  z: number
  thetaStart: number
  thetaLength: number
  radius: number
  color: string
  opacity: number
  y?: number
}) {
  return (
    <group position={[x, y, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius, 40, thetaStart, thetaLength]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[radius - 0.08, radius, 40, 1, thetaStart, thetaLength]} />
        <meshBasicMaterial color={color} transparent opacity={Math.min(0.8, opacity * 2.4)} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export function CoverageFx({ snap, visible }: { snap: Snapshot; visible: boolean }) {
  if (!visible) return null
  const t = snap.telemetry
  const r1 = DEVICE_MAP['RDR-01']
  const r2 = DEVICE_MAP['RDR-02']
  const camPulse = t.intruderState !== 'none'
  const pir1 = t.pir1
  const pir2 = t.pir2
  return (
    <group>
      {/* 雷达测距波束 */}
      {r1?.target && <BeamCyl a={r1.position} b={r1.target} radius={0.022} color="#e6a56f" opacity={0.75} />}
      {r1?.target && <Sector x={r1.position[0]} z={r1.position[2]} thetaStart={-0.98} thetaLength={0.16} radius={25.9} color="#e6a56f" opacity={0.1} />}
      {r2?.target && <BeamCyl a={r2.position} b={r2.target} radius={0.022} color="#e6a56f" opacity={0.75} />}
      {r1?.target && (
        <mesh position={r1.target} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.52, 24]} />
          <meshBasicMaterial color="#e6a56f" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {r2?.target && (
        <mesh position={r2.target}>
          <ringGeometry args={[0.42, 0.52, 24]} />
          <meshBasicMaterial color="#e6a56f" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {/* PIR 感应扇区 */}
      <Sector x={34.95} z={16.45} thetaStart={-Math.PI / 2 - 0.95} thetaLength={1.9} radius={5.4} color="#b79be8" opacity={pir1 ? 0.34 : 0.13} />
      <Sector x={23.1} z={13.4} thetaStart={Math.PI / 2 - 0.9} thetaLength={1.8} radius={4.9} color="#b79be8" opacity={pir2 ? 0.34 : 0.13} />
      {/* 红外对射警戒带 */}
      <mesh position={[23.2, 0.06, 9.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.42, 6.4]} />
        <meshBasicMaterial color={t.beamBlocked ? '#ff5b4e' : '#ee7169'} transparent opacity={t.beamBlocked ? 0.55 : 0.22} depthWrite={false} toneMapped={false} />
      </mesh>
      {snap.extensions.irRedundant && (
        <mesh position={[22.7, 0.06, 9.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.3, 6.4]} />
          <meshBasicMaterial color="#ffb36b" transparent opacity={t.extIr ? 0.5 : 0.2} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {/* AI 摄像头视场（7 路多点监控，按安装位置与目标点自动生成扇区） */}
      {CAMERA_IDS.map((id) => {
        const c = DEVICE_MAP[id]
        if (!c || !c.target) return null
        const dx = c.target[0] - c.position[0]
        const dz = c.target[2] - c.position[2]
        const phi = Math.atan2(dz, dx)
        const cfg = CAM_COVERAGE[id] ?? { half: 0.64 }
        const radius = cfg.radius ?? Math.max(5, Math.min(34, Math.hypot(dx, dz) + 5))
        const base = radius > 24 ? 0.055 : 0.11
        const opacity = camPulse ? (id === 'CAM-02' ? 0.28 : base * 2.15) : base
        return (
          <Sector
            key={id}
            x={c.position[0]}
            z={c.position[2]}
            thetaStart={-phi - cfg.half}
            thetaLength={cfg.half * 2}
            radius={radius}
            color="#e8c27a"
            opacity={opacity}
          />
        )
      })}
      {/* 摄像机 → 视场中心连线 */}
      {CAMERA_IDS.map((id) => {
        const c = DEVICE_MAP[id]
        if (!c || !c.target) return null
        const p: Vec3 = [c.position[0], 0.16, c.position[2]]
        const tg: Vec3 = [c.target[0], 0.16, c.target[2]]
        return <BeamCyl key={id} a={p} b={tg} radius={0.016} color="#e8c27a" opacity={0.4} />
      })}
    </group>
  )
}

/** 各摄像头视场扇区参数（半张角 / 半径；未列出的摄像头按目标距离自动估算） */
const CAM_COVERAGE: Record<string, { half: number; radius?: number }> = {
  'CAM-01': { half: 0.62, radius: 8.6 },
  'CAM-02': { half: 0.7, radius: 10.6 },
  'CAM-03': { half: 0.74, radius: 31 },
  'CAM-04': { half: 0.68 },
  'CAM-05': { half: 0.5 },
  'CAM-06': { half: 0.66 },
  'CAM-07': { half: 0.62 },
}

// -------------------------------------------------------- underground pipes

function PipeRun({ points, radius, color, opacity = 0.85 }: { points: Vec3[]; radius: number; color: string; opacity?: number }) {
  return (
    <group>
      {points.slice(1).map((p, i) => (
        <BeamCyl key={i} a={points[i]} b={p} radius={radius} color={color} opacity={opacity} depthTest={false} />
      ))}
      {points.slice(1, -1).map((p, i) => (
        <mesh key={`j${i}`} position={p}>
          <sphereGeometry args={[radius * 1.12, 10, 8]} />
          <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} depthWrite={false} depthTest={false} />
        </mesh>
      ))}
    </group>
  )
}

function pipeTag(text: string, color: string) {
  return getSpriteTexture(`pipe-${text}`, 384, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    roundRect(ctx, 4, 10, w - 8, h - 20, 12)
    ctx.fillStyle = 'rgba(10,20,26,.88)'
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = color
    ctx.font = 'bold 40px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, w / 2, h / 2 + 2)
  })
}

function PipeLabel({ p, text, color }: { p: Vec3; text: string; color: string }) {
  const tex = pipeTag(text, color)
  return (
    <sprite position={p} scale={[4.4, 1.1, 1]} renderOrder={12}>
      <spriteMaterial map={tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

export function PipesFx({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <group>
      <group>
        {[
          // 东侧市政路：雨水 / 污水 / 给水
          { pts: [[44.9, -1.5, -58], [44.9, -1.5, 58]] as Vec3[], r: 0.42, c: '#3f93ad' },
          { pts: [[50.0, -2.0, -58], [50.0, -2.0, 58]] as Vec3[], r: 0.52, c: '#9a8a63' },
          { pts: [[47.2, -1.0, -58], [47.2, -1.0, 58]] as Vec3[], r: 0.24, c: '#4fa7c4' },
          // 北侧既有城区：给水 / 燃气 / 电力排管
          { pts: [[-58, -1.9, -36], [41, -1.9, -36]] as Vec3[], r: 0.4, c: '#4f9ab5' },
          { pts: [[-58, -1.3, -30.5], [41.2, -1.3, -30.5]] as Vec3[], r: 0.3, c: '#d8b043' },
          { pts: [[-58, -1.0, -27.5], [41.2, -1.0, -27.5]] as Vec3[], r: 0.17, c: '#d9685e' },
          // 项目部 / 值班室给排水
          { pts: [[41.2, -1.0, 28], [31.5, -1.0, 28], [31.5, -1.4, 21], [36.2, -1.4, 16.2]] as Vec3[], r: 0.2, c: '#4fa7c4' },
          { pts: [[35.8, -1.6, 9.2], [35.8, -1.6, 15.8], [38.0, -1.6, 15.8]] as Vec3[], r: 0.24, c: '#9a8a63' },
        ].map((p, i) => (
          <PipeRun key={i} points={p.pts} radius={p.r} color={p.c} />
        ))}
        {/* 集水坑排水管：坑内立管 → 地下 → 东侧市政雨水管 */}
        <PipeRun points={[[20.6, 0.5, 8.0], [20.6, -1.4, 8.0], [34.5, -1.4, 8.0], [44.9, -1.5, 8.0]]} radius={0.26} color="#5cc7d4" opacity={0.95} />
        {/* 检查井 */}
        {[
          [44.9, 27.4],
          [44.9, -6.5],
          [44.9, 34.5],
          [47.2, 20.6],
          [50.0, -18],
        ].map(([wx, wz], i) => (
          <group key={i} position={[wx, 0, wz]}>
            <mesh position={[0, -0.7, 0]}>
              <cylinderGeometry args={[0.5, 0.5, 1.5, 14]} />
              <meshBasicMaterial color="#7d99a6" transparent opacity={0.55} toneMapped={false} depthTest={false} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.42, 0.56, 22]} />
              <meshBasicMaterial color="#e6a56f" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
      <PipeLabel p={[46.6, 5.5, -6]} text="雨水 DN800" color="#5cc7d4" />
      <PipeLabel p={[50, 5.5, 9]} text="污水 DN1000" color="#d8c08a" />
      <PipeLabel p={[10, 5.5, -36]} text="给水 DN600（既有）" color="#6cb8d2" />
      <PipeLabel p={[-22, 5.5, -30.5]} text="燃气 DN300（既有）" color="#e8c052" />
      <PipeLabel p={[-4, 5.5, -27.5]} text="电力排管（既有）" color="#ee8077" />
      <PipeLabel p={[27.5, 5.0, 8.0]} text="集水坑排水管 → 市政雨水" color="#7fe0ee" />
    </group>
  )
}

// -------------------------------------------------- kiosk antenna indicator

export function KioskAntenna({ snap }: { snap: Snapshot }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const online = snap.network.fourGOnline && snap.network.mqttOnline
  const live = useRef(online)
  live.current = online
  useFrame(({ clock }) => {
    const m = mat.current
    if (!m) return
    const on = live.current
    const t = clock.elapsedTime
    m.color.set(on ? '#5fe08a' : '#ff4b3f')
    m.emissive.set(on ? '#3ddc84' : '#ff3b2e')
    m.emissiveIntensity = on ? (t % 1.6 < 0.5 ? 2.6 : 0.5) : (t % 0.9 < 0.45 ? 2.8 : 0.2)
  })
  return (
    <mesh position={[36.1, 4.24, 15.5]}>
      <sphereGeometry args={[0.06, 10, 8]} />
      <meshStandardMaterial ref={mat} color="#5fe08a" emissive="#3ddc84" emissiveIntensity={1.5} />
    </mesh>
  )
}
