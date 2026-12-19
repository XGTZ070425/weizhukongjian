export type Vec3 = [number, number, number]
export type Level = 0 | 1 | 2 | 3
export type Domain = 'deform' | 'water' | 'env' | 'human' | 'actuator' | 'network' | 'ai'
export type SensorDomain = 'deform' | 'water' | 'env' | 'human'
export type ZigbeeNode = 'A' | 'B' | 'C'
export type NodeId = ZigbeeNode | 'GW'
export type ScenarioKey = 'rain' | 'dispAccel' | 'tilt' | 'env' | 'intruder'
export type ExtensionKey = 'thermistor' | 'photoresistor' | 'vibration' | 'irRedundant'
export type CameraPreset = 'overview' | 'pit' | 'north' | 'east'
export type ViewMode = '3D' | '2D'
export type AppView = 'overview' | 'network' | 'analysis' | 'config'
export type DeviceKind = 'sensor' | 'module' | 'node' | 'gateway' | 'actuator' | 'ai' | 'reserved'
export type DeviceTier = 'core' | 'optional' | 'reserved' | 'ai'
export type IntruderState = 'none' | 'suspected' | 'confirmed'
export type AlarmState = '未触发' | '报警中' | '已解除'
export type HandleState = '待处理' | '已解除'

export interface DeviceDef {
  id: string
  name: string
  /** 中文短名：用于三维标签、快捷选择与监控切换等紧凑位置 */
  alias?: string
  model: string
  domain: Domain
  kind: DeviceKind
  tier: DeviceTier
  node?: NodeId
  role: string
  location: string
  iface: string
  address?: string
  sampling?: string
  unit?: string
  threshold?: string
  description: string
  position: Vec3
  target?: Vec3
  ends?: [Vec3, Vec3]
  labelHeight?: number
  keyLabel?: boolean
  preset?: CameraPreset
}

export interface Thresholds {
  dispCum: number
  dispRate: number
  tilt: number
  soilRate: number
  soilHigh: number
  noise: number
  smoke: number
  air: number
  risk: number
  forecastWinH: number
  forecastHorizonH: number
  weights: { disp: number; water: number; env: number; human: number }
}

export interface Telemetry {
  dispCum: number
  dispRate: number
  settle: number
  tilt: number
  tiltBuilding: number
  tiltGyro: number
  radar1Dist: number
  radar2Dist: number
  rain: number
  soil: number
  soilShallow: number
  soilDeep: number
  soilRate: number
  temp: number
  humidity: number
  noise: number
  smoke: number
  air: number
  envScore: number
  waterLevel: number
  pir1: boolean
  pir2: boolean
  aiConfirmed: boolean
  aiConfidence: number
  intruderState: IntruderState
  beamBlocked: boolean
  extTemp: number
  extLight: number
  extIr: boolean
  // actor state for the 3D scene and the AI camera
  intruderTicks: number
  intruderLeaving: number
  falseAlarmFlash: boolean
}

export interface ForecastFactor {
  dispTrend: number
  rainAvg: number
  soilTrend: number
  coupled: number
}

export interface ForecastStats {
  hits: number
  misses: number
  hitRate: number
  avgLeadMin: number
  falseRate: number
  samples: number
}

export interface Grading {
  rawLevel: Level
  level: Level
  riskIndex: number
  envScore: number
  envExceeded: boolean
  envNear: boolean
  triggers: string[]
  reasons: string[]
  overCum: boolean
  overRate: boolean
  burstRate: boolean
  overTilt: boolean
  soilRapid: boolean
  soilRapidUp: boolean
  intruderDual: boolean
  edgeOpen: boolean
  predictedRate: number
  predictedLevel: 0 | 2 | 3
  predictedHorizonH: number
  forecast: ForecastFactor
  holdActive: boolean
  levelName: string
}

export interface ActuatorState {
  armed: boolean
  gateClosed: boolean
  pumpOn: boolean
  relayOn: boolean
  lightLevel: Level
  buzzerLevel: Level
  buzzerPattern: string
  aiCaptures: number
  lastCaptureTick: number
  oled: [string, string]
  manualGate: boolean | null
  manualPump: boolean | null
  lastRemote: string
}

export interface CloudMessage {
  id: number
  time: number
  topic: string
  title: string
  body: string
  level: Level | -1
  qos: 1
  cached?: boolean
}

export interface NodeStatus {
  online: boolean
  rssi: number
  cached: number
}

export interface NetworkState {
  fourGOnline: boolean
  mqttOnline: boolean
  cloudConnected: boolean
  autoReconnect: boolean
  offlineTicks: number
  pendingCache: number
  published: number
  flushed: number
  lastSync: number | null
  lastTopic: string
  nodes: Record<ZigbeeNode, NodeStatus>
  messages: CloudMessage[]
}

export interface AlarmEvent {
  event_id: number
  event_time: number
  node_id: string
  area_id: string
  disp_mm: number
  disp_rate: number
  tilt_deg: number
  rain_mmh: number
  soil_pct: number
  temp_hum: string
  env_idx: string
  intruder_state: string
  warning_level: 1 | 2 | 3
  alarm_state: AlarmState
  handle_state: HandleState
  triggers: string[]
  summary: string
  handled_at?: number
  source: 'manual' | 'demo'
  cached?: boolean
}

export interface Sample {
  t: number
  dispCum: number
  dispRate: number
  settle: number
  tilt: number
  rain: number
  soil: number
  soilRate: number
  temp: number
  humidity: number
  noise: number
  smoke: number
  air: number
  envScore: number
  waterLevel: number
  risk: number
  level: Level
  intruder: number
  predRate: number
  predLevel: 0 | 2 | 3
}

export interface Notice {
  id: number
  time: number
  kind: 'info' | 'success' | 'warning' | 'danger' | 'cloud'
  text: string
}

export interface ScenarioState {
  rain: boolean
  dispAccel: boolean
  tilt: boolean
  env: boolean
  intruder: boolean
}

export interface DemoState {
  active: boolean
  completed: boolean
  tick: number
  stage: number
  stageLabel: string
  totalStages: number
  stageNote: string
}

export interface AiStats {
  pirTriggers: number
  aiConfirmed: number
  filtered: number
  captures: number
}

export interface Snapshot {
  time: number
  tickCount: number
  paused: boolean
  backgroundPaused: boolean
  speed: number
  revision: number
  telemetry: Telemetry
  grading: Grading
  actuators: ActuatorState
  network: NetworkState
  events: AlarmEvent[]
  history: Sample[]
  notices: Notice[]
  scenario: ScenarioState
  demo: DemoState
  thresholds: Thresholds
  extensions: Record<ExtensionKey, boolean>
  forecastStats: ForecastStats
  aiStats: AiStats
  syncEvents: { lastAction: string; data: Record<string, number> } | null
}

export interface FocusRequest {
  target: Vec3
  preset?: CameraPreset
  nonce: number
}
