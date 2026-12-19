import {
  DEMO_STAGES,
  DEMO_TOTAL_TICKS,
  DEFAULT_THRESHOLDS,
  EXTENSION_META,
  LEVEL_META,
  SIM,
  SIM_SPEED_MAX,
  SIM_SPEED_MIN,
  SIM_SPEEDS,
  demoStageAt,
} from '../config'
import {
  BASELINE,
  backtestForecast,
  clamp,
  computeForecast,
  computeEnvScore,
  generateSeedHistory,
  gradeRaw,
  olsSlopePerHour,
  type GradeOutput,
} from './analytics'
import type {
  ActuatorState,
  AiStats,
  AlarmEvent,
  AlarmState,
  CloudMessage,
  DemoState,
  ExtensionKey,
  ForecastFactor,
  ForecastStats,
  Grading,
  HandleState,
  IntruderState,
  Level,
  NetworkState,
  NodeStatus,
  Notice,
  Sample,
  ScenarioKey,
  Snapshot,
  Telemetry,
  Thresholds,
  ZigbeeNode,
} from './types'

const SEED_HISTORY: Sample[] = generateSeedHistory()
const RAIN_TARGET = 22
const RAIN_NORM_TARGET = 22
const BASE_DISP_RATE = 0.55
const BASE_TILT = 0.48

type NodeKey = ZigbeeNode

const NODE_FIELDS: Record<NodeKey, (keyof Telemetry)[]> = {
  A: [
    'dispCum',
    'dispRate',
    'settle',
    'tilt',
    'tiltBuilding',
    'tiltGyro',
    'radar1Dist',
    'radar2Dist',
  ],
  B: ['rain', 'soil', 'soilShallow', 'soilDeep', 'soilRate', 'temp', 'humidity'],
  C: [
    'noise',
    'smoke',
    'air',
    'envScore',
    'pir1',
    'pir2',
    'aiConfirmed',
    'aiConfidence',
    'intruderState',
    'beamBlocked',
    'falseAlarmFlash',
  ],
}

interface PhysState {
  timer: number
  rain: number
  soil: number
  soilRate: number
  dispCum: number
  dispWindow: number[]
  dispRate: number
  settle: number
  tilt: number
  tiltBuilding: number
  temp: number
  humidity: number
  noise: number
  smoke: number
  air: number
  waterLevel: number
  intruderTicks: number
  intruderLeaving: number
  pirFalsePending: number
  falseAlarmFlash: boolean
  aiConfirmed: boolean
  aiConfidence: number
  pir1: boolean
  pir2: boolean
  beamBlocked: boolean
  intruderState: IntruderState
}

interface Controls {
  rain: boolean
  dispAccel: boolean
  tilt: boolean
  env: boolean
  intruder: boolean
}

function cloneThresholds(t: Thresholds): Thresholds {
  return { ...t, weights: { ...t.weights } }
}

function initialStateFromSeed(seed: Sample[]): PhysState {
  const tail = seed.slice(-SIM.rateWindowTicks)
  const dispWindow = tail.map((s) => s.dispCum)
  const dispRate = tail.length >= 2 ? Math.max(0, olsSlopePerHour(dispWindow)) : BASELINE.dispRate
  return {
    timer: 0,
    rain: BASELINE.rain,
    soil: BASELINE.soil,
    soilRate: 0,
    dispCum: BASELINE.dispCum,
    dispWindow,
    dispRate,
    settle: BASELINE.settle,
    tilt: BASELINE.tilt,
    tiltBuilding: BASELINE.tiltBuilding,
    temp: BASELINE.temp,
    humidity: BASELINE.humidity,
    noise: BASELINE.noise,
    smoke: BASELINE.smoke,
    air: BASELINE.air,
    waterLevel: BASELINE.waterLevel,
    intruderTicks: 0,
    intruderLeaving: 0,
    pirFalsePending: 0,
    falseAlarmFlash: false,
    aiConfirmed: false,
    aiConfidence: 0,
    pir1: false,
    pir2: false,
    beamBlocked: false,
    intruderState: 'none',
  }
}

function baseTelemetry(phys: PhysState): Telemetry {
  return {
    dispCum: phys.dispCum,
    dispRate: phys.dispRate,
    settle: phys.settle,
    tilt: phys.tilt,
    tiltBuilding: phys.tiltBuilding,
    tiltGyro: phys.tilt,
    radar1Dist: 18.36 - (phys.dispCum - BASELINE.dispCum) / 1000,
    radar2Dist: 10.66 - (phys.settle - BASELINE.settle) / 1000,
    rain: phys.rain,
    soil: phys.soil,
    soilShallow: clamp(phys.soil + 0.02 + 0.035 * (phys.rain / RAIN_NORM_TARGET), 0, 0.98),
    soilDeep: clamp(phys.soil - 0.025 - 0.015 * (phys.rain / RAIN_NORM_TARGET), 0, 0.98),
    soilRate: phys.soilRate,
    temp: phys.temp,
    humidity: phys.humidity,
    noise: phys.noise,
    smoke: phys.smoke,
    air: phys.air,
    envScore: computeEnvScore(phys.noise, phys.smoke, phys.air),
    waterLevel: phys.waterLevel,
    pir1: phys.pir1,
    pir2: phys.pir2,
    aiConfirmed: phys.aiConfirmed,
    aiConfidence: phys.aiConfidence,
    intruderState: phys.intruderState,
    beamBlocked: phys.beamBlocked,
    extTemp: phys.temp + 0.35 + 0.05 * Math.sin(phys.timer * 0.23),
    extLight: clamp(860 + 60 * Math.sin(phys.timer * 0.05), 200, 1200),
    extIr: phys.beamBlocked,
    intruderTicks: phys.intruderTicks,
    intruderLeaving: phys.intruderLeaving,
    falseAlarmFlash: phys.falseAlarmFlash,
  }
}

function intruderCode(state: IntruderState): number {
  return state === 'confirmed' ? 2 : state === 'suspected' ? 1 : 0
}

function intruderLabel(state: IntruderState): string {
  return state === 'confirmed' ? '确认' : state === 'suspected' ? '疑似' : '无'
}

