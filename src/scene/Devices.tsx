import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { DEVICES, DEVICE_MAP, DOMAIN_META, EXTENSION_META } from '../config'
import type { DeviceDef, Snapshot, Vec3, ZigbeeNode } from '../simulation/types'
import { Bx, Cy, Strut } from './Site'

type SelectFn = (id: string) => void

interface NodeProps {
  def: DeviceDef
  snap: Snapshot
  selected: boolean
  onSelect: SelectFn
}

// --------------------------------------------------------------- shared bits

const M = {
  metal: '#9aa7ad',
  pole: '#83919a',
  dark: '#27343c',
  deep: '#161f25',
  box: '#d3dbde',
  white: '#e9eeee',
  yellow: '#e0a43a',
  red: '#ee7169',
  board: '#23604f',
}

const PIN_Y: Record<string, number> = {
  'NODE-A': 0.85,
  'NODE-B': 0.9,
  'NODE-C': 0.85,
  'RDR-01': 0.48,
  'RDR-02': 0.55,
  'IMU-01': 0.38,
  'IMU-02': 0.38,
  'IMU-03': 0.38,
  'GYRO-01': 0.38,
  'RG-01': 0.6,
  'DHT-01': 0.38,
  'PCF-01': 0.42,
  'SM-01': 0.5,
  'SM-02': 0.5,
  'SM-03': 0.5,
  'AQ-01': 0.4,
  'SN-01': 0.55,
  'SN-02': 0.55,
  'SMK-01': 0.38,
  'SMK-ENV': 0.55,
  'PIR-01': 0.42,
  'PIR-02': 0.42,
  'BEAM-01': 0.5,
  'GATEWAY-01': 0.78,
  'EC600M-01': 0.7,
  'OLED-01': 0.45,
  'LED-01': 0.5,
  'BUZZER-01': 0.5,
  'IRRX-01': 0.45,
  'RELAY-01': 0.62,
  'STEP-01': 0.72,
  'PUMP-01': 0.75,
  'CAM-01': 0.52,
  'CAM-02': 0.52,
  'CAM-03': 0.52,
  'CAM-04': 0.52,
  'CAM-05': 0.52,
  'CAM-06': 0.52,
  'CAM-07': 0.52,
  'EXT-TH': 0.45,
  'EXT-LDR': 0.45,
  'EXT-VIB': 0.45,
  'EXT-IR': 0.52,
}

const HIT: Record<string, { c: Vec3; r: number }> = {
  'NODE-A': { c: [0, 0.45, 0], r: 0.3 },
  'RDR-01': { c: [0.1, -0.02, 0.28], r: 0.28 },
  'NODE-B': { c: [0, 0.5, 0], r: 0.3 },
  'RG-01': { c: [0, 0.1, 0], r: 0.3 },
  'PCF-01': { c: [0.2, 0, 0.02], r: 0.26 },
  'NODE-C': { c: [0, 0.5, 0], r: 0.3 },
  'SMK-ENV': { c: [0.14, -0.04, 0.24], r: 0.26 },
  'AQ-01': { c: [0.16, 0.02, 0.1], r: 0.28 },
  'GATEWAY-01': { c: [0.04, -0.08, 0.06], r: 0.24 },
  'EC600M-01': { c: [0, -0.08, 0.08], r: 0.24 },
  'RELAY-01': { c: [0, -0.16, 0.06], r: 0.22 },
  'OLED-01': { c: [0, 0.02, 0.06], r: 0.24 },
  'IRRX-01': { c: [0, 0.02, 0.08], r: 0.24 },
  'LED-01': { c: [0, 0.06, 0], r: 0.3 },
  'BUZZER-01': { c: [0, 0.06, 0], r: 0.28 },
  'EXT-LDR': { c: [0, 0.02, 0.06], r: 0.22 },
  'EXT-VIB': { c: [0.04, 0, 0], r: 0.24 },
  'STEP-01': { c: [0, 0.12, 0.02], r: 0.36 },
  'PUMP-01': { c: [0, -0.05, 0], r: 0.55 },
  'CAM-01': { c: [0, 0.02, 0.12], r: 0.34 },
  'CAM-02': { c: [0, 0.02, 0.12], r: 0.36 },
  'CAM-03': { c: [0, 0.02, 0.12], r: 0.38 },
  'CAM-04': { c: [0, 0.02, 0.12], r: 0.36 },
  'CAM-05': { c: [0, 0.02, 0.12], r: 0.36 },
  'CAM-06': { c: [0, 0.02, 0.12], r: 0.38 },
  'CAM-07': { c: [0, 0.02, 0.12], r: 0.36 },
}

function SelectionHalo({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const s = 1 + Math.sin(clock.elapsedTime * 3.2) * 0.14
    m.scale.setScalar(s)
    m.rotation.z = clock.elapsedTime * 0.8
  })
  return (
    <group>
      <mesh ref={ref} position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.022, 8, 44]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.95} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.7, 16, 12]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.2} toneMapped={false} />
      </mesh>
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 6.4, 8, 1, true]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  )
}

// ------------------------------------------------------------------- models

