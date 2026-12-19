import { CSV_COLUMNS, DEFAULT_THRESHOLDS, DOMAIN_META, SIM } from '../config'
import type {
  AlarmEvent,
  ForecastFactor,
  ForecastStats,
  Grading,
  Level,
  Sample,
  Thresholds,
} from './types'

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function mean(arr: number[]): number {
  if (!arr.length) return 0
  let s = 0
  for (const v of arr) s += v
  return s / arr.length
}

export function round(v: number, digits = 2): number {
  const p = Math.pow(10, digits)
  return Math.round(v * p) / p
}

// deterministic PRNG for seeded history and ambient jitter
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------------------
// time formatting (simulation clock is treated as site local time stored in UTC)
// ---------------------------------------------------------------------------

export function formatClock(t: number, seconds = false): string {
  const d = new Date(t)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  if (!seconds) return `${hh}:${mm}`
  const ss = String(d.getUTCSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export function formatDate(t: number): string {
  const d = new Date(t)
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${d.getUTCFullYear()}-${m}-${day}`
}

export function formatDateTime(t: number, seconds = false): string {
  return `${formatDate(t)} ${formatClock(t, seconds)}`
}

export function formatShortTime(t: number): string {
  const d = new Date(t)
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${m}-${day} ${formatClock(t)}`
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m ${String(s).padStart(2, '0')}s`
}

// ---------------------------------------------------------------------------
// statistics helpers
// ---------------------------------------------------------------------------

export function olsSlopePerHour(values: number[], stepMinutes = 10): number {
  const n = values.length
  if (n < 2) return 0
  const xm = (n - 1) / 2
  const ym = mean(values)
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    const dx = i - xm
    num += dx * (values[i] - ym)
    den += dx * dx
  }
  if (den === 0) return 0
  return (num / den) * (60 / stepMinutes)
}

export function pearson(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return 0
  const xm = mean(xs.slice(0, n))
  const ym = mean(ys.slice(0, n))
  let num = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < n; i++) {
    const a = xs[i] - xm
    const b = ys[i] - ym
    num += a * b
    dx += a * a
    dy += b * b
  }
  const den = Math.sqrt(dx * dy)
  if (den === 0) return 0
  return num / den
}

// ---------------------------------------------------------------------------
// environment & risk index (thresholds / weights follow the document code)
// ---------------------------------------------------------------------------

export function computeEnvScore(noise: number, smoke: number, air: number): number {
  const noiseScore = clamp((noise - 45) / 35, 0, 1)
  const smokeScore = clamp(smoke / 0.22, 0, 1)
  const airScore = clamp(air / 1.0, 0, 1)
  return Math.max(noiseScore, smokeScore, airScore)
}

export function computeRiskIndex(
  dispCum: number,
  soil: number,
  envScore: number,
  human: boolean,
  T: Thresholds,
): number {
  // R = 0.45·min(|disp|/30,1) + 0.25·min(soil,1) + 0.15·min(env,1) + 0.15·human
  const w = T.weights
  const r =
    w.disp * clamp(Math.abs(dispCum) / T.dispCum, 0, 1) +
    w.water * clamp(soil, 0, 1) +
    w.env * clamp(envScore, 0, 1) +
    w.human * (human ? 1 : 0)
  return clamp(r, 0, 1)
}

export function envFlags(
  noise: number,
  smoke: number,
  air: number,
  T: Thresholds,
): { exceeded: boolean; near: boolean; ratios: { noise: number; smoke: number; air: number } } {
  const ratios = {
    noise: noise / Math.max(1e-6, T.noise),
    smoke: smoke / Math.max(1e-6, T.smoke),
    air: air / Math.max(1e-6, T.air),
  }
  const maxRatio = Math.max(ratios.noise, ratios.smoke, ratios.air)
  return { exceeded: maxRatio >= 1, near: maxRatio >= 0.9, ratios }
}

export interface GradeInput {
  dispCum: number
  dispRate: number
  tilt: number
  soil: number
  soilRate: number
  noise: number
  smoke: number
  air: number
  pirActive: boolean
  aiConfirmed: boolean
  beamBlocked: boolean
  extIrBlocked: boolean
  extIrEnabled: boolean
}

export interface GradeOutput {
  rawLevel: Level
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
}

export function gradeRaw(f: GradeInput, T: Thresholds): GradeOutput {
  const envScore = computeEnvScore(f.noise, f.smoke, f.air)
  const env = envFlags(f.noise, f.smoke, f.air, T)
  const riskIndex = computeRiskIndex(f.dispCum, f.soil, envScore, f.pirActive || f.aiConfirmed, T)
  const overCum = f.dispCum >= T.dispCum
  const overRate = f.dispRate >= T.dispRate
  const burstRate = f.dispRate >= 2 * T.dispRate
  const overTilt = f.tilt >= T.tilt
  const soilRapid = f.soilRate >= T.soilRate
  const soilRapidUp = soilRapid && f.dispRate >= Math.max(1.2, T.dispRate * 0.4)
  const soilHigh = f.soil >= T.soilHigh
  // AI + IoT dual confirmation: PIR trigger AND AI confirmation
  const intruderDual = f.pirActive && f.aiConfirmed
  const edgeOpen = f.beamBlocked || (f.extIrEnabled && f.extIrBlocked)

  const triggers: string[] = []
  if (overCum) triggers.push('累计位移超限')
  if (overRate) triggers.push('位移速率超限')
  if (burstRate) triggers.push('速率突增（≥2×阈值）')
  if (overTilt) triggers.push('支护倾角超限')
  if (soilRapidUp) triggers.push('含水率快速上升 + 位移速率增大')
  if (f.pirActive && f.aiConfirmed) triggers.push('人员闯入（PIR + AI 双确认）')
  if (intruderDual && edgeOpen) triggers.push('临边越线（AI 确认 + 红外对射遮挡）')
  if (env.exceeded) {
    const parts: string[] = []
    if (env.ratios.noise >= 1) parts.push(`噪声 ${f.noise.toFixed(1)} dB`)
    if (env.ratios.smoke >= 1) parts.push(`烟雾 ${f.smoke.toFixed(2)} %obs/m`)
    if (env.ratios.air >= 1) parts.push(`空气指数 ${f.air.toFixed(2)}`)
    triggers.push(`环境指标超限（${parts.join(' / ')}）`)
  }
  if (soilRapid && !triggers.some((t) => t.includes('含水率'))) triggers.push('含水率快速上升')
  if (env.near && !env.exceeded) triggers.push('环境指标逼近限值')
  if (riskIndex > T.risk && triggers.length === 0) triggers.push(`综合风险指数升高（${riskIndex.toFixed(2)}）`)

  // ---- grading code (document image9) ----
  let rawLevel: Level = 0
  if ((overCum && overRate) || burstRate || (overTilt && soilHigh) || (intruderDual && edgeOpen)) {
    rawLevel = 3
  } else if (overCum || overRate || overTilt || intruderDual || env.exceeded || soilRapidUp) {
    rawLevel = 2
  } else if (riskIndex > T.risk || env.near) {
    rawLevel = 1
  }

  const reasons: string[] = []
  if (rawLevel === 3) {
    if (overCum && overRate) reasons.push(`累计位移 ${f.dispCum.toFixed(1)} mm 且速率 ${f.dispRate.toFixed(2)} mm/h 双控叠加`)
    if (burstRate) reasons.push(`位移速率达到 ${f.dispRate.toFixed(2)} mm/h ≥ 2×阈值`)
    if (overTilt && soilHigh) reasons.push(`倾角 ${f.tilt.toFixed(2)}° 超限且含水率 ${(f.soil * 100).toFixed(0)}% > ${(T.soilHigh * 100).toFixed(0)}%`)
    if (intruderDual && edgeOpen) reasons.push('人员闯入经 PIR + AI 双确认，且临边红外对射被遮挡')
  } else if (rawLevel === 2) {
    if (overCum) reasons.push(`累计位移 ${f.dispCum.toFixed(1)} mm ≥ ${T.dispCum.toFixed(0)} mm`)
    if (overRate) reasons.push(`位移速率 ${f.dispRate.toFixed(2)} mm/h ≥ ${T.dispRate.toFixed(1)} mm/h`)
    if (overTilt) reasons.push(`倾角 ${f.tilt.toFixed(2)}° ≥ ${T.tilt.toFixed(1)}°`)
    if (intruderDual) reasons.push('人员闯入双确认成立（PIR + AI 视频）')
    if (soilRapidUp) reasons.push(`含水率上升 ${f.soilRate.toFixed(2)}/h 且位移速率增大`)
    if (env.exceeded) {
      if (env.ratios.noise >= 1) reasons.push(`噪声 ${f.noise.toFixed(1)} dB ≥ ${T.noise} dB`)
      if (env.ratios.smoke >= 1) reasons.push(`烟雾 ${f.smoke.toFixed(2)} %obs/m ≥ ${T.smoke}`)
      if (env.ratios.air >= 1) reasons.push(`空气质量指数 ${f.air.toFixed(2)} ≥ ${T.air}`)
    }
  } else if (rawLevel === 1) {
    if (riskIndex > T.risk) reasons.push(`综合风险指数 ${riskIndex.toFixed(2)} > ${T.risk.toFixed(2)}`)
    if (env.near) reasons.push('环境指标进入限值 90% 区间')
    if (soilRapid) reasons.push(`含水率上升速率 ${f.soilRate.toFixed(2)}/h ≥ ${T.soilRate}/h`)
  } else {
    reasons.push('全部指标处于安全区间')
  }

  return {
    rawLevel,
    riskIndex,
    envScore,
    envExceeded: env.exceeded,
    envNear: env.near,
    triggers,
    reasons,
    overCum,
    overRate,
    burstRate,
    overTilt,
    soilRapid,
    soilRapidUp,
    intruderDual,
    edgeOpen,
  }
}

// ---------------------------------------------------------------------------
// sliding-window regression forecast (document image10)
// ---------------------------------------------------------------------------

export function predictFromWindow(
  window: { dispCum: number; soil: number; rain: number }[],
  T: Thresholds,
): { predictedRate: number; predictedLevel: 0 | 2 | 3; factors: ForecastFactor } {
  const n = window.length
  if (n < 2) {
    return {
      predictedRate: 0,
      predictedLevel: 0,
      factors: { dispTrend: 0, rainAvg: 0, soilTrend: 0, coupled: 1 },
    }
  }
  const dispTrend = Math.max(0, olsSlopePerHour(window.map((s) => s.dispCum)))
  const soilTrend = olsSlopePerHour(window.map((s) => s.soil))
  const rainRecent = window.slice(-6).map((s) => s.rain)
  const rainAvg = mean(rainRecent)
  // coupled = max(0, 1 + 0.5*min(rain_rate(10mm/h scale), 2) + 2*max(soil_trend, 0))
  const rainTerm = 0.5 * Math.min(rainAvg / 10, 2)
  const coupled = Math.max(0, 1 + rainTerm + 2 * Math.max(soilTrend, 0))
  const predictedRate = Math.max(0, dispTrend * coupled)
  let predictedLevel: 0 | 2 | 3 = 0
  if (predictedRate >= 2 * T.dispRate) predictedLevel = 3
  else if (predictedRate >= T.dispRate) predictedLevel = 2
  return {
    predictedRate,
    predictedLevel,
    factors: { dispTrend, rainAvg, soilTrend, coupled },
  }
}

export function computeForecast(
  history: Sample[],
  T: Thresholds,
): { predictedRate: number; predictedLevel: 0 | 2 | 3; factors: ForecastFactor; windowTicks: number } {
  const winTicks = Math.max(6, Math.round(T.forecastWinH * 6))
  const w = history.slice(-winTicks).map((s) => ({ dispCum: s.dispCum, soil: s.soil, rain: s.rain }))
  const r = predictFromWindow(w, T)
  return { ...r, windowTicks: winTicks }
}

export function backtestForecast(samples: Sample[], T: Thresholds): ForecastStats {
  const n = samples.length
  if (n < 8) {
    return { hits: 0, misses: 0, hitRate: 0, avgLeadMin: 0, falseRate: 0, samples: 0 }
  }
  const winTicks = Math.max(6, Math.round(T.forecastWinH * 6))
  const lookahead = 12 // verify "alarm-level rate in the next 2 h" (simulation time)
  let hits = 0
  let misses = 0
  // verification horizon is 12 ticks; for the most recent ticks use whatever is available
  const lastVerifiable = n - 1 - lookahead
  const startIdx = Math.min(winTicks + 1, lastVerifiable)
  for (let i = Math.max(0, startIdx); i <= lastVerifiable; i++) {
    const f = predictFromWindow(samples.slice(Math.max(0, i - winTicks + 1), i + 1), T)
    const predAlarm = f.predictedLevel >= 2
    let actualAlarm = false
    for (let j = i + 1; j <= Math.min(n - 1, i + lookahead); j++) {
      if (samples[j].dispRate >= T.dispRate) {
        actualAlarm = true
        break
      }
    }
    if (predAlarm === actualAlarm) hits++
    else misses++
  }

  // lead time: each actual onset (rate crossing threshold after a quiet stretch) vs first prior alarm forecast
  const quiet = Math.max(6, Math.round(T.dispRate > 0 ? 12 : 12))
  const leadTimes: number[] = []
  for (let i = quiet; i < n; i++) {
    const crossed = samples[i].dispRate >= T.dispRate && samples.slice(i - quiet, i).every((s) => s.dispRate < T.dispRate)
    if (!crossed) continue
    // start of the forecast run (≥ level 2, tolerating a single-tick dip) that preceded this crossing
    if (i > 0 && samples[i - 1].predLevel >= 2) {
      let j = i - 1
      while (j - 1 >= 0 && i - j < 144) {
        if (samples[j - 1].predLevel >= 2) j--
        else if (j - 2 >= 0 && samples[j - 2].predLevel >= 2) j -= 2
        else break
      }
      leadTimes.push((samples[i].t - samples[j].t) / 60000)
    }
  }
  const total = hits + misses
  return {
    hits,
    misses,
    hitRate: total ? hits / total : 0,
    avgLeadMin: leadTimes.length ? mean(leadTimes) : 0,
    falseRate: total ? misses / total : 0,
    samples: total,
  }
}

// ---------------------------------------------------------------------------
// seeded 96 h history (576 ticks × 10 min), including two rainfall events
// ---------------------------------------------------------------------------

export const BASELINE = {
  dispCum: 23.4,
  dispRate: 0.55,
  settle: 6.8,
  tilt: 0.48,
  tiltBuilding: 0.21,
  soil: 0.44,
  temp: 27.68,
  humidity: 62.5,
  noise: 60.8,
  smoke: 0.055,
  air: 0.3,
  waterLevel: 0.16,
  rain: 0,
}

export function seedRainAt(tick: number): number {
  // two rain events before the live start: 60–55 h ago (peak 20 mm/h) and 27–22 h ago (peak 14 mm/h)
  const s1 = tick >= -360 && tick <= -329 ? Math.pow(Math.sin((Math.PI * (tick + 360)) / 31), 1.2) * 20 : 0
  const s2 = tick >= -160 && tick <= -131 ? Math.pow(Math.sin((Math.PI * (tick + 160)) / 29), 1.2) * 14 : 0
  const s3 = tick >= -72 && tick <= -66 ? Math.pow(Math.sin((Math.PI * (tick + 72)) / 6), 1.2) * 3.2 : 0
  // short shower accompanying the historic deformation spell so the coupled forecast can lead the crossing
  const s4 = tick >= -466 && tick <= -356 ? Math.pow(Math.sin((Math.PI * (tick + 466)) / 111), 1.2) * 22 : 0
  return s1 + s2 + s3 + s4
}

export function generateSeedHistory(): Sample[] {
  const ticks = SIM.seedTicks
  const rand = mulberry32(SIM.seed)
  const jitter = () => (rand() - 0.5) * 2
  const soilSeries: number[] = []
  const rateSeries: number[] = []
  const rainSeries: number[] = []
  const tempSeries: number[] = []
  const humiditySeries: number[] = []
  const noiseSeries: number[] = []
  const smokeSeries: number[] = []
  const airSeries: number[] = []
  const tiltSeries: number[] = []
  const waterSeries: number[] = []

  let soil = BASELINE.soil
  let rate = BASELINE.dispRate
  for (let i = -ticks; i <= -1; i++) {
    const t = SIM.baseTime + i * SIM.tickMs
    const hour = ((t / 3600000) % 24 + 24) % 24
    const rain = Math.max(0, seedRainAt(i) + (seedRainAt(i) > 0.5 ? jitter() * 0.4 : 0))
    const rainNorm = clamp(rain / 22, 0, 1)
    // historic accelerated-deformation spell ~74–44 h before live start (slow creep under long rainfall)
    const burst = i >= -470 && i <= -290 ? Math.pow(Math.sin((Math.PI * (i + 470)) / 181), 1.15) : 0
    const soilTarget = BASELINE.soil + 0.42 * Math.pow(rainNorm, 0.85) + 0.05 * burst
    soil += (soilTarget - soil) * 0.105 + jitter() * 0.0012
    soil = clamp(soil, 0.3, 0.95)
    const rateTarget = BASELINE.dispRate + 0.55 * Math.max(0, soil - 0.47) + 2.0 * Math.pow(Math.max(0, soil - 0.58), 1.3) + 2.8 * burst
    rate += (rateTarget - rate) * 0.25 + jitter() * 0.012
    rate = Math.max(0.2, rate)

    const work = hour >= 8 && hour < 18
    const circ = Math.cos(((hour - 15) / 24) * Math.PI * 2)
    const temp = 24.4 + 3.4 * circ - 2.8 * rainNorm + jitter() * 0.25
    const humidity = clamp(68.8 - 6.5 * circ + 20 * rainNorm + (soil - BASELINE.soil) * 16 + jitter() * 0.8, 35, 97)
    const noise = (work ? 60.8 + 0.5 * rainNorm : 52.2) + jitter() * 0.7
    const smoke = Math.max(0.02, BASELINE.smoke + 0.006 * Math.sin(i * 0.13) + jitter() * 0.004)
    const air = Math.max(0.12, BASELINE.air + 0.025 * Math.sin(i * 0.05 + 0.7) + jitter() * 0.012)
    const tilt = BASELINE.tilt + 0.05 * Math.sin(i * 0.07) + jitter() * 0.018 + (soil - BASELINE.soil) * 0.32
    const water = clamp(BASELINE.waterLevel + 0.06 * rainNorm + 0.008 * Math.sin(i * 0.11), 0.08, 0.9)

    soilSeries.push(soil)
    rainSeries.push(rain)
    rateSeries.push(rate)
    tempSeries.push(temp)
    humiditySeries.push(humidity)
    noiseSeries.push(noise)
    smokeSeries.push(clamp(smoke, 0, 1))
    airSeries.push(clamp(air, 0, 1))
    tiltSeries.push(tilt)
    waterSeries.push(water)
  }

  // integrate rate into cumulative displacement, anchored so live start equals BASELINE.dispCum
  const increments = rateSeries.map((r) => r / 6)
  const totalInc = increments.reduce((a, b) => a + b, 0)
  let cum = BASELINE.dispCum - totalInc
  let settle = BASELINE.settle - totalInc * 0.68

  const samples: Sample[] = []
  let prevSoil = BASELINE.soil
  for (let k = 0; k < ticks; k++) {
    const i = -ticks + k
    const t = SIM.baseTime + i * SIM.tickMs
    const soilNow = soilSeries[k]
    cum += increments[k]
    settle += increments[k] * 0.68
    const soilRate = (soilNow - prevSoil) * 6
    prevSoil = soilNow
    const noise = noiseSeries[k]
    const smoke = smokeSeries[k]
    const air = airSeries[k]
    const envScore = computeEnvScore(noise, smoke, air)
    const risk = computeRiskIndex(cum, soilNow, envScore, false, DEFAULT_THRESHOLDS)
    const env = envFlags(noise, smoke, air, DEFAULT_THRESHOLDS)
    let level: Level = 0
    if (rateSeries[k] >= DEFAULT_THRESHOLDS.dispRate || cum >= DEFAULT_THRESHOLDS.dispCum || env.exceeded) level = 2
    else if (risk > DEFAULT_THRESHOLDS.risk || env.near) level = 1
    samples.push({
      t,
      dispCum: cum,
      dispRate: rateSeries[k],
      settle,
      tilt: tiltSeries[k],
      rain: rainSeries[k],
      soil: soilNow,
      soilRate,
      temp: tempSeries[k],
      humidity: humiditySeries[k],
      noise,
      smoke,
      air,
      envScore,
      waterLevel: waterSeries[k],
      risk,
      level,
      intruder: 0,
      predRate: 0,
      predLevel: 0,
    })
  }

  // forecast pass over the seeded history
  const winTicks = SIM.forecastWindowTicks
  for (let i = 0; i < samples.length; i++) {
    const start = Math.max(0, i - winTicks + 1)
    const w = samples.slice(start, i + 1).map((s) => ({ dispCum: s.dispCum, soil: s.soil, rain: s.rain }))
    const f = predictFromWindow(w, DEFAULT_THRESHOLDS)
    samples[i].predRate = f.predictedRate
    samples[i].predLevel = f.predictedLevel
  }
  return samples
}

// fill grading forecast fields into a grading object
export function applyForecastToGrading(
  grading: Grading,
  history: Sample[],
  T: Thresholds,
): { grading: Grading; forecast: { predictedRate: number; predictedLevel: 0 | 2 | 3 } } {
  const f = computeForecast(history, T)
  const next: Grading = {
    ...grading,
    predictedRate: f.predictedRate,
    predictedLevel: f.predictedLevel,
    forecast: f.factors,
    reasons: [...grading.reasons],
  }
  return { grading: next, forecast: { predictedRate: f.predictedRate, predictedLevel: f.predictedLevel } }
}

// ---------------------------------------------------------------------------
// lag correlation & event analytics
// ---------------------------------------------------------------------------

export function lagCorrelation(
  samples: Sample[],
  xKey: 'rain' | 'soil' | 'dispRate' | 'dispCum' | 'noise',
  yKey: 'rain' | 'soil' | 'dispRate' | 'dispCum' | 'noise',
  lagHours: number,
  tailTicks = 864,
): number {
  const n = samples.length
  const lagSteps = Math.round(lagHours * 6)
  const start = Math.max(lagSteps, n - tailTicks)
  if (n - start < 12) return 0
  const xs: number[] = []
  const ys: number[] = []
  for (let i = start; i < n; i++) {
    xs.push(samples[i - lagSteps][xKey])
    ys.push(samples[i][yKey])
  }
  return pearson(xs, ys)
}

export function correlationMatrix(samples: Sample[], lags: number[], tailTicks = 864) {
  return lags.map((lag) => ({
    lag,
    label: `${lag}h`,
    rainSoil: lagCorrelation(samples, 'rain', 'soil', lag, tailTicks),
    rainDisp: lagCorrelation(samples, 'rain', 'dispRate', lag, tailTicks),
    soilDisp: lagCorrelation(samples, 'soil', 'dispRate', lag, tailTicks),
    rainRise: lagCorrelation(samples, 'rain', 'dispCum', lag, tailTicks),
  }))
}

export interface EventStats {
  total: number
  active: number
  handled: number
  byLevel: { level: number; name: string; count: number; color: string }[]
  byZone: { zone: string; count: number }[]
  byPeriod: { period: string; count: number }[]
  byTrigger: { trigger: string; count: number }[]
  dual: { name: string; value: number; color: string }[]
  avgResponseMin: number
}

const ZONE_OF_AREA: Record<string, string> = {
  'north-pit': '北侧监测区',
  'north-ground': '北侧监测区',
  'north-building': '北侧监测区',
  'gate-east': '东侧临防区',
  'edge-east': '东侧临防区',
  'env-site': '场界环境区',
  gateway: '值班室网关',
}

export function eventZone(ev: AlarmEvent): string {
  return ZONE_OF_AREA[ev.area_id] ?? '其他区域'
}

const TRIGGER_CLASSES: { key: string; match: RegExp }[] = [
  { key: '位移速率', match: /速率/ },
  { key: '累计位移', match: /累计/ },
  { key: '倾角', match: /倾角/ },
  { key: '含水率', match: /含水率/ },
  { key: '人员闯入', match: /人员闯入/ },
  { key: '临边越界', match: /临边/ },
  { key: '环境超限', match: /环境|噪声|烟雾|空气/ },
  { key: '风险指数', match: /风险指数/ },
]

export function computeEventStats(events: AlarmEvent[]): EventStats {
  const total = events.length
  const active = events.filter((e) => e.alarm_state === '报警中').length
  const handled = events.filter((e) => e.handle_state === '已解除').length
  const levelMeta = [
    { level: 1, name: '一级预警', color: '#f0c56c' },
    { level: 2, name: '二级预警', color: '#ef9860' },
    { level: 3, name: '三级预警', color: '#ee7169' },
  ]
  const byLevel = levelMeta.map((m) => ({
    ...m,
    count: events.filter((e) => e.warning_level === m.level).length,
  }))
  const zoneCounts = new Map<string, number>()
  const periodCounts = new Map<string, number>()
  const triggerCounts = new Map<string, number>()
  for (const ev of events) {
    const zone = eventZone(ev)
    zoneCounts.set(zone, (zoneCounts.get(zone) ?? 0) + 1)
    const d = new Date(ev.event_time)
    const startH = Math.floor(d.getUTCHours() / 2) * 2
    const label = `${String(startH).padStart(2, '0')}:00–${String((startH + 2) % 24).padStart(2, '0')}:00`
    const pKey = `${formatDate(ev.event_time).slice(5)} ${label}`
    periodCounts.set(pKey, (periodCounts.get(pKey) ?? 0) + 1)
    const joined = ev.triggers.join('|')
    for (const cls of TRIGGER_CLASSES) {
      if (cls.match.test(joined)) triggerCounts.set(cls.key, (triggerCounts.get(cls.key) ?? 0) + 1)
    }
  }
  const byZone = Array.from(zoneCounts.entries())
    .map(([zone, count]) => ({ zone, count }))
    .sort((a, b) => b.count - a.count)
  const byPeriod = Array.from(periodCounts.entries())
    .map(([period, count]) => ({ period, count }))
    .sort((a, b) => (a.period < b.period ? -1 : 1))
  const byTrigger = Array.from(triggerCounts.entries())
    .map(([trigger, count]) => ({ trigger, count }))
    .sort((a, b) => b.count - a.count)

  // 双控预警结构：累计型 / 速率型 / 双控叠加 / 多参数与风险
  let cumOnly = 0
  let rateOnly = 0
  let both = 0
  let other = 0
  for (const ev of events) {
    const hasCum = ev.disp_mm >= DEFAULT_THRESHOLDS.dispCum
    const hasRate = ev.disp_rate >= DEFAULT_THRESHOLDS.dispRate
    const t = ev.triggers.join('|')
    const cumFlag = hasCum || /累计/.test(t)
    const rateFlag = hasRate || /速率/.test(t)
    if (cumFlag && rateFlag) both++
    else if (cumFlag) cumOnly++
    else if (rateFlag) rateOnly++
    else other++
  }
  const dual = total
    ? [
        { name: '累计型触发', value: cumOnly, color: '#e6a56f' },
        { name: '速率型触发', value: rateOnly, color: '#5cc7d4' },
        { name: '累计+速率双控', value: both, color: '#ee7169' },
        { name: '多参数/风险指数', value: other, color: '#b79be8' },
      ].filter((x) => x.value > 0)
    : []

  const resolved = events.filter((e) => e.handled_at)
  const avgResponseMin = resolved.length
    ? mean(resolved.map((e) => (e.handled_at! - e.event_time) / 60000))
    : 0

  return { total, active, handled, byLevel, byZone, byPeriod, byTrigger, dual, avgResponseMin }
}

export function aiConfirmMetrics(ai: { pirTriggers: number; aiConfirmed: number; filtered: number }) {
  const triggers = Math.max(0, ai.pirTriggers)
  const confirmed = ai.aiConfirmed
  const filtered = ai.filtered
  const reduction = triggers > 0 ? clamp((triggers - confirmed) / triggers, 0, 1) : 0
  const confirmRate = triggers > 0 ? confirmed / triggers : 0
  return { triggers, confirmed, filtered, reduction, confirmRate }
}

// ---------------------------------------------------------------------------
// CSV export (Table 3 fields + triggers/summary/source)
// ---------------------------------------------------------------------------

function csvCell(v: unknown): string {
  const s = String(v ?? '')
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function eventsToCsv(events: AlarmEvent[]): string {
  const header = [...CSV_COLUMNS, 'triggers', 'summary', 'source', 'handled_at']
  const lines = [header.join(',')]
  for (const ev of events) {
    const cells = header.map((key) => {
      if (key === 'event_time') return csvCell(formatDateTime(ev.event_time, true))
      if (key === 'triggers') return csvCell(ev.triggers.join(' / '))
      if (key === 'handled_at') return csvCell(ev.handled_at ? formatDateTime(ev.handled_at, true) : '')
      const val = (ev as unknown as Record<string, unknown>)[key as string]
      return csvCell(typeof val === 'number' ? round(val, 2) : val)
    })
    lines.push(cells.join(','))
  }
  return lines.join('\r\n')
}

export function domainColor(domain: keyof typeof DOMAIN_META): string {
  return DOMAIN_META[domain]?.color ?? '#8b9aa5'
}
