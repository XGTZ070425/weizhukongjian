import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  PitGuardEngine,
  RAIN_TARGET,
} from '../src/simulation/engine'
import {
  DEFAULT_THRESHOLDS,
  DEVICES,
  DEVICE_ALIAS,
  DEVICE_MAP,
  CAMERA_IDS,
  ENABLED_DEVICE_IDS,
  DEMO_STAGES,
  DEMO_TOTAL_TICKS,
  EXTENSION_META,
  SIM,
  SIM_SPEEDS,
  BRAND,
} from '../src/config'
import { DEMO_DONE_NARRATION, DEMO_NARRATION, narrationForStage } from '../src/utils/narration'
import { DEFAULT_SOUND_PREFS } from '../src/utils/sound'
import {
  gradeRaw,
  computeEnvScore,
  computeRiskIndex,
  computeForecast,
  computeEventStats,
  aiConfirmMetrics,
  eventsToCsv,
  type GradeInput,
} from '../src/simulation/analytics'
import type { Sample, Thresholds } from '../src/simulation/types'
import { readingFor } from '../src/utils/deviceValue'

const T = DEFAULT_THRESHOLDS
const TICK = SIM.tickMs

function close(actual: number, expected: number, eps = 1e-6, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ?? 'value'}: expected ${actual} ≈ ${expected} (±${eps})`,
  )
}

function run(e: PitGuardEngine, n: number) {
  for (let i = 0; i < n; i++) e.step()
  return e.getSnapshot()
}

const baseInput: GradeInput = {
  dispCum: 10,
  dispRate: 0.5,
  tilt: 0.3,
  soil: 0.4,
  soilRate: 0,
  noise: 50,
  smoke: 0.03,
  air: 0.2,
  pirActive: false,
  aiConfirmed: false,
  beamBlocked: false,
  extIrBlocked: false,
  extIrEnabled: false,
}

function grade(over: Partial<GradeInput>, thr: Thresholds = T) {
  return gradeRaw({ ...baseInput, ...over }, thr)
}

function synthSample(i: number, cum: number, soil: number, rain: number): Sample {
  return {
    t: SIM.baseTime + i * TICK,
    dispCum: cum,
    dispRate: 0.5,
    settle: 0,
    tilt: 0,
    rain,
    soil,
    soilRate: 0,
    temp: 25,
    humidity: 60,
    noise: 55,
    smoke: 0.03,
    air: 0.2,
    envScore: 0.2,
    waterLevel: 0.1,
    risk: 0.2,
    level: 0,
    intruder: 0,
    predRate: 0,
    predLevel: 0,
  }
}

// ---------------------------------------------------------------------------
// A. 初始快照与设备台账
// ---------------------------------------------------------------------------

describe('初始快照', () => {
  it('72 h 种子历史、基线遥测与默认阈值', () => {
    const e = new PitGuardEngine()
    const s = e.getSnapshot()
    assert.equal(s.time, SIM.baseTime)
    assert.equal(s.tickCount, 0)
    assert.equal(s.history.length, SIM.seedTicks)
    assert.equal(s.paused, false)
    assert.equal(s.speed, 1)

    assert.equal(s.grading.level, 0)
    assert.equal(s.grading.rawLevel, 0)
    assert.equal(s.grading.holdActive, false)
    close(s.grading.riskIndex, 0.5287142857142857, 1e-9, '初始风险指数')
    assert.equal(s.grading.predictedLevel, 0)
    close(s.grading.predictedRate, 0.5486245049604908, 1e-9, '初始预测速率')

    const t = s.telemetry
    close(t.dispCum, 23.4, 0.02, '累计位移')
    close(t.soil, 0.44, 1e-9)
    close(t.tilt, 0.48, 1e-9)
    assert.equal(t.rain, 0)
    close(t.noise, 60.8, 1e-9)
    close(t.smoke, 0.055, 1e-9)
    close(t.air, 0.3, 1e-9)
    close(t.envScore, 0.45142857142857135, 1e-9)
    assert.equal(t.intruderState, 'none')

    assert.deepEqual(s.thresholds, T)
    assert.deepEqual(s.extensions, {
      thermistor: false,
      photoresistor: false,
      vibration: false,
      irRedundant: false,
    })
    assert.deepEqual(s.scenario, {
      rain: false,
      dispAccel: false,
      tilt: false,
      env: false,
      intruder: false,
    })
    assert.equal(s.events.length, 0)
    assert.deepEqual(s.aiStats, { pirTriggers: 0, aiConfirmed: 0, filtered: 0, captures: 0 })
  })

  it('初始回测统计与网络/执行器基线', () => {
    const e = new PitGuardEngine()
    const s = e.getSnapshot()
    assert.equal(s.forecastStats.hits, 510)
    assert.equal(s.forecastStats.misses, 17)
    assert.equal(s.forecastStats.samples, 527)
    close(s.forecastStats.hitRate, 510 / 527, 1e-9, '回测命中率')
    close(s.forecastStats.avgLeadMin, 90, 1e-9, '平均提前量')
    close(s.forecastStats.falseRate, 17 / 527, 1e-9, '误报率')

    assert.equal(s.actuators.armed, true)
    assert.equal(s.actuators.gateClosed, false)
    assert.equal(s.actuators.pumpOn, false)
    assert.equal(s.actuators.relayOn, false)
    assert.equal(s.actuators.lightLevel, 0)
    assert.equal(s.actuators.buzzerLevel, 0)
    assert.equal(s.actuators.aiCaptures, 0)
    assert.equal(s.actuators.manualGate, null)
    assert.equal(s.actuators.manualPump, null)

    assert.equal(s.network.fourGOnline, true)
    assert.equal(s.network.mqttOnline, true)
    assert.equal(s.network.cloudConnected, true)
    assert.equal(s.network.published, 0)
    assert.equal(s.network.flushed, 0)
    assert.equal(s.network.pendingCache, 0)
    assert.equal(s.network.messages.length, 0)
    assert.deepEqual(s.network.nodes, {
      A: { online: true, rssi: -62, cached: 0 },
      B: { online: true, rssi: -68, cached: 0 },
      C: { online: true, rssi: -71, cached: 0 },
    })
  })

  it('声音分路音量默认值：主音量总控，环境声 / 警报声 / 讲解音量独立', () => {
    assert.equal(DEFAULT_SOUND_PREFS.enabled, false)
    assert.equal(DEFAULT_SOUND_PREFS.volume, 0.8)
    assert.equal(DEFAULT_SOUND_PREFS.envVolume, 1)
    assert.equal(DEFAULT_SOUND_PREFS.alarmVolume, 1)
    assert.equal(DEFAULT_SOUND_PREFS.narrVolume, 1)
    assert.equal(DEFAULT_SOUND_PREFS.envOn, true)
    assert.equal(DEFAULT_SOUND_PREFS.alarmOn, true)
    assert.equal(DEFAULT_SOUND_PREFS.narrOn, true)
  })

  it('演示声明与演练阶段定义', () => {
    assert.equal(BRAND.name, '纬筑空间')
    assert.equal(BRAND.latin, 'PITGUARD')
    assert.match(BRAND.demoNotice, /数字孪生演示/)
    assert.match(BRAND.demoNotice, /仿真数据/)
    assert.equal(RAIN_TARGET, 22)
    assert.equal(DEMO_STAGES.length, 8)
    assert.equal(DEMO_TOTAL_TICKS, 29)
    assert.equal(DEMO_STAGES[0].from, 1)
    assert.equal(DEMO_STAGES[DEMO_STAGES.length - 1].to, 29)
    assert.equal(DEMO_STAGES[DEMO_STAGES.length - 1].finish, true)
  })
})

describe('设备台账与读数', () => {
  it('43 台设备、39 台启用、四类层级', () => {
    assert.equal(DEVICES.length, 43)
    assert.equal(ENABLED_DEVICE_IDS.length, 39)
    const tiers: Record<string, number> = {}
    for (const d of DEVICES) tiers[d.tier] = (tiers[d.tier] ?? 0) + 1
    assert.deepEqual(tiers, { core: 23, optional: 9, ai: 7, reserved: 4 })
    // 多点监测扩展点位均在台账内且启用
    for (const id of ['CAM-04', 'CAM-05', 'CAM-06', 'CAM-07', 'IMU-03', 'SM-03', 'SN-02']) {
      const d = DEVICE_MAP[id]
      assert.ok(d, `缺少扩展点位 ${id}`)
      assert.ok(ENABLED_DEVICE_IDS.includes(id), `${id} 未启用`)
      assert.ok(d.alias && d.alias.length > 0, `${id} 缺少中文别名`)
    }
    assert.equal(CAMERA_IDS.length, 7)
    assert.deepEqual([...CAMERA_IDS], ['CAM-01', 'CAM-02', 'CAM-03', 'CAM-04', 'CAM-05', 'CAM-06', 'CAM-07'])
    assert.deepEqual(Object.keys(EXTENSION_META).sort(), [
      'irRedundant',
      'photoresistor',
      'thermistor',
      'vibration',
    ])
    // 所有设备 id 唯一
    assert.equal(new Set(DEVICES.map((d) => d.id)).size, DEVICES.length)
    // 启用设备均非 reserved
    for (const id of ENABLED_DEVICE_IDS) {
      const d = DEVICES.find((x) => x.id === id)
      assert.ok(d, `缺少设备 ${id}`)
      assert.notEqual(d!.tier, 'reserved')
    }
  })

  it('readingFor 对全部 43 台设备均返回有效读数', () => {
    const snap = new PitGuardEngine().getSnapshot()
    for (const d of DEVICES) {
      const r = readingFor(d.id, snap)
      assert.ok(r, `${d.id} 无读数`)
      assert.equal(typeof r.text, 'string')
      assert.ok(r.text.length > 0, `${d.id} 读数文本为空`)
      assert.equal(typeof r.sub, 'string')
      assert.ok(['ok', 'info', 'warn', 'alert', 'off', 'muted'].includes(r.state), `${d.id} 状态非法`)
    }
    // 扩展设备未接入时均为 muted / 未接入
    for (const [ext, meta] of Object.entries(EXTENSION_META)) {
      const r = readingFor(meta.deviceId, snap)
      assert.equal(r.text, '未接入', ext)
      assert.equal(r.state, 'muted', ext)
      assert.equal(r.value, null, ext)
    }
    // 典型读数
    assert.match(readingFor('RDR-01', snap).text, /^23\.40 mm$/)
    assert.equal(readingFor('NODE-A', snap).text, '在线')
    assert.equal(readingFor('GATEWAY-01', snap).text, '协调器在线')
    assert.equal(readingFor('EC600M-01', snap).text, '4G / MQTT 在线')
    assert.equal(readingFor('STEP-01', snap).text, '抬杆放行')
    assert.equal(readingFor('PUMP-01', snap).text, '停止')
    // 多点监测扩展点位返回实测读数而非“未接入”
    for (const id of ['IMU-03', 'SM-03', 'SN-02', 'CAM-04', 'CAM-05', 'CAM-06', 'CAM-07']) {
      const r = readingFor(id, snap)
      assert.notEqual(r.text, '未接入', `${id} 应返回实测读数`)
      assert.notEqual(r.state, 'muted', `${id} 状态不应为 muted`)
    }
  })

  it('每台设备均配置中文短名别名（含中文、无重复）', () => {
    const cjk = /[\u4e00-\u9fff]/
    for (const d of DEVICES) {
      assert.ok(d.alias, `${d.id} 缺少别名`)
      assert.match(d.alias!, cjk, `${d.id} 别名不含中文`)
      assert.equal(DEVICE_ALIAS[d.id], d.alias, `${d.id} 别名映射不一致`)
    }
    const aliases = DEVICES.map((d) => d.alias!)
    assert.equal(new Set(aliases).size, aliases.length, '设备别名存在重复')
  })

  it('演练语音讲解脚本与演练阶段一一对应', () => {
    assert.equal(DEMO_NARRATION.length, DEMO_STAGES.length)
    for (let i = 0; i < DEMO_NARRATION.length; i++) {
      assert.ok(DEMO_NARRATION[i].length >= 10, `阶段 ${i} 讲解词过短`)
      assert.equal(narrationForStage(i), DEMO_NARRATION[i])
    }
    assert.equal(narrationForStage(-3), DEMO_NARRATION[0])
    assert.equal(narrationForStage(99), DEMO_NARRATION[DEMO_NARRATION.length - 1])
    assert.ok(DEMO_DONE_NARRATION.length >= 10)
    // 讲解词为中文文本
    assert.match(DEMO_NARRATION.join(''), /[\u4e00-\u9fff]{8,}/)
  })

  it('扩展接口接入后读数切换为实测值', () => {
    const e = new PitGuardEngine()
    e.setExtension('thermistor', true)
    e.setExtension('photoresistor', true)
    e.setExtension('vibration', true)
    e.setExtension('irRedundant', true)
    const s = e.getSnapshot()
    for (const meta of Object.values(EXTENSION_META)) {
      const r = readingFor(meta.deviceId, s)
      assert.notEqual(r.state, 'muted', meta.deviceId)
      assert.notEqual(r.text, '未接入', meta.deviceId)
    }
    const th = readingFor('EXT-TH', s)
    assert.match(th.text, /°C$/)
    assert.ok(th.value !== null && th.value > 20)
    assert.match(readingFor('EXT-LDR', s).text, /lx$/)
    assert.equal(readingFor('EXT-VIB', s).text, '待机')
    assert.equal(readingFor('EXT-IR', s).text, '通光')
    assert.equal(readingFor('EXT-IR', s).value, 0)
  })
})

// ---------------------------------------------------------------------------
// B. 判级与预测纯函数
// ---------------------------------------------------------------------------

describe('环境评分与风险指数', () => {
  it('computeEnvScore 取三路归一化最大值', () => {
    assert.equal(computeEnvScore(80, 0.05, 0.3), 1)
    assert.equal(computeEnvScore(45, 0, 0), 0)
    close(computeEnvScore(50, 0.11, 0.3), 0.5)
    close(computeEnvScore(50, 0.05, 0.5), 0.5)
    close(computeEnvScore(60.8, 0.055, 0.3), Math.max((60.8 - 45) / 35, 0.055 / 0.22, 0.3))
  })

  it('computeRiskIndex 加权求和并限幅', () => {
    close(computeRiskIndex(15, 0.5, 0.5, true, T), 0.575)
    close(computeRiskIndex(15, 0.5, 0.5, false, T), 0.425)
    assert.equal(computeRiskIndex(99, 1, 1, true, T), 1)
    assert.equal(computeRiskIndex(-99, 1, 1, true, T), 1)
    assert.equal(computeRiskIndex(0, 0, 0, false, T), 0)
  })
})

describe('gradeRaw 分级规则', () => {
  it('安全区间 → L0', () => {
    const g = grade({})
    assert.equal(g.rawLevel, 0)
    assert.deepEqual(g.triggers, [])
    assert.deepEqual(g.reasons, ['全部指标处于安全区间'])
  })

  it('单指标 L2：累计位移 / 位移速率 / 倾角', () => {
    const cum = grade({ dispCum: 30 })
    assert.equal(cum.rawLevel, 2)
    assert.equal(cum.overCum, true)
    assert.ok(cum.triggers.includes('累计位移超限'))
    assert.equal(cum.reasons[0], '累计位移 30.0 mm ≥ 30 mm')

    const rate = grade({ dispRate: 3.0 })
    assert.equal(rate.rawLevel, 2)
    assert.equal(rate.overRate, true)
    assert.equal(rate.burstRate, false)
    assert.ok(rate.triggers.includes('位移速率超限'))

    const tilt = grade({ tilt: 1.6 })
    assert.equal(tilt.rawLevel, 2)
    assert.equal(tilt.overTilt, true)
    assert.deepEqual(tilt.triggers, ['支护倾角超限'])
  })

  it('L3：累计+速率双控 / 速率突增 / 倾角+高含水率', () => {
    const both = grade({ dispCum: 30, dispRate: 3 })
    assert.equal(both.rawLevel, 3)
    assert.ok(both.triggers.includes('累计位移超限'))
    assert.ok(both.triggers.includes('位移速率超限'))
    assert.ok(both.reasons[0].includes('双控叠加'))

    const burst = grade({ dispRate: 6.0 })
    assert.equal(burst.rawLevel, 3)
    assert.equal(burst.burstRate, true)
    assert.ok(burst.triggers.includes('速率突增（≥2×阈值）'))
    assert.equal(grade({ dispRate: 6.1 }).rawLevel, 3)
    assert.equal(grade({ dispRate: 5.9 }).overRate, true)
    assert.equal(grade({ dispRate: 5.9 }).burstRate, false)

    const tiltSoil = grade({ tilt: 1.6, soil: 0.72 })
    assert.equal(tiltSoil.rawLevel, 3)
    assert.ok(tiltSoil.reasons[0].includes('倾角 1.60° 超限且含水率 72%'))
    // 高含水率但倾角未超限不构成 L3
    assert.equal(grade({ tilt: 1.4, soil: 0.9 }).rawLevel, 0)
  })

  it('含水率快速上升：叠加位移速率增大时升为 L2', () => {
    const up = grade({ soilRate: 0.2, dispRate: 1.3 })
    assert.equal(up.soilRapid, true)
    assert.equal(up.soilRapidUp, true)
    assert.equal(up.rawLevel, 2)
    assert.deepEqual(up.triggers, ['含水率快速上升 + 位移速率增大'])
    assert.ok(up.reasons.some((r) => r.includes('含水率上升')))

    // 速率未达 40% 阈值（max(1.2, 1.2)）→ 仅记录判据不升 L2
    const slow = grade({ soilRate: 0.2, dispRate: 1.1 })
    assert.equal(slow.soilRapidUp, false)
    assert.equal(slow.rawLevel, 0)
    assert.ok(slow.triggers.includes('含水率快速上升'))

    // 阈值 0.15/h 边界
    assert.equal(grade({ soilRate: 0.15, dispRate: 1.3 }).soilRapidUp, true)
    assert.equal(grade({ soilRate: 0.15, dispRate: 1.3 }).rawLevel, 2)
    assert.equal(grade({ soilRate: 0.14, dispRate: 1.3 }).soilRapid, false)
  })

  it('环境超限 → L2；逼近 90% → L1', () => {
    const noise = grade({ noise: 72 })
    assert.equal(noise.rawLevel, 2)
    assert.equal(noise.envExceeded, true)
    assert.deepEqual(noise.triggers, ['环境指标超限（噪声 72.0 dB）'])

    const multi = grade({ smoke: 0.16, air: 0.7 })
    assert.equal(multi.rawLevel, 2)
    assert.deepEqual(multi.triggers, ['环境指标超限（烟雾 0.16 %obs/m / 空气指数 0.70）'])

    const at = grade({ noise: 70 })
    assert.equal(at.rawLevel, 2)
    assert.equal(at.envExceeded, true)

    const near = grade({ noise: 64 })
    assert.equal(near.rawLevel, 1)
    assert.equal(near.envExceeded, false)
    assert.equal(near.envNear, true)
    assert.deepEqual(near.triggers, ['环境指标逼近限值'])
    assert.deepEqual(near.reasons, ['环境指标进入限值 90% 区间'])

    // 63 dB = 限值 90%，仍属逼近区间；低于 90% 回到 L0
    assert.equal(grade({ noise: 63 }).rawLevel, 1)
    assert.equal(grade({ noise: 62 }).rawLevel, 0)
  })

  it('综合风险指数跨阈值 → L1', () => {
    const g = grade({ dispCum: 29 })
    close(g.riskIndex, 0.565, 1e-9)
    assert.equal(g.rawLevel, 1)
    assert.equal(g.triggers.length, 1)
    assert.match(g.triggers[0], /^综合风险指数升高（0\.57）$/)
    assert.equal(g.reasons[0], '综合风险指数 0.57 > 0.55')
    // 阈值可配置
    assert.equal(grade({ dispCum: 29 }, { ...T, risk: 0.6 }).rawLevel, 0)
  })

  it('人员闯入：PIR + AI 双确认 → L2，叠加临边遮挡 → L3', () => {
    // 仅 PIR、无 AI 确认不构成双确认
    const pirOnly = grade({ pirActive: true })
    assert.equal(pirOnly.intruderDual, false)
    assert.equal(pirOnly.rawLevel, 0)

    const dual = grade({ pirActive: true, aiConfirmed: true })
    assert.equal(dual.intruderDual, true)
    assert.equal(dual.rawLevel, 2)
    assert.deepEqual(dual.triggers, ['人员闯入（PIR + AI 双确认）'])

    const edge = grade({ pirActive: true, aiConfirmed: true, beamBlocked: true })
    assert.equal(edge.edgeOpen, true)
    assert.equal(edge.rawLevel, 3)
    assert.deepEqual(edge.triggers, [
      '人员闯入（PIR + AI 双确认）',
      '临边越线（AI 确认 + 红外对射遮挡）',
    ])
    assert.ok(edge.reasons[0].includes('临边红外对射被遮挡'))

    // 冗余红外通道：未启用时忽略 extIrBlocked，启用后生效
    assert.equal(
      grade({ pirActive: true, aiConfirmed: true, extIrBlocked: true, extIrEnabled: false }).rawLevel,
      2,
    )
    const ext = grade({ pirActive: true, aiConfirmed: true, extIrBlocked: true, extIrEnabled: true })
    assert.equal(ext.edgeOpen, true)
    assert.equal(ext.rawLevel, 3)
  })
})

describe('滑动窗口回归预测', () => {
  it('空窗口与平稳窗口不预测报警', () => {
    const empty = computeForecast([], T)
    assert.equal(empty.predictedRate, 0)
    assert.equal(empty.predictedLevel, 0)
    assert.deepEqual(empty.factors, { dispTrend: 0, rainAvg: 0, soilTrend: 0, coupled: 1 })
    assert.equal(empty.windowTicks, 36)

    const flat = Array.from({ length: 36 }, (_, i) => synthSample(i, 20, 0.4, 0))
    const f = computeForecast(flat, T)
    assert.equal(f.predictedRate, 0)
    assert.equal(f.predictedLevel, 0)
    assert.equal(f.factors.coupled, 1)
  })

  it('线性外推：≥ 阈值 → L2，≥ 2×阈值 → L3', () => {
    // 0.6 mm / 10min = 3.6 mm/h
    const up = Array.from({ length: 36 }, (_, i) => synthSample(i, 20 + i * 0.6, 0.4, 0))
    const f1 = computeForecast(up, T)
    close(f1.predictedRate, 3.6, 1e-9)
    assert.equal(f1.predictedLevel, 2)
    close(f1.factors.dispTrend, 3.6, 1e-9)
    assert.equal(f1.factors.coupled, 1)

    // 1.2 mm / 10min = 7.2 mm/h
    const fast = Array.from({ length: 36 }, (_, i) => synthSample(i, 20 + i * 1.2, 0.4, 0))
    const f2 = computeForecast(fast, T)
    close(f2.predictedRate, 7.2, 1e-9)
    assert.equal(f2.predictedLevel, 3)
  })

  it('降雨与含水率上升通过耦合因子放大预测速率', () => {
    // 0.3 mm/10min = 1.8 mm/h，含水率 +0.004/10min = 0.024/h，近 6 点雨强 20 mm/h
    const rainUp = Array.from({ length: 36 }, (_, i) =>
      synthSample(i, 20 + i * 0.3, 0.4 + i * 0.004, 20),
    )
    const f = computeForecast(rainUp, T)
    close(f.factors.dispTrend, 1.8, 1e-9)
    close(f.factors.rainAvg, 20, 1e-9)
    close(f.factors.soilTrend, 0.024, 1e-9)
    close(f.factors.coupled, 2.048, 1e-9)
    close(f.predictedRate, 3.6864, 1e-9)
    assert.equal(f.predictedLevel, 2)
  })

  it('预测窗口随 forecastWinH 配置变化，最少 6 个周期', () => {
    const hist = Array.from({ length: 40 }, (_, i) => synthSample(i, 20 + i * 0.6, 0.4, 0))
    assert.equal(computeForecast(hist, { ...T, forecastWinH: 1 }).windowTicks, 6)
    assert.equal(computeForecast(hist, { ...T, forecastWinH: 3 }).windowTicks, 18)
    assert.equal(computeForecast(hist, { ...T, forecastWinH: 24 }).windowTicks, 144)
  })
})

describe('事件统计与导出', () => {
  it('空事件集统计为零值', () => {
    const st = computeEventStats([])
    assert.equal(st.total, 0)
    assert.equal(st.active, 0)
    assert.equal(st.handled, 0)
    assert.deepEqual(st.dual, [])
    assert.equal(st.avgResponseMin, 0)
    assert.deepEqual(
      st.byLevel.map((x) => x.count),
      [0, 0, 0],
    )
  })

  it('aiConfirmMetrics 计算复核率与过滤率', () => {
    assert.deepEqual(aiConfirmMetrics({ pirTriggers: 5, aiConfirmed: 2, filtered: 3 }), {
      triggers: 5,
      confirmed: 2,
      filtered: 3,
      reduction: 0.6,
      confirmRate: 0.4,
    })
    assert.deepEqual(aiConfirmMetrics({ pirTriggers: 0, aiConfirmed: 0, filtered: 0 }), {
      triggers: 0,
      confirmed: 0,
      filtered: 0,
      reduction: 0,
      confirmRate: 0,
    })
  })

  it('eventsToCsv 输出表头、行数与触发链路拼接', () => {
    const e = new PitGuardEngine()
    e.startDemo()
    run(e, 29)
    const s = e.getSnapshot()
    const csv = eventsToCsv(s.events)
    const lines = csv.split('\r\n')
    assert.equal(lines.length, 1 + s.events.length)
    assert.ok(lines[0].startsWith('event_id,event_time,node_id,area_id,'))
    assert.ok(lines[0].endsWith(',triggers,summary,source,handled_at'))
    assert.equal(lines[3].split(',')[0], '3')
    assert.ok(csv.includes('累计位移超限 / 位移速率超限 / 人员闯入（PIR + AI 双确认）'))
    assert.ok(csv.includes('2026-07-18 20:40:00'), '事件 3 处置时间应写入 CSV')
  })
})

// ---------------------------------------------------------------------------
// C. 全流程闭环演练
// ---------------------------------------------------------------------------

describe('全流程闭环演练', () => {
  it('29 个观测周期逐步推进：降雨 → 位移加速 → AI 闯入 → 三级联动 → 降级 → 消音复位', () => {
    const e = new PitGuardEngine()
    e.startDemo()
    let s = e.getSnapshot()
    assert.equal(s.demo.active, true)
    assert.equal(s.demo.completed, false)
    assert.equal(s.demo.tick, 0)
    assert.equal(s.demo.stageLabel, '准备启动')

    // t1 系统初始化
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 1)
    assert.equal(s.demo.stage, 0)
    assert.equal(s.grading.level, 0)
    assert.equal(s.events.length, 0)

    // t2 模拟降雨开启，雨强开始爬坡
    e.step()
    s = e.getSnapshot()
    assert.equal(s.demo.stage, 1)
    assert.equal(s.scenario.rain, true)
    close(s.telemetry.rain, 4.5, 1e-6, 't2 雨强')
    assert.equal(s.grading.level, 0)

    // t4 含水率速率触发综合风险 → 一级预警
    e.step()
    e.step()
    s = e.getSnapshot()
    assert.equal(s.demo.stage, 1)
    assert.equal(s.grading.rawLevel, 1)
    assert.equal(s.grading.level, 1)
    assert.equal(s.events.length, 1)
    const ev1 = s.events[0]
    assert.equal(ev1.event_id, 1)
    assert.equal(ev1.warning_level, 1)
    assert.equal(ev1.alarm_state, '报警中')
    assert.equal(ev1.handle_state, '待处理')
    assert.equal(ev1.node_id, 'NODE-B')
    assert.equal(ev1.area_id, 'north-ground')
    assert.equal(ev1.source, 'demo')
    assert.equal(ev1.event_time, SIM.baseTime + 4 * TICK)
    assert.deepEqual(ev1.triggers, ['含水率快速上升'])
    assert.equal(ev1.summary, '综合风险指数 0.55 > 0.55；含水率上升速率 0.16/h ≥ 0.15/h')
    assert.equal(s.actuators.lightLevel, 1)
    assert.equal(s.actuators.buzzerLevel, 1)
    assert.equal(s.actuators.armed, true)

    // t6 雨强达到 22 mm/h 目标
    e.step()
    e.step()
    s = e.getSnapshot()
    close(s.telemetry.rain, RAIN_TARGET, 1e-6, 't6 雨强')

    // t8 含水率升至 0.629，仍为一级
    e.step()
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 8)
    close(s.telemetry.soil, 0.629, 0.002, 't8 含水率')
    assert.equal(s.grading.level, 1)
    assert.equal(s.events.length, 1)

    // t9 位移加速场景开启，进入阶段 2
    e.step()
    s = e.getSnapshot()
    assert.equal(s.demo.stage, 2)
    assert.equal(s.scenario.dispAccel, true)
    close(s.telemetry.dispRate, 1.13, 0.01, 't9 位移速率')
    assert.equal(s.grading.level, 1)

    // t12 位移速率 3.74 mm/h → 二级预警，事件 #1 解除，#2 新建
    e.step()
    e.step()
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 12)
    assert.equal(s.demo.stage, 2)
    assert.equal(s.grading.rawLevel, 2)
    assert.equal(s.grading.level, 2)
    close(s.telemetry.dispRate, 3.74, 0.01, 't12 位移速率')
    close(s.telemetry.dispCum, 27.03, 0.01, 't12 累计位移')
    close(s.telemetry.soil, 0.718, 0.002, 't12 含水率')
    assert.equal(s.events.length, 2)
    assert.equal(s.events[0].alarm_state, '已解除')
    assert.equal(s.events[0].handle_state, '待处理')
    const ev2 = s.events[1]
    assert.equal(ev2.event_id, 2)
    assert.equal(ev2.warning_level, 2)
    assert.equal(ev2.alarm_state, '报警中')
    assert.equal(ev2.handle_state, '待处理')
    assert.equal(ev2.node_id, 'NODE-A')
    assert.equal(ev2.area_id, 'north-pit')
    assert.deepEqual(ev2.triggers, ['位移速率超限'])
    assert.equal(ev2.summary, '位移速率 3.74 mm/h ≥ 3.0 mm/h')
    assert.equal(s.actuators.lightLevel, 2)
    assert.equal(s.actuators.buzzerLevel, 2)

    // t16 进入人员闯入阶段：PIR 触发，AI 复核中
    e.step()
    e.step()
    e.step()
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 16)
    assert.equal(s.demo.stage, 3)
    assert.equal(s.scenario.intruder, true)
    assert.equal(s.telemetry.intruderState, 'suspected')
    assert.equal(s.telemetry.pir1, true)
    assert.equal(s.telemetry.aiConfirmed, false)
    close(s.grading.riskIndex, 0.86, 0.01, 't16 风险指数')
    assert.equal(s.grading.level, 2)
    assert.equal(s.events.length, 2)

    // t17 AI 确认 + 双控叠加 → 三级预警，闸门/排水泵/声光联动，首次抓拍
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 17)
    assert.equal(s.grading.rawLevel, 3)
    assert.equal(s.grading.level, 3)
    assert.equal(s.telemetry.intruderState, 'confirmed')
    assert.equal(s.telemetry.aiConfirmed, true)
    assert.equal(s.telemetry.pir1, true)
    assert.equal(s.telemetry.beamBlocked, false)
    assert.equal(s.actuators.gateClosed, true)
    assert.equal(s.actuators.pumpOn, true)
    assert.equal(s.actuators.relayOn, true)
    assert.equal(s.actuators.lightLevel, 3)
    assert.equal(s.actuators.buzzerLevel, 3)
    assert.equal(s.actuators.aiCaptures, 1)
    assert.equal(s.events.length, 3)
    assert.equal(s.events[1].alarm_state, '已解除')
    const ev3 = s.events[2]
    assert.equal(ev3.event_id, 3)
    assert.equal(ev3.warning_level, 3)
    assert.equal(ev3.alarm_state, '报警中')
    assert.equal(ev3.handle_state, '待处理')
    assert.equal(ev3.node_id, 'NODE-C + AI')
    assert.equal(ev3.area_id, 'gate-east')
    assert.equal(ev3.source, 'demo')
    assert.equal(ev3.event_time, SIM.baseTime + 17 * TICK)
    assert.deepEqual(ev3.triggers, ['累计位移超限', '位移速率超限', '人员闯入（PIR + AI 双确认）'])
    assert.equal(ev3.summary, '累计位移 30.7 mm 且速率 4.42 mm/h 双控叠加')

    // t18 闯入临边区域：第二路 PIR + 红外对射遮挡，同一事件补全“临边越线”判据
    e.step()
    s = e.getSnapshot()
    assert.equal(s.demo.stage, 4)
    assert.equal(s.grading.rawLevel, 3)
    assert.equal(s.grading.level, 3)
    assert.equal(s.telemetry.pir2, true)
    assert.equal(s.telemetry.beamBlocked, true)
    assert.equal(s.telemetry.extIr, false)
    assert.equal(s.grading.edgeOpen, true)
    assert.equal(s.actuators.aiCaptures, 2)
    assert.equal(s.events.length, 3)
    assert.deepEqual(s.events[2].triggers, [
      '累计位移超限',
      '位移速率超限',
      '人员闯入（PIR + AI 双确认）',
      '临边越线（AI 确认 + 红外对射遮挡）',
    ])
    assert.ok(s.events[2].summary.includes('人员闯入经 PIR + AI 双确认，且临边红外对射被遮挡'))

    // t24 三级联动期间持续抓拍至 8 帧
    run(e, 6)
    s = e.getSnapshot()
    assert.equal(s.tickCount, 24)
    assert.equal(s.grading.level, 3)
    assert.equal(s.actuators.aiCaptures, 8)
    assert.equal(s.actuators.gateClosed, true)
    assert.equal(s.actuators.pumpOn, true)
    assert.equal(s.events.length, 3)

    // t25 人员撤离：场景关闭，红外恢复，人员相关判据消失但仍由位移双控维持 L3
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 25)
    assert.equal(s.demo.stage, 5)
    assert.equal(s.scenario.intruder, false)
    assert.equal(s.telemetry.intruderState, 'none')
    assert.equal(s.telemetry.beamBlocked, false)
    assert.equal(s.grading.rawLevel, 3)
    assert.equal(s.grading.level, 3)
    assert.equal(s.events[2].alarm_state, '报警中')

    // t27 速率回落至 2.32 mm/h → 原始等级降为 L2，迟滞保持 L3 一个周期
    e.step()
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 27)
    assert.equal(s.grading.rawLevel, 2)
    assert.equal(s.grading.level, 3)
    assert.equal(s.grading.holdActive, true)
    assert.ok(s.grading.reasons.some((r) => r.startsWith('迟滞保持')))
    close(s.telemetry.dispRate, 2.32, 0.01, 't27 位移速率')
    close(s.telemetry.rain, 5.5, 0.1, 't27 雨强')
    assert.equal(s.events[2].alarm_state, '报警中')

    // t28 遥控撤防：消音复位、闸门抬杆、排水停止、三条事件全部处置闭环
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 28)
    assert.equal(s.demo.stage, 6)
    assert.equal(s.grading.level, 2)
    assert.equal(s.grading.rawLevel, 2)
    assert.equal(s.actuators.armed, false)
    assert.equal(s.actuators.gateClosed, false)
    assert.equal(s.actuators.pumpOn, false)
    assert.equal(s.actuators.relayOn, false)
    assert.equal(s.actuators.lightLevel, 0)
    assert.equal(s.actuators.buzzerLevel, 0)
    assert.equal(s.actuators.lastRemote, '撤防 0x46')
    assert.equal(s.actuators.buzzerPattern, '无蜂鸣')
    assert.equal(s.actuators.aiCaptures, 8)
    assert.equal(s.events.length, 3)
    for (const ev of s.events) {
      assert.equal(ev.alarm_state, '已解除', `事件 #${ev.event_id} 应解除`)
      assert.equal(ev.handle_state, '已解除', `事件 #${ev.event_id} 应闭环`)
      assert.equal(ev.handled_at, SIM.baseTime + 28 * TICK, `事件 #${ev.event_id} 处置时间`)
    }

    // t29 演练完成
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 29)
    assert.equal(s.demo.active, false)
    assert.equal(s.demo.completed, true)
    assert.equal(s.demo.tick, 29)
    assert.equal(s.demo.stage, 7)
    assert.equal(s.demo.stageLabel, '演练完成')
    assert.equal(s.history.length, SIM.seedTicks + 29)
    assert.equal(s.time, SIM.baseTime + 29 * TICK)
    close(s.telemetry.dispCum, 36.74, 0.01, 't29 累计位移')
    close(s.telemetry.dispRate, 0.94, 0.01, 't29 位移速率')
    close(s.telemetry.soil, 0.711, 0.002, 't29 含水率')
    assert.equal(s.grading.rawLevel, 2)
    assert.equal(s.grading.level, 2)
    assert.equal(s.actuators.armed, false)

    // 演练后统计
    assert.deepEqual(s.aiStats, { pirTriggers: 1, aiConfirmed: 1, filtered: 0, captures: 8 })
    assert.equal(s.forecastStats.hits, 521)
    assert.equal(s.forecastStats.misses, 35)
    assert.equal(s.forecastStats.samples, 556)
    close(s.forecastStats.hitRate, 521 / 556, 1e-9, '演练后命中率')
    close(s.forecastStats.avgLeadMin, 90, 1e-9, '演练后平均提前量')
    assert.equal(s.network.published, 36)
    assert.equal(s.network.flushed, 0)
    assert.equal(s.network.fourGOnline, true)

    // 演练完成后恢复手动推进
    e.step()
    s = e.getSnapshot()
    assert.equal(s.tickCount, 30)
    assert.equal(s.demo.active, false)
    assert.equal(s.demo.completed, true)
    assert.equal(s.events.length, 3)
    assert.equal(s.grading.level, 2)
  })

  it('演练事件统计：等级分布、区域、时段、双控结构与平均处置时长', () => {
    const e = new PitGuardEngine()
    e.startDemo()
    run(e, 29)
    const s = e.getSnapshot()
    const st = computeEventStats(s.events)
    assert.equal(st.total, 3)
    assert.equal(st.active, 0)
    assert.equal(st.handled, 3)
    assert.deepEqual(
      st.byLevel.map((x) => x.count),
      [1, 1, 1],
    )
    close(st.avgResponseMin, 170, 1e-9, '平均处置时长（分钟）')
    assert.equal(st.byZone[0].zone, '北侧监测区')
    assert.equal(st.byZone[0].count, 2)
    assert.equal(st.byZone[1].zone, '东侧临防区')
    assert.equal(st.byZone[1].count, 1)
    assert.deepEqual(
      st.byTrigger.map((x) => `${x.trigger}:${x.count}`).sort(),
      ['临边越界:1', '人员闯入:1', '含水率:1', '位移速率:2', '累计位移:1', '风险指数:1'].sort(),
    )
    const dualMap = Object.fromEntries(st.dual.map((d) => [d.name, d.value]))
    assert.equal(dualMap['累计+速率双控'], 1)
    assert.equal(dualMap['速率型触发'], 1)
    assert.equal(dualMap['多参数/风险指数'], 1)
    assert.equal(dualMap['累计型触发'], undefined)
    // 时段：t4 落在 16:00–18:00，t12/t17 落在 18:00–20:00
    assert.deepEqual(st.byPeriod, [
      { period: '07-18 16:00–18:00', count: 1 },
      { period: '07-18 18:00–20:00', count: 2 },
    ])
  })

  it('演练期间控制锁定，停止演练后恢复手动并清空场景', () => {
    const e = new PitGuardEngine()
    e.startDemo()
    assert.equal(e.remoteArm(), false)
    assert.equal(e.remoteDisarm(), false)
    assert.equal(e.setManualOverride('gate', true), false)
    assert.equal(e.toggleScenario('rain'), false)
    assert.equal(e.triggerPirFalseAlarm(), false)
    assert.equal(e.simulateFourGOutage(), false)
    // 重复 startDemo 不重置进度
    run(e, 2)
    e.startDemo()
    assert.equal(e.getSnapshot().tickCount, 2)
    assert.equal(e.getSnapshot().demo.active, true)

    e.stopDemo()
    const s = e.getSnapshot()
    assert.equal(s.demo.active, false)
    assert.equal(s.demo.completed, false)
    assert.equal(s.demo.stageLabel, '演练已停止')
    assert.deepEqual(s.scenario, {
      rain: false,
      dispAccel: false,
      tilt: false,
      env: false,
      intruder: false,
    })
    // 解锁
    assert.equal(e.toggleScenario('rain'), true)
    assert.equal(e.setManualOverride('gate', true), true)
  })
})