function NodeModel({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  const key = def.id.slice(-1) as ZigbeeNode
  const st = snap.network.nodes[key]
  const y = def.position[1]
  const top = key === 'B' ? 3.62 : key === 'A' ? 1.3 : 1.42
  const accent = DOMAIN_META.network.color
  return (
    <group>
      <Cy p={[0, -y / 2 + 0.1, 0]} rt={0.048} h={y + 0.2} c={M.pole} rough={0.5} metal={0.5} seg={8} />
      <Bx p={[0, 0.05, 0.17]} s={[0.32, 0.42, 0.2]} c={M.box} rough={0.55} metal={0.15} />
      <Bx p={[0.274, 0.05, 0.17]} s={[0.012, 0.3, 0.1]} c={accent} rough={0.5} shadow={false} />
      <Bx p={[0.274, 0.16, 0.17]} s={[0.012, 0.03, 0.14]} c={M.yellow} rough={0.5} shadow={false} />
      {/* 胶棒天线 */}
      <Cy p={[0.09, 0.36, 0.17]} rt={0.018} h={0.3} c="#30393f" seg={6} shadow={false} />
      <Cy p={[0.09, 0.55, 0.17]} rt={0.028} rb={0.02} h={0.12} c="#3d474d" seg={6} shadow={false} />
      {/* 状态灯 */}
      <mesh position={[-0.09, 0.2, 0.275]}>
        <sphereGeometry args={[0.022, 8, 8]} />
        <meshStandardMaterial color={st.online ? '#8ed3a3' : '#ee7169'} emissive={st.online ? '#5fe08a' : '#ff4b3f'} emissiveIntensity={2.2} />
      </mesh>
      {/* 顶部延伸：节点 B 搭雨量/温湿度横臂 */}
      {key === 'B' && (
        <>
          <Cy p={[0, 1.6, 0]} rt={0.04} h={3.2} c={M.pole} rough={0.5} metal={0.5} seg={8} shadow={false} />
          <Bx p={[0, 1.63, 0.04]} s={[0.3, 0.04, 0.2]} c="#5c6b72" shadow={false} />
          <Bx p={[0, 3.44, -0.02]} s={[0.42, 0.05, 0.42]} c="#5c6b72" shadow={false} />
        </>
      )}
      {key !== 'B' && <Cy p={[0, top - 0.1, 0]} rt={0.024} h={0.6} c="#3d474d" seg={6} shadow={false} />}
    </group>
  )
}

function RadarModel({ def }: { def: DeviceDef }) {
  const target = def.target ?? [0, def.position[1], def.position[2] - 5]
  const quat = useMemo(() => {
    const d = new THREE.Vector3(...target).sub(new THREE.Vector3(...def.position)).normalize()
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d)
  }, [target, def.position])
  const y = def.position[1]
  const ownPole = def.id === 'RDR-02'
  const accent = DOMAIN_META.deform.color
  return (
    <group>
      {ownPole && <Cy p={[0, -y / 2 + 0.05, 0]} rt={0.04} h={y + 0.1} c={M.pole} rough={0.5} metal={0.5} seg={8} />}
      {ownPole && <Cy p={[0, 0.03, 0]} rt={0.07} h={0.06} c="#4a5a62" seg={10} shadow={false} />}
      <group quaternion={quat}>
        <mesh position={[0, 0, 0.09]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.115, 0.13, 0.26, 18]} />
          <meshStandardMaterial color={M.box} roughness={0.45} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0, 0.225]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.098, 0.098, 0.02, 18]} />
          <meshStandardMaterial color="#14232b" roughness={0.2} metalness={0.4} emissive="#e6a56f" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.1, 0.012, 8, 22]} />
          <meshStandardMaterial color={M.yellow} roughness={0.5} />
        </mesh>
        <Bx p={[0, -0.05, 0]} s={[0.16, 0.05, 0.1]} c={accent} rough={0.5} metal={0.2} shadow={false} />
      </group>
      <Bx p={[0, -0.14, 0]} s={[0.05, 0.12, 0.05]} c="#4a5a62" shadow={false} />
    </group>
  )
}

function ImuModel({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  const wall = def.id === 'IMU-02'
  const tick = snap.tickCount
  const vibr =
    def.id === 'IMU-02'
      ? snap.telemetry.tiltBuilding
      : def.id === 'IMU-01'
        ? snap.telemetry.tilt
        : def.id === 'IMU-03'
          ? snap.telemetry.tilt * 0.95
          : snap.telemetry.tiltGyro
  const accent = DOMAIN_META.deform.color
  return (
    <group>
      {wall ? (
        <Bx p={[0, 0, -0.09]} s={[0.34, 0.26, 0.03]} c="#5d6b72" rough={0.7} shadow={false} />
      ) : (
        <Bx p={[0, -0.15, 0.02]} s={[0.3, 0.05, 0.26]} c="#5d6b72" rough={0.7} shadow={false} />
      )}
      <Bx p={[0, 0, 0.02]} s={[0.24, 0.18, 0.15]} c={M.dark} rough={0.5} metal={0.3} r={[wall ? 0 : Math.abs(vibr) * 0.06, 0, Math.abs(vibr) * 0.04]} />
      <Bx p={[0, 0.06, 0.097]} s={[0.18, 0.03, 0.012]} c={accent} rough={0.4} shadow={false} />
      <mesh position={[0.08, -0.03, 0.098]}>
        <sphereGeometry args={[0.015, 8, 8]} />
        <meshStandardMaterial color="#8ed3a3" emissive="#5fe08a" emissiveIntensity={1.6 + (tick % 2) * 0.6} />
      </mesh>
    </group>
  )
}

function RainModel({ snap }: { snap: Snapshot }) {
  void snap
  return (
    <group>
      <Cy p={[0, 0.0, 0]} rt={0.13} h={0.14} c={M.white} rough={0.55} metal={0.15} seg={16} />
      <Cy p={[0, 0.14, 0]} rt={0.21} rb={0.13} h={0.17} c="#cfd8da" rough={0.5} metal={0.2} seg={16} open />
      <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.125, 16]} />
        <meshStandardMaterial color="#0f1a1f" roughness={0.6} metalness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <Cy p={[0, -0.12, 0]} rt={0.03} h={0.14} c={M.pole} seg={8} shadow={false} />
    </group>
  )
}

function DhtModel() {
  return (
    <group>
      {[-0.09, -0.03, 0.03, 0.09].map((dy) => (
        <Cy key={dy} p={[0, dy, 0]} rt={0.105} h={0.028} c={M.white} rough={0.6} seg={14} shadow={false} />
      ))}
      <Cy p={[0, 0.135, 0]} rt={0.07} h={0.04} c="#cfd8da" rough={0.6} seg={12} shadow={false} />
      <Bx p={[0.16, 0, 0]} s={[0.14, 0.05, 0.05]} c="#5c6b72" shadow={false} />
    </group>
  )
}

function PcfModel() {
  return (
    <group>
      <Cy p={[0, -0.08, 0]} rt={0.19} h={0.035} c="#51626b" rough={0.7} metal={0.3} seg={14} shadow={false} />
      <Bx p={[0.22, 0, 0.02]} s={[0.27, 0.07, 0.18]} c={M.board} rough={0.55} metal={0.15} />
      {[-0.06, 0, 0.06].map((dx) => (
        <Bx key={dx} p={[0.22 + dx, 0.06, -0.03]} s={[0.04, 0.045, 0.04]} c="#2f6fb5" rough={0.5} shadow={false} />
      ))}
      <Bx p={[0.22, 0.045, 0.06]} s={[0.16, 0.025, 0.025]} c="#1a2226" shadow={false} />
      <Bx p={[0.07, 0.045, 0.02]} s={[0.08, 0.02, 0.03]} c="#d8b04a" shadow={false} />
    </group>
  )
}