function makeGrading(
  g: GradeOutput,
  level: Level,
  holdActive: boolean,
  forecast: { predictedRate: number; predictedLevel: 0 | 2 | 3; factors: ForecastFactor },
  T: Thresholds,
): Grading {
  const reasons = holdActive ? [...g.reasons, '迟滞保持：较高等级延长 1 个观测周期，避免临界抖动'] : [...g.reasons]
  return {
    rawLevel: g.rawLevel,
    level,
    riskIndex: g.riskIndex,
    envScore: g.envScore,
    envExceeded: g.envExceeded,
    envNear: g.envNear,
    triggers: [...g.triggers],
    reasons,
    overCum: g.overCum,
    overRate: g.overRate,
    burstRate: g.burstRate,
    overTilt: g.overTilt,
    soilRapid: g.soilRapid,
    soilRapidUp: g.soilRapidUp,
    intruderDual: g.intruderDual,
    edgeOpen: g.edgeOpen,
    predictedRate: forecast.predictedRate,
    predictedLevel: forecast.predictedLevel,
    predictedHorizonH: T.forecastHorizonH,
    forecast: forecast.factors,
    holdActive,
    levelName: LEVEL_META[level].name,
  }
}

function emptyActuators(): ActuatorState {
  return {
    armed: true,
    gateClosed: false,
    pumpOn: false,
    relayOn: false,
    lightLevel: 0,
    buzzerLevel: 0,
    buzzerPattern: LEVEL_META[0].pattern,
    aiCaptures: 0,
    lastCaptureTick: -1,
    oled: ['SYSTEM NORMAL', 'C 23.4 R 0.6'],
    manualGate: null,
    manualPump: null,
    lastRemote: '—',
  }
}

export class PitGuardEngine {
  private listeners = new Set<() => void>()
  private snap: Snapshot
  private phys: PhysState
  private holdTicks = 0
  private eventSeq = 1
  private noticeSeq = 1
  private cloudSeq = 1
  private running = false
  private timer: ReturnType<typeof setInterval> | null = null
  private lastTickAt = 0
  private tickSource: 'manual' | 'demo' = 'manual'
  private thresholds: Thresholds = cloneThresholds(DEFAULT_THRESHOLDS)
  private extensions: Record<ExtensionKey, boolean> = {
    thermistor: false,
    photoresistor: false,
    vibration: false,
    irRedundant: false,
  }

  constructor() {
    this.phys = initialStateFromSeed(SEED_HISTORY)
    this.snap = this.createInitialSnapshot()
  }

  // ---------------------------------------------------------------- lifecycle

  start(): void {
    if (this.running) return
    this.running = true
    this.lastTickAt = performance.now()
    this.timer = setInterval(() => this.tickLoop(), 60)
  }