// ---------------------------------------------------------------------------
// D. 场景与告警链路
// ---------------------------------------------------------------------------

describe('PIR 误报过滤', () => {
  it('热源干扰 → 疑似 → AI 未确认（置信度 0.18）→ 过滤', () => {
    const e = new PitGuardEngine()
    assert.equal(e.triggerPirFalseAlarm(), true)
    // 复核期间不可重复注入
    assert.equal(e.triggerPirFalseAlarm(), false)

    e.step()
    let s = e.getSnapshot()
    assert.equal(s.telemetry.intruderState, 'suspected')
    assert.equal(s.telemetry.pir1, true)
    assert.equal(s.telemetry.aiConfirmed, false)
    assert.equal(s.telemetry.aiConfidence, 0.31)
    assert.equal(s.telemetry.falseAlarmFlash, true)
    assert.equal(s.grading.rawLevel, 1)
    assert.equal(s.grading.level, 1)
    close(s.grading.riskIndex, 0.68, 0.005, '疑似时风险指数')
    assert.equal(s.events.length, 1)
    assert.equal(s.events[0].warning_level, 1)
    assert.deepEqual(s.events[0].triggers, ['综合风险指数升高（0.68）'])
    assert.equal(s.events[0].alarm_state, '报警中')
    assert.deepEqual(s.aiStats, { pirTriggers: 1, aiConfirmed: 0, filtered: 0, captures: 0 })

    e.step()
    s = e.getSnapshot()
    assert.equal(s.telemetry.intruderState, 'none')
    assert.equal(s.telemetry.pir1, false)
    assert.equal(s.telemetry.aiConfirmed, false)
    assert.equal(s.telemetry.aiConfidence, 0.18)
    assert.equal(s.telemetry.falseAlarmFlash, false)
    assert.deepEqual(s.aiStats, { pirTriggers: 1, aiConfirmed: 0, filtered: 1, captures: 0 })
    // 风险指数回落，但上一周期 L1 经迟滞保持一个周期
    assert.equal(s.grading.rawLevel, 0)
    assert.equal(s.grading.level, 1)
    assert.equal(s.grading.holdActive, true)
    assert.equal(s.events.length, 1)
    assert.equal(s.events[0].alarm_state, '报警中')
    assert.ok(s.notices.some((n) => n.text.includes('误报已过滤')))

    // 下一周期降级，事件解除
    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.level, 0)
    assert.equal(s.grading.holdActive, false)
    assert.equal(s.events[0].alarm_state, '已解除')
  })
})