function SoilProbeModel({ shallow }: { shallow: boolean }) {
  const y = 0.34
  return (
    <group>
      <Cy p={[0, -y + 0.05, 0]} rt={0.028} rb={0.006} h={y + 0.1} c="#b7c1c4" rough={0.35} metal={0.7} seg={8} />
      <Cy p={[0, -0.05, 0]} rt={0.045} h={0.12} c="#3c474d" seg={8} shadow={false} />
      <Bx p={[0, 0.06, 0]} s={[0.16, 0.09, 0.24]} c={shallow ? '#e0a43a' : '#c9902f'} rough={0.55} metal={0.15} />
      <Bx p={[0, 0.108, 0]} s={[0.1, 0.012, 0.16]} c="#2a3338" shadow={false} />
      <mesh position={[0.055, 0.06, 0.125]}>
        <sphereGeometry args={[0.013, 6, 6]} />
        <meshStandardMaterial color="#8ed3a3" emissive="#5fe08a" emissiveIntensity={1.8} />
      </mesh>
    </group>
  )
}

function AqModel() {
  return (
    <group position={[0.16, 0, 0.1]}>
      <Bx p={[-0.16, -0.02, -0.1]} s={[0.14, 0.04, 0.06]} c="#5c6b72" shadow={false} />
      <Cy p={[0, 0, 0]} rt={0.1} h={0.18} c="#33434b" rough={0.5} metal={0.3} seg={14} />
      {[-0.05, 0, 0.05].map((dy) => (
        <Cy key={dy} p={[0, dy, 0]} rt={0.108} h={0.018} c="#18252c" seg={14} shadow={false} />
      ))}
      <Cy p={[0, 0.1, 0]} rt={0.06} h={0.02} c={DOMAIN_META.env.color} rough={0.4} shadow={false} />
    </group>
  )
}

function NoiseModel({ snap, y = 3.22, value }: { snap: Snapshot; y?: number; value?: number }) {
  const noise = value ?? snap.telemetry.noise
  const hot = noise > snap.thresholds.noise
  return (
    <group>
      <Cy p={[0, -y / 2 + 0.06, 0]} rt={0.046} rb={0.06} h={y + 0.12} c={M.pole} rough={0.5} metal={0.5} seg={8} />
      <Cy p={[0, -y + 0.06, 0]} rt={0.14} h={0.12} c="#59676e" seg={10} />
      <Bx p={[0, -0.06, 0.02]} s={[0.16, 0.16, 0.16]} c={M.box} rough={0.5} metal={0.15} />
      <mesh position={[0, 0.14, 0]}>
        <sphereGeometry args={[0.095, 14, 12]} />
        <meshStandardMaterial color="#5d6b72" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <sphereGeometry args={[0.108, 14, 12]} />
        <meshStandardMaterial color="#aab7bc" roughness={0.9} transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh position={[0.07, 0.0, 0.105]}>
        <sphereGeometry args={[0.016, 8, 8]} />
        <meshStandardMaterial color={hot ? '#ee7169' : '#8ed3a3'} emissive={hot ? '#ff4b3f' : '#5fe08a'} emissiveIntensity={2} />
      </mesh>
    </group>
  )
}

function SmokeModel({ snap }: { snap: Snapshot }) {
  const hot = snap.telemetry.smoke > snap.thresholds.smoke
  return (
    <group>
      <mesh position={[0, 0, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.06, 16]} />
        <meshStandardMaterial color={M.white} roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.11, 0.14, 0.07, 16]} />
        <meshStandardMaterial color="#d2dadd" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.075, 0.012, 6, 18]} />
        <meshStandardMaterial color="#8f9aa0" roughness={0.6} />
      </mesh>
      <mesh position={[0.075, -0.05, 0.06]}>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshStandardMaterial color={hot ? '#ee7169' : '#ff8a5c'} emissive={hot ? '#ff3b2e' : '#ff7a45'} emissiveIntensity={hot ? 2.6 : 0.9} />
      </mesh>
    </group>
  )
}