  stop(): void {
    this.running = false
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private tickLoop(): void {
    if (!this.running) return
    const s = this.snap
    if (s.paused) return
    const now = performance.now()
    const interval = 1000 / Math.max(0.01, s.speed)
    if (now - this.lastTickAt >= interval) {
      this.lastTickAt = now
      this.step()
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): Snapshot => this.snap

  private emit(): void {
    for (const l of this.listeners) l()
  }

  private commit(next: Snapshot): void {
    this.snap = { ...next, revision: next.revision + 1 }
    this.emit()
  }

  // ---------------------------------------------------------------- helpers

  private noticeArr(arr: Notice[], kind: Notice['kind'], text: string, time = this.snap.time): Notice[] {
    return [...arr, { id: this.noticeSeq++, time, kind, text }].slice(-40)
  }

  private appendCloud(
    net: NetworkState,
    topic: string,
    title: string,
    body: string,
    level: Level | -1,
    time = this.snap.time,
    forcedCached = false,
  ): NetworkState {
    const msg: CloudMessage = {
      id: this.cloudSeq++,
      time,
      topic,
      title,
      body,
      level,
      qos: 1,
      ...(forcedCached ? { cached: true } : {}),
    }
    if (net.fourGOnline) {
      return {
        ...net,
        published: net.published + 1,
        lastTopic: topic,
        messages: [msg, ...net.messages].slice(0, 24),
      }
    }
    return {
      ...net,
      pendingCache: net.pendingCache + 1,
      lastTopic: topic,
      messages: [{ ...msg, cached: true }, ...net.messages].slice(0, 24),
    }
  }

  private buildOutputs(
    grading: Grading,
    tele: Telemetry,
    prev: ActuatorState,
    armed: boolean,
    tickCount: number,
  ): ActuatorState {
    const level = grading.level
    const autoGate = armed && level >= 3
    const gateClosed = prev.manualGate === null ? autoGate : prev.manualGate
    const autoPump = armed && level >= 3
    const pumpOn = prev.manualPump === null ? autoPump : prev.manualPump
    const relayOn = pumpOn
    const lightLevel: Level = armed ? level : 0
    const buzzerLevel: Level = armed ? level : 0
    let aiCaptures = prev.aiCaptures
    let lastCaptureTick = prev.lastCaptureTick
    if (armed && level >= 3 && tele.intruderState === 'confirmed' && prev.lastCaptureTick !== tickCount) {
      aiCaptures += 1
      lastCaptureTick = tickCount
    }

    let l1 = 'SYSTEM NORMAL'
    let l2 = `C ${tele.dispCum.toFixed(1)} R ${tele.dispRate.toFixed(1)}`
    if (!armed && level > 0) {
      l1 = 'ALARM SILENCED'
      l2 = `L${level} RISK ${grading.riskIndex.toFixed(2)}`
    } else if (level === 1) {
      l1 = 'L1 ATTENTION'
      l2 = `RISK ${grading.riskIndex.toFixed(2)} S ${(tele.soil * 100).toFixed(0)}%`
    } else if (level === 2) {
      l1 = 'L2 ABNORMAL'
      if (grading.overRate) l2 = `RATE ${tele.dispRate.toFixed(1)}mm/h`
      else if (grading.overCum) l2 = `CUM ${tele.dispCum.toFixed(1)}mm`
      else if (grading.overTilt) l2 = `TILT ${tele.tilt.toFixed(2)}deg`
      else if (grading.intruderDual) l2 = 'INTRUDER CONFIRM'
      else if (grading.envExceeded) l2 = 'ENV EXCEEDED'
      else if (grading.soilRapidUp) l2 = `SOIL RATE ${tele.soilRate.toFixed(2)}`
    } else if (level === 3) {
      l1 = 'L3 DANGER'
      l2 = gateClosed && pumpOn ? 'GATE CLOSE PUMP' : gateClosed ? 'GATE CLOSED' : pumpOn ? 'PUMP RUNNING' : 'HIGH RISK'
    }
    if (level < 3 && armed && (prev.manualGate === true || prev.manualPump === true)) {
      l2 = `TEST G:${gateClosed ? 'C' : 'O'} P:${pumpOn ? 'R' : 'S'}`
    }

    return {
      ...prev,
      armed,
      gateClosed,
      pumpOn,
      relayOn,
      lightLevel,
      buzzerLevel,
      buzzerPattern: LEVEL_META[buzzerLevel].pattern,
      aiCaptures,
      lastCaptureTick,
      oled: [l1.slice(0, 21), l2.slice(0, 21)],
    }
  }

  private gradeInput(tele: Telemetry) {
    return {
      dispCum: tele.dispCum,
      dispRate: tele.dispRate,
      tilt: tele.tilt,
      soil: tele.soil,
      soilRate: tele.soilRate,
      noise: tele.noise,
      smoke: tele.smoke,
      air: tele.air,
      pirActive: tele.pir1 || tele.pir2,
      aiConfirmed: tele.aiConfirmed,
      beamBlocked: tele.beamBlocked,
      extIrBlocked: tele.extIr,
      extIrEnabled: this.extensions.irRedundant,
    }
  }

  // ---------------------------------------------------------------- initial snapshot

  private createInitialSnapshot(): Snapshot {
    const T = this.thresholds
    const history = SEED_HISTORY.map((s) => ({ ...s }))
    const phys = this.phys
    const tele = baseTelemetry(phys)
    const g = gradeRaw(this.gradeInput(tele), T)
    tele.envScore = g.envScore
    const fc = computeForecast(history, T)
    const grading = makeGrading(g, g.rawLevel, false, fc, T)
    const actuators = this.buildOutputs(grading, tele, emptyActuators(), true, 0)
    actuators.lastRemote = '—'
    const nodes: Record<ZigbeeNode, NodeStatus> = {
      A: { online: true, rssi: -62, cached: 0 },
      B: { online: true, rssi: -68, cached: 0 },
      C: { online: true, rssi: -71, cached: 0 },
    }
    const network: NetworkState = {
      fourGOnline: true,
      mqttOnline: true,
      cloudConnected: true,
      autoReconnect: true,
      offlineTicks: 0,
      pendingCache: 0,
      published: 0,
      flushed: 0,
      lastSync: SIM.baseTime,
      lastTopic: `${SIM.mqttTopic}/status`,
      nodes,
      messages: [],
    }
    const forecastStats = backtestForecast(history, T)
    const demo: DemoState = {
      active: false,
      completed: false,
      tick: 0,
      stage: 0,
      stageLabel: '待机',
      totalStages: DEMO_STAGES.length,
      stageNote: '一键完整演练将依次驱动降雨、扰动、闯入与三级联动全流程',
    }
    return {
      time: SIM.baseTime,
      tickCount: 0,
      paused: false,
      backgroundPaused: false,
      speed: 1,
      revision: 0,
      telemetry: tele,
      grading,
      actuators,
      network,
      events: [],
      history,
      notices: [
        {
          id: 0,
          time: SIM.baseTime,
          kind: 'success',
          text: '系统初始化完成：节点 A/B/C 组网正常，4G MQTT 在线，进入连续监测',
        },
      ],
      scenario: { rain: false, dispAccel: false, tilt: false, env: false, intruder: false },
      demo,
      thresholds: T,
      extensions: { ...this.extensions },
      forecastStats,
      aiStats: { pirTriggers: 0, aiConfirmed: 0, filtered: 0, captures: 0 },
      syncEvents: null,
    }
  }

  // ---------------------------------------------------------------- main step

  step(): void {
    const prev = this.snap
    const T = this.thresholds
    const time = prev.time + SIM.tickMs
    const tickCount = prev.tickCount + 1
    const wasDemoActive = prev.demo.active
    this.tickSource = wasDemoActive ? 'demo' : 'manual'

    let notices: Notice[] = [...prev.notices]
    const addNotice = (kind: Notice['kind'], text: string) => {
      notices = [...notices, { id: this.noticeSeq++, time, kind, text }].slice(-40)
    }
    let events: AlarmEvent[] = prev.events.map((e) => ({ ...e, triggers: [...e.triggers] }))
    let messages: CloudMessage[] = [...prev.network.messages]

    const nodes: Record<ZigbeeNode, NodeStatus> = {
      A: { ...prev.network.nodes.A },
      B: { ...prev.network.nodes.B },
      C: { ...prev.network.nodes.C },
    }
    let fourGOnline = prev.network.fourGOnline
    let offlineTicks = prev.network.offlineTicks
    let autoReconnect = prev.network.autoReconnect
    let pendingCache = prev.network.pendingCache
    let published = prev.network.published
    let flushed = prev.network.flushed
    let lastSync = prev.network.lastSync
    let lastTopic = prev.network.lastTopic

    const pushCloud = (topic: string, title: string, body: string, level: Level | -1) => {
      const msg: CloudMessage = { id: this.cloudSeq++, time, topic, title, body, level, qos: 1 }
      lastTopic = topic
      if (fourGOnline) {
        messages = [msg, ...messages].slice(0, 24)
        published += 1
      } else {
        messages = [{ ...msg, cached: true }, ...messages].slice(0, 24)
        pendingCache += 1
      }
    }

    // ------------------------------------------------ demo script & controls
    let scenario = { ...prev.scenario }
    let demo: DemoState = { ...prev.demo }
    let controls: Controls = { ...scenario }
    let disarmRequested = false
    let resolveOpen = false
    let finishedNow = false
    if (demo.active) {
      demo.tick = Math.min(DEMO_TOTAL_TICKS, demo.tick + 1)
      const stage = demoStageAt(demo.tick)
      if (stage.index !== demo.stage) {
        demo.stage = stage.index
        addNotice('info', `演练 ${demo.tick}/${DEMO_TOTAL_TICKS} · ${stage.label}：${stage.note}`)
      }
      demo.stageLabel = stage.label
      demo.stageNote = stage.note
      scenario = {
        rain: stage.rain,
        dispAccel: stage.dispAccel,
        tilt: false,
        env: false,
        intruder: stage.intruder,
      }
      controls = { ...scenario }
      if (stage.disarm) {
        disarmRequested = true
        resolveOpen = true
        addNotice('info', '红外遥控撤防（NEC 0x46）：停止声光报警，闸门与排水复位')
      }
      if (stage.finish) {
        finishedNow = true
      }
    }

    // ------------------------------------------------ physics (true process values)
    const p = this.phys
    const np: PhysState = { ...p, dispWindow: [...p.dispWindow] }
    np.timer += 1
    const timer = np.timer
    const dt = 1 / 6 // hours per observation cycle

    // rain intensity ramps up/down with a bounded slope
    const rainTarget = controls.rain ? RAIN_TARGET : 0
    np.rain = clamp(np.rain + clamp(rainTarget - np.rain, -5.5, 4.5), 0, 24)
    const rainNorm = clamp(np.rain / RAIN_NORM_TARGET, 0, 1)

    // soil moisture follows rain infiltration
    const prevSoil = np.soil
    const soilTarget = BASELINE.soil + 0.42 * Math.pow(rainNorm, 0.85) + (controls.dispAccel ? 0.01 : 0)
    np.soil = clamp(np.soil + (soilTarget - np.soil) * 0.11 + 0.0004 * Math.sin(timer * 0.9), 0.3, 0.95)
    np.soilRate = (np.soil - prevSoil) / dt

    // displacement rate driven by soil coupling + manual acceleration
    const couplingRate =
      0.55 * Math.max(0, np.soil - 0.47) + 1.6 * Math.pow(Math.max(0, np.soil - 0.58), 1.25)
    const accelRate = controls.dispAccel ? 3.5 : 0
    const trueRate = BASE_DISP_RATE + couplingRate + accelRate + 0.025 * Math.sin(timer * 0.55)
    const prevCum = np.dispCum
    np.dispCum = prevCum + trueRate * dt
    np.dispWindow = [...np.dispWindow, np.dispCum].slice(-SIM.rateWindowTicks)
    np.dispRate = Math.max(0, olsSlopePerHour(np.dispWindow))
    np.settle += (np.dispCum - prevCum) * 0.68

    // tilt / existing-building response
    const tiltTarget = BASE_TILT + 0.035 * Math.sin(timer * 0.33) + (controls.tilt ? 1.55 : 0)
    np.tilt += (tiltTarget - np.tilt) * 0.24
    const buildingNoise = 0.012 * Math.sin(timer * 0.47 + 1.1)
    np.tiltBuilding = BASELINE.tiltBuilding + 0.16 * Math.max(0, np.tilt - BASE_TILT) + buildingNoise

    // temperature & humidity
    const tempTarget =
      BASELINE.temp -
      2.8 * rainNorm -
      1.2 * Math.max(0, np.soil - BASELINE.soil) +
      (controls.env ? 1.6 : 0) +
      0.15 * Math.sin(timer * 0.21)
    np.temp += (tempTarget - np.temp) * 0.22
    const humTarget = clamp(
      BASELINE.humidity + 20 * rainNorm + Math.max(0, np.soil - BASELINE.soil) * 16 - (controls.env ? 6 : 0) + 0.4 * Math.sin(timer * 0.17),
      30,
      98,
    )
    np.humidity += (humTarget - np.humidity) * 0.2

    // environment
    const noiseTarget = controls.env
      ? 78.2 + 0.4 * Math.sin(timer * 1.1)
      : BASELINE.noise + 0.5 * Math.sin(timer * 0.27) + 0.6 * rainNorm
    np.noise += (noiseTarget - np.noise) * 0.3
    const smokeTarget = controls.env ? 0.195 + 0.004 * Math.sin(timer * 0.8) : 0.055 + 0.004 * Math.sin(timer * 0.19)
    np.smoke += (smokeTarget - np.smoke) * 0.28
    const airTarget = controls.env
      ? 0.86 + 0.02 * Math.sin(timer * 0.5)
      : BASELINE.air + 0.02 * Math.sin(timer * 0.11 + 0.4) + 0.015 * rainNorm
    np.air += (airTarget - np.air) * 0.3

    // water level in the sump (rain inflow vs pump outflow)
    const pumpWasOn = prev.actuators.pumpOn
    np.waterLevel = clamp(np.waterLevel + 0.034 * rainNorm - (pumpWasOn ? 0.125 : 0), 0.08, 0.96)

    // ------------------------------------------------ human detection + AI confirmation
    const aiStats: AiStats = { ...prev.aiStats }
    np.pir1 = false
    np.pir2 = false
    np.beamBlocked = false
    let falseFlash = false

    if (controls.intruder) {
      np.pirFalsePending = 0
      np.intruderLeaving = 0
      const prevInv = np.intruderTicks
      np.intruderTicks = Math.min(5, prevInv + 1)
      if (prevInv === 0) {
        aiStats.pirTriggers += 1
        np.pir1 = true
        np.aiConfirmed = false
        np.aiConfidence = 0.46
        np.intruderState = 'suspected'
        addNotice('info', 'PIR-01 触发：出入口发现疑似人员活动，等待 AI 视频复核')
        addNotice('info', 'AI 视频分析中：CAM-01 捕捉到移动目标，置信度累积中')
      } else if (prevInv === 1) {
        aiStats.aiConfirmed += 1
        np.pir1 = true
        np.aiConfirmed = true
        np.aiConfidence = 0.92
        np.intruderState = 'confirmed'
        addNotice('warning', 'AI 视频复核确认：检测到人员闯入（置信度 0.92），PIR + AI 双确认成立')
      } else {
        np.pir2 = true
        np.aiConfirmed = true
        np.aiConfidence = 0.94
        np.intruderState = 'confirmed'
        np.beamBlocked = true
        if (prevInv === 2) {
          addNotice('danger', '红外对射 BEAM-01 光束被遮挡：人员越过临边警戒线，edge_open 置位')
        }
      }
    } else if (np.intruderTicks > 0) {
      np.intruderTicks = 0
      np.intruderLeaving = 5
      np.aiConfirmed = false
      np.aiConfidence = 0
      np.intruderState = 'none'
      np.pirFalsePending = 0
      aiStats.filtered += 0
      addNotice('success', '人员已离开临边区域：红外对射恢复，AI 确认解除，人员闯入事件结束')
    } else {
      if (np.intruderLeaving > 0) np.intruderLeaving = Math.max(0, np.intruderLeaving - 1)
      if (np.pirFalsePending > 0) {
        if (np.pirFalsePending === 2) {
          aiStats.pirTriggers += 1
          np.pir1 = true
          np.aiConfirmed = false
          np.aiConfidence = 0.31
          np.intruderState = 'suspected'
          falseFlash = true
          np.pirFalsePending = 1
          addNotice('info', 'PIR-01 触发：出入口发现疑似人员活动（热源干扰），等待 AI 视频复核')
        } else {
          aiStats.filtered += 1
          np.pirFalsePending = 0
          np.pir1 = false
          np.aiConfirmed = false
          np.aiConfidence = 0.18
          np.intruderState = 'none'
          addNotice('success', 'AI 视频复核：未检测到人员（置信度 0.18），判定为热源干扰，误报已过滤')
        }
      } else {
        np.aiConfirmed = false
        np.aiConfidence = 0
        np.intruderState = 'none'
      }
    }
    np.falseAlarmFlash = falseFlash

    // ------------------------------------------------ received telemetry (offline node data is frozen)
    const trueTele = baseTelemetry(np)
    const tele: Telemetry = { ...trueTele }
    for (const node of ['A', 'B', 'C'] as ZigbeeNode[]) {
      if (!nodes[node].online) {
        nodes[node].cached += 1
        for (const field of NODE_FIELDS[node]) {
          // telemetry fields are all number | boolean | string; assignment via generic copy
          ;(tele as unknown as Record<string, unknown>)[field] = (prev.telemetry as unknown as Record<string, unknown>)[field]
        }
      }
    }
    tele.extTemp = trueTele.extTemp
    tele.extLight = trueTele.extLight
    tele.extIr = this.extensions.irRedundant ? trueTele.beamBlocked : false
    tele.intruderTicks = trueTele.intruderTicks
    tele.intruderLeaving = trueTele.intruderLeaving

    // ------------------------------------------------ grading with one-cycle hysteresis latch
    const g = gradeRaw(this.gradeInput(tele), T)
    tele.envScore = g.envScore
    let level: Level = g.rawLevel
    let holdActive = false
    if (g.rawLevel < prev.grading.level) {
      if (this.holdTicks === 0) {
        level = prev.grading.level
        this.holdTicks = 1
        holdActive = true
      } else {
        this.holdTicks = 0
      }
    } else {
      this.holdTicks = 0
    }

    // ------------------------------------------------ history & forecast
    const live: Sample = {
      t: time,
      dispCum: tele.dispCum,
      dispRate: tele.dispRate,
      settle: tele.settle,
      tilt: tele.tilt,
      rain: tele.rain,
      soil: tele.soil,
      soilRate: tele.soilRate,
      temp: tele.temp,
      humidity: tele.humidity,
      noise: tele.noise,
      smoke: tele.smoke,
      air: tele.air,
      envScore: g.envScore,
      waterLevel: tele.waterLevel,
      risk: g.riskIndex,
      level,
      intruder: intruderCode(tele.intruderState),
      predRate: 0,
      predLevel: 0,
    }
    let history = [...prev.history, live]
    if (history.length > SIM.maxHistory) history = history.slice(history.length - SIM.maxHistory)
    const fc = computeForecast(history, T)
    live.predRate = fc.predictedRate
    live.predLevel = fc.predictedLevel
    const forecastStats: ForecastStats = backtestForecast(history, T)
    const grading = makeGrading(g, level, holdActive, fc, T)

    // ------------------------------------------------ events & cloud
    const prevLevel = prev.grading.level
    const armedNext = disarmRequested ? false : prev.actuators.armed
    const prevTrigListLatest = (() => {
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].handle_state === '待处理' && events[i].alarm_state === '报警中') return events[i]
      }
      return null
    })()