describe('人员闯入三级递进', () => {
  it('疑似(L1) → AI 确认(L2) → 临边越线(L3)，升级时旧事件解除、新事件继承判据', () => {
    const e = new PitGuardEngine()
    assert.equal(e.toggleScenario('intruder'), true)

    e.step()
    let s = e.getSnapshot()
    assert.equal(s.grading.rawLevel, 1)
    assert.equal(s.grading.level, 1)
    assert.equal(s.telemetry.intruderState, 'suspected')
    assert.equal(s.telemetry.pir1, true)
    assert.equal(s.telemetry.aiConfirmed, false)
    close(s.grading.riskIndex, 0.68, 0.005, 't1 风险指数')
    assert.equal(s.events.length, 1)
    assert.equal(s.events[0].event_id, 1)
    assert.equal(s.events[0].warning_level, 1)
    assert.deepEqual(s.events[0].triggers, ['综合风险指数升高（0.68）'])

    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.rawLevel, 2)
    assert.equal(s.grading.level, 2)
    assert.equal(s.telemetry.intruderState, 'confirmed')
    assert.equal(s.telemetry.aiConfirmed, true)
    assert.equal(s.events.length, 2)
    assert.equal(s.events[0].alarm_state, '已解除')
    assert.equal(s.events[0].handle_state, '待处理')
    assert.equal(s.events[1].event_id, 2)
    assert.equal(s.events[1].warning_level, 2)
    assert.equal(s.events[1].alarm_state, '报警中')
    assert.equal(s.events[1].handle_state, '待处理')
    assert.equal(s.events[1].node_id, 'NODE-C + AI')
    assert.equal(s.events[1].area_id, 'gate-east')
    assert.deepEqual(s.events[1].triggers, ['人员闯入（PIR + AI 双确认）'])

    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.rawLevel, 3)
    assert.equal(s.grading.level, 3)
    assert.equal(s.telemetry.intruderState, 'confirmed')
    assert.equal(s.telemetry.pir1, false)
    assert.equal(s.telemetry.pir2, true)
    assert.equal(s.telemetry.beamBlocked, true)
    assert.equal(s.telemetry.extIr, false, '冗余红外未接入时不应触发')
    assert.equal(s.grading.edgeOpen, true)
    assert.equal(s.events.length, 3)
    assert.equal(s.events[1].alarm_state, '已解除')
    assert.equal(s.events[2].event_id, 3)
    assert.equal(s.events[2].warning_level, 3)
    assert.equal(s.events[2].alarm_state, '报警中')
    assert.equal(s.events[2].handle_state, '待处理')
    assert.deepEqual(s.events[2].triggers, [
      '人员闯入（PIR + AI 双确认）',
      '临边越线（AI 确认 + 红外对射遮挡）',
    ])
    assert.equal(s.actuators.gateClosed, true)
    assert.equal(s.actuators.pumpOn, true)
    assert.equal(s.actuators.lightLevel, 3)
    assert.equal(s.actuators.buzzerLevel, 3)

    // 维持 L3 不重复建事件
    e.step()
    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.level, 3)
    assert.equal(s.events.length, 3)
    assert.equal(s.events[2].alarm_state, '报警中')
  })

  it('接入冗余红外通道后 telemetry.extIr 同步动作并写入读数', () => {
    const e = new PitGuardEngine()
    e.setExtension('irRedundant', true)
    assert.equal(e.getSnapshot().extensions.irRedundant, true)
    e.toggleScenario('intruder')
    run(e, 2)
    let s = e.getSnapshot()
    assert.equal(s.telemetry.extIr, false)
    assert.equal(readingFor('EXT-IR', s).text, '通光')
    assert.equal(readingFor('BEAM-01', s).text, '通光')

    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.level, 3)
    assert.equal(s.telemetry.beamBlocked, true)
    assert.equal(s.telemetry.extIr, true)
    assert.equal(s.grading.edgeOpen, true)
    assert.equal(readingFor('EXT-IR', s).text, '遮挡')
    assert.equal(readingFor('EXT-IR', s).state, 'alert')
    assert.equal(readingFor('BEAM-01', s).text, '遮挡')
  })
})

