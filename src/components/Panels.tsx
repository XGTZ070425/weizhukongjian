import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Activity,
  AlertTriangle,
  Bell,
  BrainCircuit,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudOff,
  CloudRain,
  Crosshair,
  Database,
  Droplets,
  Gauge,
  HardHat,
  HelpCircle,
  Info,
  Layers,
  LineChart as LineChartIcon,
  Minus,
  Network,
  Pause,
  Play,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  Siren,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
  WifiOff,
  Wind,
  X,
} from 'lucide-react'
import {
  BRAND,
  CAMERA_IDS,
  CAMERA_PRESETS,
  DEMO_STAGES,
  DEMO_TOTAL_TICKS,
  DEVICE_KIND_LABEL,
  DEVICE_MAP,
  DOMAIN_META,
  LEVEL_META,
  SENSOR_DOMAINS,
  SIM_SPEEDS,
} from '../config'
import { aiConfirmMetrics, formatClock, formatDateTime } from '../simulation/analytics'
import { engine } from '../simulation/engine'
import type {
  AppView,
  CameraPreset,
  Level,
  Notice,
  ScenarioKey,
  SensorDomain,
  Snapshot,
  ViewMode,
} from '../simulation/types'
import type { SoundPrefs } from '../utils/sound'
import { readingFor, type ReadingState } from '../utils/deviceValue'
import type { LayerState } from '../scene/Scene'
import { cctvBridge, CCTV_RES, type CctvCameraId } from '../scene/cctv'
import { Bar, cx, DomainTag, LevelBadge, Segmented, Spark, Toggle } from './ui'

// ---------------------------------------------------------------- shared shell

export function Panel({
  title,
  icon,
  extra,
  children,
  className,
}: {
  title: string
  icon?: ReactNode
  extra?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('pg-panel', className)}>
      <header className="pg-panel-head">
        <h3>
          {icon}
          <span>{title}</span>
        </h3>
        {extra && <div className="pg-panel-extra">{extra}</div>}
      </header>
      <div className="pg-panel-body">{children}</div>
    </section>
  )
}

// ---------------------------------------------------------------- top bar