    const fieldSnapshot = () => ({
      disp_mm: Number(tele.dispCum.toFixed(2)),
      disp_rate: Number(tele.dispRate.toFixed(2)),
      tilt_deg: Number(tele.tilt.toFixed(2)),
      rain_mmh: Number(tele.rain.toFixed(1)),
      soil_pct: Number((tele.soil * 100).toFixed(1)),
      temp_hum: `${tele.temp.toFixed(1)}℃ / ${tele.humidity.toFixed(0)}%RH`,
      env_idx: `噪 ${tele.noise.toFixed(1)}dB · 烟 ${tele.smoke.toFixed(2)} · 气 ${tele.air.toFixed(2)}`,
      intruder_state: intruderLabel(tele.intruderState),
    })

    const deriveNodeArea = (triggers: string[], check: Telemetry): { node: string; area: string } => {
      const trig = triggers.join('|')
      const hasHuman = /人员闯入|临边/.test(trig)
      const hasEnv = /环境|噪声|烟雾|空气/.test(trig)
      const hasDeform = /累计|速率|倾角/.test(trig)
      const hasWater = /含水率/.test(trig)
      if (hasHuman) {
        return {
          node: 'NODE-C + AI',
          area: check.beamBlocked || check.intruderTicks >= 3 ? 'edge-east' : 'gate-east',
        }
      }
      if (hasEnv && !hasDeform && !hasWater) return { node: 'NODE-C', area: 'env-site' }
      if (!hasDeform && !hasWater) return { node: 'NODE-C', area: 'env-site' }
      if (hasWater && !hasDeform) return { node: 'NODE-B', area: 'north-ground' }
      return { node: 'NODE-A', area: 'north-pit' }
    }