function PirModel({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  const triggered = def.id === 'PIR-01' ? snap.telemetry.pir1 : snap.telemetry.pir2
  const y = def.position[1]
  const pole = def.id === 'PIR-02'
  return (
    <group>
      {pole && <Cy p={[0, -y / 2 + 0.05, 0]} rt={0.045} h={y + 0.1} c={M.pole} rough={0.5} metal={0.5} seg={8} />}
      {pole && (
        <Bx p={[0.18, 1.15, 0.1]} s={[0.12, 0.5, 0.05]} c="#3c4b52" r={[0, -0.5, 0]} rough={0.7} shadow={false} />
      )}
      <Cy p={[0, -0.13, 0]} rt={0.085} h={0.07} c={M.white} rough={0.55} seg={14} />
      <mesh position={[0, 0.03, 0]} scale={[1, 1.05, 1]}>
        <sphereGeometry args={[0.095, 16, 12]} />
        <meshStandardMaterial color="#f0f3f2" roughness={0.4} transparent opacity={0.92} />
      </mesh>
      {[0.05, 0.1, 0.15].map((py, i) => (
        <mesh key={py} position={[0, py, 0]} rotation={[0, 0, (i - 1) * 0.5]}>
          <torusGeometry args={[0.094, 0.007, 6, 16]} />
          <meshStandardMaterial color="#c3ccce" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.13, 0]}>
        <sphereGeometry args={[0.014, 8, 8]} />
        <meshStandardMaterial color={triggered ? '#ff6a5e' : '#8ed3a3'} emissive={triggered ? '#ff3b2e' : '#5fe08a'} emissiveIntensity={triggered ? 2.8 : 1.2} />
      </mesh>
    </group>
  )
}

function BeamModel({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  const ends = def.ends ?? [[23.2, 1.15, 6], [23.2, 1.15, 12.4]]
  const half = Math.abs(ends[1][2] - ends[0][2]) / 2
  const y = def.position[1]
  const blocked = snap.telemetry.beamBlocked
  const col = blocked ? '#ff4b3f' : '#ff8a7a'
  return (
    <group>
      {[-half, half].map((dz) => (
        <group key={dz} position={[0, 0, dz]}>
          <Bx p={[0, -y / 2, 0]} s={[0.17, 0.07, 0.17]} c="#4a5a62" rough={0.8} />
          <Cy p={[0, -y / 2 + 0.03, 0]} rt={0.036} h={y + 0.05} c={M.pole} rough={0.5} metal={0.5} seg={8} />
          <Bx p={[0, 0.01, 0]} s={[0.15, 0.2, 0.15]} c={M.dark} rough={0.5} metal={0.25} />
          <mesh position={[0, 0.01, dz > 0 ? -0.082 : 0.082]}>
            <circleGeometry args={[0.045, 12]} />
            <meshStandardMaterial color="#2a0f0f" emissive={col} emissiveIntensity={blocked ? 2.6 : 1.1} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {/* 主通道红外光束 */}
      <mesh position={[0, 0.01, 0]}>
        <boxGeometry args={[0.02, 0.02, half * 2]} />
        <meshBasicMaterial color={col} toneMapped={false} transparent opacity={blocked ? 0.95 : 0.42} />
      </mesh>
      {blocked && (
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.07, 0.07, half * 2]} />
          <meshBasicMaterial color="#ff4b3f" toneMapped={false} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

function GatewayModel({ snap }: { snap: Snapshot }) {
  const online = Object.values(snap.network.nodes).filter((n) => n.online).length
  return (
    <group>
      <Bx p={[0.05, -0.165, 0.06]} s={[0.4, 0.03, 0.27]} c={M.board} rough={0.55} metal={0.15} />
      <Bx p={[0.03, -0.125, 0.04]} s={[0.17, 0.04, 0.13]} c="#2f5f9e" rough={0.5} />
      <Bx p={[0.03, -0.1, 0.04]} s={[0.12, 0.02, 0.09]} c="#c4cbce" rough={0.35} metal={0.6} />
      <Bx p={[0.17, -0.13, 0.1]} s={[0.05, 0.035, 0.05]} c="#d7b04d" shadow={false} />
      {/* 双天线 */}
      <Cy p={[-0.08, 0.1, -0.02]} rt={0.012} h={0.58} c="#e6b23c" seg={6} shadow={false} />
      <Cy p={[0.14, 0.1, -0.02]} rt={0.012} h={0.58} c="#e6b23c" seg={6} shadow={false} />
      <Bx p={[0.03, -0.14, -0.02]} s={[0.2, 0.03, 0.03]} c="#1a2328" shadow={false} />
      {[-0.06, 0.04, 0.14].map((dx, i) => (
        <mesh key={dx} position={[dx, -0.09, 0.16]}>
          <sphereGeometry args={[0.018, 8, 8]} />
          <meshStandardMaterial
            color={i < online ? '#8ed3a3' : '#33424a'}
            emissive={i < online ? '#5fe08a' : '#000000'}
            emissiveIntensity={i < online ? 2.2 : 0}
          />
        </mesh>
      ))}
    </group>
  )
}

function Ec600Model({ snap }: { snap: Snapshot }) {
  const on = snap.network.fourGOnline && snap.network.mqttOnline
  return (
    <group>
      <Bx p={[0, -0.165, 0.08]} s={[0.32, 0.03, 0.22]} c="#16303e" rough={0.55} metal={0.15} />
      <Bx p={[0, -0.125, 0.07]} s={[0.2, 0.045, 0.15]} c="#c2cbcf" rough={0.35} metal={0.55} />
      <Bx p={[-0.11, -0.12, 0.13]} s={[0.06, 0.03, 0.05]} c="#d7b04d" shadow={false} />
      <mesh position={[0.1, -0.092, 0.13]}>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshStandardMaterial color={on ? '#5cc7d4' : '#ee7169'} emissive={on ? '#4ad4e6' : '#ff3b2e'} emissiveIntensity={2.6} />
      </mesh>
      <mesh position={[0.03, -0.092, 0.02]}>
        <sphereGeometry args={[0.014, 8, 8]} />
        <meshStandardMaterial color={on ? '#8ed3a3' : '#2c3a42'} emissive={on ? '#5fe08a' : '#000000'} emissiveIntensity={2.0} />
      </mesh>
    </group>
  )
}

function OledModel({ snap }: { snap: Snapshot }) {
  const [l1, l2] = snap.actuators.oled
  const armed = snap.actuators.armed
  const level = snap.actuators.lightLevel
  const { canvas, tex } = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 180
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return { canvas: c, tex: t }
  }, [])
  useEffect(() => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#03101a'
    ctx.fillRect(0, 0, 320, 180)
    ctx.strokeStyle = 'rgba(92,199,212,.35)'
    ctx.lineWidth = 3
    ctx.strokeRect(5, 5, 310, 170)
    ctx.fillStyle = armed ? (level >= 2 ? '#ff8a7c' : '#f0c56c') : '#6d8a92'
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText(armed ? (level >= 2 ? '● 报警布防' : '● 已布防') : '○ 已撤防', 18, 34)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#6ea6b0'
    ctx.font = '20px "Microsoft YaHei", sans-serif'
    ctx.fillText(level === 3 ? 'L3' : level === 2 ? 'L2' : level === 1 ? 'L1' : 'L0', 300, 34)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#8fe7f1'
    ctx.font = 'bold 40px "Microsoft YaHei", sans-serif'
    ctx.fillText(l1.slice(0, 9), 18, 92)
    ctx.fillStyle = '#ffd08a'
    ctx.font = 'bold 32px "Microsoft YaHei", sans-serif'
    ctx.fillText(l2.slice(0, 12), 18, 144)
    // 扫描线
    ctx.fillStyle = 'rgba(0,0,0,.16)'
    for (let y = 0; y < 180; y += 4) ctx.fillRect(0, y, 320, 1)
    tex.needsUpdate = true
  }, [canvas, tex, l1, l2, armed, level])
  return (
    <group>
      {/* 玻璃罩与边框 */}
      <Bx p={[0, 0, -0.01]} s={[0.44, 0.3, 0.07]} c="#0e1a21" rough={0.5} metal={0.35} />
      <Bx p={[0, 0, -0.005]} s={[0.38, 0.24, 0.08]} c="#0a1a24" rough={0.2} metal={0.4} />
      <mesh position={[0, 0, 0.038]}>
        <planeGeometry args={[0.34, 0.2]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.05]}>
        <planeGeometry args={[0.35, 0.21]} />
        <meshStandardMaterial color="#9fdfe8" transparent opacity={0.07} roughness={0.05} metalness={0.3} depthWrite={false} />
      </mesh>
      {[[-0.2, 0.13], [0.2, 0.13], [-0.2, -0.13], [0.2, -0.13]].map(([sx, sy], i) => (
        <Cy key={i} p={[sx, sy, 0.035]} rt={0.014} h={0.03} r={[Math.PI / 2, 0, 0]} c="#c9a34a" seg={6} shadow={false} />
      ))}
    </group>
  )
}

function IrRxModel({ snap }: { snap: Snapshot }) {
  const pulse = snap.actuators.lastRemote.includes('0x4')
  return (
    <group>
      <Bx p={[0, 0, -0.012]} s={[0.16, 0.13, 0.055]} c="#0f1a20" rough={0.45} metal={0.35} />
      <mesh position={[0, 0.005, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.052, 0.06, 0.035, 14]} />
        <meshStandardMaterial color="#0d1317" roughness={0.25} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0.005, 0.04]}>
        <sphereGeometry args={[0.042, 12, 10]} />
        <meshStandardMaterial color="#1a2830" roughness={0.15} metalness={0.5} emissive="#4a2f5c" emissiveIntensity={pulse ? 0.8 : 0.25} />
      </mesh>
      {/* 红外遥控器（示意道具） */}
      <group position={[0.36, -0.05, 0.08]} rotation={[0.35, -0.35, 0.12]}>
        <Bx p={[0, 0, 0]} s={[0.11, 0.026, 0.27]} c="#1c252b" rough={0.5} metal={0.2} />
        <mesh position={[0, 0.018, -0.1]}>
          <sphereGeometry args={[0.02, 8, 8]} />
          <meshStandardMaterial color="#7a2b33" emissive="#ff4b3f" emissiveIntensity={1.2} />
        </mesh>
        {[[-0.028, -0.04], [0.028, -0.04], [-0.028, 0.0], [0.028, 0.0], [-0.028, 0.04], [0.028, 0.04], [0, 0.08]].map(([bx, bz], i) => (
          <Cy key={i} p={[bx, 0.017, bz]} rt={0.014} h={0.012} c={i === 0 ? '#5cc7d4' : i === 1 ? '#e6a56f' : '#7d8a90'} seg={8} shadow={false} />
        ))}
      </group>
    </group>
  )
}

function LedModel({ snap }: { snap: Snapshot }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  const live = useRef(snap.actuators.lightLevel)
  live.current = snap.actuators.lightLevel
  useFrame(({ clock }) => {
    const m = mat.current
    if (!m) return
    const lv = live.current
    const t = clock.elapsedTime
    if (lv === 0) {
      m.color.set('#243038')
      m.emissive.set('#243038')
      m.emissiveIntensity = 0.12
    } else if (lv === 1) {
      m.color.set('#f0c56c')
      m.emissive.set('#ffbe45')
      m.emissiveIntensity = 1.5 + Math.sin(t * 2.4) * 0.5
    } else if (lv === 2) {
      m.color.set('#ef5d52')
      m.emissive.set('#ff4a3c')
      m.emissiveIntensity = 2.1 + Math.sin(t * 9) * 0.25
    } else {
      const on = t % 0.5 < 0.25
      m.color.set(on ? '#ff5b4e' : '#5a2420')
      m.emissive.set('#ff3b2e')
      m.emissiveIntensity = on ? 3.2 : 0.15
    }
    if (glow.current) glow.current.opacity = lv === 0 ? 0.04 : lv === 1 ? 0.22 : lv === 2 ? 0.34 : (t % 0.5 < 0.25 ? 0.5 : 0.06)
  })
  return (
    <group>
      <Cy p={[0, -0.03, 0]} rt={0.105} h={0.09} c="#1e2a30" rough={0.5} metal={0.35} seg={14} />
      <mesh position={[0, 0.07, 0]} scale={[1, 1.3, 1]}>
        <sphereGeometry args={[0.11, 16, 14]} />
        <meshStandardMaterial ref={mat} color="#243038" roughness={0.3} metalness={0.1} emissive="#243038" emissiveIntensity={0.12} />
      </mesh>
      <mesh position={[0, 0.07, 0]} scale={[1, 1.3, 1]}>
        <sphereGeometry args={[0.2, 14, 12]} />
        <meshBasicMaterial ref={glow} color="#ff6a5e" toneMapped={false} transparent opacity={0.04} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <Cy p={[0, -0.085, 0]} rt={0.07} h={0.03} c="#3a474d" seg={12} shadow={false} />
    </group>
  )
}

function BuzzerModel({ snap }: { snap: Snapshot }) {
  const ring = useRef<THREE.MeshStandardMaterial>(null)
  const live = useRef(snap.actuators.buzzerLevel)
  live.current = snap.actuators.buzzerLevel
  useFrame(({ clock }) => {
    const m = ring.current
    if (!m) return
    const lv = live.current
    const t = clock.elapsedTime
    if (lv === 0) {
      m.emissiveIntensity = 0.05
      m.color.set('#3a464c')
    } else if (lv === 1) {
      m.color.set('#f0c56c')
      m.emissive.set('#ffbe45')
      m.emissiveIntensity = t % 2.6 < 0.3 ? 2.2 : 0.1
    } else if (lv === 2) {
      m.color.set('#ef7a5c')
      m.emissive.set('#ff6a45')
      m.emissiveIntensity = t % 0.62 < 0.36 ? 2.4 : 0.15
    } else {
      m.color.set('#ff5b4e')
      m.emissive.set('#ff3b2e')
      m.emissiveIntensity = 1.2 + Math.sin(t * 18) * 1.0
    }
  })
  return (
    <group>
      <Cy p={[0, -0.025, 0]} rt={0.095} h={0.05} c="#1b252b" rough={0.5} metal={0.3} seg={14} />
      <Cy p={[0, 0.045, 0]} rt={0.083} h={0.1} c="#222c31" rough={0.45} metal={0.25} seg={14} />
      <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.066, 16]} />
        <meshStandardMaterial color="#0c1215" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.103, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.036, 16]} />
        <meshStandardMaterial color="#05090b" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <torusGeometry args={[0.088, 0.012, 8, 22]} />
        <meshStandardMaterial ref={ring} color="#3a464c" roughness={0.5} emissive="#ff6a45" emissiveIntensity={0.05} />
      </mesh>
      <Bx p={[0, -0.04, 0.0]} s={[0.05, 0.06, 0.05]} c="#3a474d" shadow={false} />
    </group>
  )
}