describe('支护倾斜与降级迟滞', () => {
  it('倾角超限 L2 → 停止后逐周期回落 → 迟滞保持一周期 → 解除', () => {
    const e = new PitGuardEngine()
    e.setThresholds({ ...T, tilt: 0.6, risk: 0.99 })
    assert.equal(e.toggleScenario('tilt'), true)

    e.step()
    let s = e.getSnapshot()
    close(s.telemetry.tilt, 0.855, 0.002, 'tilt on 1')
    assert.equal(s.grading.rawLevel, 2)
    assert.equal(s.grading.level, 2)
    assert.deepEqual(s.events[0].triggers, ['支护倾角超限'])
    assert.equal(s.events[0].warning_level, 2)
    assert.equal(s.events[0].alarm_state, '报警中')
    assert.equal(s.actuators.lightLevel, 2)
    assert.ok(s.grading.reasons[0].includes('倾角 0.85° ≥ 0.6°'))

    run(e, 3)
    s = e.getSnapshot()
    close(s.telemetry.tilt, 1.531, 0.002, 'tilt on 4')
    assert.equal(s.grading.level, 2)
    assert.equal(s.events.length, 1)
    assert.deepEqual(s.events[0].triggers, ['支护倾角超限'], '同级别不重复追加判据')

    assert.equal(e.toggleScenario('tilt'), true, '关闭场景返回 true 表示操作已受理')
    assert.equal(e.getSnapshot().scenario.tilt, false)
    // 第 1–7 周期倾角仍高于 0.6°，维持 L2
    for (let i = 0; i < 7; i++) {
      e.step()
      s = e.getSnapshot()
      assert.equal(s.grading.level, 2, `tilt off ${i + 1} 应保持 L2`)
      assert.equal(s.grading.rawLevel, 2)
      assert.equal(s.events[0].alarm_state, '报警中')
    }
    // 第 8 周期跌破阈值：原始等级 L0，迟滞保持 L2
    e.step()
    s = e.getSnapshot()
    close(s.telemetry.tilt, 0.593, 0.002, 'tilt off 8')
    assert.equal(s.grading.rawLevel, 0)
    assert.equal(s.grading.level, 2)
    assert.equal(s.grading.holdActive, true)
    assert.ok(s.grading.reasons.some((r) => r.includes('迟滞保持')))
    assert.equal(s.events[0].alarm_state, '报警中')

    // 第 9 周期迟滞结束，降为 L0，事件解除
    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.rawLevel, 0)
    assert.equal(s.grading.level, 0)
    assert.equal(s.grading.holdActive, false)
    assert.equal(s.events[0].alarm_state, '已解除')
    assert.equal(s.actuators.lightLevel, 0)
    assert.equal(s.actuators.buzzerLevel, 0)

    // 第 10 周期继续稳定
    e.step()
    s = e.getSnapshot()
    assert.equal(s.grading.level, 0)
    assert.equal(s.events.length, 1)
  })
})

