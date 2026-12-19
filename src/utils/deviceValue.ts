import type { ExtensionKey, Snapshot } from '../simulation/types'
import { DEVICE_MAP } from '../config'

export type ReadingState = 'ok' | 'info' | 'warn' | 'alert' | 'off' | 'muted'

export interface DeviceReading {
  text: string
  sub: string
  state: ReadingState
  /** numeric value when plottable / comparable with threshold */
  value: number | null
  unit: string
}

export const EXT_OF_DEVICE: Record<string, ExtensionKey> = {
  'EXT-TH': 'thermistor',
  'EXT-LDR': 'photoresistor',
  'EXT-VIB': 'vibration',
  'EXT-IR': 'irRedundant',
}

export function readingFor(id: string, snap: Snapshot): DeviceReading {
  const t = snap.telemetry
  const g = snap.grading
  const a = snap.actuators
  const n = snap.network
  const ext = EXT_OF_DEVICE[id]
  if (ext && !snap.extensions[ext]) {
    return { text: '未接入', sub: '预留扩展通道', state: 'muted', value: null, unit: '' }
  }
  switch (id) {
    case 'NODE-A':
    case 'NODE-B':
    case 'NODE-C': {
      const key = id.slice(-1) as 'A' | 'B' | 'C'
      const st = n.nodes[key]
      return st.online
        ? { text: '在线', sub: `RSSI ${st.rssi} dBm · ZigBee`, state: 'ok', value: st.rssi, unit: 'dBm' }
        : { text: '离线', sub: `本地下发缓存 ${st.cached} 帧`, state: 'off', value: null, unit: '' }
    }
    case 'RDR-01':
      return {
        text: `${t.dispCum.toFixed(2)} mm`,
        sub: `靶距 ${t.radar1Dist.toFixed(3)} m · 阈值 ${snap.thresholds.dispCum} mm`,
        state: g.overCum ? 'alert' : g.overRate ? 'warn' : 'ok',
        value: t.dispCum,
        unit: 'mm',
      }
    case 'RDR-02':
      return {
        text: `${t.settle.toFixed(2)} mm`,
        sub: `地表沉降 · 靶距 ${t.radar2Dist.toFixed(3)} m`,
        state: t.settle > 12 ? 'warn' : 'ok',
        value: t.settle,
        unit: 'mm',
      }
    case 'IMU-01':
      return {
        text: `${t.tilt.toFixed(2)}°`,
        sub: `支护倾角 · 阈值 ${snap.thresholds.tilt}°`,
        state: g.overTilt ? 'alert' : t.tilt > snap.thresholds.tilt * 0.75 ? 'warn' : 'ok',
        value: t.tilt,
        unit: '°',
      }
    case 'IMU-02':
      return {
        text: `${t.tiltBuilding.toFixed(2)}°`,
        sub: '既有住宅立面倾斜 · 报警值 0.4°',
        state: t.tiltBuilding > 0.4 ? 'alert' : t.tiltBuilding > 0.3 ? 'warn' : 'ok',
        value: t.tiltBuilding,
        unit: '°',
      }
    case 'GYRO-01':
      return {
        text: `${t.tiltGyro.toFixed(2)}°`,
        sub: `与 IMU-01 互校验 Δ${Math.abs(t.tiltGyro - t.tilt).toFixed(3)}°`,
        state: 'ok',
        value: t.tiltGyro,
        unit: '°',
      }
    case 'IMU-03': {
      const v = t.tilt * 0.95
      return {
        text: `${v.toFixed(2)}°`,
        sub: `南侧冠梁 · 阈值 ${snap.thresholds.tilt}° · 与 IMU-01 多点对照`,
        state: v > snap.thresholds.tilt ? 'alert' : v > snap.thresholds.tilt * 0.75 ? 'warn' : 'ok',
        value: v,
        unit: '°',
      }
    }
    case 'RG-01':
      return {
        text: `${t.rain.toFixed(1)} mm/h`,
        sub: t.rain > 0.5 ? '降雨入渗耦合中' : '无降雨',
        state: t.rain >= 10 ? 'warn' : t.rain > 0.5 ? 'info' : 'ok',
        value: t.rain,
        unit: 'mm/h',
      }
    case 'DHT-01':
      return { text: `${t.temp.toFixed(1)} °C`, sub: `相对湿度 ${t.humidity.toFixed(0)} %RH`, state: 'ok', value: t.temp, unit: '°C' }
    case 'PCF-01':
      return {
        text: `${(0.62 + t.soil * 1.9).toFixed(2)} V`,
        sub: `AIN0 含水率 · AIN1 雨量 · AIN2 预留`,
        state: 'ok',
        value: null,
        unit: 'V',
      }
    case 'SM-01':
      return {
        text: `${(t.soilShallow * 100).toFixed(1)} %`,
        sub: `浅层探针 · 变化率 ${t.soilRate.toFixed(2)}/h`,
        state: g.soilRapidUp ? 'warn' : g.soilRapid ? 'warn' : 'ok',
        value: t.soilShallow * 100,
        unit: '%',
      }
    case 'SM-02':
      return {
        text: `${(t.soilDeep * 100).toFixed(1)} %`,
        sub: `深层探针 · 阈值 ${(snap.thresholds.soilHigh * 100).toFixed(0)} %`,
        state: t.soilDeep > snap.thresholds.soilHigh ? 'warn' : 'ok',
        value: t.soilDeep * 100,
        unit: '%',
      }
    case 'SM-03': {
      const v = t.soilShallow * 0.94 * 100
      return {
        text: `${v.toFixed(1)} %`,
        sub: `南侧边坡探针 · 变化率 ${t.soilRate.toFixed(2)}/h · 多点对照`,
        state: g.soilRapidUp ? 'warn' : g.soilRapid ? 'warn' : 'ok',
        value: v,
        unit: '%',
      }
    }
    case 'AQ-01':
      return {
        text: `${t.air.toFixed(2)}`,
        sub: `空气质量指数 · 限值 ${snap.thresholds.air}`,
        state: t.air > snap.thresholds.air ? 'alert' : t.air > snap.thresholds.air * 0.9 ? 'warn' : 'ok',
        value: t.air,
        unit: '',
      }
    case 'SN-01':
      return {
        text: `${t.noise.toFixed(1)} dB`,
        sub: `施工噪声 · 限值 ${snap.thresholds.noise} dB`,
        state: t.noise > snap.thresholds.noise ? 'alert' : t.noise > snap.thresholds.noise * 0.9 ? 'warn' : 'ok',
        value: t.noise,
        unit: 'dB',
      }
    case 'SN-02': {
      const v = Math.max(0, t.noise - 2.2)
      return {
        text: `${v.toFixed(1)} dB`,
        sub: `东侧场界噪声 · 限值 ${snap.thresholds.noise} dB · 多点对照`,
        state: v > snap.thresholds.noise ? 'alert' : v > snap.thresholds.noise * 0.9 ? 'warn' : 'ok',
        value: v,
        unit: 'dB',
      }
    }
    case 'SMK-01':
      return {
        text: `${t.smoke.toFixed(3)} %obs/m`,
        sub: `烟雾浓度 · 限值 ${snap.thresholds.smoke} %obs/m`,
        state: t.smoke > snap.thresholds.smoke ? 'alert' : t.smoke > snap.thresholds.smoke * 0.9 ? 'warn' : 'ok',
        value: t.smoke,
        unit: '%obs/m',
      }
    case 'SMK-ENV':
      return {
        text: `环境指数 ${t.envScore.toFixed(2)}`,
        sub: `噪声/烟雾/空气三路融合 · 评分`,
        state: g.envExceeded ? 'alert' : g.envNear ? 'warn' : 'ok',
        value: t.envScore,
        unit: '',
      }
    case 'PIR-01':
      return t.pir1
        ? { text: '触发', sub: '检测到人体红外 · 请求 AI 复核', state: 'warn', value: 1, unit: '' }
        : { text: '待机', sub: '出入口红外幕帘', state: 'ok', value: 0, unit: '' }
    case 'PIR-02':
      return t.pir2
        ? { text: '触发', sub: '临边区域检测到人员活动', state: 'alert', value: 1, unit: '' }
        : { text: '待机', sub: '临边警戒区', state: 'ok', value: 0, unit: '' }
    case 'BEAM-01': {
      const blocked = t.beamBlocked || (snap.extensions.irRedundant && t.extIr)
      return blocked
        ? { text: '遮挡', sub: '红外光束被遮挡 · edge_open=1', state: 'alert', value: 1, unit: '' }
        : { text: '通光', sub: '临边警戒线 6.4 m 对射正常', state: 'ok', value: 0, unit: '' }
    }
    case 'GATEWAY-01':
      return {
        text: '协调器在线',
        sub: `ZigBee 星型网 · ${Object.values(n.nodes).filter((x) => x.online).length}/3 节点在线`,
        state: 'ok',
        value: null,
        unit: '',
      }
    case 'EC600M-01':
      return n.fourGOnline && n.mqttOnline
        ? { text: '4G / MQTT 在线', sub: `已发布 ${n.published} 条 · 补传 ${n.flushed} 条`, state: 'ok', value: null, unit: '' }
        : { text: '4G 离线', sub: `缓存 ${n.pendingCache} 条 · 等待重连补传`, state: 'off', value: null, unit: '' }
    case 'RELAY-01':
      return a.relayOn
        ? { text: '吸合', sub: '继电器闭合 → 排水泵供电', state: 'alert', value: 1, unit: '' }
        : { text: '断开', sub: '排水泵未供电', state: 'ok', value: 0, unit: '' }
    case 'OLED-01':
      return { text: a.oled[0], sub: a.oled[1], state: a.armed ? 'info' : 'muted', value: null, unit: '' }
    case 'IRRX-01':
      return {
        text: a.lastRemote,
        sub: 'NEC 协议 · 0x45 布防 / 0x46 撤防消音',
        state: 'info',
        value: null,
        unit: '',
      }
    case 'LED-01': {
      const labels = ['熄灭', '黄灯常亮', '红灯常亮', '红色频闪']
      return {
        text: labels[a.lightLevel],
        sub: a.armed ? '声光报警执行中' : '已撤防 · 声光抑制',
        state: a.lightLevel >= 3 ? 'alert' : a.lightLevel === 2 ? 'warn' : a.lightLevel === 1 ? 'warn' : 'ok',
        value: a.lightLevel,
        unit: '',
      }
    }
    case 'BUZZER-01':
      return {
        text: a.buzzerLevel === 0 ? (a.armed ? '静音' : '撤防静音') : ['', '短促提示音', '连续蜂鸣', '循环蜂鸣'][a.buzzerLevel],
        sub: a.buzzerPattern,
        state: a.buzzerLevel >= 2 ? 'alert' : a.buzzerLevel === 1 ? 'warn' : 'ok',
        value: a.buzzerLevel,
        unit: '',
      }
    case 'STEP-01':
      return {
        text: a.gateClosed ? '落杆封闭' : '抬杆放行',
        sub: a.manualGate !== null ? '手动优先控制中' : '自动：三级预警联动',
        state: a.gateClosed ? 'alert' : 'ok',
        value: a.gateClosed ? 1 : 0,
        unit: '',
      }
    case 'PUMP-01':
      return {
        text: a.pumpOn ? '强排运行' : '停止',
        sub: a.manualPump !== null ? '手动优先控制中' : `积水水位 ${(t.waterLevel * 100).toFixed(0)}%`,
        state: a.pumpOn ? 'alert' : 'ok',
        value: a.pumpOn ? 1 : 0,
        unit: '',
      }
    case 'CAM-01':
    case 'CAM-02':
    case 'CAM-03':
    case 'CAM-04':
    case 'CAM-05':
    case 'CAM-06':
    case 'CAM-07': {
      const state =
        t.intruderState === 'confirmed' ? 'alert' : t.intruderState === 'suspected' ? 'warn' : 'ok'
      const label =
        t.intruderState === 'confirmed'
          ? `检出人员 · 置信度 ${(t.aiConfidence * 100).toFixed(0)}%`
          : t.intruderState === 'suspected'
            ? `疑似目标分析中 · ${(t.aiConfidence * 100).toFixed(0)}%`
            : 'AI 巡检中 · 未发现异常'
      return {
        text: t.intruderState === 'none' ? 'AI 巡检中' : label.slice(0, 10),
        sub: `${label} · 抓拍 ${a.aiCaptures} 帧`,
        state,
        value: t.aiConfidence,
        unit: '',
      }
    }
    case 'EXT-TH':
      return { text: `${t.extTemp.toFixed(2)} °C`, sub: '热敏电阻 · 温度补偿通道 AIN3', state: 'info', value: t.extTemp, unit: '°C' }
    case 'EXT-LDR':
      return { text: `${t.extLight.toFixed(0)} lx`, sub: '光敏模块 · 昼夜/亮度适配', state: 'info', value: t.extLight, unit: 'lx' }
    case 'EXT-VIB':
      return {
        text: g.level >= 2 ? '振动提醒' : '待机',
        sub: g.level >= 2 ? `二级及以上预警触发振动` : '预留振动驱动接口',
        state: g.level >= 2 ? 'warn' : 'info',
        value: null,
        unit: '',
      }
    case 'EXT-IR':
      return {
        text: t.extIr ? '遮挡' : '通光',
        sub: '冗余红外通道 · 与主通道互校验',
        state: t.extIr ? 'alert' : 'info',
        value: t.extIr ? 1 : 0,
        unit: '',
      }
    default:
      return { text: '—', sub: DEVICE_MAP[id]?.model ?? '', state: 'info', value: null, unit: '' }
  }
}