function RelayModel({ snap }: { snap: Snapshot }) {
  const on = snap.actuators.relayOn
  return (
    <group>
      <Bx p={[0, -0.16, 0.06]} s={[0.22, 0.03, 0.16]} c="#1d4f8a" rough={0.55} />
      <Bx p={[-0.035, -0.1, 0.06]} s={[0.1, 0.09, 0.11]} c="#2560a8" rough={0.5} />
      <Bx p={[0.065, -0.12, 0.02]} s={[0.05, 0.05, 0.05]} c="#3b9a6f" shadow={false} />
      <Bx p={[0.065, -0.12, 0.1]} s={[0.05, 0.05, 0.05]} c="#3b9a6f" shadow={false} />
      <mesh position={[0.05, -0.1, 0.115]}>
        <sphereGeometry args={[0.016, 8, 8]} />
        <meshStandardMaterial color={on ? '#ff6a5e' : '#8ed3a3'} emissive={on ? '#ff3b2e' : '#5fe08a'} emissiveIntensity={on ? 3 : 1.2} />
      </mesh>
    </group>
  )
}

function StepModel({ snap }: { snap: Snapshot }) {
  const closed = snap.actuators.gateClosed
  return (
    <group>
      <Bx p={[0, -0.62, 0]} s={[0.46, 1.02, 0.4]} c={M.yellow} rough={0.55} metal={0.2} />
      <Bx p={[0, -0.98, 0]} s={[0.54, 0.14, 0.48]} c="#2c363c" rough={0.8} />
      <Bx p={[0, -0.42, 0.205]} s={[0.46, 0.12, 0.02]} c="#1c252a" rough={0.6} shadow={false} />
      <Bx p={[0, -0.74, 0.205]} s={[0.46, 0.12, 0.02]} c="#1c252a" rough={0.6} shadow={false} />
      <Bx p={[0, 0.02, 0.02]} s={[0.4, 0.42, 0.46]} c="#2a353b" rough={0.5} metal={0.35} />
      <Bx p={[0, 0.15, 0.252]} s={[0.3, 0.05, 0.015]} c={closed ? '#ee7169' : '#5cc7d4'} rough={0.4} emissive={closed ? '#ff4b3f' : '#4ad4e6'} ei={1.6} shadow={false} />
      {/* 转轴法兰 */}
      <Cy p={[0, 0.0, 0.27]} rt={0.1} h={0.07} r={[Math.PI / 2, 0, 0]} c="#4d5c64" rough={0.45} metal={0.5} seg={14} />
      <Cy p={[0, 0.0, 0.31]} rt={0.05} h={0.05} r={[Math.PI / 2, 0, 0]} c="#1c252a" seg={10} />
    </group>
  )
}