// ---------------------------------------------------------------------------
// E. 通信与节点
// ---------------------------------------------------------------------------

describe('4G / MQTT 断链与缓存补传', () => {
  it('中断后 3 个周期写入本地缓存，第 4 个周期自动重连并补传', () => {
    const e = new PitGuardEngine()
    assert.equal(e.simulateFourGOutage(), true)
    assert.equal(e.simulateFourGOutage(), false, '离线状态下不可重复注入')
    let s = e.getSnapshot()
    assert.equal(s.network.fourGOnline, false)
    assert.equal(s.network.mqttOnline, false)
    assert.equal(s.network.cloudConnected, false)
    assert.equal(s.network.autoReconnect, true)
    assert.equal(readingFor('EC600M-01', s).state, 'off')

    for (let i = 1; i <= 3; i++) {
      e.step()
      s = e.getSnapshot()
      assert.equal(s.network.fourGOnline, false, `离线第 ${i} 步`)
      assert.equal(s.network.pendingCache, i)
      assert.equal(s.network.offlineTicks, i)
      assert.equal(s.network.flushed, 0)
      assert.equal(s.network.published, 0)
      assert.equal(s.network.messages.length, 0)
      assert.match(readingFor('EC600M-01', s).sub, new RegExp(`缓存 ${i} 条`))
    }

    e.step()
    s = e.getSnapshot()
    assert.equal(s.network.fourGOnline, true)
    assert.equal(s.network.mqttOnline, true)
    assert.equal(s.network.cloudConnected, true)
    assert.equal(s.network.pendingCache, 0)
    assert.equal(s.network.offlineTicks, 0)
    assert.equal(s.network.flushed, 4)
    assert.equal(s.network.published, 4)
    assert.equal(s.network.lastTopic, `${SIM.mqttTopic}/status`)
    assert.equal(s.network.lastSync, s.time)
    assert.equal(s.network.messages.length, 1)
    const msg = s.network.messages[0]
    assert.equal(msg.topic, `${SIM.mqttTopic}/status`)
    assert.equal(msg.title, '4G 自动重连 · 缓存补传完成')
    assert.equal(msg.body, 'MQTT 重连成功，已补传 4 条本地缓存消息（cache.jsonl 清空）')
    assert.equal(msg.cached, true)
    assert.equal(msg.qos, 1)
    assert.equal(msg.id, 1)
    assert.ok(s.notices.some((n) => n.text.includes('4G') && n.text.includes('补传')))
  })

  it('手动 reconnect4G 立即补传缓存并恢复在线', () => {
    const e = new PitGuardEngine()
    e.simulateFourGOutage()
    run(e, 2)
    let s = e.getSnapshot()
    assert.equal(s.network.fourGOnline, false)
    assert.equal(s.network.pendingCache, 2)
    assert.equal(s.network.published, 0)

    assert.equal(e.reconnect4G(), true)
    assert.equal(e.reconnect4G(), false, '在线状态下重连应返回 false')
    s = e.getSnapshot()
    assert.equal(s.network.fourGOnline, true)
    assert.equal(s.network.mqttOnline, true)
    assert.equal(s.network.cloudConnected, true)
    assert.equal(s.network.pendingCache, 0)
    assert.equal(s.network.offlineTicks, 0)
    assert.equal(s.network.flushed, 2)
    assert.equal(s.network.published, 2)
    assert.equal(s.network.lastTopic, `${SIM.mqttTopic}/status`)
    assert.equal(s.network.lastSync, s.time)
    const msg = s.network.messages[0]
    assert.equal(msg.title, '4G 手动重连 · 缓存补传完成')
    assert.equal(msg.body, 'MQTT 重连成功，已补传 2 条本地缓存消息（cache.jsonl 清空）')
    assert.equal(msg.cached, true)
    assert.equal(s.notices[s.notices.length - 1].text, '4G 手动重连成功：已补传 2 条本地缓存消息，MQTT 恢复在线')

    // 恢复后继续在线发布
    e.step()
    s = e.getSnapshot()
    assert.equal(s.network.published, 3)
    assert.equal(s.network.lastTopic, `${SIM.mqttTopic}/telemetry`)
  })

  it('节点 B 离线：水耦合数据冻结并本地缓存，恢复后补传并刷新', () => {
    const e = new PitGuardEngine()
    e.toggleScenario('rain')
    e.setNodeOnline('B', false)
    const r0 = e.getSnapshot().telemetry
    assert.equal(r0.rain, 0)
    assert.equal(r0.soil, 0.44)

    run(e, 3)
    let s = e.getSnapshot()
    assert.equal(s.telemetry.rain, r0.rain, '离线期间雨量应冻结为末次有效值')
    assert.equal(s.telemetry.soil, r0.soil, '离线期间含水率应冻结为末次有效值')
    assert.ok(s.telemetry.dispCum - r0.dispCum > 0.2, '其他节点数据应继续刷新')
    assert.deepEqual(s.network.nodes.B, { online: false, rssi: -68, cached: 3 })
    assert.equal(readingFor('NODE-B', s).text, '离线')
    assert.equal(readingFor('NODE-B', s).state, 'off')
    assert.ok(s.notices.some((n) => n.text.includes('节点 B 离线')))
    assert.ok(s.notices.some((n) => n.text.includes('水耦合感知域数据冻结')))

    e.setNodeOnline('B', true)
    s = e.getSnapshot()
    assert.deepEqual(s.network.nodes.B, { online: true, rssi: -68, cached: 0 })
    assert.ok(s.notices.some((n) => n.text.includes('节点 B 恢复组网') && n.text.includes('3 帧缓存数据')))
    assert.equal(readingFor('NODE-B', s).text, '在线')

    e.step()
    s = e.getSnapshot()
    close(s.telemetry.rain, 18.0, 0.01, '恢复后雨量')
    close(s.telemetry.soil, 0.532, 0.002, '恢复后含水率')
  })
})

