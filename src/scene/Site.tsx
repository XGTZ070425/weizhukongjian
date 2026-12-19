import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SITE } from '../config'
import {
  getFacadeTexture,
  getGroundTexture,
  getPaverTexture,
  getSignTexture,
  getStrataTexture,
} from './textures'

type V3 = [number, number, number]

// ---------------------------------------------------------------- primitives

interface BxProps {
  p: V3
  s: V3
  c: string
  r?: V3
  rough?: number
  metal?: number
  emissive?: string
  ei?: number
  shadow?: boolean
  receive?: boolean
  opacity?: number
  transparent?: boolean
}

export function Bx({ p, s, c, r, rough = 0.86, metal = 0.05, emissive, ei = 0, shadow = true, receive = true, opacity, transparent }: BxProps) {
  return (
    <mesh position={p} rotation={r} castShadow={shadow} receiveShadow={receive}>
      <boxGeometry args={s} />
      <meshStandardMaterial
        color={c}
        roughness={rough}
        metalness={metal}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={ei}
        transparent={transparent ?? (opacity !== undefined)}
        opacity={opacity ?? 1}
      />
    </mesh>
  )
}

export function Cy({
  p,
  rt,
  rb,
  h,
  c,
  r,
  seg = 12,
  rough = 0.7,
  metal = 0.2,
  emissive,
  ei = 0,
  shadow = true,
  open = false,
  opacity,
}: {
  p: V3
  rt: number
  rb?: number
  h: number
  c: string
  r?: V3
  seg?: number
  rough?: number
  metal?: number
  emissive?: string
  ei?: number
  shadow?: boolean
  open?: boolean
  opacity?: number
}) {
  return (
    <mesh position={p} rotation={r} castShadow={shadow} receiveShadow>
      <cylinderGeometry args={[rt, rb ?? rt, h, seg, 1, open]} />
      <meshStandardMaterial
        color={c}
        roughness={rough}
        metalness={metal}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={ei}
        transparent={opacity !== undefined}
        opacity={opacity ?? 1}
      />
    </mesh>
  )
}

export function Strut({
  a,
  b,
  radius,
  c,
  rough = 0.6,
  metal = 0.3,
  seg = 6,
  shadow = false,
}: {
  a: V3
  b: V3
  radius: number
  c: string
  rough?: number
  metal?: number
  seg?: number
  shadow?: boolean
}) {
  const { mid, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const dir = vb.clone().sub(va)
    const length = dir.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    const m = va.clone().add(vb).multiplyScalar(0.5)
    return { mid: m.toArray() as V3, quat: q, len: length }
  }, [a, b])
  return (
    <mesh position={mid} quaternion={quat} castShadow={shadow} receiveShadow={false}>
      <cylinderGeometry args={[radius, radius, len, seg]} />
      <meshStandardMaterial color={c} roughness={rough} metalness={metal} />
    </mesh>
  )
}

interface InstItem {
  position: V3
  rotation?: V3
  scale?: V3
  color?: string
}