function PumpModel({ snap }: { snap: Snapshot }) {
  const on = snap.actuators.pumpOn
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  const live = useRef(on)
  live.current = on
  useFrame(({ clock }) => {
    const m = glow.current
    if (!m) return
    const t = clock.elapsedTime
    m.emissiveIntensity = live.current ? 1.6 + Math.sin(t * 6) * 0.7 : 0.2
    m.color.set(live.current ? '#5cc7d4' : '#3a474d')
  })
  return (
    <group>
      {/* 潜水泵体 */}
      <Cy p={[0, -0.12, 0]} rt={0.26} h={0.78} c="#5e7079" rough={0.5} metal={0.45} seg={18} />
      <Cy p={[0, 0.31, 0]} rt={0.29} h={0.1} c="#46565e" rough={0.5} metal={0.45} seg={18} />
      <Cy p={[0, -0.53, 0]} rt={0.2} h={0.08} c="#2f3d44" seg={14} />
      {[-0.36, -0.2, -0.04].map((hy) => (
        <Cy key={hy} p={[0, hy, 0]} rt={0.272} h={0.03} c="#2c3a41" seg={18} shadow={false} />
      ))}
      <mesh position={[0, -0.1, 0.24]}>
        <boxGeometry args={[0.16, 0.28, 0.08]} />
        <meshStandardMaterial color="#3b4b53" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.1, 0.272]}>
        <sphereGeometry args={[0.035, 10, 8]} />
        <meshStandardMaterial ref={glow} color="#3a474d" emissive="#4ad4e6" emissiveIntensity={0.2} />
      </mesh>
      {/* 滤网罩 */}
      <Cy p={[0, -0.56, 0]} rt={0.27} h={0.1} c="#394850" rough={0.7} metal={0.3} seg={14} open opacity={0.7} />
      {/* 出水软管 → 坑内排水立管 */}
      <Strut a={[0.1, 0.34, 0]} b={[0.7, 0.55, -0.3]} radius={0.09} c="#3b4c56" />
      <Strut a={[0.7, 0.55, -0.3]} b={[2.6, 0.32, -1.2]} radius={0.09} c="#3b4c56" />
      {/* 电缆 */}
      <Strut a={[-0.12, 0.33, 0.08]} b={[-1.2, -0.2, 0.9]} radius={0.022} c="#141b1f" />
    </group>
  )
}