    if (level > prevLevel) {
      // supersede earlier open events
      for (const e of events) {
        if (e.alarm_state === '报警中') e.alarm_state = '已解除'
      }
      const triggers = g.triggers.length ? [...g.triggers] : [...g.reasons]
      const { node, area } = deriveNodeArea(triggers, tele)
      const alarmState: AlarmState = armedNext ? '报警中' : '已解除'
      const fields = fieldSnapshot()
      const id = this.eventSeq++
      const ev: AlarmEvent = {
        event_id: id,
        event_time: time,
        node_id: node,
        area_id: area,
        ...fields,
        warning_level: level as 1 | 2 | 3,
        alarm_state: alarmState,
        handle_state: '待处理',
        triggers,
        summary: g.reasons.join('；'),
        source: this.tickSource,
      }
      if (!fourGOnline) ev.cached = true
      events = [...events, ev].slice(-240)
      addNotice(level === 3 ? 'danger' : level === 2 ? 'warning' : 'info', `【${LEVEL_META[level].name}】${g.reasons.join('；')}`)
      pushCloud(
        `${SIM.mqttTopic}/event`,
        `【${LEVEL_META[level].short}】事件 #${id}`,
        `${g.reasons.join('；')} ｜ 位移 ${tele.dispCum.toFixed(1)}mm · 速率 ${tele.dispRate.toFixed(2)}mm/h · 含水率 ${(tele.soil * 100).toFixed(0)}%`,
        level,
      )
    } else if (level === prevLevel && level > 0) {
      const target = prevTrigListLatest
      if (target && target.warning_level === level) {
        // 判据可能带动态数值（如风险指数），按名称去重，避免同一判据反复追加
        const trigKey = (s: string) => s.split('（')[0]
        const newTriggers = g.triggers.filter((t) => !target.triggers.some((x) => trigKey(x) === trigKey(t)))
        if (newTriggers.length) {
          target.triggers = [...target.triggers, ...newTriggers]
          Object.assign(target, fieldSnapshot())
          const extraSummary = g.reasons.filter((r) => !target.summary.includes(r.split(' ')[0]))
          if (extraSummary.length) target.summary = `${target.summary}；${extraSummary.join('；')}`
          addNotice('warning', `【${LEVEL_META[level].short}】叠加新判据：${newTriggers.join('、')}`)
        }
      }
    } else if (level < prevLevel) {
      for (const e of events) {
        if (e.warning_level > level && e.alarm_state === '报警中') e.alarm_state = '已解除' as AlarmState
      }
      if (level === 0) {
        addNotice('success', '预警解除：各项指标恢复至安全区间，系统继续连续监测')
      } else {
        addNotice('warning', `预警降级：${LEVEL_META[prevLevel].short} → ${LEVEL_META[level].short}`)
      }
      pushCloud(
        `${SIM.mqttTopic}/event`,
        level === 0 ? '预警解除' : '预警降级',
        `当前等级：${LEVEL_META[level].short}；${g.reasons[0] ?? ''}`,
        -1,
      )
    }