function Instanced({
  items,
  castShadow = false,
  receiveShadow = true,
  geometry,
  material,
}: {
  items: InstItem[]
  castShadow?: boolean
  receiveShadow?: boolean
  geometry: React.ReactNode
  material: React.ReactNode
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((it, i) => {
      dummy.position.set(...it.position)
      dummy.rotation.set(...(it.rotation ?? [0, 0, 0]))
      dummy.scale.set(...(it.scale ?? [1, 1, 1]))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      if (it.color) mesh.setColorAt(i, col.set(it.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} frustumCulled={false}>
      {geometry}
      {material}
    </instancedMesh>
  )
}

// ---------------------------------------------------------- pit & structure

const PIT = SITE.pit

function PitShell() {
  const strata = getStrataTexture()
  const { x1, x2, z1, z2, depth, capTop } = PIT
  const cx = (x1 + x2) / 2
  const cz = (z1 + z2) / 2
  const w = x2 - x1
  const d = z2 - z1

  const pileItems = useMemo<InstItem[]>(() => {
    const items: InstItem[] = []
    const inset = 0.32
    const nW = 37
    for (let i = 0; i < nW; i++) {
      const x = x1 + inset + ((w - inset * 2) * i) / (nW - 1)
      items.push({ position: [x, -depth / 2 - 0.3, z1 + inset] })
      items.push({ position: [x, -depth / 2 - 0.3, z2 - inset] })
    }
    const nD = 29
    for (let i = 0; i < nD; i++) {
      const z = z1 + inset + ((d - inset * 2) * i) / (nD - 1)
      items.push({ position: [x1 + inset, -depth / 2 - 0.3, z] })
      items.push({ position: [x2 - inset, -depth / 2 - 0.3, z] })
    }
    return items
  }, [x1, x2, z1, z2, w, d, depth])

  const strutZ = [-12.4, -5.6, 1.6, 8.4]
  const levels = [-2.8, -6.8]
  const steel = '#5a7a8d'
  const steelDark = '#46647a'

  return (
    <group>
      {/* 地下连续墙内侧土层剖面 */}
      <mesh position={[cx, -depth / 2, z1 + 0.02]} receiveShadow>
        <planeGeometry args={[w, depth]} />
        <meshStandardMaterial map={strata} roughness={0.95} />
      </mesh>
      <mesh position={[cx, -depth / 2, z2 - 0.02]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[w, depth]} />
        <meshStandardMaterial map={strata} roughness={0.95} />
      </mesh>
      <mesh position={[x1 + 0.02, -depth / 2, cz]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[d, depth]} />
        <meshStandardMaterial map={strata} roughness={0.95} />
      </mesh>
      <mesh position={[x2 - 0.02, -depth / 2, cz]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[d, depth]} />
        <meshStandardMaterial map={strata} roughness={0.95} />
      </mesh>
      {/* 坑底 */}
      <mesh position={[cx, -depth + 0.01, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#3b342c" roughness={1} />
      </mesh>
      {/* 已开挖至坑底的泥面/垫层区域 */}
      <Bx p={[cx - 6, -depth + 0.04, cz - 2]} s={[15, 0.06, 9]} c="#4b463e" shadow={false} />
      <Bx p={[1, -depth + 0.05, 2]} s={[10, 0.06, 7]} c="#46413a" shadow={false} />

      {/* 钻孔灌注桩排（围护桩） */}
      <Instanced
        items={pileItems}
        geometry={<cylinderGeometry args={[0.42, 0.42, depth + 0.9, 10]} />}
        material={<meshStandardMaterial color="#818b8f" roughness={0.88} metalness={0.04} />}
      />

      {/* 冠梁 */}
      <Bx p={[cx, capTop / 2, z1]} s={[w + 1.0, capTop, 0.95]} c="#8b979b" rough={0.8} />
      <Bx p={[cx, capTop / 2, z2]} s={[w + 1.0, capTop, 0.95]} c="#8b979b" rough={0.8} />
      <Bx p={[x1, capTop / 2, cz]} s={[0.95, capTop, d]} c="#8b979b" rough={0.8} />
      <Bx p={[x2, capTop / 2, cz]} s={[0.95, capTop, d]} c="#8b979b" rough={0.8} />

      {/* 内支撑体系（两道） */}
      {levels.map((ly, li) => (
        <group key={ly}>
          {/* 围檩 */}
          <Bx p={[cx, ly, z1 + 0.55]} s={[w - 1.2, 0.62, 0.55]} c={steelDark} rough={0.55} metal={0.4} shadow={false} />
          <Bx p={[cx, ly, z2 - 0.55]} s={[w - 1.2, 0.62, 0.55]} c={steelDark} rough={0.55} metal={0.4} shadow={false} />
          <Bx p={[x1 + 0.55, ly, cz]} s={[0.55, 0.62, d - 1.2]} c={steelDark} rough={0.55} metal={0.4} shadow={false} />
          <Bx p={[x2 - 0.55, ly, cz]} s={[0.55, 0.62, d - 1.2]} c={steelDark} rough={0.55} metal={0.4} shadow={false} />
          {/* 对撑 */}
          {strutZ.map((sz) => (
            <Cy
              key={sz}
              p={[cx, ly, sz]}
              rt={li === 0 ? 0.3 : 0.27}
              h={w - 1.4}
              r={[0, 0, Math.PI / 2]}
              c={li === 0 ? steel : '#4c6c82'}
              rough={0.5}
              metal={0.45}
              seg={10}
              shadow={false}
            />
          ))}
          {/* 角撑 */}
          {[
            [[x1 + 0.6, ly, z1 + 6.2], [x1 + 6.2, ly, z1 + 0.6]],
            [[x2 - 0.6, ly, z1 + 6.2], [x2 - 6.2, ly, z1 + 0.6]],
            [[x1 + 0.6, ly, z2 - 6.2], [x1 + 6.2, ly, z2 - 0.6]],
            [[x2 - 0.6, ly, z2 - 6.2], [x2 - 6.2, ly, z2 - 0.6]],
          ].map(([a, b], k) => (
            <Strut key={k} a={a as V3} b={b as V3} radius={0.24} c={steel} />
          ))}
        </group>
      ))}
      {/* 支撑立柱 */}
      {[
        [-9, -12.4],
        [8, -12.4],
        [-9, 8.4],
        [8, 8.4],
        [-4, -5.6],
        [12, -5.6],
      ].map(([px, pz], k) => (
        <Cy key={k} p={[px, -7.0, pz]} rt={0.34} h={8.4} c="#3f586a" rough={0.55} metal={0.4} seg={10} shadow={false} />
      ))}
      {/* 坑底集水坑 */}
      <SumpRim />
    </group>
  )
}

function SumpRim() {
  const s = SITE.sump
  const rimY = s.rimY
  return (
    <group position={[s.x, 0, s.z]}>
      <Bx p={[0, rimY + 0.22, -s.d / 2]} s={[s.w, 0.44, 0.18]} c="#6a6e70" shadow={false} />
      <Bx p={[0, rimY + 0.22, s.d / 2]} s={[s.w, 0.44, 0.18]} c="#6a6e70" shadow={false} />
      <Bx p={[-s.w / 2, rimY + 0.22, 0]} s={[0.18, 0.44, s.d]} c="#6a6e70" shadow={false} />
      <Bx p={[s.w / 2, rimY + 0.22, 0]} s={[0.18, 0.44, s.d]} c="#6a6e70" shadow={false} />
      <mesh position={[0, rimY + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[s.w - 0.2, s.d - 0.2]} />
        <meshStandardMaterial color="#16262c" roughness={0.9} />
      </mesh>
      {/* 排水立管：沿东侧坑壁引至地面排水沟 */}
      <Cy p={[2.6, -5.2, -1.2]} rt={0.16} h={11.9} c="#40525c" rough={0.5} metal={0.5} seg={10} />
      <Cy p={[2.6, 0.85, -1.2]} rt={0.2} h={0.2} c="#d7a13a" seg={10} />
      <Cy p={[4.6, 0.8, -1.2]} rt={0.16} h={4.2} r={[0, 0, Math.PI / 2]} c="#40525c" rough={0.5} metal={0.5} seg={10} />
      {/* 出口排水沟 */}
      <Bx p={[4.6, 0.02, -0.4]} s={[0.9, 0.06, 2.4]} c="#2c3a40" shadow={false} />
    </group>
  )
}

function Excavator({ paused, speed }: { paused: boolean; speed: number }) {
  const live = useRef({ paused, speed })
  live.current = { paused, speed }
  const phase = useRef(1.3)
  const slewRef = useRef<THREE.Group>(null)
  const boomRef = useRef<THREE.Group>(null)
  const armRef = useRef<THREE.Group>(null)
  const bucketRef = useRef<THREE.Group>(null)
  const beaconRef = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((_, dt) => {
    if (!live.current.paused) phase.current += Math.min(dt, 0.12) * live.current.speed
    const t = phase.current
    // 上车回转 ±24° 找位；动臂 / 斗杆 / 铲斗按曲柄相位循环挖掘—装车动作
    if (slewRef.current) slewRef.current.rotation.y = Math.sin(t * 0.33) * 0.42
    if (boomRef.current) boomRef.current.rotation.z = 0.86 + Math.sin(t * 0.62) * 0.15
    if (armRef.current) armRef.current.rotation.z = -2.0 + Math.sin(t * 0.62 + 1.05) * 0.36
    if (bucketRef.current) bucketRef.current.rotation.z = -1.3 + Math.sin(t * 0.62 + 2.05) * 0.52
    if (beaconRef.current) beaconRef.current.emissiveIntensity = Math.sin(t * 5.2) > 0.1 ? 1.9 : 0.35
  })
  return (
    <group position={[5.6, 0, -21.15]} rotation={[0, -1.15, 0]}>
      {/* 履带（底盘不动） */}
      <Bx p={[0, 0.42, -0.92]} s={[4.3, 0.82, 0.62]} c="#23292d" rough={0.9} />
      <Bx p={[0, 0.42, 0.92]} s={[4.3, 0.82, 0.62]} c="#23292d" rough={0.9} />
      {[-1.65, -0.55, 0.55, 1.65].map((x) => (
        <group key={x}>
          <Cy p={[x, 0.42, -0.92]} rt={0.3} h={0.68} r={[Math.PI / 2, 0, 0]} c="#3d464b" seg={14} shadow={false} />
          <Cy p={[x, 0.42, 0.92]} rt={0.3} h={0.68} r={[Math.PI / 2, 0, 0]} c="#3d464b" seg={14} shadow={false} />
        </group>
      ))}
      {/* 上车回转部分：回转平台 → 机身 → 驾驶室 → 动臂 */}
      <group ref={slewRef}>
        <Cy p={[0, 1.0, 0]} rt={1.15} h={0.36} c="#2c3438" seg={16} />
        <Bx p={[-0.55, 1.72, 0]} s={[2.5, 1.12, 2.15]} c="#e0a43a" rough={0.55} metal={0.2} />
        <Bx p={[-1.05, 2.2, 0]} s={[1.1, 0.5, 1.5]} c="#c78d2c" rough={0.6} metal={0.2} />
        {/* 驾驶室 */}
        <Bx p={[0.72, 2.32, 0.55]} s={[1.15, 1.5, 1.05]} c="#e7ac42" rough={0.5} metal={0.2} />
        <Bx p={[1.31, 2.55, 0.55]} s={[0.05, 0.82, 0.86]} c="#16303c" rough={0.15} metal={0.4} emissive="#2a586b" ei={0.35} />
        <Bx p={[0.72, 3.12, 0.55]} s={[1.2, 0.08, 1.1]} c="#2b3337" />
        {/* 顶部警示灯（随动作闪烁） */}
        <mesh position={[0.72, 3.24, 0.1]} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 0.2, 8]} />
          <meshStandardMaterial ref={beaconRef} color="#ffb347" emissive="#ff9d2e" emissiveIntensity={1.4} />
        </mesh>
        {/* 动臂 + 斗杆 + 铲斗 */}
        <group ref={boomRef} position={[0.25, 1.75, -0.6]} rotation={[0, 0, 0.86]}>
          <Bx p={[2.1, 0, 0]} s={[4.4, 0.5, 0.46]} c="#e0a43a" rough={0.55} metal={0.2} />
          <Cy p={[0, 0, 0]} rt={0.2} h={0.62} r={[Math.PI / 2, 0, 0]} c="#39444a" seg={10} />
          {/* 动臂液压缸（局部坐标，随动臂摆动） */}
          <Strut a={[-0.7, -0.36, 0.3]} b={[1.55, -0.3, 0.3]} radius={0.085} c="#9aa6ab" metal={0.5} />
          <Strut a={[-0.7, -0.36, -0.3]} b={[1.55, -0.3, -0.3]} radius={0.085} c="#9aa6ab" metal={0.5} />
          <Strut a={[0.25, -0.33, 0.3]} b={[1.55, -0.3, 0.3]} radius={0.045} c="#c9d2d6" metal={0.6} />
          <Strut a={[0.25, -0.33, -0.3]} b={[1.55, -0.3, -0.3]} radius={0.045} c="#c9d2d6" metal={0.6} />
          <group ref={armRef} position={[4.1, 0.05, 0]} rotation={[0, 0, -2.0]}>
            <Bx p={[1.45, 0, 0]} s={[3.0, 0.36, 0.34]} c="#d99c34" rough={0.55} metal={0.2} />
            <Cy p={[2.95, 0.05, 0]} rt={0.16} h={0.5} r={[Math.PI / 2, 0, 0]} c="#39444a" seg={10} />
            {/* 斗杆液压缸（局部） */}
            <Strut a={[0.55, 0.3, 0.0]} b={[2.55, 0.32, 0.0]} radius={0.07} c="#9aa6ab" metal={0.5} />
            <Strut a={[2.05, 0.32, 0.0]} b={[2.95, 0.3, 0.0]} radius={0.04} c="#c9d2d6" metal={0.6} />
            <group ref={bucketRef} position={[3.15, 0, 0]} rotation={[0, 0, -1.3]}>
              <Bx p={[0.38, -0.05, 0]} s={[0.85, 0.66, 0.95]} c="#4c565c" rough={0.6} metal={0.5} />
              <Bx p={[0.8, -0.22, 0]} s={[0.22, 0.5, 0.95]} c="#2e363a" rough={0.5} metal={0.6} />
              {[-0.38, -0.13, 0.13, 0.38].map((tz) => (
                <Bx key={tz} p={[0.92, -0.52, tz]} s={[0.2, 0.22, 0.08]} c="#20272a" shadow={false} />
              ))}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- buildings

interface BuildingBox {
  x1: number
  x2: number
  z1: number
  z2: number
  h: number
}

function OldBuilding({
  id,
  b,
  wall,
  accent,
  rows,
  seed,
  balcony = true,
  litRatio = 0.45,
  roofTint = '#5a5f60',
}: {
  id: string
  b: BuildingBox
  wall: string
  accent?: string
  rows: number
  seed: number
  balcony?: boolean
  litRatio?: number
  roofTint?: string
}) {
  const cx = (b.x1 + b.x2) / 2
  const cz = (b.z1 + b.z2) / 2
  const w = b.x2 - b.x1
  const d = b.z2 - b.z1
  const colsW = Math.max(3, Math.round(w / 3.0))
  const colsD = Math.max(2, Math.round(d / 3.0))
  const texS = getFacadeTexture(`${id}-s`, { cols: colsW, rows, wall, accent, seed, balcony, litRatio })
  const texN = getFacadeTexture(`${id}-n`, { cols: colsW, rows, wall, accent, seed: seed + 11, balcony, litRatio })
  const texW = getFacadeTexture(`${id}-w`, { cols: colsD, rows, wall, accent, seed: seed + 23, balcony, litRatio })
  const texE = getFacadeTexture(`${id}-e`, { cols: colsD, rows, wall, accent, seed: seed + 37, balcony, litRatio })
  const fh = b.h - 0.9
  return (
    <group>
      <Bx p={[cx, b.h / 2 - 0.2, cz]} s={[w, b.h - 0.4, d]} c={wall} rough={0.92} metal={0.02} />
      {/* 女儿墙与屋面 */}
      <Bx p={[cx, b.h + 0.15, cz]} s={[w + 0.3, 0.5, d + 0.3]} c={roofTint} rough={0.9} />
      <Bx p={[cx, b.h + 0.46, cz]} s={[w - 0.6, 0.14, d - 0.6]} c="#383f42" rough={0.95} shadow={false} />
      {/* 屋顶楼梯间 / 水箱 */}
      <Bx p={[cx - w * 0.22, b.h + 1.35, cz + d * 0.1]} s={[3.2, 2.2, 2.8]} c={wall} rough={0.92} />
      <Bx p={[cx - w * 0.22, b.h + 2.52, cz + d * 0.1]} s={[3.5, 0.16, 3.1]} c={roofTint} />
      <Cy p={[cx + w * 0.2, b.h + 1.3, cz - d * 0.12]} rt={0.9} h={1.7} c="#9aa4a6" rough={0.6} metal={0.35} seg={14} />
      {/* 立面（贴图） */}
      <mesh position={[cx, 0.45 + fh / 2, b.z2 + 0.03]} receiveShadow>
        <planeGeometry args={[w, fh]} />
        <meshStandardMaterial map={texS} roughness={0.92} />
      </mesh>
      <mesh position={[cx, 0.45 + fh / 2, b.z1 - 0.03]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[w, fh]} />
        <meshStandardMaterial map={texN} roughness={0.92} />
      </mesh>
      <mesh position={[b.x1 - 0.03, 0.45 + fh / 2, cz]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[d, fh]} />
        <meshStandardMaterial map={texW} roughness={0.92} />
      </mesh>
      <mesh position={[b.x2 + 0.03, 0.45 + fh / 2, cz]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[d, fh]} />
        <meshStandardMaterial map={texE} roughness={0.92} />
      </mesh>
      {/* 底层基座 */}
      <Bx p={[cx, 0.22, cz]} s={[w + 0.12, 0.45, d + 0.12]} c="#55595a" rough={0.95} />
    </group>
  )
}

// ---------------------------------------------------------------- roadside

function Tree({ x, z, s = 1, seed = 1 }: { x: number; z: number; s?: number; seed?: number }) {
  const g = ['#1f4638', '#255241', '#1b3d33']
  return (
    <group position={[x, 0, z]}>
      <Cy p={[0, 1.25 * s, 0]} rt={0.14 * s} rb={0.19 * s} h={2.5 * s} c="#4c3b2c" rough={0.95} metal={0} seg={8} />
      <mesh position={[0, 3.35 * s, 0]} scale={[1.45 * s, 1.2 * s, 1.45 * s]} castShadow>
        <icosahedronGeometry args={[1.15, 0]} />
        <meshStandardMaterial color={g[seed % 3]} roughness={0.95} flatShading />
      </mesh>
      <mesh position={[0.62 * s, 2.82 * s, 0.2 * s]} scale={[1.0 * s, 0.9 * s, 1.0 * s]} castShadow>
        <icosahedronGeometry args={[1.0, 0]} />
        <meshStandardMaterial color={g[(seed + 1) % 3]} roughness={0.95} flatShading />
      </mesh>
      <mesh position={[-0.55 * s, 2.95 * s, -0.3 * s]} scale={[0.95 * s, 0.85 * s, 0.95 * s]} castShadow>
        <icosahedronGeometry args={[1.0, 0]} />
        <meshStandardMaterial color={g[(seed + 2) % 3]} roughness={0.95} flatShading />
      </mesh>
    </group>
  )
}

function StreetLamp({ x, z, dir }: { x: number; z: number; dir: 1 | -1 }) {
  return (
    <group position={[x, 0, z]}>
      <Cy p={[0, 3.7, 0]} rt={0.085} rb={0.13} h={7.4} c="#3d4c54" rough={0.6} metal={0.5} seg={8} />
      <Cy p={[0, 0.25, 0]} rt={0.2} h={0.5} c="#2b363c" seg={8} />
      <Bx p={[dir * 0.9, 7.32, 0]} s={[1.9, 0.09, 0.09]} c="#3d4c54" metal={0.5} />
      <Bx p={[dir * 1.85, 7.22, 0]} s={[0.85, 0.14, 0.34]} c="#48585f" metal={0.4} />
      <Bx p={[dir * 1.85, 7.14, 0]} s={[0.66, 0.05, 0.24]} c="#ffe1b0" emissive="#ffd08a" ei={2.2} shadow={false} />
    </group>
  )
}

function Car({ x, z, south, color }: { x: number; z: number; south: boolean; color: string }) {
  return (
    <group position={[x, 0, z]} rotation={[0, south ? 0 : Math.PI, 0]}>
      <Bx p={[0, 0.62, 0]} s={[1.82, 0.56, 4.3]} c={color} rough={0.4} metal={0.45} />
      <Bx p={[0, 1.05, -0.25]} s={[1.6, 0.5, 2.15]} c="#152630" rough={0.15} metal={0.5} emissive="#1d3d4d" ei={0.25} />
      <Bx p={[0, 1.32, -0.28]} s={[1.52, 0.07, 1.6]} c={color} rough={0.4} metal={0.45} />
      {[-0.86, 0.86].map((wx) => (
        <group key={wx}>
          <Cy p={[wx, 0.33, 1.35]} rt={0.33} h={0.24} r={[0, 0, Math.PI / 2]} c="#161b1e" seg={12} />
          <Cy p={[wx, 0.33, -1.35]} rt={0.33} h={0.24} r={[0, 0, Math.PI / 2]} c="#161b1e" seg={12} />
        </group>
      ))}
      <Bx p={[-0.58, 0.68, 2.16]} s={[0.36, 0.16, 0.05]} c="#fff2cf" emissive="#ffe4a8" ei={2.2} shadow={false} />
      <Bx p={[0.58, 0.68, 2.16]} s={[0.36, 0.16, 0.05]} c="#fff2cf" emissive="#ffe4a8" ei={2.2} shadow={false} />
      <Bx p={[-0.58, 0.7, -2.16]} s={[0.38, 0.14, 0.05]} c="#ff6b5e" emissive="#ff3b30" ei={1.8} shadow={false} />
      <Bx p={[0.58, 0.7, -2.16]} s={[0.38, 0.14, 0.05]} c="#ff6b5e" emissive="#ff3b30" ei={1.8} shadow={false} />
    </group>
  )
}

function Roadside() {
  const rd = SITE.buildings.eastRoad
  const sw = SITE.buildings.sidewalkWest
  const se = SITE.buildings.sidewalkEast
  const pav = getPaverTexture()
  const len = rd.z2 - rd.z1
  const cz = (rd.z1 + rd.z2) / 2
  const cx = (rd.x1 + rd.x2) / 2
  const rw = rd.x2 - rd.x1

  const dashes = useMemo(() => {
    const arr: InstItem[] = []
    for (let z = rd.z1 + 3; z < rd.z2; z += 7) {
      if (z > 21 && z < 33) continue
      arr.push({ position: [cx, 0.035, z] })
    }
    return arr
  }, [cx, rd.z1, rd.z2])
  const zebra = useMemo(() => {
    const arr: InstItem[] = []
    for (let i = 0; i < 10; i++) arr.push({ position: [rd.x1 + 0.85 + i * 0.94, 0.036, 27.4] })
    return arr
  }, [rd.x1])

  return (
    <group>
      {/* 沥青路面 */}
      <mesh position={[cx, 0.022, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[rw, len]} />
        <meshStandardMaterial color="#1b252b" roughness={0.95} />
      </mesh>
      {/* 人行道 */}
      <Bx p={[(sw.x1 + sw.x2) / 2, 0.07, cz]} s={[sw.x2 - sw.x1, 0.14, len]} c="#79888e" rough={0.95} shadow={false} />
      <mesh position={[(sw.x1 + sw.x2) / 2, 0.145, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[sw.x2 - sw.x1, len]} />
        <meshStandardMaterial map={pav} roughness={0.95} />
      </mesh>
      <Bx p={[(se.x1 + se.x2) / 2, 0.07, cz]} s={[se.x2 - se.x1, 0.14, len]} c="#79888e" rough={0.95} shadow={false} />
      <mesh position={[(se.x1 + se.x2) / 2, 0.145, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[se.x2 - se.x1, len]} />
        <meshStandardMaterial map={pav} roughness={0.95} />
      </mesh>
      {/* 路缘石 */}
      <Bx p={[rd.x1 - 0.09, 0.09, cz]} s={[0.18, 0.2, len]} c="#8b989f" rough={0.9} shadow={false} />
      <Bx p={[rd.x2 + 0.09, 0.09, cz]} s={[0.18, 0.2, len]} c="#8b989f" rough={0.9} shadow={false} />
      {/* 车道标线 */}
      <Instanced
        items={dashes}
        geometry={<boxGeometry args={[0.14, 0.02, 2.6]} />}
        material={<meshStandardMaterial color="#d8d9cf" roughness={0.8} emissive="#d8d9cf" emissiveIntensity={0.08} />}
      />
      <Instanced
        items={zebra}
        geometry={<boxGeometry args={[0.48, 0.02, 3.4]} />}
        material={<meshStandardMaterial color="#dfe1d6" roughness={0.8} emissive="#dfe1d6" emissiveIntensity={0.08} />}
      />
      <Bx p={[rd.x1 + 2.55, 0.036, 24.9]} s={[4.6, 0.02, 0.32]} c="#d8d9cf" rough={0.85} shadow={false} />
      <Bx p={[rd.x2 - 2.55, 0.036, 33.0]} s={[4.6, 0.02, 0.32]} c="#d8d9cf" rough={0.85} shadow={false} />
      {/* 井盖 */}
      {[
        [rd.x1 + 1.3, -12],
        [rd.x2 - 1.5, 18],
        [rd.x1 + 1.2, 40],
      ].map(([mx, mz], k) => (
        <Cy key={k} p={[mx, 0.03, mz]} rt={0.42} h={0.03} c="#2e393f" rough={0.6} metal={0.5} seg={16} shadow={false} />
      ))}
      {/* 路灯 */}
      <StreetLamp x={41.72} z={-22} dir={1} />
      <StreetLamp x={41.72} z={-6} dir={1} />
      <StreetLamp x={41.72} z={9.4} dir={1} />
      <StreetLamp x={41.72} z={31} dir={1} />
      <StreetLamp x={41.72} z={44} dir={1} />
      <StreetLamp x={53.3} z={-31} dir={-1} />
      <StreetLamp x={53.3} z={-16} dir={-1} />
      <StreetLamp x={53.3} z={2} dir={-1} />
      <StreetLamp x={53.3} z={17} dir={-1} />
      <StreetLamp x={53.3} z={35} dir={-1} />
      <StreetLamp x={53.3} z={49} dir={-1} />
      {/* 行道树 */}
      {[
        [41.65, -14, 0.95],
        [41.65, 1.6, 1.05],
        [41.65, 36.6, 0.92],
        [53.25, -24, 1.0],
        [53.25, -8, 1.08],
        [53.25, 9.5, 0.96],
        [53.25, 25.5, 1.02],
        [53.25, 42, 1.0],
      ].map(([tx, tz, ts], k) => (
        <Tree key={k} x={tx} z={tz} s={ts} seed={k + 2} />
      ))}
      {/* 车辆 */}
      <Car x={44.8} z={-15} south color="#c8d1d5" />
      <Car x={50.0} z={6} south={false} color="#3d6b8c" />
      <Car x={44.9} z={39} south color="#9d5342" />
      <Car x={50.1} z={-36} south={false} color="#c9b38a" />
    </group>
  )
}

// ---------------------------------------------------------------- fence & gate

function FenceAndGate() {
  const f = SITE.fence
  const g = SITE.gateOpening
  const { panels, posts } = useMemo(() => {
    const panels: InstItem[] = []
    const posts: InstItem[] = []
    const runs: [number, number, number, number][] = [
      [f.x1, f.z1, f.x2, f.z1],
      [f.x2, f.z1, f.x2, g.z1],
      [f.x2, g.z2, f.x2, f.z2],
      [f.x2, f.z2, f.x1, f.z2],
      [f.x1, f.z2, f.x1, f.z1],
    ]
    for (const [ax, az, bx, bz] of runs) {
      const dx = bx - ax
      const dz = bz - az
      const len = Math.hypot(dx, dz)
      if (len < 0.5) continue
      const n = Math.max(1, Math.round(len / 3.1))
      const seg = len / n
      const rotY = Math.abs(dx) > Math.abs(dz) ? 0 : Math.PI / 2
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        panels.push({ position: [ax + dx * t, 1.3, az + dz * t], rotation: [0, rotY, 0], scale: [seg - 0.14, 2.55, 0.08] })
      }
      for (let i = 0; i <= n; i++) {
        const t = i / n
        posts.push({ position: [ax + dx * t, 1.4, az + dz * t], scale: [1, 1, 1] })
      }
    }
    return { panels, posts }
  }, [f, g])

  const banner1 = getSignTexture('banner1', 1024, 160, '#143544', [
    { text: '安全第一 · 预防为主 · 综合治理', size: 76, color: '#eef6f4', weight: 700 },
  ], '#3f97a8')
  const banner2 = getSignTexture('banner2', 1024, 160, '#132c3b', [
    { text: '深基坑施工区域 · 严禁违规闯入', size: 76, color: '#ffd9a8', weight: 700 },
  ], '#e6a56f')
  const banner3 = getSignTexture('banner3', 1024, 160, '#143544', [
    { text: '智慧监测 · 数字赋能 · 守护城市更新', size: 76, color: '#d9f3f5', weight: 700 },
  ], '#5cc7d4')
  const gateTex = getSignTexture('gate-header', 1024, 96, '#0f2a35', [
    { text: '深基坑施工安全监测示范区', size: 58, color: '#e9f5f4', weight: 700 },
  ], '#5cc7d4')
  const sideSign = getSignTexture('gate-side', 256, 512, '#13323f', [
    { text: '进入施工现场', size: 44, color: '#f1f6f4', dy: 8 },
    { text: '请佩戴安全帽', size: 44, color: '#ffd08a' },
  ], '#e6a56f')

  return (
    <group>
      <Instanced
        items={panels}
        castShadow
        geometry={<boxGeometry args={[1, 1, 1]} />}
        material={<meshStandardMaterial color="#4c7085" roughness={0.82} metalness={0.12} />}
      />
      <Instanced
        items={posts}
        castShadow
        geometry={<boxGeometry args={[0.15, 2.8, 0.15]} />}
        material={<meshStandardMaterial color="#97aab3" roughness={0.7} metalness={0.25} />}
      />
      {/* 压顶横杆 */}
      {[
        [(f.x1 + f.x2) / 2, 2.66, f.z1, f.x2 - f.x1, 0],
        [(f.x1 + f.x2) / 2, 2.66, f.z2, f.x2 - f.x1, 0],
        [f.x1, 2.66, (f.z1 + f.z2) / 2, f.z2 - f.z1, Math.PI / 2],
        [f.x2, 2.66, (f.z1 + g.z1) / 2, g.z1 - f.z1, Math.PI / 2],
        [f.x2, 2.66, (g.z2 + f.z2) / 2, f.z2 - g.z2, Math.PI / 2],
      ].map(([px, py, pz, len, ry], k) => (
        <Bx key={k} p={[px as number, py as number, pz as number]} s={[len as number, 0.07, 0.11]} r={[0, ry as number, 0]} c="#a7b8c0" shadow={false} />
      ))}
      {/* 东侧围挡文化墙（面向市政路） */}
      <mesh position={[f.x2 + 0.065, 1.55, -14.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[6.6, 1.02]} />
        <meshStandardMaterial map={banner1} roughness={0.8} />
      </mesh>
      <mesh position={[f.x2 + 0.065, 1.55, 0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[6.6, 1.02]} />
        <meshStandardMaterial map={banner2} roughness={0.8} />
      </mesh>
      <mesh position={[f.x2 + 0.065, 1.55, 29.6]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[6.6, 1.02]} />
        <meshStandardMaterial map={banner3} roughness={0.8} />
      </mesh>
      {/* 门楼 */}
      <Bx p={[f.x2, 2.02, g.z1 - 0.3]} s={[0.62, 4.05, 0.62]} c="#71838b" rough={0.82} />
      <Bx p={[f.x2, 2.02, g.z2 + 0.3]} s={[0.62, 4.05, 0.62]} c="#71838b" rough={0.82} />
      <Bx p={[f.x2, 0.3, g.z1 - 0.3]} s={[0.72, 0.6, 0.72]} c="#d7a13a" rough={0.7} />
      <Bx p={[f.x2, 0.3, g.z2 + 0.3]} s={[0.72, 0.6, 0.72]} c="#d7a13a" rough={0.7} />
      <Bx p={[f.x2, 3.86, (g.z1 + g.z2) / 2 + 0.0]} s={[0.56, 0.72, 7.98]} c="#14313d" rough={0.7} metal={0.2} />
      <mesh position={[f.x2 + 0.3, 3.86, (g.z1 + g.z2) / 2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[7.4, 0.56]} />
        <meshStandardMaterial map={gateTex} roughness={0.7} />
      </mesh>
      <mesh position={[f.x2 - 0.3, 3.86, (g.z1 + g.z2) / 2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[7.4, 0.56]} />
        <meshStandardMaterial map={gateTex} roughness={0.7} />
      </mesh>
      <mesh position={[f.x2 + 0.32, 1.85, g.z2 + 0.3]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.5, 1.0]} />
        <meshStandardMaterial map={sideSign} roughness={0.7} />
      </mesh>
      <mesh position={[f.x2 - 0.32, 1.85, g.z1 - 0.3]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.5, 1.0]} />
        <meshStandardMaterial map={sideSign} roughness={0.7} />
      </mesh>
    </group>
  )
}

function Guardrail() {
  const { x1, x2, z1, z2 } = PIT
  const railY = PIT.capTop
  const { posts, rails } = useMemo(() => {
    const posts: InstItem[] = []
    const rails: InstItem[] = []
    const ix1 = x1 + 0.18
    const ix2 = x2 - 0.18
    const iz1 = z1 + 0.18
    const iz2 = z2 - 0.18
    // 东侧临边在 z 5.6–12.8 留出缺口（红外对射警戒线）
    const runs: [number, number, number, number][] = [
      [ix1, iz1, ix2, iz1],
      [ix2, iz1, ix2, 5.55],
      [ix2, 12.85, ix2, iz2],
      [ix2, iz2, ix1, iz2],
      [ix1, iz2, ix1, iz1],
    ]
    for (const [ax, az, bx, bz] of runs) {
      const dx = bx - ax
      const dz = bz - az
      const len = Math.hypot(dx, dz)
      if (len < 0.3) continue
      const n = Math.max(1, Math.round(len / 2.2))
      const seg = len / n
      const rotY = Math.abs(dx) > Math.abs(dz) ? 0 : Math.PI / 2
      for (let i = 0; i <= n; i++) {
        const t = i / n
        posts.push({ position: [ax + dx * t, railY + 0.58, az + dz * t] })
      }
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        rails.push({ position: [ax + dx * t, railY + 1.1, az + dz * t], rotation: [0, rotY, 0], scale: [seg, 0.07, 0.07] })
        rails.push({ position: [ax + dx * t, railY + 0.56, az + dz * t], rotation: [0, rotY, 0], scale: [seg, 0.06, 0.06] })
      }
    }
    return { posts, rails }
  }, [x1, x2, z1, z2, railY])

  // 东侧缺口两端警示柱（BEAM-01 对射立柱基座）
  const crack = getSignTexture('crack-sign', 512, 512, '#f0bf4a', [
    { text: '临边警戒线', size: 92, color: '#1a1d1f', weight: 800 },
    { text: '禁止翻越', size: 110, color: '#b3261e', weight: 800 },
  ], '#1a1d1f')
  return (
    <group>
      <Instanced
        items={posts}
        castShadow
        geometry={<boxGeometry args={[0.075, 1.16, 0.075]} />}
        material={<meshStandardMaterial color="#e7ecec" roughness={0.6} metalness={0.2} />}
      />
      <Instanced
        items={rails}
        castShadow
        geometry={<boxGeometry args={[1, 1, 1]} />}
        material={<meshStandardMaterial color="#e26056" roughness={0.6} metalness={0.15} />}
      />
      <mesh position={[x2 + 0.2, railY + 1.35, 4.9]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.8, 0.8]} />
        <meshStandardMaterial map={crack} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------- site buildings

function PrefabOffice() {
  const o = SITE.office
  const cx = (o.x1 + o.x2) / 2
  const cz = (o.z1 + o.z2) / 2
  const w = o.x2 - o.x1
  const d = o.z2 - o.z1
  const wall = '#d8e1e5'
  const blue = '#2a6c99'
  const tN = getFacadeTexture('office-n', { cols: 8, rows: 2, wall, accent: 'rgba(0,0,0,0)', glass: '#3e6b82', frame: '#27628c', litRatio: 0.72, band: 'rgba(42,108,153,.92)', seed: 71 })
  const tS = getFacadeTexture('office-s', { cols: 8, rows: 2, wall, accent: 'rgba(0,0,0,0)', glass: '#3e6b82', frame: '#27628c', litRatio: 0.6, band: 'rgba(42,108,153,.92)', seed: 83 })
  const tW = getFacadeTexture('office-w', { cols: 4, rows: 2, wall, accent: 'rgba(0,0,0,0)', glass: '#3e6b82', frame: '#27628c', litRatio: 0.55, band: 'rgba(42,108,153,.92)', seed: 97 })
  const sign = getSignTexture('office-sign', 1024, 160, '#0f2f3e', [
    { text: '项目部 · 安全第一 质量为本', size: 78, color: '#eef6f5', weight: 700 },
  ], '#5cc7d4')
  const railPosts = useMemo<InstItem[]>(() => {
    const arr: InstItem[] = []
    for (let i = 0; i <= 14; i++) arr.push({ position: [o.x1 + 0.2 + (i * (w - 0.4)) / 14, 3.75, o.z2 + 0.75] })
    return arr
  }, [o, w])
  return (
    <group>
      <Bx p={[cx, 0.16, cz]} s={[w + 0.3, 0.32, d + 0.3]} c="#65747a" rough={0.9} />
      <Bx p={[cx, 3.1, cz]} s={[w, 5.6, d]} c={wall} rough={0.8} />
      {/* 蓝白装饰带 */}
      <Bx p={[cx, 3.16, cz]} s={[w + 0.1, 0.24, d + 0.1]} c={blue} rough={0.6} shadow={false} />
      <Bx p={[cx, 5.84, cz]} s={[w + 0.14, 0.22, d + 0.14]} c={blue} rough={0.6} shadow={false} />
      {[[o.x1, o.z1], [o.x2, o.z1], [o.x1, o.z2], [o.x2, o.z2]].map(([px, pz], k) => (
        <Bx key={k} p={[px, 3.1, pz]} s={[0.24, 5.62, 0.24]} c={blue} rough={0.6} shadow={false} />
      ))}
      {/* 立面贴图 */}
      <mesh position={[cx, 3.08, o.z1 - 0.025]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[w - 0.2, 5.3]} />
        <meshStandardMaterial map={tN} roughness={0.75} />
      </mesh>
      <mesh position={[cx, 3.08, o.z2 + 0.025]}>
        <planeGeometry args={[w - 0.2, 5.3]} />
        <meshStandardMaterial map={tS} roughness={0.75} />
      </mesh>
      <mesh position={[o.x1 - 0.025, 3.08, cz]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[d - 0.2, 5.3]} />
        <meshStandardMaterial map={tW} roughness={0.75} />
      </mesh>
      {/* 屋面 */}
      <Bx p={[cx, 6.0, cz]} s={[w + 0.7, 0.22, d + 0.7]} c="#a9b6ba" rough={0.8} />
      {/* 二层外廊与栏杆 */}
      <Bx p={[cx, 3.24, o.z2 + 0.42]} s={[w + 0.3, 0.12, 0.95]} c="#b3c0c4" rough={0.8} />
      <Bx p={[cx, 4.32, o.z2 + 0.82]} s={[w + 0.2, 0.06, 0.06]} c={blue} metal={0.3} />
      <Instanced
        items={railPosts}
        geometry={<boxGeometry args={[0.05, 1.05, 0.05]} />}
        material={<meshStandardMaterial color={blue} roughness={0.6} metalness={0.3} />}
      />
      {/* 空调外机 */}
      {[27.6, 31.2, 35.2].map((ax) => (
        <Bx key={ax} p={[ax, 4.82, o.z2 + 0.22]} s={[0.86, 0.58, 0.32]} c="#c6ced1" rough={0.7} />
      ))}
      {/* 屋顶标牌 */}
      {[28.2, 31.9, 35.6].map((px) => (
        <Bx key={px} p={[px, 6.5, 26.55]} s={[0.09, 0.75, 0.09]} c="#2b3c45" shadow={false} />
      ))}
      <Bx p={[31.9, 6.95, 26.55]} s={[7.4, 1.16, 0.16]} c="#102c3a" rough={0.7} />
      <mesh position={[31.9, 6.95, 26.46]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[7.2, 1.02]} />
        <meshStandardMaterial map={sign} roughness={0.6} emissive="#1a4a5c" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[31.9, 6.95, 26.64]}>
        <planeGeometry args={[7.2, 1.02]} />
        <meshStandardMaterial map={sign} roughness={0.6} emissive="#1a4a5c" emissiveIntensity={0.25} />
      </mesh>
    </group>
  )
}

function Warehouse() {
  const w = SITE.warehouse
  const cx = (w.x1 + w.x2) / 2
  const cz = (w.z1 + w.z2) / 2
  const bw = w.x2 - w.x1
  const bd = w.z2 - w.z1
  const sign = getSignTexture('wh-sign', 768, 128, '#16303a', [
    { text: '临时库房 · 严禁烟火', size: 74, color: '#ffd48a', weight: 700 },
  ], '#e6a56f')
  return (
    <group>
      <Bx p={[cx, 0.12, cz]} s={[bw + 0.2, 0.24, bd + 0.2]} c="#5e6b70" rough={0.9} />
      <Bx p={[cx, 1.65, cz]} s={[bw, 2.9, bd]} c="#566a73" rough={0.8} metal={0.15} />
      {/* 屋面双坡 */}
      <Bx p={[cx, 3.48, cz - bd / 4]} s={[bw + 0.5, 0.14, bd / 2 + 0.5]} r={[0.26, 0, 0]} c="#77878e" rough={0.7} metal={0.25} />
      <Bx p={[cx, 3.48, cz + bd / 4]} s={[bw + 0.5, 0.14, bd / 2 + 0.5]} r={[-0.26, 0, 0]} c="#77878e" rough={0.7} metal={0.25} />
      <Bx p={[cx, 3.92, cz]} s={[bw + 0.5, 0.1, 0.24]} c="#8d9aa0" shadow={false} />
      {/* 卷帘门（北立面，朝基坑） */}
      <Bx p={[w.x1 + 3.2, 1.35, w.z1 - 0.05]} s={[3.6, 2.5, 0.08]} c="#9aa7ac" rough={0.6} metal={0.35} />
      {[0.45, 0.9, 1.35, 1.8, 2.25].map((y) => (
        <Bx key={y} p={[w.x1 + 3.2, y, w.z1 - 0.1]} s={[3.6, 0.05, 0.03]} c="#6b787d" shadow={false} />
      ))}
      <mesh position={[w.x2 - 3.2, 2.58, w.z1 - 0.06]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[4.2, 0.7]} />
        <meshStandardMaterial map={sign} roughness={0.7} emissive="#3a2a12" emissiveIntensity={0.2} />
      </mesh>
    </group>
  )
}

function Kiosk() {
  const k = SITE.kiosk
  const { x, z, w, d, h } = k
  const glass = { c: '#a6d8e4', rough: 0.08, metal: 0.2, opacity: 0.17 }
  const frame = '#22343d'
  return (
    <group>
      <Bx p={[x, 0.15, z]} s={[w + 0.25, 0.3, d + 0.3]} c="#5d6b70" rough={0.88} />
      {/* 立柱 */}
      {[[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x - w / 2, z + d / 2], [x + w / 2, z + d / 2]].map(([px, pz], i) => (
        <Bx key={i} p={[px, 1.52, pz]} s={[0.1, 2.46, 0.1]} c={frame} rough={0.55} metal={0.45} />
      ))}
      {/* 背板与下部实体 */}
      <Bx p={[x, 1.52, z - d / 2]} s={[w, 2.46, 0.1]} c="#25373f" rough={0.8} />
      <Bx p={[x, 0.72, z + d / 2]} s={[w, 0.85, 0.08]} c="#2c404b" rough={0.75} metal={0.15} />
      <Bx p={[x - w / 2, 0.72, z]} s={[0.08, 0.85, d]} c="#2c404b" rough={0.75} metal={0.15} />
      <Bx p={[x + w / 2, 0.72, z]} s={[0.08, 0.85, d]} c="#2c404b" rough={0.75} metal={0.15} />
      {/* 玻璃窗（正面与两侧，可透视内部网关设备） */}
      <Bx p={[x, 1.62, z + d / 2]} s={[w - 0.12, 0.95, 0.04]} {...glass} />
      <Bx p={[x - w / 2, 1.62, z]} s={[0.04, 0.95, d - 0.12]} {...glass} />
      <Bx p={[x + w / 2, 1.62, z]} s={[0.04, 0.95, d - 0.12]} {...glass} />
      {/* 设备搁板 */}
      <Bx p={[x, 1.08, z + 0.12]} s={[w - 0.2, 0.05, 0.72]} c="#3c4c54" rough={0.7} metal={0.3} shadow={false} />
      {/* 正面上部面板（OLED / 红外接收头） */}
      <Bx p={[x, 2.5, z + d / 2 + 0.16]} s={[w + 0.12, 0.8, 0.13]} c="#1a2932" rough={0.6} metal={0.3} />
      <Bx p={[x, 2.12, z + d / 2 + 0.23]} s={[w + 0.1, 0.035, 0.02]} c="#5cc7d4" emissive="#5cc7d4" ei={0.9} shadow={false} />
      <Bx p={[x - w / 2, 2.5, z]} s={[0.08, 0.8, d]} c="#1a2932" rough={0.6} metal={0.3} />
      <Bx p={[x + w / 2, 2.5, z]} s={[0.08, 0.8, d]} c="#1a2932" rough={0.6} metal={0.3} />
      {/* 屋顶 */}
      <Bx p={[x, 2.93, z]} s={[w + 0.55, 0.16, d + 0.55]} c="#334a55" rough={0.7} metal={0.2} />
      <Bx p={[x, 3.03, z]} s={[w + 0.2, 0.05, d + 0.2]} c="#46606c" rough={0.7} metal={0.2} shadow={false} />
      {/* 4G 天线立杆 */}
      <Cy p={[36.1, 3.62, z - 0.3]} rt={0.024} h={1.2} c="#c9d2d5" seg={6} shadow={false} />
      {/* 配电箱 */}
      <Bx p={[38.25, 0.86, 16.25]} s={[0.62, 0.95, 0.36]} c="#7c8b8f" rough={0.7} metal={0.25} />
      <Bx p={[38.25, 1.35, 16.25]} s={[0.68, 0.05, 0.42]} c="#aab6ba" rough={0.6} shadow={false} />
    </group>
  )
}

function NoticeBoard() {
  const tex = getSignTexture('notice-board', 1024, 600, '#0f2b36', [
    { text: '深基坑施工安全风险公示牌', size: 62, color: '#8fe0ea', weight: 800 },
    { text: '工程名称：城市更新深基坑支护工程', size: 36, color: '#e2edf0', weight: 500, dy: 16 },
    { text: '监测内容：变形 / 水耦合 / 环境 / 人员闯入', size: 36, color: '#e2edf0', weight: 500 },
    { text: '预警分级：一级关注 · 二级异常 · 三级危险', size: 36, color: '#e2edf0', weight: 500 },
    { text: '控险原则：双控叠加即三级 · 人员临边立即联动', size: 36, color: '#ffd08a', weight: 600 },
    { text: '值守电话：值班室 24h 值守  ·  纬筑空间 PITGUARD', size: 34, color: '#9fd8de', weight: 500, dy: 10 },
  ], '#5cc7d4')
  return (
    <group position={[27.3, 0, 22.1]} rotation={[0, Math.PI / 4.2, 0]}>
      <Cy p={[-1.35, 1.05, 0]} rt={0.07} h={2.1} c="#8a9aa1" rough={0.6} metal={0.4} seg={8} />
      <Cy p={[1.35, 1.05, 0]} rt={0.07} h={2.1} c="#8a9aa1" rough={0.6} metal={0.4} seg={8} />
      <Bx p={[0, 1.72, -0.04]} s={[3.06, 1.86, 0.07]} c="#213842" rough={0.7} />
      <mesh position={[0, 1.72, 0.005]}>
        <planeGeometry args={[2.96, 1.76]} />
        <meshStandardMaterial map={tex} roughness={0.7} emissive="#12313c" emissiveIntensity={0.35} />
      </mesh>
      <Bx p={[0, 2.76, 0.02]} s={[3.3, 0.1, 0.28]} c="#3f5762" rough={0.7} />
    </group>
  )
}

function SmallSigns() {
  const t1 = getSignTexture('s-fall', 256, 256, '#f0bf4a', [
    { text: '当心', size: 78, color: '#17191a', weight: 800 },
    { text: '坠落', size: 78, color: '#17191a', weight: 800 },
  ], '#17191a')
  const t2 = getSignTexture('s-helmet', 256, 256, '#f0bf4a', [
    { text: '必须', size: 70, color: '#17191a', weight: 800 },
    { text: '戴安全帽', size: 58, color: '#17191a', weight: 800 },
  ], '#17191a')
  const t3 = getSignTexture('s-shock', 320, 256, '#f0bf4a', [
    { text: '当心', size: 78, color: '#17191a', weight: 800 },
    { text: '触电', size: 78, color: '#b3261e', weight: 800 },
  ], '#17191a')
  return (
    <group>
      {/* 东侧临边缺口警示牌 */}
      <mesh position={[22.65, 1.55, 5.4]} rotation={[0, 0.5, 0]}>
        <planeGeometry args={[0.72, 0.72]} />
        <meshStandardMaterial map={t1} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <Cy p={[22.65, 1.15, 5.42]} rt={0.035} h={2.3} c="#d9dfe0" seg={6} />
      {/* 门楼内侧安全帽提示（立柱牌） */}
      <mesh position={[40.6, 1.7, 25.35]} rotation={[0, -0.5, 0]}>
        <planeGeometry args={[0.78, 0.78]} />
        <meshStandardMaterial map={t2} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <Cy p={[40.6, 1.2, 25.37]} rt={0.045} h={2.4} c="#d9dfe0" seg={6} />
      {/* 配电箱警示 */}
      <mesh position={[38.25, 1.75, 16.45]}>
        <planeGeometry args={[0.55, 0.45]} />
        <meshStandardMaterial map={t3} roughness={0.7} />
      </mesh>
    </group>
  )
}

function MaterialYard() {
  const { boards, bags, rebars, pipes } = useMemo(() => {
    const boards: InstItem[] = []
    const bags: InstItem[] = []
    const rebars: InstItem[] = []
    const pipes: InstItem[] = []
    // 砖垛/砌块托盘
    for (let s = 0; s < 3; s++) {
      const bx = -28.2 + s * 2.2
      const bz = 26.4
      for (let lay = 0; lay < 4; lay++) {
        for (let k = 0; k < 2; k++) {
          boards.push({ position: [bx, 0.24 + lay * 0.34, bz + (k - 0.5) * 0.55], scale: [1.5, 0.3, 0.48], color: lay % 2 === 0 ? '#a8a093' : '#978f83' })
        }
      }
    }
    // 袋装水泥/砂浆
    for (let row = 0; row < 4; row++) {
      for (let lay = 0; lay < 3; lay++) {
        for (let k = 0; k < 3 - lay; k++) {
          bags.push({ position: [-29.2 + (k + lay * 0.5) * 0.62 + 0.3, 0.17 + row * 0.14 + lay * 0.28, 30.4 + (row % 2) * 0.42], rotation: [0, row * 0.04, Math.PI / 2], scale: [0.82, 0.42, 0.3], color: '#c9b48e' })
        }
      }
    }
    // 钢筋原材（成捆）
    for (let b = 0; b < 3; b++) {
      for (let k = 0; k < 9; k++) {
        const ang = (k / 9) * Math.PI * 2
        rebars.push({ position: [-20.4 + k * 0.075, 0.22 + b * 0.34 + Math.abs(Math.sin(ang)) * 0.16, 29.6 + (k % 3) * 0.09], rotation: [Math.PI / 2, 0, 0], scale: [0.055, 7.4, 0.055], color: '#4e5257' })
      }
    }
    // 脚手架钢管堆
    for (let lay = 0; lay < 3; lay++) {
      for (let k = 0; k < 5 - lay; k++) {
        pipes.push({ position: [-22.6 + k * 0.34 + lay * 0.17, 0.2 + lay * 0.3, 32.6], rotation: [Math.PI / 2, 0, 0], scale: [0.16, 6.2, 0.16], color: '#8d9aa1' })
      }
    }
    return { boards, bags, rebars, pipes }
  }, [])
  return (
    <group>
      <Instanced items={boards} geometry={<boxGeometry args={[1, 1, 1]} />} material={<meshStandardMaterial color="#ffffff" roughness={0.9} />} />
      <Instanced items={bags} geometry={<boxGeometry args={[1, 1, 1]} />} material={<meshStandardMaterial color="#ffffff" roughness={0.95} />} />
      <Instanced items={rebars} geometry={<boxGeometry args={[1, 1, 1]} />} material={<meshStandardMaterial color="#ffffff" roughness={0.5} metalness={0.55} />} />
      <Instanced items={pipes} geometry={<cylinderGeometry args={[1, 1, 1, 8]} />} material={<meshStandardMaterial color="#ffffff" roughness={0.45} metalness={0.6} />} />
      {/* 托盘 */}
      {[-28.2, -26.0, -23.8].map((bx) => (
        <Bx key={bx} p={[bx, 0.08, 26.4]} s={[1.7, 0.16, 1.3]} c="#5d4a35" rough={0.95} />
      ))}
      {/* 旧轮胎 / 排水沟盖板等零星 */}
      <Bx p={[-29.0, 0.03, 21.5]} s={[15, 0.06, 0.5]} c="#2a363b" shadow={false} />
    </group>
  )
}

function TowerCrane({ paused, speed }: { paused: boolean; speed: number }) {
  const cr = SITE.crane
  const { x, z } = cr
  const mastBottom = 0.8
  const mastTop = 25.2
  const H = mastTop - mastBottom
  const bays = 12
  const half = 0.8
  const yellow = '#e8b23c'

  const braces = useMemo(() => {
    const horiz: InstItem[] = []
    const diag: { a: V3; b: V3 }[] = []
    for (let i = 0; i <= bays; i++) {
      const y = mastBottom + (H * i) / bays
      horiz.push({ position: [x, y, z - half], scale: [half * 2, 0.075, 0.075] })
      horiz.push({ position: [x, y, z + half], scale: [half * 2, 0.075, 0.075] })
      horiz.push({ position: [x - half, y, z], scale: [0.075, 0.075, half * 2] })
      horiz.push({ position: [x + half, y, z], scale: [0.075, 0.075, half * 2] })
    }
    for (let i = 0; i < bays; i++) {
      const y0 = mastBottom + (H * i) / bays
      const y1 = mastBottom + (H * (i + 1)) / bays
      const flip = i % 2 === 0
      diag.push({ a: [x - half, y0, z - half], b: [x + half, y1, z - half].map((v, k) => (k === 2 ? z - half : v)) as V3 })
      diag.push({ a: [x + half, y0, z + half], b: [x - half, y1, z + half].map((v, k) => (k === 2 ? z + half : v)) as V3 })
      diag.push({ a: [x - half, y0, z + half], b: [x - half, y1, z - half].map((v, k) => (k === 0 ? x - half : v)) as V3 })
      diag.push({ a: [x + half, y0, z - half], b: [x + half, y1, z + half].map((v, k) => (k === 0 ? x + half : v)) as V3 })
      void flip
    }
    return { horiz, diag }
  }, [x, z, H])

  // 起重臂局部坐标：转台顶面 y=0，臂沿 -x，平衡臂沿 +x
  const jibLen = cr.jib // 31
  const jibStart = -0.9
  const counterLen = 9.6
  const jibLat = useMemo(() => {
    const struts: { a: V3; b: V3 }[] = []
    const n = 14
    const dx = jibLen / n
    for (let k = 0; k <= n; k++) {
      const xk = jibStart - k * dx
      struts.push({ a: [xk, 0.02, 0.55], b: [xk, 0.98, 0] })
      struts.push({ a: [xk, 0.02, -0.55], b: [xk, 0.98, 0] })
      if (k < n) {
        struts.push({ a: [xk, 0.98, 0], b: [xk - dx, 0.02, k % 2 === 0 ? 0.55 : -0.55] })
      }
    }
    return struts
  }, [jibLen])

  const apex: V3 = [0, 4.55, 0]
  const jibX0 = jibStart
  const jibX1 = jibStart - jibLen
  const TROLLEY_X = -16.5
  const HOOK_Y0 = -14.6

  const live = useRef({ paused, speed })
  live.current = { paused, speed }
  const phase = useRef(2.2)
  const slewRef = useRef<THREE.Group>(null)
  const trolleyRef = useRef<THREE.Group>(null)
  const hookRef = useRef<THREE.Group>(null)
  const ropeRefs = useRef<[THREE.Mesh | null, THREE.Mesh | null]>([null, null])
  const beaconRefs = useRef<
    [THREE.MeshStandardMaterial | null, THREE.MeshStandardMaterial | null, THREE.MeshStandardMaterial | null]
  >([null, null, null])

  useFrame((_, dt) => {
    if (!live.current.paused) phase.current += Math.min(dt, 0.12) * live.current.speed
    const t = phase.current
    // 起重臂慢速全回转；变幅小车沿臂往复；吊钩升降，钢丝绳随长度伸缩；障碍灯闪烁
    if (slewRef.current) slewRef.current.rotation.y = t * 0.17
    if (trolleyRef.current) trolleyRef.current.position.x = TROLLEY_X + Math.sin(t * 0.4) * 8.5
    const hookY = HOOK_Y0 + Math.sin(t * 0.55 + 0.7) * 3.6
    if (hookRef.current) hookRef.current.position.y = hookY
    const ropeTop = 0.25
    const ropeBottom = hookY + 0.26
    const ropeLen = Math.max(0.5, ropeTop - ropeBottom)
    const ropeMid = (ropeTop + ropeBottom) / 2
    for (const m of ropeRefs.current) {
      if (!m) continue
      m.scale.y = ropeLen
      m.position.y = ropeMid
    }
    const on = (t * 0.625) % 1 < 0.32
    for (const m of beaconRefs.current) if (m) m.emissiveIntensity = on ? 2.8 : 0.3
  })

  return (
    <group>
      {/* 基础与塔身 */}
      <Bx p={[x, 0.4, z]} s={[4.6, 0.8, 4.6]} c="#6f7c80" rough={0.9} />
      <Bx p={[x, 0.84, z]} s={[2.2, 0.12, 2.2]} c="#4a5a62" rough={0.8} metal={0.3} />
      {[[-half, -half], [half, -half], [-half, half], [half, half]].map(([dx, dz], k) => (
        <Bx key={k} p={[x + dx, mastBottom + H / 2, z + dz]} s={[0.16, H, 0.16]} c={yellow} rough={0.55} metal={0.25} />
      ))}
      <Instanced
        items={braces.horiz}
        geometry={<boxGeometry args={[1, 1, 1]} />}
        material={<meshStandardMaterial color={yellow} roughness={0.6} metalness={0.25} />}
      />
      {braces.diag.map((s, k) => (
        <Strut key={k} a={s.a} b={s.b} radius={0.045} c="#c8962d" metal={0.25} />
      ))}
      {/* 爬梯节 */}
      {Array.from({ length: 22 }, (_, i) => (
        <Bx key={i} p={[x - half - 0.1, 1.4 + i * 1.08, z + 0.22]} s={[0.05, 0.05, 0.62]} c="#b98a2a" shadow={false} />
      ))}
      {/* 回转机构（塔身顶部固定） */}
      <Cy p={[x, 25.36, z]} rt={1.08} h={0.34} c="#3b474d" rough={0.6} metal={0.45} seg={18} />
      {/* 起重臂 / 平衡臂 / 司机室：绕塔身中心回转（局部坐标：转台顶面 y=0） */}
      <group ref={slewRef} position={[x, 26.02, z]}>
        {/* 司机室 */}
        <Bx p={[0.35, -0.24, 1.25]} s={[1.45, 1.95, 1.5]} c="#e9b440" rough={0.55} metal={0.25} />
        <Bx p={[0.1, -0.07, 2.01]} s={[1.05, 0.95, 0.05]} c="#15303c" rough={0.12} metal={0.35} emissive="#2f6a80" ei={0.5} />
        <Bx p={[0.35, 0.76, 1.25]} s={[1.6, 0.09, 1.65]} c="#30393e" />
        {/* 起重臂弦杆 */}
        <Bx p={[(jibX0 + jibX1) / 2, 0.02, 0.55]} s={[jibLen, 0.13, 0.13]} c={yellow} rough={0.55} metal={0.25} shadow={false} />
        <Bx p={[(jibX0 + jibX1) / 2, 0.02, -0.55]} s={[jibLen, 0.13, 0.13]} c={yellow} rough={0.55} metal={0.25} shadow={false} />
        <Bx p={[(jibX0 + jibX1) / 2, 0.98, 0]} s={[jibLen, 0.12, 0.12]} c={yellow} rough={0.55} metal={0.25} shadow={false} />
        {jibLat.map((s, k) => (
          <Strut key={k} a={s.a} b={s.b} radius={0.042} c="#d29d2e" metal={0.25} />
        ))}
        {/* 平衡臂 */}
        <Bx p={[counterLen / 2 + 0.4, 0.02, 0.5]} s={[counterLen, 0.15, 0.15]} c={yellow} rough={0.55} metal={0.25} shadow={false} />
        <Bx p={[counterLen / 2 + 0.4, 0.02, -0.5]} s={[counterLen, 0.15, 0.15]} c={yellow} rough={0.55} metal={0.25} shadow={false} />
        <Bx p={[counterLen / 2 + 0.2, 0.1, 0]} s={[counterLen - 0.8, 0.08, 1.25]} c="#9aa5a8" rough={0.7} metal={0.3} shadow={false} />
        <Bx p={[3.0, 0.55, 0]} s={[0.32, 0.95, 1.0]} c="#4c6270" rough={0.7} metal={0.2} />
        {/* 配重块 */}
        {[6.6, 8.05, 9.3].map((px, k) => (
          <Bx key={px} p={[px, 0.92, 0]} s={[1.28, 1.56, 1.12]} c={k % 2 === 0 ? '#8a9093' : '#7f8588'} rough={0.92} />
        ))}
        {/* 塔帽 */}
        <Strut a={[0.62, 0.35, 0.62]} b={apex} radius={0.085} c={yellow} metal={0.25} />
        <Strut a={[-0.62, 0.35, 0.62]} b={apex} radius={0.085} c={yellow} metal={0.25} />
        <Strut a={[0.62, 0.35, -0.62]} b={apex} radius={0.085} c={yellow} metal={0.25} />
        <Strut a={[-0.62, 0.35, -0.62]} b={apex} radius={0.085} c={yellow} metal={0.25} />
        {/* 拉索 */}
        <Strut a={apex} b={[jibX1 + 1.2, 0.98, 0]} radius={0.032} c="#20292d" metal={0.4} />
        <Strut a={apex} b={[-12.5, 0.98, 0]} radius={0.032} c="#20292d" metal={0.4} />
        <Strut a={apex} b={[counterLen - 0.2, 0.25, 0]} radius={0.036} c="#20292d" metal={0.4} />
        {/* 变幅小车（沿起重臂往复） */}
        <group ref={trolleyRef} position={[TROLLEY_X, 0, 0]}>
          <Bx p={[0, 0.1, 0]} s={[0.95, 0.22, 1.25]} c="#31424b" rough={0.6} metal={0.4} />
          {[-0.3, 0.3].map((wx) =>
            [-0.57, 0.57].map((wz) => (
              <Cy key={`${wx}-${wz}`} p={[wx, -0.02, wz]} rt={0.1} h={0.07} r={[0, 0, Math.PI / 2]} c="#59666d" metal={0.5} seg={10} shadow={false} />
            )),
          )}
          {/* 起升钢丝绳：单位高圆柱按吊钩高度缩放 */}
          <mesh ref={(el) => { ropeRefs.current[0] = el }} position={[0, -5.35, 0.09]} scale={[1, 11.2, 1]} castShadow={false}>
            <cylinderGeometry args={[0.024, 0.024, 1, 5]} />
            <meshStandardMaterial color="#2b3337" roughness={0.7} metalness={0.3} />
          </mesh>
          <mesh ref={(el) => { ropeRefs.current[1] = el }} position={[0, -5.35, -0.09]} scale={[1, 11.2, 1]} castShadow={false}>
            <cylinderGeometry args={[0.024, 0.024, 1, 5]} />
            <meshStandardMaterial color="#2b3337" roughness={0.7} metalness={0.3} />
          </mesh>
          {/* 吊钩滑轮组 + 吊物（成捆钢筋），随起升上下 */}
          <group ref={hookRef} position={[0, -11.2, 0]}>
            <Bx p={[0, 0, 0]} s={[0.46, 0.52, 0.34]} c="#e2aa36" rough={0.55} metal={0.25} />
            <Cy p={[0, -0.5, 0]} rt={0.13} h={0.16} r={[0, 0, Math.PI / 2]} c="#59666d" metal={0.5} seg={10} />
            <Cy p={[0, -0.84, 0]} rt={0.05} h={0.36} c="#4a555b" metal={0.5} seg={8} shadow={false} />
            {/* 吊物：成捆钢筋 */}
            <Strut a={[-0.12, -0.2, 0]} b={[-0.25, -1.4, 0.55]} radius={0.016} c="#3a444a" />
            <Strut a={[0.12, -0.2, 0]} b={[0.25, -1.4, -0.55]} radius={0.016} c="#3a444a" />
            {[-0.22, 0, 0.22].map((oz) => (
              <Cy key={oz} p={[0, -1.5 + Math.abs(oz) * 0.12, oz]} rt={0.07} h={2.9} r={[Math.PI / 2, 0, 0.06]} c="#5b6469" rough={0.5} metal={0.5} seg={8} />
            ))}
          </group>
        </group>
        {/* 航空障碍灯（闪烁） */}
        <mesh position={[apex[0], apex[1] + 0.16, apex[2]]}>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial ref={(el) => { beaconRefs.current[0] = el }} color="#ff5d4f" emissive="#ff3b2e" emissiveIntensity={2.4} />
        </mesh>
        <mesh position={[jibX1 + 0.15, 1.12, 0]}>
          <sphereGeometry args={[0.13, 12, 10]} />
          <meshStandardMaterial ref={(el) => { beaconRefs.current[1] = el }} color="#ff5d4f" emissive="#ff3b2e" emissiveIntensity={2.2} />
        </mesh>
        <mesh position={[counterLen - 0.1, 0.55, 0]}>
          <sphereGeometry args={[0.12, 12, 10]} />
          <meshStandardMaterial ref={(el) => { beaconRefs.current[2] = el }} color="#ff5d4f" emissive="#ff3b2e" emissiveIntensity={2.0} />
        </mesh>
      </group>
    </group>
  )
}

function RoadsAndGrounds() {
  const f = SITE.fence
  const p = SITE.pit
  const ground = getGroundTexture()
  const cx = (p.x1 + p.x2) / 2
  const cz = (p.z1 + p.z2) / 2
  const gw = f.x2 - f.x1
  const gd = f.z2 - f.z1
  const gx = (f.x1 + f.x2) / 2
  const gz = (f.z1 + f.z2) / 2
  const wallT = 0.38
  return (
    <group>
      {/* 周边城市地面（大范围）：以基坑投影为洞口拆分四块，避免平面遮挡坑内支护结构 */}
      {(
        [
          [8, (-146 + p.z1) / 2, 300, p.z1 + 146],
          [8, (p.z2 + 154) / 2, 300, 154 - p.z2],
          [(-142 + p.x1) / 2, cz, p.x1 + 142, p.z2 - p.z1],
          [(p.x2 + 158) / 2, cz, 158 - p.x2, p.z2 - p.z1],
        ] as [number, number, number, number][]
      ).map(([px, pz, sw, sd], k) => (
        <mesh key={k} position={[px, -0.14, pz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[sw, sd]} />
          <meshStandardMaterial color="#101c1f" roughness={1} />
        </mesh>
      ))}
      {/* 场内地面：基坑四周四块，留出真实基坑洞口 */}
      {/* 北块 */}
      <Bx p={[gx, -wallT / 2, (f.z1 + p.z1) / 2]} s={[gw, wallT, p.z1 - f.z1]} c="#2b3735" rough={1} receive shadow={false} />
      <mesh position={[gx, 0.002, (f.z1 + p.z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[gw, p.z1 - f.z1]} />
        <meshStandardMaterial map={ground} roughness={1} />
      </mesh>
      {/* 南块 */}
      <Bx p={[gx, -wallT / 2, (p.z2 + f.z2) / 2]} s={[gw, wallT, f.z2 - p.z2]} c="#2b3735" rough={1} receive shadow={false} />
      <mesh position={[gx, 0.002, (p.z2 + f.z2) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[gw, f.z2 - p.z2]} />
        <meshStandardMaterial map={ground} roughness={1} />
      </mesh>
      {/* 西块 */}
      <Bx p={[(f.x1 + p.x1) / 2, -wallT / 2, cz]} s={[p.x1 - f.x1, wallT, p.z2 - p.z1]} c="#2b3735" rough={1} receive shadow={false} />
      <mesh position={[(f.x1 + p.x1) / 2, 0.002, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[p.x1 - f.x1, p.z2 - p.z1]} />
        <meshStandardMaterial map={ground} roughness={1} />
      </mesh>
      {/* 东块 */}
      <Bx p={[(p.x2 + f.x2) / 2, -wallT / 2, cz]} s={[f.x2 - p.x2, wallT, p.z2 - p.z1]} c="#2b3735" rough={1} receive shadow={false} />
      <mesh position={[(p.x2 + f.x2) / 2, 0.002, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[f.x2 - p.x2, p.z2 - p.z1]} />
        <meshStandardMaterial map={ground} roughness={1} />
      </mesh>
      {/* 基坑周边混凝土硬化环形场地 */}
      {[
        [cx, p.z1 - 1.45, p.x2 - p.x1 + 6.4, 2.7],
        [cx, p.z2 + 1.45, p.x2 - p.x1 + 6.4, 2.7],
        [p.x1 - 1.4, cz, 2.5, p.z2 - p.z1],
        [p.x2 + 1.4, cz, 2.5, p.z2 - p.z1],
      ].map(([px, pz, sw, sd], k) => (
        <Bx key={k} p={[px, 0.012, pz]} s={[sw, 0.03, sd]} c="#3b494d" rough={0.92} shadow={false} />
      ))}
      {/* 东侧施工便道（大门 → 场内） */}
      <Bx p={[33.3, 0.018, 20.7]} s={[18.0, 0.035, 7.0]} c="#232e34" rough={0.94} shadow={false} />
      <mesh position={[33.3, 0.04, 20.7]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[17.4, 0.16]} />
        <meshStandardMaterial color="#c9c26a" roughness={0.85} />
      </mesh>
      {/* 场内排水沟（南侧与西侧） */}
      <Bx p={[-2.0, 0.015, 34.3]} s={[31, 0.05, 0.42]} c="#1a2428" rough={0.9} shadow={false} />
      <Bx p={[34.6, 0.016, 25.6]} s={[0.42, 0.05, 15.4]} c="#1a2428" rough={0.9} shadow={false} />
    </group>
  )
}

function ContextBuildings() {
  const b = SITE.buildings
  return (
    <group>
      <OldBuilding id="n1" b={b.n1} wall="#8a8780" accent="#6e6b64" rows={7} seed={101} litRatio={0.42} roofTint="#565b5c" />
      <OldBuilding id="n2" b={b.n2} wall="#8f8c84" accent="#7a7770" rows={6} seed={211} litRatio={0.38} roofTint="#5b6061" />
      <OldBuilding id="w1" b={b.w1} wall="#7f7d78" accent="#66645f" rows={5} seed={331} litRatio={0.36} roofTint="#525758" />
      <OldBuilding id="w2" b={b.w2} wall="#8b8880" accent="#73706a" rows={4} seed={443} litRatio={0.4} roofTint="#5a5f60" />
      <OldBuilding id="south" b={b.south} wall="#85827b" accent="#6c6a64" rows={4} seed={557} litRatio={0.38} roofTint="#565b5c" />
      {/* 远端城市界面（背景体量） */}
      <OldBuilding id="e1" b={{ x1: 58, x2: 74, z1: -40, z2: -22, h: 24 }} wall="#74797b" accent="#5c6163" rows={8} seed={661} litRatio={0.34} balcony={false} roofTint="#474c4e" />
      <OldBuilding id="e2" b={{ x1: 59, x2: 72, z1: 40, z2: 55, h: 16.5 }} wall="#7b7f80" accent="#626668" rows={5} seed={773} litRatio={0.32} balcony={false} roofTint="#4d5254" />
      <OldBuilding id="n3" b={{ x1: 36, x2: 56, z1: -62, z2: -48, h: 28 }} wall="#6f787c" accent="#596266" rows={9} seed={887} litRatio={0.36} balcony={false} roofTint="#454c4f" />
    </group>
  )
}

// ---------------------------------------------------------------- export

export const Site = memo(function Site({ paused = false, speed = 1 }: { paused?: boolean; speed?: number }) {
  return (
    <group>
      <RoadsAndGrounds />
      <PitShell />
      <Excavator paused={paused} speed={speed} />
      <Guardrail />
      <FenceAndGate />
      <Kiosk />
      <PrefabOffice />
      <Warehouse />
      <NoticeBoard />
      <SmallSigns />
      <MaterialYard />
      <TowerCrane paused={paused} speed={speed} />
      <Roadside />
      <ContextBuildings />
    </group>
  )
})