function CamModel({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  const target = def.target ?? [0, 0, 0]
  const quat = useMemo(() => {
    const d = new THREE.Vector3(...target).sub(new THREE.Vector3(...def.position)).normalize()
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d)
  }, [target, def.position])
  const y = def.position[1]
  const ai = snap.telemetry.intruderState
  const lensOn = ai !== 'none'
  const poleTop = def.id === 'CAM-03' ? 0.14 : 0.12
  return (
    <group>
      {/* 立杆 / 支架（不随朝向旋转） */}
      <Cy p={[0, -y / 2 + poleTop, 0]} rt={def.id === 'CAM-03' ? 0.062 : 0.05} rb={0.075} h={y + poleTop * 2} c={M.pole} rough={0.5} metal={0.5} seg={8} />
      <Cy p={[0, -y + 0.12, 0]} rt={0.17} h={0.24} c="#53636b" rough={0.85} seg={10} />
      <Bx p={[0, -0.14, 0]} s={[0.09, 0.14, 0.09]} c="#3c4b53" rough={0.5} metal={0.4} shadow={false} />
      <group quaternion={quat}>
        {/* 摄像机主体（镜头朝 +z） */}
        <Bx p={[0, 0.0, 0.0]} s={[0.21, 0.19, 0.48]} c={M.box} rough={0.42} metal={0.25} />
        <Bx p={[0, 0.0, 0.26]} s={[0.225, 0.205, 0.05]} c="#1b262c" rough={0.4} metal={0.4} />
        <Bx p={[0, 0.125, 0.08]} s={[0.25, 0.03, 0.56]} c="#eef2f2" rough={0.5} metal={0.1} />
        <Cy p={[0, 0, 0.3]} rt={0.068} h={0.06} r={[Math.PI / 2, 0, 0]} c="#0c1317" rough={0.15} metal={0.5} seg={16} />
        <Cy p={[0, 0, 0.333]} rt={0.05} h={0.012} r={[Math.PI / 2, 0, 0]} c="#16303c" rough={0.08} metal={0.6} emissive={lensOn ? '#5cc7d4' : '#1f4a5a'} ei={lensOn ? 0.9 : 0.35} seg={16} />
        {/* 红外补光灯环 */}
        {[[-0.075, 0.06], [0.075, 0.06], [-0.075, -0.06], [0.075, -0.06]].map(([lx, ly], i) => (
          <mesh key={i} position={[lx, ly, 0.292]}>
            <sphereGeometry args={[0.017, 8, 8]} />
            <meshStandardMaterial color="#3a1414" emissive="#ff5a4d" emissiveIntensity={lensOn ? 1.8 : 0.55} />
          </mesh>
        ))}
        {/* 尾部状态灯 */}
        <mesh position={[0.06, 0.07, -0.245]}>
          <sphereGeometry args={[0.014, 8, 8]} />
          <meshStandardMaterial color="#8ed3a3" emissive="#5fe08a" emissiveIntensity={1.8} />
        </mesh>
        <Cy p={[0, -0.125, -0.06]} rt={0.02} h={0.1} r={[Math.PI / 2, 0, 0]} c="#2a353b" seg={8} shadow={false} />
      </group>
    </group>
  )
}