const NAV: { id: AppView; label: string; icon: ReactNode }[] = [
  { id: 'overview', label: '态势总览', icon: <Gauge size={15} /> },
  { id: 'network', label: '感知网络', icon: <Network size={15} /> },
  { id: 'analysis', label: '分析预警', icon: <LineChartIcon size={15} /> },
  { id: 'config', label: '系统配置', icon: <Settings size={15} /> },
]

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function TopBar({
  snap,
  view,
  onNav,
  onHelp,
  sound,
  onToggleSound,
  onSoundChange,
  onPreviewAlarm,
}: {
  snap: Snapshot
  view: AppView
  onNav: (v: AppView) => void
  onHelp: () => void
  sound: SoundPrefs
  onToggleSound: () => void
  onSoundChange: (patch: Partial<SoundPrefs>) => void
  onPreviewAlarm: (level: Level) => void
}) {
  const d = new Date(snap.time)
  const demo = snap.demo
  const [soundOpen, setSoundOpen] = useState(false)
  const soundOn = sound.enabled
  const t = snap.telemetry
  const a = snap.actuators
  const live = soundOn && !snap.paused && !snap.backgroundPaused
  const rainAudible = live && sound.envOn && t.rain >= 0.5
  const pumpAudible = live && sound.envOn && a.pumpOn
  const buzzerAudible = live && sound.alarmOn && a.buzzerLevel > 0
  return (
    <header className="pg-top">
      <div className="pg-brand">
        <span className="pg-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="26" height="26">
            <path
              d="M32 8l19 7.4V29c0 11.6-7.9 20.6-19 25.4C20.9 49.6 13 40.6 13 29V15.4z"
              fill="none"
              stroke="currentColor"
              strokeWidth="4.6"
              strokeLinejoin="round"
            />
            <path d="M21 34h22M24.5 41.5h15M28 26.5h8" stroke="var(--lv1, #e6a56f)" strokeWidth="4.2" strokeLinecap="round" />
          </svg>
        </span>
        <div className="pg-brand-text">
          <div className="pg-brand-line">
            <strong className="pg-brand-name">{BRAND.name}</strong>
            <span className="pg-brand-latin">{BRAND.latin}</span>
          </div>
          <small className="pg-brand-sub">{BRAND.product}</small>
        </div>
      </div>

      <nav className="pg-nav" aria-label="主导航">
        {NAV.map((n) => (
          <button
            key={n.id}
            type="button"
            className={cx('pg-nav-btn', view === n.id && 'is-active')}
            aria-current={view === n.id ? 'page' : undefined}
            onClick={() => onNav(n.id)}
          >
            {n.icon}
            <span>{n.label}</span>
          </button>
        ))}
      </nav>

      <div className="pg-top-right">
        {demo.active && (
          <span className="pg-chip is-demo is-live">
            <i className="pg-pulse-dot" />
            演练中 {demo.tick}/{DEMO_TOTAL_TICKS} · ×{snap.speed}
          </span>
        )}
        {!demo.active && demo.completed && (
          <span className="pg-chip is-demo is-done">
            <CheckCircle2 size={13} />
            演练完成
          </span>
        )}
        <span className={cx('pg-chip', snap.network.fourGOnline ? 'is-ok' : 'is-off')} title={`MQTT ${snap.network.lastTopic || '等待发布'}`}>
          {snap.network.fourGOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
          4G/MQTT {snap.network.fourGOnline ? '在线' : `离线 · 缓存 ${snap.network.pendingCache}`}
        </span>
        <div className="pg-clock" title="仿真时钟（每周期 10 模拟分钟）">
          <Clock size={14} />
          <div>
            <strong>{formatDateTime(snap.time)}</strong>
            <small>
              {WEEKDAYS[d.getUTCDay()]} · 第 {snap.tickCount} 周期 · ×{snap.speed}
              {snap.paused ? ' · 已暂停' : ''}
            </small>
          </div>
        </div>
        <LevelBadge level={snap.grading.level} short={false} big />
        <div className="pg-top-btns">
          <button
            type="button"
            className={cx('pg-icon-btn', snap.paused && 'is-active')}
            onClick={() => engine.togglePause()}
            title={snap.paused ? '继续仿真（Space）' : '暂停仿真（Space）'}
            aria-label={snap.paused ? '继续仿真' : '暂停仿真'}
          >
            {snap.paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <div className="pg-sound-wrap">
            <button
              type="button"
              className={cx('pg-icon-btn', soundOn && 'is-active')}
              onClick={onToggleSound}
              title={soundOn ? '关闭环境声与警报声（M）' : '开启环境声与警报声（M · WebAudio 实时合成）'}
              aria-label={soundOn ? '关闭声音' : '开启声音'}
            >
              {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <button
              type="button"
              className={cx('pg-sound-caret', soundOpen && 'is-active')}
              onClick={() => setSoundOpen((v) => !v)}
              title="声音设置：主音量 / 环境声 / 警报声 / 讲解音量 / 试听"
              aria-label="声音设置"
              aria-expanded={soundOpen}
            >
              <ChevronDown size={11} />
            </button>
            {soundOpen && (
              <>
                <div className="pg-pop-backdrop" onClick={() => setSoundOpen(false)} />
                <div className="pg-sound-pop" role="dialog" aria-label="声音设置">
                  <div className="pg-sound-head">
                    <span>
                      <Volume2 size={13} /> 声音设置
                    </span>
                    <em>WebAudio 合成</em>
                  </div>
                  <label className="pg-sound-vol is-master">
                    <span>主音量</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(sound.volume * 100)}
                      onChange={(e) => onSoundChange({ volume: Number(e.target.value) / 100 })}
                      aria-label="主音量"
                    />
                    <b>{Math.round(sound.volume * 100)}%</b>
                  </label>
                  <div className="pg-sound-ch">
                    <div className="pg-pop-row">
                      <span>
                        <CloudRain size={13} /> 环境声 · 雨声 / 风噪 / 排水泵
                      </span>
                      <Toggle checked={sound.envOn} onChange={(v) => onSoundChange({ envOn: v })} label="环境声" />
                    </div>
                    <label className={cx('pg-sound-vol is-env', !sound.envOn && 'is-off')}>
                      <span>音量</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(sound.envVolume * 100)}
                        onChange={(e) => onSoundChange({ envVolume: Number(e.target.value) / 100 })}
                        aria-label="环境声音量"
                      />
                      <b>{Math.round(sound.envVolume * 100)}%</b>
                    </label>
                  </div>
                  <div className="pg-sound-ch">
                    <div className="pg-pop-row">
                      <span>
                        <Siren size={13} /> 警报声 · L1 / L2 / L3 分级蜂鸣
                      </span>
                      <Toggle checked={sound.alarmOn} onChange={(v) => onSoundChange({ alarmOn: v })} label="警报声" />
                    </div>
                    <label className={cx('pg-sound-vol is-alarm', !sound.alarmOn && 'is-off')}>
                      <span>音量</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(sound.alarmVolume * 100)}
                        onChange={(e) => onSoundChange({ alarmVolume: Number(e.target.value) / 100 })}
                        aria-label="警报声音量"
                      />
                      <b>{Math.round(sound.alarmVolume * 100)}%</b>
                    </label>
                  </div>
                  <div className="pg-sound-ch">
                    <div className="pg-pop-row">
                      <span>
                        <Volume2 size={13} /> 语音讲解 · 演练阶段中文播报
                      </span>
                      <Toggle checked={sound.narrOn} onChange={(v) => onSoundChange({ narrOn: v })} label="语音讲解" />
                    </div>
                    <label className={cx('pg-sound-vol is-narr', !sound.narrOn && 'is-off')}>
                      <span>音量</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(sound.narrVolume * 100)}
                        onChange={(e) => onSoundChange({ narrVolume: Number(e.target.value) / 100 })}
                        aria-label="讲解音量"
                      />
                      <b>{Math.round(sound.narrVolume * 100)}%</b>
                    </label>
                  </div>
                  <div className="pg-sound-live" aria-live="off">
                    {soundOn ? (
                      <>
                        <span className={cx('pg-sound-tag', rainAudible && 'is-on')}>雨声 {t.rain.toFixed(1)} mm/h</span>
                        <span className={cx('pg-sound-tag', pumpAudible && 'is-on')}>排水泵 {a.pumpOn ? '运行' : '停'}</span>
                        <span className={cx('pg-sound-tag', buzzerAudible && 'is-on')}>
                          蜂鸣 {buzzerAudible ? `L${a.buzzerLevel}` : '静音'}
                        </span>
                        <span className={cx('pg-sound-tag', live && sound.narrOn && demo.active && 'is-on')}>
                          讲解 {sound.narrOn ? (demo.active ? '播报中' : '就绪') : '关闭'}
                        </span>
                      </>
                    ) : (
                      <span className="pg-sound-off">声音已关闭 · 点击喇叭或按 M 一键开启</span>
                    )}
                  </div>
                  <div className="pg-pop-row">
                    <span>
                      <Bell size={13} /> 试听警报
                    </span>
                    <div className="pg-sound-preview">
                      {([1, 2, 3] as Level[]).map((lv) => (
                        <button
                          key={lv}
                          type="button"
                          disabled={!soundOn || !sound.alarmOn}
                          title={`试听 ${LEVEL_META[lv].name} · ${LEVEL_META[lv].pattern}`}
                          onClick={() => onPreviewAlarm(lv)}
                        >
                          L{lv}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="pg-pop-foot">
                    主音量为总控；环境声（雨声随雨强连续增强，风噪为工地底噪，排水泵与闸门动作声随设备联动）与警报声（L1 短促 / L2 连续 / L3 循环）可分别开关并独立调节音量；一键演练时语音讲解按阶段播报并显示字幕，可单独关闭与调节音量；仿真暂停或页面切到后台时自动静默。
                  </div>
                </div>
              </>
            )}
          </div>
          <button type="button" className="pg-icon-btn" onClick={onHelp} title="帮助与快捷键（?）" aria-label="帮助">
            <HelpCircle size={16} />
          </button>
        </div>
      </div>
    </header>
  )
}

// ---------------------------------------------------------------- left column

type DomState = 'ok' | 'warn' | 'alert'

const STATE_LABEL: Record<DomState, string> = { ok: '正常', warn: '关注', alert: '越限' }

function domainRows(snap: Snapshot): { key: SensorDomain; state: DomState; stateLabel: string; metrics: string[] }[] {
  const t = snap.telemetry
  const g = snap.grading
  const T = snap.thresholds
  const deformRatio = Math.max(t.dispCum / T.dispCum, t.dispRate / T.dispRate, t.tilt / T.tilt, t.tiltBuilding / 0.4)
  const deformState: DomState = g.overCum || g.overRate || g.overTilt || t.tiltBuilding > 0.4 ? 'alert' : deformRatio >= 0.75 ? 'warn' : 'ok'
  const waterState: DomState = g.soilRapidUp ? 'alert' : t.soil > T.soilHigh || t.rain >= 10 ? 'warn' : 'ok'
  const envState: DomState = g.envExceeded ? 'alert' : g.envNear ? 'warn' : 'ok'
  const humanState: DomState = g.intruderDual ? 'alert' : t.pir1 || t.pir2 || t.intruderState === 'suspected' ? 'warn' : 'ok'
  const beamBlocked = t.beamBlocked || (snap.extensions.irRedundant && t.extIr)
  return [
    {
      key: 'deform',
      state: deformState,
      stateLabel: deformState === 'alert' ? '越限' : deformState === 'warn' ? '关注' : STATE_LABEL.ok,
      metrics: [`累计 ${t.dispCum.toFixed(1)} mm`, `速率 ${t.dispRate.toFixed(2)} mm/h`, `倾角 ${t.tilt.toFixed(2)}°`],
    },
    {
      key: 'water',
      state: waterState,
      stateLabel: g.soilRapidUp ? '入渗骤升' : t.soil > T.soilHigh ? '偏高' : t.rain >= 10 ? '强降雨' : STATE_LABEL.ok,
      metrics: [`雨强 ${t.rain.toFixed(1)} mm/h`, `含水率 ${(t.soil * 100).toFixed(0)}%`, `入渗 ${t.soilRate.toFixed(2)}/h`],
    },
    {
      key: 'env',
      state: envState,
      stateLabel: g.envExceeded ? '超限' : g.envNear ? '临近' : STATE_LABEL.ok,
      metrics: [`噪声 ${t.noise.toFixed(1)} dB`, `烟雾 ${t.smoke.toFixed(3)}`, `空气 ${t.air.toFixed(2)}`],
    },
    {
      key: 'human',
      state: humanState,
      stateLabel: g.intruderDual ? '双确认' : t.intruderState === 'suspected' ? '疑似' : t.pir1 || t.pir2 ? 'PIR 触发' : STATE_LABEL.ok,
      metrics: [
        `PIR ${t.pir1 || t.pir2 ? '触发' : '待机'}`,
        `对射 ${beamBlocked ? '遮挡' : '通光'}`,
        `AI ${t.intruderState === 'confirmed' ? '确认' : t.intruderState === 'suspected' ? '疑似' : '巡检'}`,
      ],
    },
  ]
}

function DomainStatus({ snap }: { snap: Snapshot }) {
  const rows = domainRows(snap)
  return (
    <Panel
      title="四域运行态势"
      icon={<Layers size={14} />}
      extra={<span className="pg-mini-chip">{rows.filter((r) => r.state !== 'ok').length > 0 ? `${rows.filter((r) => r.state !== 'ok').length} 域需关注` : '全域平稳'}</span>}
    >
      <div className="pg-domains">
        {rows.map((r) => {
          const meta = DOMAIN_META[r.key]
          return (
            <div key={r.key} className={cx('pg-domain', `is-${r.state}`)} style={{ ['--dc' as string]: meta.color }}>
              <div className="pg-domain-head">
                <span className="pg-domain-name">
                  <i />
                  {meta.label}
                </span>
                <span className={cx('pg-state', `is-${r.state}`)}>{r.stateLabel}</span>
              </div>
              <div className="pg-domain-metrics">
                {r.metrics.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="pg-domain-foot">
        <span>
          <Radio size={12} /> ZigBee 三节点 {Object.values(snap.network.nodes).filter((n) => n.online).length}/3 在线
        </span>
        <span>
          <Database size={12} /> 采样周期 10 min · 滑动窗口 {snap.thresholds.forecastWinH} h
        </span>
      </div>
    </Panel>
  )
}

interface TmCell {
  key: string
  label: string
  value: string
  unit: string
  ratio: number
  marker?: number
  state: DomState
  color: string
  series: number[]
}

function telemetryCells(snap: Snapshot): TmCell[] {
  const t = snap.telemetry
  const g = snap.grading
  const T = snap.thresholds
  const tail = snap.history.slice(-28)
  const pick = (k: 'dispCum' | 'dispRate' | 'tilt' | 'rain' | 'soil' | 'noise' | 'smoke' | 'air' | 'settle' | 'risk') =>
    tail.map((s) => s[k])
  const band = (r: number): DomState => (r >= 1 ? 'alert' : r >= 0.9 ? 'warn' : 'ok')
  const cd = DOMAIN_META.deform.color
  const cw = DOMAIN_META.water.color
  const ce = DOMAIN_META.env.color
  return [
    {
      key: 'dispCum',
      label: '累计位移',
      value: t.dispCum.toFixed(1),
      unit: 'mm',
      ratio: t.dispCum / T.dispCum,
      marker: 1,
      state: g.overCum ? 'alert' : t.dispCum / T.dispCum >= 0.75 ? 'warn' : 'ok',
      color: cd,
      series: pick('dispCum'),
    },
    {
      key: 'dispRate',
      label: '位移速率',
      value: t.dispRate.toFixed(2),
      unit: 'mm/h',
      ratio: t.dispRate / T.dispRate,
      marker: 1,
      state: g.overRate ? 'alert' : t.dispRate / T.dispRate >= 0.75 ? 'warn' : 'ok',
      color: cd,
      series: pick('dispRate'),
    },
    {
      key: 'tilt',
      label: '支护倾角',
      value: t.tilt.toFixed(2),
      unit: '°',
      ratio: t.tilt / T.tilt,
      marker: 1,
      state: g.overTilt ? 'alert' : t.tilt / T.tilt >= 0.75 ? 'warn' : 'ok',
      color: cd,
      series: pick('tilt'),
    },
    {
      key: 'rain',
      label: '降雨强度',
      value: t.rain.toFixed(1),
      unit: 'mm/h',
      ratio: t.rain / 22,
      state: t.rain >= 15 ? 'warn' : 'ok',
      color: cw,
      series: pick('rain'),
    },
    {
      key: 'soil',
      label: '土壤含水率',
      value: (t.soil * 100).toFixed(1),
      unit: '%',
      ratio: (t.soil * 100) / (T.soilHigh * 100),
      marker: 1,
      state: g.soilRapidUp ? 'alert' : t.soil > T.soilHigh ? 'warn' : 'ok',
      color: cw,
      series: pick('soil').map((v) => v * 100),
    },
    {
      key: 'settle',
      label: '地表沉降',
      value: t.settle.toFixed(2),
      unit: 'mm',
      ratio: t.settle / 20,
      marker: 12 / 20,
      state: t.settle > 12 ? 'warn' : 'ok',
      color: cd,
      series: pick('settle'),
    },
    {
      key: 'noise',
      label: '施工噪声',
      value: t.noise.toFixed(1),
      unit: 'dB',
      ratio: t.noise / T.noise,
      marker: 1,
      state: band(t.noise / T.noise),
      color: ce,
      series: pick('noise'),
    },
    {
      key: 'smoke',
      label: '烟雾浓度',
      value: t.smoke.toFixed(3),
      unit: '%obs/m',
      ratio: t.smoke / T.smoke,
      marker: 1,
      state: band(t.smoke / T.smoke),
      color: ce,
      series: pick('smoke'),
    },
    {
      key: 'air',
      label: '空气质量指数',
      value: t.air.toFixed(2),
      unit: '',
      ratio: t.air / T.air,
      marker: 1,
      state: band(t.air / T.air),
      color: ce,
      series: pick('air'),
    },
    {
      key: 'risk',
      label: '综合风险指数',
      value: g.riskIndex.toFixed(2),
      unit: '',
      ratio: g.riskIndex,
      marker: T.risk,
      state: g.level >= 2 ? 'alert' : g.riskIndex > T.risk ? 'warn' : 'ok',
      color: LEVEL_META[g.level].color,
      series: pick('risk'),
    },
  ]
}

function TelemetryPanel({ snap }: { snap: Snapshot }) {
  const cells = telemetryCells(snap)
  return (
    <Panel
      title="实时遥测"
      icon={<Activity size={14} />}
      extra={<span className="pg-mini-chip">阈值刻度 · 近 28 周期</span>}
    >
      <div className="pg-tm-grid">
        {cells.map((c) => (
          <div key={c.key} className={cx('pg-tm', `is-${c.state}`)} title={`${c.label} ${c.value}${c.unit}`}>
            <div className="pg-tm-top">
              <span className="pg-tm-label">{c.label}</span>
              <Spark values={c.series} color={c.state === 'alert' ? 'var(--lv3)' : c.color} width={44} height={15} />
            </div>
            <div className="pg-tm-val">
              <b>{c.value}</b>
              <small>{c.unit}</small>
            </div>
            <Bar value={c.ratio} max={1.5} marker={c.marker} color={c.state === 'alert' ? 'var(--lv3)' : c.state === 'warn' ? 'var(--lv2)' : c.color} />
          </div>
        ))}
      </div>
    </Panel>
  )
}

function DutyConsole({ snap }: { snap: Snapshot }) {
  const a = snap.actuators
  const locked = snap.demo.active
  const gateMode = a.manualGate === null ? 'auto' : a.manualGate ? 'close' : 'open'
  const pumpMode = a.manualPump === null ? 'auto' : a.manualPump ? 'on' : 'off'
  return (
    <Panel
      title="值班终端与手动控制"
      icon={<SlidersHorizontal size={14} />}
      extra={<span className={cx('pg-mini-chip', a.armed ? 'is-armed' : 'is-disarmed')}>{a.armed ? '● 已布防' : '○ 已撤防'}</span>}
    >
      <div className="pg-oled">
        <div className="pg-oled-screen">
          <div className="pg-oled-row">
            <span className="pg-oled-tag">{a.armed ? '● ARMED' : '○ DISARMED'}</span>
            <span>L{snap.grading.level}</span>
            <span>{formatClock(snap.time)}</span>
          </div>
          <div className="pg-oled-l1">{a.oled[0]}</div>
          <div className="pg-oled-l2">{a.oled[1]}</div>
        </div>
      </div>

      <div className="pg-remote-row">
        <button
          type="button"
          className="pg-btn is-sm"
          disabled={locked || a.armed}
          title="红外遥控 NEC 0x45 布防"
          onClick={() => engine.remoteArm()}
        >
          <Shield size={13} /> 布防 0x45
        </button>
        <button
          type="button"
          className={cx('pg-btn is-sm', a.armed && !locked && 'is-warn')}
          disabled={locked || !a.armed}
          title="红外遥控 NEC 0x46 撤防消音"
          onClick={() => engine.remoteDisarm(false)}
        >
          <Bell size={13} /> 撤防消音 0x46
        </button>
        <span className="pg-remote-last" title="最近一次遥控/手动指令">
          {a.lastRemote}
        </span>
      </div>

      <div className="pg-overrides">
        <div className="pg-override">
          <div className="pg-override-head">
            <span>
              <Power size={12} /> 警示闸门
            </span>
            <b className={a.gateClosed ? 'is-alert' : 'is-ok'}>{a.gateClosed ? '落杆封闭' : '抬杆放行'}</b>
          </div>
          <Segmented
            size="sm"
            ariaLabel="警示闸门手动控制"
            disabled={locked}
            value={gateMode}
            onChange={(v) => engine.setManualOverride('gate', v === 'auto' ? 'auto' : v === 'close')}
            options={[
              { value: 'auto', label: '自动联动' },
              { value: 'close', label: '强制落杆' },
              { value: 'open', label: '强制抬杆' },
            ]}
          />
        </div>
        <div className="pg-override">
          <div className="pg-override-head">
            <span>
              <Waves size={12} /> 排水泵
            </span>
            <b className={a.pumpOn ? 'is-alert' : 'is-ok'}>
              {a.pumpOn ? '强排运行' : '停止'} · 水位 {(snap.telemetry.waterLevel * 100).toFixed(0)}%
            </b>
          </div>
          <Segmented
            size="sm"
            ariaLabel="排水泵手动控制"
            disabled={locked}
            value={pumpMode}
            onChange={(v) => engine.setManualOverride('pump', v === 'auto' ? 'auto' : v === 'on')}
            options={[
              { value: 'auto', label: '自动联动' },
              { value: 'on', label: '强制启动' },
              { value: 'off', label: '强制停止' },
            ]}
          />
        </div>
      </div>
      <div className="pg-duty-foot">
        <span>LED {['熄灭', '黄灯常亮', '红灯常亮', '红色频闪'][a.lightLevel]}</span>
        <span>蜂鸣 {a.buzzerLevel === 0 ? '静音' : a.buzzerPattern}</span>
        <span>AI 抓拍 {a.aiCaptures} 帧</span>
        {locked && <span className="pg-locked-note">演练中已锁定手动操作</span>}
      </div>
    </Panel>
  )
}

export function LeftColumn({ snap }: { snap: Snapshot }) {
  return (
    <aside className="pg-col pg-col-left" aria-label="运行态势与值班终端">
      <DomainStatus snap={snap} />
      <TelemetryPanel snap={snap} />
      <DutyConsole snap={snap} />
    </aside>
  )
}

// ---------------------------------------------------------------- right column

const CAM_SHORT: Record<CctvCameraId, string> = {
  'CAM-01': '出入口',
  'CAM-02': '临边',
  'CAM-03': '全景',
  'CAM-04': '南侧',
  'CAM-05': '集水井',
  'CAM-06': '塔吊',
  'CAM-07': '库房',
}

function CctvPanel({
  snap,
  cameraId,
  onCamera,
}: {
  snap: Snapshot
  cameraId: CctvCameraId
  onCamera: (id: CctvCameraId) => void
}) {
  const t = snap.telemetry
  const a = snap.actuators
  const m = aiConfirmMetrics(snap.aiStats)
  const bindCanvas = useCallback((el: HTMLCanvasElement | null) => {
    cctvBridge.canvas = el
  }, [])
  useEffect(
    () => () => {
      cctvBridge.canvas = null
    },
    [],
  )
  const stateCls = t.intruderState === 'confirmed' ? 'is-alert' : t.intruderState === 'suspected' ? 'is-warn' : 'is-ok'
  const stateText =
    t.intruderState === 'confirmed' ? '确认闯入' : t.intruderState === 'suspected' ? '疑似目标' : '未发现异常'
  const camDef = DEVICE_MAP[cameraId]
  return (
    <Panel
      title="AI 视频复核"
      icon={<Camera size={14} />}
      extra={
        <Segmented
          size="sm"
          className="pg-cctv-seg"
          ariaLabel="选择 AI 摄像头"
          value={cameraId}
          onChange={(v) => {
            cctvBridge.cameraId = v
            onCamera(v)
          }}
          options={CAMERA_IDS.map((id) => ({
            value: id,
            label: CAM_SHORT[id],
            title: `${id} · ${DEVICE_MAP[id]?.name ?? ''}`,
          }))}
        />
      }
    >
      <div className={cx('pg-cctv', stateCls)}>
        <canvas ref={bindCanvas} width={CCTV_RES.w} height={CCTV_RES.h} className="pg-cctv-canvas" aria-label="AI 摄像头离屏渲染画面" />
      </div>
      <div className="pg-cctv-stats">
        <div>
          <small>识别状态</small>
          <b className={stateCls}>{stateText}</b>
        </div>
        <div>
          <small>人员置信度</small>
          <b>{t.aiConfidence > 0 || t.intruderState !== 'none' ? `${(t.aiConfidence * 100).toFixed(0)}%` : '—'}</b>
        </div>
        <div>
          <small>抓拍留证</small>
          <b>{a.aiCaptures} 帧</b>
        </div>
      </div>
      <div className="pg-ai-funnel" title="PIR 触发后经 AI 视频复核，过滤热源等误报">
        <div className="pg-ai-step">
          <small>PIR 触发</small>
          <b>{m.triggers}</b>
        </div>
        <span className="pg-ai-arrow">→</span>
        <div className="pg-ai-step is-ok">
          <small>AI 确认</small>
          <b>{m.confirmed}</b>
        </div>
        <span className="pg-ai-arrow">→</span>
        <div className="pg-ai-step is-filter">
          <small>过滤误报</small>
          <b>{m.filtered}</b>
        </div>
        <div className="pg-ai-rate" title="误报过滤比例 =（触发 − 确认）/ 触发">
          误报降低 <b>{m.triggers ? `${(m.reduction * 100).toFixed(0)}%` : '—'}</b>
        </div>
      </div>
      <p className="pg-cctv-caption">
        {camDef?.location ?? '临边警戒线'} · 共 {CAMERA_IDS.length} 路监控点 ·{' '}
        {m.triggers === 0 ? '尚无 PIR 触发，可在控制台点击「误报测试」验证复核链路' : `确认率 ${(m.confirmRate * 100).toFixed(0)}%`}
      </p>
    </Panel>
  )
}

function GradingPanel({ snap, onOpenAnalysis }: { snap: Snapshot; onOpenAnalysis: () => void }) {
  const g = snap.grading
  const t = snap.telemetry
  const T = snap.thresholds
  const fs = snap.forecastStats
  const meta = LEVEL_META[g.level]
  const criteria = [
    { key: 'cum', label: '累计位移', on: g.overCum, value: `${t.dispCum.toFixed(1)} mm`, limit: `≥ ${T.dispCum}` },
    { key: 'rate', label: '位移速率', on: g.overRate, value: `${t.dispRate.toFixed(2)} mm/h`, limit: `≥ ${T.dispRate}`, extra: g.burstRate ? '突增' : undefined },
    { key: 'tilt', label: '支护倾角', on: g.overTilt, value: `${t.tilt.toFixed(2)}°`, limit: `≥ ${T.tilt}°` },
    { key: 'soil', label: '入渗耦合', on: g.soilRapidUp, value: `${t.soilRate.toFixed(2)}/h`, limit: `≥ ${T.soilRate}/h` },
    { key: 'env', label: '环境指数', on: g.envExceeded, value: t.envScore.toFixed(2), limit: '≥ 1.00', extra: g.envNear ? '临近' : undefined },
    {
      key: 'human',
      label: '人员双确认',
      on: g.intruderDual,
      value: t.intruderState === 'confirmed' ? 'AI 确认' : t.intruderState === 'suspected' ? '疑似' : '无',
      limit: 'AI + PIR',
      extra: g.edgeOpen ? '临边开' : undefined,
    },
  ]
  return (
    <Panel
      title="双控判级与趋势预测"
      icon={<ShieldAlert size={14} />}
      extra={
        <button type="button" className="pg-link-btn" onClick={onOpenAnalysis}>
          分析详情
        </button>
      }
    >
      <div className="pg-grade-hero" style={{ ['--lv' as string]: meta.color }}>
        <div className="pg-grade-main">
          <div className="pg-grade-level">
            <LevelBadge level={g.level} short={false} big />
            {g.level !== g.rawLevel && <span className="pg-hold-tag">迟滞保持 · 原始 L{g.rawLevel}</span>}
            {g.holdActive && g.level === g.rawLevel && <span className="pg-hold-tag">降级迟滞</span>}
          </div>
          <p className="pg-grade-desc">{meta.desc}</p>
        </div>
        <div className="pg-grade-risk">
          <small>综合风险指数 R</small>
          <strong style={{ color: meta.color }}>{g.riskIndex.toFixed(2)}</strong>
          <Bar value={g.riskIndex} max={1} marker={T.risk} color={meta.color} />
          <small>阈值 {T.risk.toFixed(2)}</small>
        </div>
      </div>

      <div className="pg-crit-grid">
        {criteria.map((c) => (
          <div key={c.key} className={cx('pg-crit', c.on && 'is-on')} title={`${c.label}：${c.value}（${c.limit}）`}>
            <i />
            <div>
              <span>{c.label}</span>
              <b>{c.value}</b>
            </div>
            {c.extra && <em>{c.extra}</em>}
          </div>
        ))}
      </div>

      <ul className="pg-reasons">
        {g.reasons.slice(0, 3).map((r) => (
          <li key={r} className={cx('is-l' + g.level)}>
            {g.level > 0 ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
            <span>{r}</span>
          </li>
        ))}
      </ul>

      <div className="pg-forecast">
        <div className="pg-forecast-head">
          <span>
            <BrainCircuit size={13} /> 滑动回归预测 · 窗口 {T.forecastWinH} h / 外推 {T.forecastHorizonH} h
          </span>
          <span className={cx('pg-pred-level', `is-p${g.predictedLevel}`)}>
            {g.predictedLevel === 0 ? '预测平稳' : `预测 L${g.predictedLevel}`}
          </span>
        </div>
        <div className="pg-forecast-grid">
          <div>
            <small>预测速率</small>
            <b className={g.predictedRate >= T.dispRate ? 'is-alert' : ''}>{g.predictedRate.toFixed(2)} <em>mm/h</em></b>
          </div>
          <div>
            <small>耦合系数</small>
            <b>×{g.forecast.coupled.toFixed(2)}</b>
          </div>
          <div>
            <small>回测命中率</small>
            <b>{fs.samples ? `${(fs.hitRate * 100).toFixed(1)}%` : '—'}</b>
          </div>
          <div>
            <small>平均提前</small>
            <b>{fs.avgLeadMin ? <>{fs.avgLeadMin} <em>min</em></> : '—'}</b>
          </div>
        </div>
        <div className="pg-forecast-factors">
          <span>趋势 {g.forecast.dispTrend.toFixed(2)} mm/h</span>
          <span>近期雨强 {g.forecast.rainAvg.toFixed(1)} mm/h</span>
          <span>含水率趋势 {g.forecast.soilTrend.toFixed(2)}/h</span>
          <span>回测 {fs.hits} 命中 / {fs.misses} 漏报 · 误报率 {(fs.falseRate * 100).toFixed(1)}%</span>
        </div>
      </div>
    </Panel>
  )
}

const READING_LABEL: Record<ReadingState, string> = {
  ok: '正常',
  info: '提示',
  warn: '关注',
  alert: '告警',
  off: '离线',
  muted: '未接入',
}

const TIER_LABEL: Record<string, string> = {
  core: '核心配置',
  optional: '可选扩展',
  reserved: '预留扩展',
  ai: 'AI 复核',
}

const QUICK_PICKS = ['RDR-01', 'IMU-01', 'SM-02', 'BEAM-01', 'CAM-02', 'STEP-01']

function DeviceDetailPanel({
  snap,
  selectedId,
  onSelect,
  onFocus,
}: {
  snap: Snapshot
  selectedId: string | null
  onSelect: (id: string | null) => void
  onFocus: (id: string) => void
}) {
  const def = selectedId ? DEVICE_MAP[selectedId] : undefined
  if (!def) {
    return (
      <Panel title="设备详情" icon={<Crosshair size={14} />} extra={<span className="pg-mini-chip">点击 3D 标签或设备</span>}>
        <div className="pg-detail-empty">
          <p>在三维场景中点击设备模型、标签，或在「感知网络」设备表中选择设备，即可查看型号、安装位置、接口地址与实时读数。</p>
          <div className="pg-quick-picks">
            {QUICK_PICKS.map((id) => {
              const d = DEVICE_MAP[id]
              if (!d) return null
              return (
                <button key={id} type="button" className="pg-pick" onClick={() => onSelect(id)} title={`${id} · ${d.name} · ${d.location}`}>
                  <i style={{ background: DOMAIN_META[d.domain].color }} />
                  <span>{d.alias ?? d.id}</span>
                  <small>{d.id}</small>
                </button>
              )
            })}
          </div>
          <div className="pg-legend">
            {SENSOR_DOMAINS.map((dm) => (
              <span key={dm} style={{ ['--dc' as string]: DOMAIN_META[dm].color }}>
                <i />
                {DOMAIN_META[dm].short}
              </span>
            ))}
            <span style={{ ['--dc' as string]: DOMAIN_META.actuator.color }}>
              <i />
              执行域
            </span>
            <span style={{ ['--dc' as string]: DOMAIN_META.network.color }}>
              <i />
              网络层
            </span>
            <span style={{ ['--dc' as string]: DOMAIN_META.ai.color }}>
              <i />
              AI
            </span>
          </div>
        </div>
      </Panel>
    )
  }
  const reading = readingFor(def.id, snap)
  const extKey = (Object.keys(snap.extensions) as (keyof typeof snap.extensions)[]).find(
    (k) => ({ thermistor: 'EXT-TH', photoresistor: 'EXT-LDR', vibration: 'EXT-VIB', irRedundant: 'EXT-IR' })[k] === def.id,
  )
  const extOff = extKey ? !snap.extensions[extKey] : false
  const rows: [string, string | undefined][] = [
    ['安装位置', def.location],
    ['监测角色', def.role],
    ['设备类型', `${DEVICE_KIND_LABEL[def.kind]} · ${TIER_LABEL[def.tier] ?? def.tier}`],
    ['接入节点', def.node ? (def.node === 'GW' ? 'GATEWAY-01 边缘网关' : `ZigBee 节点 ${def.node}`) : '—'],
    ['通信接口', def.iface],
    ['寄存器 / 地址', def.address],
    ['采样周期', def.sampling],
    ['判据 / 阈值', def.threshold],
    ['三维坐标', `(${def.position.map((v) => v.toFixed(1)).join(', ')}) m`],
  ]
  return (
    <Panel
      title="设备详情"
      icon={<Crosshair size={14} />}
      extra={
        <button type="button" className="pg-link-btn" onClick={() => onSelect(null)}>
          收起
        </button>
      }
    >
      <div className="pg-detail">
        <div className="pg-detail-head">
          <div>
            <div className="pg-detail-id">
              {def.id}
              <DomainTag domain={def.domain} short />
            </div>
            <h4>{def.name}</h4>
            <small>{def.model}</small>
          </div>
          <span className={cx('pg-read-state', `is-${reading.state}`)}>{READING_LABEL[reading.state]}</span>
        </div>
        <div className={cx('pg-detail-reading', `is-${reading.state}`)}>
          <b>{reading.text}</b>
          <small>{reading.sub}</small>
        </div>
        {extOff && (
          <p className="pg-detail-hint">
            <Info size={12} /> 预留扩展通道当前未接入，可在「系统配置 → 扩展接入」中模拟启用。
          </p>
        )}
        <dl className="pg-detail-meta">
          {rows.map(([k, v]) =>
            v && v !== '—' ? (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ) : null,
          )}
        </dl>
        <p className="pg-detail-desc">{def.description}</p>
        <div className="pg-detail-actions">
          <button type="button" className="pg-btn is-sm is-primary" onClick={() => onFocus(def.id)}>
            <Target size={13} /> 镜头聚焦
          </button>
        </div>
      </div>
    </Panel>
  )
}

export function RightColumn({
  snap,
  cameraId,
  onCamera,
  selectedId,
  onSelect,
  onFocus,
  onOpenAnalysis,
}: {
  snap: Snapshot
  cameraId: CctvCameraId
  onCamera: (id: CctvCameraId) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  onFocus: (id: string) => void
  onOpenAnalysis: () => void
}) {
  return (
    <aside className="pg-col pg-col-right" aria-label="AI 视频与判级面板">
      <CctvPanel snap={snap} cameraId={cameraId} onCamera={onCamera} />
      <GradingPanel snap={snap} onOpenAnalysis={onOpenAnalysis} />
      <DeviceDetailPanel snap={snap} selectedId={selectedId} onSelect={onSelect} onFocus={onFocus} />
    </aside>
  )
}

// ---------------------------------------------------------------- bottom dock

const SCENARIOS: { key: ScenarioKey; label: string; title: string; icon: ReactNode }[] = [
  { key: 'rain', label: '降雨', title: '模拟降雨：目标雨强 22 mm/h，雨量—含水率—位移耦合', icon: <Droplets size={13} /> },
  { key: 'dispAccel', label: '位移加速', title: '人工扰动：附加约 3.5 mm/h 位移速率', icon: <TrendingUp size={13} /> },
  { key: 'tilt', label: '支护倾斜', title: '模拟支护结构倾斜增大', icon: <AlertTriangle size={13} /> },
  { key: 'env', label: '环境超标', title: '模拟施工噪声 / 烟雾 / 空气指标超限', icon: <Wind size={13} /> },
  { key: 'intruder', label: '人员闯入', title: 'PIR 触发 → AI 复核 → 红外对射遮挡检测', icon: <HardHat size={13} /> },
]

const PRESET_SHORT: Record<CameraPreset, string> = {
  overview: '全景',
  pit: '基坑',
  north: '北侧',
  east: '东侧',
}

export function ControlDock({
  snap,
  viewMode,
  preset,
  layers,
  onPreset,
  onViewMode,
  onZoom,
  onLayers,
  onCycleLabels,
}: {
  snap: Snapshot
  viewMode: ViewMode
  preset: CameraPreset
  layers: LayerState
  onPreset: (p: CameraPreset) => void
  onViewMode: (m: ViewMode) => void
  onZoom: (dir: 1 | -1) => void
  onLayers: (updater: (l: LayerState) => LayerState) => void
  onCycleLabels: () => void
}) {
  const [popOpen, setPopOpen] = useState(false)
  const demo = snap.demo
  const locked = demo.active
  const sc = snap.scenario
  const a = snap.actuators
  const net = snap.network
  const activeScenarios = SCENARIOS.filter((s) => sc[s.key]).length
  const layerCount = (layers.links ? 1 : 0) + (layers.pipes ? 1 : 0) + (layers.coverage ? 1 : 0) + (layers.labels !== 'off' ? 1 : 0)
  return (
    <section className="pg-dock" aria-label="联动演练控制台">
      <div className="pg-dock-strip">
        <div className="pg-demo-info">
          <span className={cx('pg-demo-tag', demo.active && 'is-live', demo.completed && !demo.active && 'is-done')}>
            <Siren size={13} />
            全流程闭环演练
          </span>
          <div className="pg-demo-text">
            <strong>
              {demo.active
                ? `${demo.stageLabel} · 第 ${demo.tick}/${DEMO_TOTAL_TICKS} 周期`
                : demo.completed
                  ? '演练完成 · 全链路已闭环'
                  : '演练待命 · 可一键启动或手动注入场景'}
            </strong>
            <small>
              {demo.active
                ? demo.stageNote
                : demo.completed
                  ? '可前往「分析预警」查看事件统计、趋势预测回测与事件台账'
                  : '降雨 → 入渗响应 → 位移加速 → 二级报警 → AI 闯入确认 → 三级联动 → 遥控消音复位'}
            </small>
          </div>
        </div>
        <div className="pg-demo-actions">
          <div className="pg-demo-speed">
            <small>演练速度</small>
            <Segmented
              size="sm"
              ariaLabel="演练速度"
              value={snap.speed}
              onChange={(v) => engine.setSpeed(v)}
              options={SIM_SPEEDS.map((v) => ({
                value: v,
                label: `${v}×`,
                title: `${v} 倍速（0.1× – 8×，快捷键 - / =，1× = 每 1 秒推进 10 模拟分钟）`,
              }))}
            />
          </div>
          {demo.active ? (
            <button type="button" className="pg-btn is-sm is-warn" onClick={() => engine.stopDemo()}>
              <X size={14} /> 停止演练
            </button>
          ) : (
            <button type="button" className="pg-btn is-sm is-primary" onClick={() => engine.startDemo()}>
              <Play size={14} /> 一键完整演练
            </button>
          )}
          <button type="button" className="pg-btn is-sm" onClick={() => engine.resetSimulation()} title="复位现场：恢复至初始种子历史">
            <RotateCcw size={14} /> 复位
          </button>
        </div>
      </div>

      <div className="pg-dock-stages" aria-label="演练阶段">
        {DEMO_STAGES.map((s) => (
          <span
            key={s.index}
            className={cx(
              'pg-stage-pill',
              demo.active && demo.stage === s.index && 'is-active',
              demo.active && demo.stage > s.index && 'is-done',
              demo.completed && !demo.active && 'is-done',
            )}
            title={s.note}
          >
            <i>{s.index + 1}</i>
            {s.label}
          </span>
        ))}
      </div>

      <div className="pg-dock-row">
        <span className="pg-dock-label">场景注入</span>
        <div className="pg-chip-group">
          {SCENARIOS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={cx('pg-toggle-chip', sc[s.key] && 'is-on')}
              disabled={locked}
              aria-pressed={sc[s.key]}
              title={locked ? '全流程演练中场景脚本自动控制' : s.title}
              onClick={() => engine.toggleScenario(s.key)}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="pg-btn is-sm is-ghost"
          disabled={locked}
          title="注入热源干扰模拟 PIR 误报，验证 AI 视频复核过滤能力"
          onClick={() => engine.triggerPirFalseAlarm()}
        >
          <Shield size={13} /> 误报测试
        </button>
        {net.fourGOnline ? (
          <button
            type="button"
            className="pg-btn is-sm is-ghost"
            disabled={locked}
            title="模拟 4G 链路中断：MQTT 暂停发布，数据写入本地缓存，4 个周期后自动重连补传"
            onClick={() => engine.simulateFourGOutage()}
          >
            <CloudOff size={13} /> 4G 断链
          </button>
        ) : (
          <button type="button" className="pg-btn is-sm is-warn" title="立即重连 4G 并补传本地缓存" onClick={() => engine.reconnect4G()}>
            <RefreshCw size={13} /> 4G 重连（缓存 {net.pendingCache}）
          </button>
        )}
        <button
          type="button"
          className={cx('pg-btn is-sm is-ghost', snap.paused && 'is-active')}
          title="暂停 / 继续仿真（Space）"
          onClick={() => engine.togglePause()}
        >
          {snap.paused ? <Play size={13} /> : <Pause size={13} />}
          {snap.paused ? '继续' : '暂停'}
        </button>
        <button
          type="button"
          className="pg-btn is-sm is-ghost"
          disabled={locked || !a.armed}
          title="红外遥控 0x46 撤防消音：声光停止、闸门抬杆、排水泵停止"
          onClick={() => engine.remoteDisarm(false)}
        >
          <Bell size={13} /> 撤防消音
        </button>
        {activeScenarios === 0 && !locked && <span className="pg-dock-hint">手动模式 · 未注入场景</span>}
      </div>

      <div className="pg-dock-row pg-dock-row-last">
        <span className="pg-dock-label">视角</span>
        <Segmented
          size="sm"
          ariaLabel="相机预设"
          value={preset}
          onChange={(v) => onPreset(v)}
          options={(['overview', 'pit', 'north', 'east'] as CameraPreset[]).map((p, i) => ({
            value: p,
            label: PRESET_SHORT[p],
            title: `${CAMERA_PRESETS[p].label}（快捷键 ${i + 1}）`,
          }))}
        />
        <Segmented
          size="sm"
          ariaLabel="视图模式"
          value={viewMode}
          onChange={(v) => onViewMode(v)}
          options={[
            { value: '3D' as ViewMode, label: '3D', title: '自由三维视角（拖拽旋转 / 滚轮缩放 / 右键平移，V 切换）' },
            { value: '2D' as ViewMode, label: '2D 俯视', title: '二维正射俯视，左键平移（V 切换）' },
          ]}
        />
        <div className="pg-zoom-btns">
          <button type="button" className="pg-icon-btn is-sm" onClick={() => onZoom(1)} title="拉近视角" aria-label="拉近视角">
            <Plus size={14} />
          </button>
          <button type="button" className="pg-icon-btn is-sm" onClick={() => onZoom(-1)} title="拉远视角" aria-label="拉远视角">
            <Minus size={14} />
          </button>
        </div>

        <span className="pg-dock-sep" />
        <span className="pg-dock-label">速度</span>
        <Segmented
          size="sm"
          ariaLabel="仿真速度"
          value={snap.speed}
          onChange={(v) => engine.setSpeed(v)}
          options={SIM_SPEEDS.map((v) => ({ value: v, label: `${v}×`, title: `${v} 倍速（0.1× – 8×，1× = 每 1 秒推进 10 模拟分钟，快捷键 - / =）` }))}
        />

        <div className="pg-layers-wrap">
          <button
            type="button"
            className={cx('pg-btn is-sm is-ghost', popOpen && 'is-active')}
            aria-expanded={popOpen}
            title="图层控制"
            onClick={() => setPopOpen((v) => !v)}
          >
            <Layers size={13} /> 图层
            <em className="pg-count">{layerCount}</em>
          </button>
          {popOpen && (
            <>
              <div className="pg-pop-backdrop" onClick={() => setPopOpen(false)} />
              <div className="pg-layers-pop" role="dialog" aria-label="图层控制">
                <div className="pg-pop-row">
                  <span>设备标签</span>
                  <Segmented
                    size="sm"
                    ariaLabel="设备标签显示"
                    value={layers.labels}
                    onChange={(v) => onLayers((l) => ({ ...l, labels: v }))}
                    options={[
                      { value: 'key' as const, label: '关键' },
                      { value: 'all' as const, label: '全部' },
                      { value: 'off' as const, label: '关闭' },
                    ]}
                  />
                </div>
                <div className="pg-pop-row">
                  <span>
                    <Radio size={13} /> 通信链路（ZigBee / 4G 上行）
                  </span>
                  <Toggle checked={layers.links} onChange={(v) => onLayers((l) => ({ ...l, links: v }))} label="通信链路" />
                </div>
                <div className="pg-pop-row">
                  <span>
                    <Database size={13} /> 地下管线（雨水 / 污水 / 给水 / 燃气 / 电力）
                  </span>
                  <Toggle checked={layers.pipes} onChange={(v) => onLayers((l) => ({ ...l, pipes: v }))} label="地下管线" />
                </div>
                <div className="pg-pop-row">
                  <span>
                    <Crosshair size={13} /> 感知覆盖范围（PIR / 对射 / AI 视场）
                  </span>
                  <Toggle checked={layers.coverage} onChange={(v) => onLayers((l) => ({ ...l, coverage: v }))} label="感知覆盖范围" />
                </div>
                <div className="pg-pop-foot">
                  <button type="button" className="pg-link-btn" onClick={onCycleLabels} title="快捷键 L 循环切换标签模式">
                    快捷键 L 切换标签：{layers.labels === 'key' ? '关键' : layers.labels === 'all' ? '全部' : '关闭'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <footer className="pg-dock-foot">
        <Info size={12} />
        <span>{BRAND.demoNotice}</span>
      </footer>
    </section>
  )
}

// ---------------------------------------------------------------- toasts & help

export function Toasts({ toasts }: { toasts: Notice[] }) {
  return (
    <div className="pg-toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((n) => (
        <div key={n.id} className={cx('pg-toast', `is-${n.kind}`)}>
          <i className="pg-toast-dot" />
          <strong>{formatClock(n.time)}</strong>
          <span>{n.text}</span>
        </div>
      ))}
    </div>
  )
}

const SHORTCUTS: [string, string][] = [
  ['Space', '暂停 / 继续仿真'],
  ['1 / 2 / 3 / 4', '全景总览 / 基坑中心 / 北侧建筑 / 东侧临边'],
  ['V', '切换 3D / 2D 俯视'],
  ['L', '循环切换设备标签（关键 → 全部 → 关闭）'],
  ['M', '开启 / 关闭环境声与警报声'],
  ['- / =', '降低 / 提高仿真与演练速度（0.1× – 8×）'],
  ['Esc', '关闭弹层 / 取消选中设备'],
  ['?', '打开本帮助'],
]

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="pg-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className="pg-modal pg-help" role="dialog" aria-modal="true" aria-label="帮助与系统说明">
        <header className="pg-modal-head">
          <div className="pg-modal-titles">
            <h2>
              <HelpCircle size={18} />
              <span>帮助与系统说明</span>
            </h2>
            <p>{BRAND.systemTitle}</p>
          </div>
          <button type="button" className="pg-icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>
        <div className="pg-modal-body pg-help-body">
          <div className="pg-help-grid">
            <section>
              <h3>
                <Layers size={14} /> 系统架构
              </h3>
              <ol className="pg-help-list">
                <li>
                  <b>四域感知</b>：变形域（雷达测距、IMU/陀螺冗余倾角、建筑倾斜）、水耦合域（雨量、土壤含水率、温湿度）、环境与安全域（噪声、烟雾、空气质量）、人员闯入域（PIR、红外对射、AI 视频）。
                </li>
                <li>
                  <b>双链组网</b>：CC2530 ZigBee 2.4 GHz 星型网汇聚三节点 → 边缘网关 → EC600M 4G Cat.1 经 MQTT QoS1 发布至 <code>bim2027/pit</code>；断链时写入本地缓存并在重连后补传。
                </li>
                <li>
                  <b>双控预警</b>：累计位移 + 速率、倾角 + 含水率、PIR + AI / 对射双确认，叠加综合风险指数 R 与三级预警（L1/L2/L3），降级带 1 周期迟滞。
                </li>
                <li>
                  <b>滑动回归预测</b>：6 h 窗口 OLS 位移趋势 × 降雨—入渗耦合系数，外推 24 h 预警等级，并用历史样本回测命中率与提前量。
                </li>
                <li>
                  <b>联动闭环</b>：三级预警联动 LED 频闪、蜂鸣器、警示闸门（步进电机 STEP-01）、排水泵（继电器 RELAY-01）、AI 抓拍留证与云端推送；红外遥控 0x45 布防 / 0x46 撤防消音。
                </li>
                <li>
                  <b>声景还原</b>：浏览器内用 WebAudio 实时合成工地环境声（雨声随雨强连续变化、风噪底噪、排水泵嗡鸣、闸门步进电机动作声）与 L1–L3 分级警报蜂鸣，无外部音频文件。
                </li>
                <li>
                  <b>语音讲解</b>：一键演练时按 8 个阶段用浏览器语音合成（Web Speech，中文女声优先）朗读讲解词，并同步显示字幕条；可在「声音设置」中关闭或单独调节讲解音量。
                </li>
                <li>
                  <b>多点监测</b>：43 台设备（39 台启用）覆盖四域，其中 7 路 AI 摄像头（出入口 / 临边 / 全景 / 南侧 / 集水井 / 塔吊 / 库房）与南侧支护倾角、南坡含水率、东侧噪声等扩展点位共同构成多点对照；场景内挖掘机与塔吊随仿真时钟运动，监控画面与三维动画同源实时渲染。
                </li>
              </ol>
            </section>
            <section>
              <h3>
                <Gauge size={14} /> 操作指南
              </h3>
              <ul className="pg-help-list">
                <li>三维场景支持鼠标左键拖拽旋转（3D）、滚轮缩放、右键平移；2D 模式为左键平移的正射俯视图。</li>
                <li>点击场景中的设备模型、菱形标记或 DOM 标签，右侧「设备详情」会显示型号、接口、地址与实时读数，可一键镜头聚焦。</li>
                <li>每条设备标签同时显示中文短名与设备编号（如「支护位移 · RDR-01」，悬停可看完整名称与实时读数）；右侧设备清单、监控切换与快捷选择均提供中文名称。</li>
                <li>中下「联动演练控制台」提供场景注入、全流程闭环演练、演练速度（0.1× – 8×，最慢约每 10 秒推进 1 个周期，快捷键 - / =）、相机预设与图层（通信链路 / 地下管线 / 感知覆盖范围）。速度只影响仿真推进与设备动作快慢，可随时调整并即时生效。</li>
                <li>顶部导航可打开「感知网络」「分析预警」「系统配置」全屏工作台：设备表、相关性分析、趋势预测回测、事件台账与 CSV 导出、阈值/权重下发与预留扩展接入。</li>
                <li>值班终端支持遥控布防 / 撤防消音及闸门、排水泵手动优先控制；演练进行中手动操作会被锁定。</li>
                <li>顶栏喇叭按钮（或快捷键 M）一键开启 / 关闭声音；右侧小箭头打开「声音设置」：主音量总控，环境声（雨声 / 风噪 / 排水泵）与警报声（L1–L3 分级蜂鸣）可独立开关并分别调节音量，并可试听三级警报；「语音讲解」开关与「讲解音量」滑杆单独控制演练中文播报的音量与开关。首次开启需用户点击（遵循浏览器自动播放策略），仿真暂停或页面切到后台时自动静默。</li>
              </ul>
              <h3>
                <Clock size={14} /> 快捷键
              </h3>
              <div className="pg-keys">
                {SHORTCUTS.map(([k, v]) => (
                  <span key={k}>
                    <kbd>{k}</kbd>
                    {v}
                  </span>
                ))}
              </div>
            </section>
            <section>
              <h3>
                <ShieldAlert size={14} /> 判级规则速览
              </h3>
              <ul className="pg-help-list">
                <li>
                  <b style={{ color: 'var(--lv3)' }}>L3 危险</b>：累计 + 速率双控叠加；速率 ≥ 2× 阈值；倾角超限且含水率超限；人员 PIR + AI 双确认且临边对射遮挡。
                </li>
                <li>
                  <b style={{ color: 'var(--lv2)' }}>L2 异常</b>：累计位移、速率、倾角、人员双确认、环境超限、含水率骤升 + 位移速率增大任一成立。
                </li>
                <li>
                  <b style={{ color: 'var(--lv1)' }}>L1 关注</b>：综合风险指数 R 超阈值，或环境指标进入限值 90% 区间。
                </li>
                <li>
                  <b style={{ color: 'var(--lv0)' }}>L0 正常</b>：各项指标处于安全区间，系统按 10 模拟分钟周期持续采集。
                </li>
              </ul>
              <h3>
                <AlertTriangle size={14} /> 演示声明
              </h3>
              <p className="pg-help-note">
                {BRAND.demoNotice}。全部遥测、事件、AI 画面与联动动作均由浏览器内前端仿真引擎与三维场景实时生成，用于展示系统设计与交互逻辑，不代表任何真实现场或设备状态。
              </p>
            </section>
          </div>
        </div>
      </section>
    </div>
  )
}