    // ------------------------------------------------ actuators
    let outputs = this.buildOutputs(grading, tele, prev.actuators, armedNext, tickCount)
    if (disarmRequested) {
      outputs = { ...outputs, lastRemote: '撤防 0x46', armed: false }
      for (const e of events) {
        if (e.handle_state === '待处理') {
          e.alarm_state = '已解除'
          if (resolveOpen) {
            e.handle_state = '已解除' as HandleState
            e.handled_at = time
          }
        }
      }
    }
    // sync alarm states: only close superseded events, never revive an old level
    for (const e of events) {
      if (e.handle_state !== '待处理') continue
      if (e.alarm_state === '报警中' && (e.warning_level !== level || !outputs.armed)) {
        e.alarm_state = '已解除'
      }
    }
    if (finishedNow) {
      demo.active = false
      demo.completed = true
      demo.stageLabel = '演练完成'
      demo.stageNote = '全链路闭环完成，可前往“分析预警”查看统计与事件台账'
      const demoEvents = events.filter((e) => e.source === 'demo')
      const handledDemo = demoEvents.filter((e) => e.handle_state === '已解除').length
      addNotice(
        'success',
        `全流程闭环演练完成：共 ${DEMO_TOTAL_TICKS} 个观测周期，产生预警事件 ${demoEvents.length} 条，已处置闭环 ${handledDemo} 条`,
      )
    }

    // linkage notices & cloud messages
    if (outputs.gateClosed !== prev.actuators.gateClosed) {
      if (outputs.gateClosed) {
        addNotice('danger', '三级联动：步进电机 STEP-01 驱动警示闸门落杆，东侧出入口通道封闭')
        pushCloud(`${SIM.mqttTopic}/control`, '三级联动 · 警示闸门关闭', '步进电机驱动栏杆落下，东侧大门通道封闭', 3)
      } else {
        addNotice('info', '警示闸门抬杆，东侧出入口恢复通行')
      }
    }
    if (outputs.pumpOn !== prev.actuators.pumpOn) {
      if (outputs.pumpOn) {
        addNotice('info', '三级联动：继电器 RELAY-01 吸合，基坑积水坑排水泵启动强排')
        pushCloud(`${SIM.mqttTopic}/control`, '三级联动 · 排水泵启动', '继电器吸合，积水坑开始排水，水位逐步下降', 3)
      } else {
        addNotice('info', '排水泵停止运行，继电器 RELAY-01 断开')
      }
    }
    const prevWasCapturing = prev.actuators.lastCaptureTick === prev.tickCount && prev.tickCount > 0
    if (outputs.aiCaptures > prev.actuators.aiCaptures && !prevWasCapturing) {
      addNotice('danger', `AI 抓拍留证：CAM-02 临边闯入画面已抓拍并上传（第 ${outputs.aiCaptures} 帧）`)
      pushCloud(
        `${SIM.mqttTopic}/ai`,
        'AI 抓拍留证 · 临边闯入',
        `抓拍帧 #${outputs.aiCaptures}，人员置信度 ${Math.max(tele.aiConfidence, 0.9).toFixed(2)}，画面已归档`,
        3,
      )
    }
    aiStats.captures = outputs.aiCaptures

    // ------------------------------------------------ cloud heartbeat & 4G auto reconnect
    if (fourGOnline) {
      published += 1 // telemetry heartbeat
      lastSync = time
      lastTopic = `${SIM.mqttTopic}/telemetry`
    } else {
      pendingCache += 1
      offlineTicks += 1
      if (autoReconnect && offlineTicks >= 4) {
        fourGOnline = true
        autoReconnect = prev.network.autoReconnect
        const n = pendingCache
        flushed += n
        published += n
        pendingCache = 0
        offlineTicks = 0
        lastSync = time
        lastTopic = `${SIM.mqttTopic}/status`
        const msg: CloudMessage = {
          id: this.cloudSeq++,
          time,
          topic: `${SIM.mqttTopic}/status`,
          title: '4G 自动重连 · 缓存补传完成',
          body: `MQTT 重连成功，已补传 ${n} 条本地缓存消息（cache.jsonl 清空）`,
          level: -1,
          qos: 1,
          cached: true,
        }
        messages = [msg, ...messages].slice(0, 24)
        addNotice('success', `4G 自动重连成功：已补传 ${n} 条本地缓存消息，MQTT 恢复在线`)
      }
    }
    // note: autoReconnect here denotes the capability (on); manual drop sets offlineTicks and
    // the reconnect happens after 4 cycles when autoReconnect is enabled.
    autoReconnect = true

    const network: NetworkState = {
      fourGOnline,
      mqttOnline: fourGOnline,
      cloudConnected: fourGOnline,
      autoReconnect,
      offlineTicks,
      pendingCache,
      published,
      flushed,
      lastSync,
      lastTopic,
      nodes,
      messages,
    }