function ExtModel({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  const extKey = def.id === 'EXT-TH' ? 'thermistor' : def.id === 'EXT-LDR' ? 'photoresistor' : def.id === 'EXT-VIB' ? 'vibration' : 'irRedundant'
  const enabled = snap.extensions[extKey]
  const accent = DOMAIN_META[def.domain].color
  if (!enabled) {
    return (
      <group>
        <mesh>
          <boxGeometry args={[0.2, 0.2, 0.2]} />
          <meshStandardMaterial color={accent} transparent opacity={0.07} depthWrite={false} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.2, 0.2, 0.2]} />
          <meshBasicMaterial color={accent} wireframe transparent opacity={0.55} toneMapped={false} />
        </mesh>
      </group>
    )
  }
  if (def.id === 'EXT-TH') {
    return (
      <group>
        <Strut a={[-0.5, 0, 0]} b={[-0.08, 0, 0]} radius={0.018} c={M.pole} />
        <Cy p={[-0.05, 0, 0]} rt={0.008} h={0.12} r={[0, 0, Math.PI / 2]} c="#b8c2c5" seg={6} shadow={false} />
        <mesh position={[0.03, 0, 0]}>
          <sphereGeometry args={[0.045, 12, 10]} />
          <meshStandardMaterial color="#2b2622" roughness={0.15} metalness={0.3} emissive="#e6a56f" emissiveIntensity={0.3} />
        </mesh>
        <mesh position={[0.05, 0.06, 0]}>
          <sphereGeometry args={[0.013, 6, 6]} />
          <meshStandardMaterial color="#8ed3a3" emissive="#5fe08a" emissiveIntensity={1.8} />
        </mesh>
      </group>
    )
  }
  if (def.id === 'EXT-LDR') {
    return (
      <group>
        <Bx p={[0, 0, -0.012]} s={[0.17, 0.17, 0.03]} c="#16303c" rough={0.5} shadow={false} />
        <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.025, 18]} />
          <meshStandardMaterial color="#e7eeee" roughness={0.3} emissive="#f4d58a" emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <sphereGeometry args={[0.04, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#a9dbe6" roughness={0.1} transparent opacity={0.4} />
        </mesh>
      </group>
    )
  }
  if (def.id === 'EXT-VIB') {
    return (
      <group>
        <Bx p={[-0.02, 0, 0]} s={[0.03, 0.17, 0.17]} c="#16303c" rough={0.5} shadow={false} />
        <Cy p={[0.045, 0, 0]} rt={0.062} h={0.045} r={[0, 0, Math.PI / 2]} c="#8f9ba1" rough={0.35} metal={0.55} seg={16} />
        <Bx p={[0.075, 0, 0.02]} s={[0.02, 0.06, 0.03]} c="#c69038" shadow={false} />
        <Strut a={[0.03, -0.05, 0]} b={[0.03, -0.14, 0.06]} radius={0.008} c="#ee7169" />
      </group>
    )
  }
  return (
    <group>
      <Bx p={[0, 0, 0]} s={[0.15, 0.2, 0.15]} c={M.dark} rough={0.5} metal={0.25} />
      <mesh position={[0.083, 0.01, 0]}>
        <circleGeometry args={[0.045, 12]} />
        <meshStandardMaterial color="#2a0f0f" emissive="#b79be8" emissiveIntensity={snap.telemetry.extIr ? 2.4 : 0.9} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function Body({ def, snap }: { def: DeviceDef; snap: Snapshot }) {
  switch (def.id) {
    case 'NODE-A':
    case 'NODE-B':
    case 'NODE-C':
      return <NodeModel def={def} snap={snap} />
    case 'RDR-01':
    case 'RDR-02':
      return <RadarModel def={def} />
    case 'IMU-01':
    case 'IMU-02':
    case 'IMU-03':
    case 'GYRO-01':
      return <ImuModel def={def} snap={snap} />
    case 'RG-01':
      return <RainModel snap={snap} />
    case 'DHT-01':
      return <DhtModel />
    case 'PCF-01':
      return <PcfModel />
    case 'SM-01':
    case 'SM-02':
    case 'SM-03':
      return <SoilProbeModel shallow={def.id !== 'SM-02'} />
    case 'AQ-01':
      return <AqModel />
    case 'SN-01':
      return <NoiseModel snap={snap} />
    case 'SN-02':
      return <NoiseModel snap={snap} y={def.position[1]} value={Math.max(0, snap.telemetry.noise - 2.2)} />
    case 'SMK-01':
      return <SmokeModel snap={snap} />
    case 'SMK-ENV':
      return (
        <group>
          <Bx p={[0.14, -0.04, 0.24]} s={[0.3, 0.36, 0.2]} c={M.box} rough={0.55} metal={0.15} />
          <Bx p={[0.14, -0.04, 0.343]} s={[0.2, 0.26, 0.012]} c="#33434b" rough={0.5} shadow={false} />
          {[-0.08, 0, 0.08].map((dy) => (
            <mesh key={dy} position={[0.06, -0.04 + dy, 0.35]}>
              <sphereGeometry args={[0.014, 6, 6]} />
              <meshStandardMaterial color={dy === 0.08 ? '#ffb347' : '#8ed3a3'} emissive={dy === 0.08 ? '#ff9d2e' : '#5fe08a'} emissiveIntensity={1.8} />
            </mesh>
          ))}
        </group>
      )
    case 'PIR-01':
    case 'PIR-02':
      return <PirModel def={def} snap={snap} />
    case 'BEAM-01':
      return <BeamModel def={def} snap={snap} />
    case 'GATEWAY-01':
      return <GatewayModel snap={snap} />
    case 'EC600M-01':
      return <Ec600Model snap={snap} />
    case 'OLED-01':
      return <OledModel snap={snap} />
    case 'LED-01':
      return <LedModel snap={snap} />
    case 'BUZZER-01':
      return <BuzzerModel snap={snap} />
    case 'IRRX-01':
      return <IrRxModel snap={snap} />
    case 'RELAY-01':
      return <RelayModel snap={snap} />
    case 'STEP-01':
      return <StepModel snap={snap} />
    case 'PUMP-01':
      return <PumpModel snap={snap} />
    case 'CAM-01':
    case 'CAM-02':
    case 'CAM-03':
    case 'CAM-04':
    case 'CAM-05':
    case 'CAM-06':
    case 'CAM-07':
      return <CamModel def={def} snap={snap} />
    case 'EXT-TH':
    case 'EXT-LDR':
    case 'EXT-VIB':
    case 'EXT-IR':
      return <ExtModel def={def} snap={snap} />
    default:
      return null
  }
}

// ------------------------------------------------------------- device nodes

function DeviceNode({ def, snap, selected, onSelect }: NodeProps) {
  const ext = def.tier === 'reserved' ? (Object.keys(EXTENSION_META).find((k) => EXTENSION_META[k as keyof typeof EXTENSION_META].deviceId === def.id) as keyof typeof EXTENSION_META | undefined) : undefined
  const active = ext ? snap.extensions[ext] : true
  const color = DOMAIN_META[def.domain].color
  const pinY = PIN_Y[def.id] ?? 0.5
  const hit = HIT[def.id] ?? { c: [0, 0.1, 0] as Vec3, r: 0.34 }
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(def.id)
  }
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    document.body.style.cursor = 'pointer'
  }
  const out = () => {
    document.body.style.cursor = 'auto'
  }
  return (
    <group position={def.position}>
      <Body def={def} snap={snap} />
      {/* 命中体 */}
      <mesh position={hit.c} onClick={handleClick} onPointerOver={over} onPointerOut={out}>
        <sphereGeometry args={[hit.r, 10, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      {/* 图钉标记（可点击） */}
      <group position={[0, pinY, 0]}>
        <mesh
          onClick={handleClick}
          onPointerOver={over}
          onPointerOut={out}
          scale={selected ? 1.45 : 1}
        >
          <octahedronGeometry args={[0.08]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={active ? 0.95 : 0.4} />
        </mesh>
        <mesh onClick={handleClick} onPointerOver={over} onPointerOut={out}>
          <sphereGeometry args={[0.24, 8, 6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
        <mesh position={[0, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.1, 0.13, 20]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={active ? 0.55 : 0.25} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>
      {selected && <SelectionHalo color={color} />}
    </group>
  )
}

// -------------------------------------------------- radar reflection targets

function RadarTargets() {
  const t1 = DEVICE_MAP['RDR-01']?.target ?? [-7, 0.95, -18.15]
  const t2 = DEVICE_MAP['RDR-02']?.target ?? [5, 0.42, -19.7]
  return (
    <group>
      {/* RDR-01 靶板：北侧冠梁上 L 型支架 */}
      <Cy p={[t1[0], 0.45 + (t1[1] - 0.45) / 2, t1[2]]} rt={0.028} h={t1[1] - 0.45} c={M.pole} rough={0.5} metal={0.5} seg={8} />
      <Bx p={[t1[0], t1[1], t1[2] + 0.01]} s={[0.44, 0.44, 0.05]} c={M.white} rough={0.5} r={[0, 0.06, 0]} />
      <Bx p={[t1[0], t1[1], t1[2] - 0.02]} s={[0.26, 0.26, 0.03]} c={DOMAIN_META.deform.color} rough={0.5} r={[0, 0.06, 0]} shadow={false} />
      {/* RDR-02 靶板：北侧地表沉降板 */}
      <Cy p={[t2[0], (t2[1] - 0.06) / 2, t2[2]]} rt={0.026} h={t2[1] - 0.06} c={M.pole} rough={0.5} metal={0.5} seg={8} />
      <Bx p={[t2[0], t2[1], t2[2]]} s={[0.42, 0.42, 0.05]} c={M.white} rough={0.5} r={[0, -0.08, 0]} />
      <Bx p={[t2[0], t2[1], t2[2] + 0.032]} s={[0.24, 0.24, 0.02]} c="#5cc7d4" rough={0.5} r={[0, -0.08, 0]} shadow={false} />
    </group>
  )
}

export const Devices = memo(function Devices({
  snap,
  selectedId,
  onSelect,
}: {
  snap: Snapshot
  selectedId: string | null
  onSelect: SelectFn
}) {
  return (
    <group>
      <RadarTargets />
      {DEVICES.map((def) => (
        <DeviceNode key={def.id} def={def} snap={snap} selected={selectedId === def.id} onSelect={onSelect} />
      ))}
    </group>
  )
})