// ---------------------------------------------------------------------------
// F. 阈值、手动、遥控与运行控制
// ---------------------------------------------------------------------------

describe('阈值与权重配置', () => {
  it('setThresholds 清洗非法值并做范围钳制', () => {
    const e = new PitGuardEngine()
    const dirty: Thresholds = {
      dispCum: -5,
      dispRate: NaN,
      tilt: 0.3,
      soilRate: 0,
      soilHigh: 5,
      noise: -1,
      smoke: 0,
      air: Infinity,
      risk: 0.01,
      forecastWinH: 99,
      forecastHorizonH: 0,
      weights: { disp: 0, water: -1, env: 0.3, human: NaN },
    }
    e.setThresholds(dirty)
    const s = e.getSnapshot()
    assert.equal(s.thresholds.dispCum, T.dispCum)
    assert.equal(s.thresholds.dispRate, T.dispRate)
    assert.equal(s.thresholds.tilt, 0.3)
    assert.equal(s.thresholds.soilRate, T.soilRate)
    assert.equal(s.thresholds.soilHigh, 0.99)
    assert.equal(s.thresholds.noise, T.noise)
    assert.equal(s.thresholds.smoke, T.smoke)
    assert.equal(s.thresholds.air, T.air)
    assert.equal(s.thresholds.risk, 0.05)
    assert.equal(s.thresholds.forecastWinH, 24)
    assert.equal(s.thresholds.forecastHorizonH, T.forecastHorizonH)
    assert.equal(s.thresholds.weights.disp, T.weights.disp)
    assert.equal(s.thresholds.weights.water, T.weights.water)
    assert.equal(s.thresholds.weights.env, 0.3)
    assert.equal(s.thresholds.weights.human, T.weights.human)
    // 阈值变更下发云端控制主题
    assert.equal(s.network.messages[0].topic, `${SIM.mqttTopic}/control`)
    assert.equal(s.network.messages[0].title, '远程配置 · 阈值/权重更新')
  })

  it('resetThresholds 恢复默认并重算回测统计', () => {
    const e = new PitGuardEngine()
    e.setThresholds({ ...T, tilt: 0.8, dispRate: 6 })
    assert.equal(e.getSnapshot().thresholds.tilt, 0.8)
    e.resetThresholds()
    const s = e.getSnapshot()
    assert.deepEqual(s.thresholds, T)
    assert.equal(s.forecastStats.samples, 527)
    assert.equal(s.forecastStats.hits, 510)
    assert.equal(s.forecastStats.misses, 17)
  })

  it('下发的阈值在下一周期生效（风险阈值 0.2 → 立即一级预警）', () => {
    const e = new PitGuardEngine()
    e.setThresholds({ ...T, risk: 0.2 })
    e.step()
    const s = e.getSnapshot()
    assert.equal(s.grading.rawLevel, 1)
    assert.equal(s.grading.level, 1)
    assert.equal(s.events.length, 1)
    const ev = s.events[0]
    assert.equal(ev.event_id, 1)
    assert.equal(ev.warning_level, 1)
    assert.equal(ev.alarm_state, '报警中')
    assert.equal(ev.handle_state, '待处理')
    assert.equal(ev.source, 'manual')
    assert.equal(ev.node_id, 'NODE-C')
    assert.equal(ev.area_id, 'env-site')
    assert.equal(ev.event_time, SIM.baseTime + TICK)
    assert.deepEqual(ev.triggers, ['综合风险指数升高（0.53）'])
    assert.equal(ev.summary, '综合风险指数 0.53 > 0.20')
  })
})