    // ------------------------------------------------ commit physics & snapshot
    this.phys = np
    const next: Snapshot = {
      ...prev,
      time,
      tickCount,
      telemetry: tele,
      grading,
      actuators: outputs,
      network,
      events,
      history,
      notices,
      scenario,
      demo,
      forecastStats,
      aiStats,
    }
    this.snap = { ...next, revision: prev.revision + 1 }
    this.emit()
  }

  // ---------------------------------------------------------------- public controls

  togglePause(): void {
    const paused = !this.snap.paused
    this.lastTickAt = performance.now()
    this.commit({ ...this.snap, paused, backgroundPaused: paused ? this.snap.backgroundPaused : false })
  }

  pauseForBackground(): void {
    if (this.snap.paused) return
    this.commit({ ...this.snap, paused: true, backgroundPaused: true })
  }

  resume(): void {
    if (!this.snap.paused) return
    this.lastTickAt = performance.now()
    this.commit({ ...this.snap, paused: false, backgroundPaused: false })
  }

  setSpeed(speed: number): void {
    const allowed: readonly number[] = SIM_SPEEDS
    const next = allowed.includes(speed) ? speed : clamp(speed, SIM_SPEED_MIN, SIM_SPEED_MAX)
    this.lastTickAt = performance.now()
    this.commit({ ...this.snap, speed: next })
  }

  resetSimulation(): void {
    this.holdTicks = 0
    this.eventSeq = 1
    this.cloudSeq = 1
    this.phys = initialStateFromSeed(SEED_HISTORY)
    const prev = this.snap
    this.thresholds = cloneThresholds(this.thresholds)
    this.snap = this.createInitialSnapshot()
    this.snap = {
      ...this.snap,
      speed: prev.speed,
      paused: false,
      backgroundPaused: false,
      revision: prev.revision + 1,
    }
    this.lastTickAt = performance.now()
    this.emit()
  }

  startDemo(): void {
    if (this.snap.demo.active) return
    this.resetSimulation()
    const base = this.snap
    const notices = this.noticeArr(
      base.notices,
      'info',
      '全流程闭环演练启动：降雨 → 含水率上升 → 位移加速 → 二级报警 → AI 闯入确认 → 三级联动 → 消音复位',
      base.time,
    )
    const demo: DemoState = {
      active: true,
      completed: false,
      tick: 0,
      stage: 0,
      stageLabel: '准备启动',
      totalStages: DEMO_STAGES.length,
      stageNote: '即将进入系统初始化，约 30 个观测周期完成全链路演练',
    }
    this.commit({ ...base, notices, demo })
  }

  stopDemo(): void {
    if (!this.snap.demo.active) return
    const prev = this.snap
    const demo: DemoState = {
      ...prev.demo,
      active: false,
      stageLabel: '演练已停止',
      stageNote: '已切换为手动控制，可继续单步操作或复位现场',
    }
    const scenario = { rain: false, dispAccel: false, tilt: false, env: false, intruder: false }
    const notices = this.noticeArr(prev.notices, 'info', '全流程演练已停止，请手动继续操作或复位现场')
    this.commit({ ...prev, demo, scenario, notices })
  }

  toggleScenario(key: ScenarioKey): boolean {
    if (this.snap.demo.active) return false
    const prev = this.snap
    const scenario = { ...prev.scenario, [key]: !prev.scenario[key] }
    const labels: Record<ScenarioKey, string> = {
      rain: '模拟降雨',
      dispAccel: '位移加速（人工扰动）',
      tilt: '支护倾斜',
      env: '环境超标',
      intruder: '人员闯入',
    }
    const on = scenario[key]
    let text = `${labels[key]}：${on ? '已开启' : '已停止'}`
    if (key === 'rain' && on) text += '（目标雨强 22 mm/h）'
    if (key === 'intruder' && on) text += '（PIR 触发 → AI 复核 → 对射检测）'
    if (key === 'dispAccel' && on) text += '（附加 3.5 mm/h 位移速率）'
    const notices = this.noticeArr(prev.notices, on ? 'info' : 'success', text)
    if (key === 'intruder' && on) {
      this.phys = { ...this.phys, pirFalsePending: 0 }
    }
    this.commit({ ...prev, scenario, notices })
    return true
  }

  triggerPirFalseAlarm(): boolean {
    const prev = this.snap
    if (prev.demo.active) return false
    if (prev.telemetry.intruderTicks > 0 || this.phys.pirFalsePending > 0) return false
    this.phys = { ...this.phys, pirFalsePending: 2 }
    const notices = this.noticeArr(prev.notices, 'info', '场景注入：热源干扰经过出入口，模拟 PIR 误报信号')
    this.commit({ ...prev, notices })
    return true
  }

  simulateFourGOutage(): boolean {
    const prev = this.snap
    if (prev.demo.active) return false
    if (!prev.network.fourGOnline) return false
    const network: NetworkState = {
      ...prev.network,
      fourGOnline: false,
      mqttOnline: false,
      cloudConnected: false,
      autoReconnect: true,
      offlineTicks: 0,
    }
    const notices = this.noticeArr(
      prev.notices,
      'warning',
      '4G 链路中断：MQTT 发布暂停，消息写入本地缓存 cache.jsonl，将在 4 个周期后自动重连并补传',
    )
    this.commit({ ...prev, network, notices })
    return true
  }

  reconnect4G(): boolean {
    const prev = this.snap
    if (prev.network.fourGOnline) return false
    const n = prev.network.pendingCache
    const msg: CloudMessage = {
      id: this.cloudSeq++,
      time: prev.time,
      topic: `${SIM.mqttTopic}/status`,
      title: '4G 手动重连 · 缓存补传完成',
      body: `MQTT 重连成功，已补传 ${n} 条本地缓存消息（cache.jsonl 清空）`,
      level: -1,
      qos: 1,
      cached: true,
    }
    const network: NetworkState = {
      ...prev.network,
      fourGOnline: true,
      mqttOnline: true,
      cloudConnected: true,
      offlineTicks: 0,
      pendingCache: 0,
      flushed: prev.network.flushed + n,
      published: prev.network.published + n,
      lastSync: prev.time,
      lastTopic: `${SIM.mqttTopic}/status`,
      messages: [msg, ...prev.network.messages].slice(0, 24),
    }
    const notices = this.noticeArr(prev.notices, 'success', `4G 手动重连成功：已补传 ${n} 条本地缓存消息，MQTT 恢复在线`)
    this.commit({ ...prev, network, notices })
    return true
  }

  setNodeOnline(node: ZigbeeNode, online: boolean): void {
    const prev = this.snap
    if (prev.network.nodes[node].online === online) return
    const nodes: Record<ZigbeeNode, NodeStatus> = {
      A: { ...prev.network.nodes.A },
      B: { ...prev.network.nodes.B },
      C: { ...prev.network.nodes.C },
    }
    const cached = nodes[node].cached
    nodes[node] = { ...nodes[node], online, cached: online ? 0 : nodes[node].cached }
    const network: NetworkState = { ...prev.network, nodes }
    const domainLabel = node === 'A' ? '变形感知域' : node === 'B' ? '水耦合感知域' : '环境与安全域'
    const text = online
      ? `节点 ${node} 恢复组网：补传 ${cached} 帧缓存数据，${domainLabel}恢复刷新`
      : `节点 ${node} 离线：${domainLabel}数据冻结为末次有效值，网关进入缓存等待`
    const notices = this.noticeArr(prev.notices, online ? 'success' : 'warning', text, prev.time)
    this.commit({ ...prev, network, notices })
  }

  remoteArm(): boolean {
    const prev = this.snap
    if (prev.demo.active) return false
    if (prev.actuators.armed) return false
    const outputs = this.buildOutputs(prev.grading, prev.telemetry, prev.actuators, true, prev.tickCount)
    outputs.lastRemote = '布防 0x45'
    const notices = this.noticeArr(prev.notices, 'info', '遥控布防（NEC 0x45）：系统进入布防状态，联动逻辑生效')
    let network = this.appendCloud(
      prev.network,
      `${SIM.mqttTopic}/control`,
      '远程控制 · 布防',
      '值班人员通过红外遥控器（键值 0x45）布防，系统恢复联动',
      prev.grading.level,
    )
    if (!network.fourGOnline) network = { ...network }
    this.commit({ ...prev, actuators: outputs, notices, network })
    return true
  }

  remoteDisarm(resolveAll = false): boolean {
    const prev = this.snap
    if (prev.demo.active) return false
    if (!prev.actuators.armed && !resolveAll) return false
    const outputs = this.buildOutputs(prev.grading, prev.telemetry, prev.actuators, false, prev.tickCount)
    outputs.lastRemote = '撤防 0x46'
    const events: AlarmEvent[] = prev.events.map((e) => {
      if (e.handle_state === '待处理') {
        return {
          ...e,
          alarm_state: '已解除' as AlarmState,
          ...(resolveAll ? { handle_state: '已解除' as HandleState, handled_at: prev.time } : {}),
        }
      }
      return e
    })
    const notices = this.noticeArr(
      prev.notices,
      'info',
      resolveAll
        ? '遥控撤防（NEC 0x46）：声光消音、闸门抬杆、排水停止，事件处置闭环'
        : '遥控撤防（NEC 0x46）：声光报警解除，联动设备复位',
    )
    const network = this.appendCloud(
      prev.network,
      `${SIM.mqttTopic}/control`,
      resolveAll ? '远程控制 · 撤防并处置闭环' : '远程控制 · 撤防消音',
      '红外遥控器（键值 0x46）触发：buzzer/LED 关闭，闸门抬杆，排水泵停止',
      prev.grading.level,
    )
    this.commit({ ...prev, actuators: outputs, events, notices, network })
    return true
  }

  acknowledgeEvent(eventId: number): boolean {
    const prev = this.snap
    const idx = prev.events.findIndex((e) => e.event_id === eventId)
    if (idx < 0) return false
    const ev = prev.events[idx]
    if (ev.handle_state === '已解除') return false
    const updated: AlarmEvent = { ...ev, handle_state: '已解除', handled_at: prev.time, alarm_state: ev.alarm_state === '报警中' ? '报警中' : '已解除' }
    const events = prev.events.map((e, i) => (i === idx ? updated : e))
    const notices = this.noticeArr(prev.notices, 'success', `事件 #${eventId} 已由值班人员标记为处置完成`)
    this.commit({ ...prev, events, notices })
    return true
  }

  resolveAllPendingEvents(): void {
    const prev = this.snap
    let changed = 0
    const events = prev.events.map((e) => {
      if (e.handle_state === '待处理' && e.alarm_state === '已解除') {
        changed++
        return { ...e, handle_state: '已解除' as HandleState, handled_at: prev.time }
      }
      return e
    })
    if (!changed) return
    const notices = this.noticeArr(prev.notices, 'success', `已批量确认 ${changed} 条预警事件的处置闭环`)
    this.commit({ ...prev, events, notices })
  }

  setManualOverride(kind: 'gate' | 'pump', value: boolean | 'auto'): boolean {
    const prev = this.snap
    if (prev.demo.active) return false
    const base: ActuatorState = {
      ...prev.actuators,
      manualGate: kind === 'gate' ? (value === 'auto' ? null : value) : prev.actuators.manualGate,
      manualPump: kind === 'pump' ? (value === 'auto' ? null : value) : prev.actuators.manualPump,
    }
    const outputs = this.buildOutputs(prev.grading, prev.telemetry, base, prev.actuators.armed, prev.tickCount)
    outputs.lastRemote = '本地手动测试'
    const label = kind === 'gate' ? '警示闸门' : '排水泵'
    const stateText = value === 'auto' ? '恢复自动联动' : `${value ? (kind === 'gate' ? '强制关闭' : '强制启动') : kind === 'gate' ? '强制开启' : '强制停止'}（手动测试）`
    const notices = this.noticeArr(prev.notices, 'info', `手动测试：${label} → ${stateText}`)
    const network = this.appendCloud(
      prev.network,
      `${SIM.mqttTopic}/control`,
      `手动测试 · ${label}`,
      `现场手动操作：${label}${stateText}`,
      prev.grading.level,
    )
    this.commit({ ...prev, actuators: outputs, notices, network })
    return true
  }

  setExtension(key: ExtensionKey, on: boolean): void {
    const prev = this.snap
    if (prev.extensions[key] === on) return
    const extensions = { ...prev.extensions, [key]: on }
    this.extensions = extensions
    const meta = EXTENSION_META[key]
    const notices = this.noticeArr(
      prev.notices,
      on ? 'success' : 'info',
      on ? `${meta.label}：预留接口已模拟接入，${meta.desc}` : `${meta.label}：已断开，恢复预留未接入状态`,
    )
    this.commit({ ...prev, extensions, notices })
  }

  setThresholds(next: Thresholds): void {
    const prev = this.snap
    const sanitize = (v: number, fallback: number) => (Number.isFinite(v) && v > 0 ? v : fallback)
    const d = DEFAULT_THRESHOLDS
    const thresholds: Thresholds = {
      dispCum: sanitize(next.dispCum, d.dispCum),
      dispRate: sanitize(next.dispRate, d.dispRate),
      tilt: sanitize(next.tilt, d.tilt),
      soilRate: sanitize(next.soilRate, d.soilRate),
      soilHigh: clamp(sanitize(next.soilHigh, d.soilHigh), 0.1, 0.99),
      noise: sanitize(next.noise, d.noise),
      smoke: sanitize(next.smoke, d.smoke),
      air: sanitize(next.air, d.air),
      risk: clamp(sanitize(next.risk, d.risk), 0.05, 0.99),
      forecastWinH: clamp(sanitize(next.forecastWinH, d.forecastWinH), 1, 24),
      forecastHorizonH: clamp(sanitize(next.forecastHorizonH, d.forecastHorizonH), 1, 72),
      weights: {
        disp: sanitize(next.weights.disp, d.weights.disp),
        water: sanitize(next.weights.water, d.weights.water),
        env: sanitize(next.weights.env, d.weights.env),
        human: sanitize(next.weights.human, d.weights.human),
      },
    }
    this.thresholds = thresholds
    const forecastStats = backtestForecast(prev.history, thresholds)
    const notices = this.noticeArr(prev.notices, 'info', '阈值与权重已下发至边缘主控，将在下一观测周期生效')
    const network = this.appendCloud(
      prev.network,
      `${SIM.mqttTopic}/control`,
      '远程配置 · 阈值/权重更新',
      `累计 ${thresholds.dispCum}mm · 速率 ${thresholds.dispRate}mm/h · 倾角 ${thresholds.tilt}° · 含水率速率 ${thresholds.soilRate}/h · 风险指数 ${thresholds.risk}`,
      -1,
    )
    this.commit({ ...prev, thresholds, forecastStats, notices, network })
  }

  resetThresholds(): void {
    this.setThresholds(cloneThresholds(DEFAULT_THRESHOLDS))
  }
}

export const engine = new PitGuardEngine()
export { RAIN_TARGET }