describe('本地手动覆盖', () => {
  it('闸门/排水泵手动优先并在恢复自动后回到联动结果', () => {
    const e = new PitGuardEngine()
    // 闸门强制关闭
    assert.equal(e.setManualOverride('gate', true), true)
    let s = e.getSnapshot()
    assert.equal(s.actuators.gateClosed, true)
    assert.equal(s.actuators.relayOn, false)
    assert.equal(s.actuators.pumpOn, false)
    assert.equal(s.actuators.manualGate, true)
    assert.equal(s.actuators.manualPump, null)
    assert.equal(s.actuators.lastRemote, '本地手动测试')
    assert.deepEqual(s.actuators.oled, ['SYSTEM NORMAL', 'TEST G:C P:S'])
    assert.equal(readingFor('STEP-01', s).text, '落杆封闭')
    assert.equal(s.network.messages[0].title, '手动测试 · 警示闸门')

    // 自动逻辑不得覆盖手动状态
    e.step()
    s = e.getSnapshot()
    assert.equal(s.actuators.gateClosed, true)
    assert.equal(s.actuators.manualGate, true)
    assert.equal(s.actuators.relayOn, false)

    // 恢复自动（L0 → 抬杆放行）
    assert.equal(e.setManualOverride('gate', 'auto'), true)
    s = e.getSnapshot()
    assert.equal(s.actuators.gateClosed, false)
    assert.equal(s.actuators.manualGate, null)
    assert.equal(readingFor('STEP-01', s).text, '抬杆放行')

    // 排水泵强制启动 → 继电器吸合
    assert.equal(e.setManualOverride('pump', true), true)
    s = e.getSnapshot()
    assert.equal(s.actuators.pumpOn, true)
    assert.equal(s.actuators.relayOn, true)
    assert.equal(s.actuators.manualPump, true)
    assert.deepEqual(s.actuators.oled, ['SYSTEM NORMAL', 'TEST G:O P:R'])
    assert.equal(readingFor('PUMP-01', s).text, '强排运行')
    assert.equal(readingFor('RELAY-01', s).text, '吸合')

    // 恢复自动（L0 → 停止）
    assert.equal(e.setManualOverride('pump', 'auto'), true)
    s = e.getSnapshot()
    assert.equal(s.actuators.pumpOn, false)
    assert.equal(s.actuators.relayOn, false)
    assert.equal(s.actuators.manualPump, null)

    // 双路同时手动
    e.setManualOverride('gate', true)
    e.setManualOverride('pump', true)
    s = e.getSnapshot()
    assert.deepEqual(s.actuators.oled, ['SYSTEM NORMAL', 'TEST G:C P:R'])
    assert.equal(s.actuators.gateClosed, true)
    assert.equal(s.actuators.pumpOn, true)
    assert.equal(s.actuators.relayOn, true)
  })
})

describe('红外遥控布防/撤防与事件处置', () => {
  it('撤防/布防状态切换与重复操作保护', () => {
    const e = new PitGuardEngine()
    // 初始已布防，重复布防无效
    assert.equal(e.remoteArm(), false)
    assert.equal(e.remoteDisarm(), true)
    let s = e.getSnapshot()
    assert.equal(s.actuators.armed, false)
    assert.equal(s.actuators.lastRemote, '撤防 0x46')
    assert.equal(s.network.messages[0].topic, `${SIM.mqttTopic}/control`)
    assert.equal(s.network.messages[0].title, '远程控制 · 撤防消音')
    assert.equal(readingFor('IRRX-01', s).text, '撤防 0x46')

    assert.equal(e.remoteDisarm(), false, '已撤防时再次撤防返回 false')
    assert.equal(e.remoteArm(), true)
    s = e.getSnapshot()
    assert.equal(s.actuators.armed, true)
    assert.equal(s.actuators.lastRemote, '布防 0x45')
    assert.equal(s.network.messages[0].title, '远程控制 · 布防')
    assert.equal(e.remoteArm(), false)
  })

  it('remoteDisarm(true) 撤防并批量闭环待处理事件', () => {
    const e = new PitGuardEngine()
    e.setThresholds({ ...T, risk: 0.2 })
    e.step()
    let s = e.getSnapshot()
    assert.equal(s.events.length, 1)
    assert.equal(s.events[0].alarm_state, '报警中')
    assert.equal(s.events[0].handle_state, '待处理')
    const alarmOn = s.actuators.lightLevel
    assert.equal(alarmOn, 1)

    assert.equal(e.remoteDisarm(true), true)
    s = e.getSnapshot()
    assert.equal(s.actuators.armed, false)
    assert.equal(s.actuators.lightLevel, 0)
    assert.equal(s.actuators.buzzerLevel, 0)
    assert.equal(s.actuators.lastRemote, '撤防 0x46')
    assert.equal(s.events[0].alarm_state, '已解除')
    assert.equal(s.events[0].handle_state, '已解除')
    assert.equal(s.events[0].handled_at, s.time)
    assert.equal(s.network.messages[0].title, '远程控制 · 撤防并处置闭环')
    assert.ok(s.notices.some((n) => n.text.includes('事件处置闭环')))
  })

  it('acknowledgeEvent 标记处置完成，重复确认与不存在的 id 返回 false', () => {
    const e = new PitGuardEngine()
    e.setThresholds({ ...T, risk: 0.2 })
    run(e, 3)
    let s = e.getSnapshot()
    assert.equal(s.events.length, 1, '同级别持续期间不应重复建事件')
    assert.equal(s.events[0].alarm_state, '报警中')
    assert.equal(s.events[0].handle_state, '待处理')

    assert.equal(e.acknowledgeEvent(999), false)
    assert.equal(e.acknowledgeEvent(1), true)
    assert.equal(e.acknowledgeEvent(1), false, '已处置事件不可重复确认')
    s = e.getSnapshot()
    assert.equal(s.events[0].alarm_state, '报警中')
    assert.equal(s.events[0].handle_state, '已解除')
    assert.equal(s.events[0].handled_at, SIM.baseTime + 3 * TICK)
    assert.ok(s.notices.some((n) => n.text.includes('事件 #1 已由值班人员标记为处置完成')))

    // 事件仍处于报警中时，resolveAllPendingEvents 不处理
    e.resolveAllPendingEvents()
    assert.equal(e.getSnapshot().events[0].handle_state, '已解除')
  })

  it('resolveAllPendingEvents 仅批量确认“已解除 + 待处理”的事件', () => {
    const e = new PitGuardEngine()
    e.setThresholds({ ...T, risk: 0.2 })
    e.step()
    let s = e.getSnapshot()
    assert.equal(s.events[0].alarm_state, '报警中')

    // 调高阈值 → 降级并解除事件，但处置状态仍待处理
    e.setThresholds({ ...T, risk: 0.99 })
    run(e, 3)
    s = e.getSnapshot()
    assert.equal(s.grading.level, 0)
    assert.equal(s.events.length, 1)
    assert.equal(s.events[0].alarm_state, '已解除')
    assert.equal(s.events[0].handle_state, '待处理')
    assert.equal(s.events[0].handled_at, undefined)

    e.resolveAllPendingEvents()
    s = e.getSnapshot()
    assert.equal(s.events[0].handle_state, '已解除')
    assert.equal(s.events[0].handled_at, s.time)
    assert.ok(s.notices[s.notices.length - 1].text.includes('已批量确认 1 条'))

    // 再次调用不产生新通知
    const noticeCount = s.notices.length
    e.resolveAllPendingEvents()
    assert.equal(e.getSnapshot().notices.length, noticeCount)
  })
})

describe('运行控制', () => {
  it('暂停 / 后台暂停 / 恢复', () => {
    const e = new PitGuardEngine()
    e.togglePause()
    let s = e.getSnapshot()
    assert.equal(s.paused, true)
    assert.equal(s.backgroundPaused, false)

    // 已暂停时后台暂停不接管
    e.pauseForBackground()
    s = e.getSnapshot()
    assert.equal(s.paused, true)
    assert.equal(s.backgroundPaused, false)

    e.resume()
    s = e.getSnapshot()
    assert.equal(s.paused, false)
    assert.equal(s.backgroundPaused, false)

    e.pauseForBackground()
    s = e.getSnapshot()
    assert.equal(s.paused, true)
    assert.equal(s.backgroundPaused, true)

    // 切回前台恢复
    e.resume()
    s = e.getSnapshot()
    assert.equal(s.paused, false)
    assert.equal(s.backgroundPaused, false)
  })

  it('速度档位 0.1–8× 可选并钳制在区间内', () => {
    const e = new PitGuardEngine()
    assert.deepEqual([...SIM_SPEEDS], [0.1, 0.25, 0.5, 1, 2, 4, 8])
    e.setSpeed(2)
    assert.equal(e.getSnapshot().speed, 2)
    e.setSpeed(4)
    assert.equal(e.getSnapshot().speed, 4)
    e.setSpeed(8)
    assert.equal(e.getSnapshot().speed, 8)
    e.setSpeed(9)
    assert.equal(e.getSnapshot().speed, 8)
    e.setSpeed(0.01)
    assert.equal(e.getSnapshot().speed, 0.1)
    e.setSpeed(0.25)
    assert.equal(e.getSnapshot().speed, 0.25)
    e.setSpeed(0.1)
    assert.equal(e.getSnapshot().speed, 0.1)
    e.setSpeed(1.5)
    assert.equal(e.getSnapshot().speed, 1.5)
    e.setSpeed(0.5)
    assert.equal(e.getSnapshot().speed, 0.5)
    e.setSpeed(1)
    assert.equal(e.getSnapshot().speed, 1)
  })

  it('resetSimulation 复位现场但保留速度与阈值配置', () => {
    const e = new PitGuardEngine()
    e.setSpeed(2)
    e.setThresholds({ ...T, tilt: 0.8 })
    e.startDemo()
    run(e, 6)
    e.togglePause()
    const before = e.getSnapshot()
    assert.ok(before.events.length > 0)

    e.resetSimulation()
    const s = e.getSnapshot()
    assert.equal(s.tickCount, 0)
    assert.equal(s.time, SIM.baseTime)
    assert.equal(s.history.length, SIM.seedTicks)
    assert.equal(s.events.length, 0)
    assert.equal(s.demo.active, false)
    assert.equal(s.demo.completed, false)
    assert.equal(s.demo.tick, 0)
    assert.equal(s.paused, false)
    assert.equal(s.backgroundPaused, false)
    assert.equal(s.speed, 2)
    assert.equal(s.thresholds.tilt, 0.8)
    assert.equal(s.forecastStats.samples, 527)
    assert.deepEqual(s.aiStats, { pirTriggers: 0, aiConfirmed: 0, filtered: 0, captures: 0 })
    assert.equal(s.network.published, 0)
    assert.equal(s.events.length, 0)
    // 事件序号复位：新的预警从 #1 开始
    assert.equal(e.toggleScenario('rain'), true)
    e.setThresholds({ ...T, risk: 0.2 })
    e.step()
    const next = e.getSnapshot()
    assert.equal(next.events[0].event_id, 1)
  })
})
