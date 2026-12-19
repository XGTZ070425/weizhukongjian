import { useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Camera,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileText,
  Info,
  LineChart as LineChartIcon,
  ListChecks,
  Network,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Waves,
} from 'lucide-react'
import {
  Bar as RBar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BRAND,
  DEFAULT_THRESHOLDS,
  DEVICES,
  DEVICE_KIND_LABEL,
  DOMAIN_META,
  EXTENSION_META,
  LEVEL_META,
  SIM,
  SIM_SPEEDS,
  ZIGBEE_NODES,
} from '../config'
import {
  aiConfirmMetrics,
  computeEventStats,
  correlationMatrix,
  eventsToCsv,
  formatClock,
  formatDate,
  formatShortTime,
  lagCorrelation,
} from '../simulation/analytics'
import { engine } from '../simulation/engine'
import type {
  AlarmEvent,
  Domain,
  ExtensionKey,
  Level,
  ScenarioKey,
  Snapshot,
  Thresholds,
} from '../simulation/types'
import { readingFor, type ReadingState } from '../utils/deviceValue'
import { cx, DomainTag, LevelBadge, Modal, Segmented, Toggle } from './ui'

const READ_TEXT: Record<ReadingState, string> = {
  ok: '正常',
  info: '提示',
  warn: '关注',
  alert: '告警',
  off: '离线',
  muted: '未接入',
}

const AX = { stroke: 'rgba(139,154,165,.35)' }
const TICK = { fill: '#8b9aa5', fontSize: 11 }
const GRID = 'rgba(139,154,165,.14)'
const TT = { background: '#0e171e', border: '1px solid #2a3a46', borderRadius: 8, fontSize: 12 }
const LS = { color: '#e8eef1' }
const IS = { color: '#c9d6dd' }
const LEGEND = { fontSize: 12 }

// ============================================================================
// 感知网络
// ============================================================================

const ALL_DOMAINS: Domain[] = ['deform', 'water', 'env', 'human', 'actuator', 'network', 'ai']

function Topology({ snap }: { snap: Snapshot }) {
  const net = snap.network
  const on = (k: 'A' | 'B' | 'C') => net.nodes[k].online
  const nodeCls = (k: 'A' | 'B' | 'C') => cx('tp-node', on(k) ? 'is-online' : 'is-offline')
  const linkCls = (k: 'A' | 'B' | 'C') => cx('tp-link', on(k) ? 'is-online' : 'is-offline')
  return (
    <svg viewBox="0 0 400 266" className="pg-topo" role="img" aria-label="ZigBee + 4G 双链组网拓扑">
      {/* domain boxes */}
      <g className="tp-box">
        <rect x="4" y="22" width="78" height="30" rx="6" />
        <text x="43" y="41" textAnchor="middle" className="tp-label">变形感知域</text>
        <rect x="4" y="74" width="78" height="30" rx="6" />
        <text x="43" y="93" textAnchor="middle" className="tp-label">水耦合感知域</text>
        <rect x="4" y="128" width="78" height="30" rx="6" />
        <text x="43" y="147" textAnchor="middle" className="tp-label">环境安全域</text>
        <rect x="4" y="180" width="78" height="30" rx="6" />
        <text x="43" y="199" textAnchor="middle" className="tp-label">人员闯入域</text>
      </g>
      {/* links: domains -> nodes */}
      <g fill="none">
        <path d="M82,37 L122,37" className={linkCls('A')} />
        <path d="M82,89 L122,89" className={linkCls('B')} />
        <path d="M82,143 C108,143 112,158 131,160" className={linkCls('C')} />
        <path d="M82,195 C108,195 112,182 131,178" className={linkCls('C')} />
        {/* nodes -> gateway */}
        <path d="M150,37 C178,37 180,102 196,118" className={linkCls('A')} />
        <path d="M150,89 C168,89 176,110 186,124" className={linkCls('B')} />
        <path d="M150,169 C168,169 174,158 186,148" className={linkCls('C')} />
        {/* gateway -> EC600M -> cloud */}
        <path d="M218,118 L218,84" className={cx('tp-link', net.fourGOnline ? 'is-online' : 'is-offline')} />
        <path d="M250,60 L296,60" className={cx('tp-link', net.fourGOnline ? 'is-online' : 'is-offline')} />
        {/* gateway -> kiosk / actuators */}
        <path d="M250,142 C272,142 280,160 300,166" className="tp-link tp-dash" />
        <path d="M218,162 L218,226" className="tp-link" />
      </g>
      {/* node circles */}
      <g className={nodeCls('A')}>
        <circle cx="136" cy="37" r="14" />
        <text x="136" y="41" textAnchor="middle" className="tp-node-t">A</text>
      </g>
      <g className={nodeCls('B')}>
        <circle cx="136" cy="89" r="14" />
        <text x="136" y="93" textAnchor="middle" className="tp-node-t">B</text>
      </g>
      <g className={nodeCls('C')}>
        <circle cx="136" cy="169" r="14" />
        <text x="136" y="173" textAnchor="middle" className="tp-node-t">C</text>
      </g>
      {/* gateway */}
      <g className="tp-box tp-gw">
        <rect x="186" y="118" width="64" height="44" rx="9" />
        <text x="218" y="136" textAnchor="middle" className="tp-label">GATEWAY</text>
        <text x="218" y="150" textAnchor="middle" className="tp-sub">CC2530 协调器</text>
      </g>
      {/* EC600M */}
      <g className={cx('tp-box', net.fourGOnline ? 'tp-ec' : 'tp-ec is-off')}>
        <rect x="186" y="40" width="64" height="44" rx="9" />
        <text x="218" y="58" textAnchor="middle" className="tp-label">EC600M</text>
        <text x="218" y="72" textAnchor="middle" className="tp-sub">{net.fourGOnline ? '4G Cat.1 在线' : '4G 离线缓存'}</text>
      </g>
      {/* cloud */}
      <g className={cx('tp-box', 'tp-cloud', net.fourGOnline ? 'is-online' : 'is-offline')}>
        <rect x="296" y="34" width="100" height="52" rx="12" />
        <text x="346" y="56" textAnchor="middle" className="tp-label">MQTT 云端</text>
        <text x="346" y="72" textAnchor="middle" className="tp-sub">{SIM.mqttTopic}</text>
      </g>
      {/* kiosk */}
      <g className="tp-box">
        <rect x="300" y="148" width="96" height="50" rx="10" />
        <text x="348" y="168" textAnchor="middle" className="tp-label">值班终端</text>
        <text x="348" y="183" textAnchor="middle" className="tp-sub">OLED · 红外遥控 · BLE</text>
      </g>
      {/* actuators */}
      <g className="tp-box">
        <rect x="116" y="226" width="204" height="30" rx="8" />
        <text x="218" y="245" textAnchor="middle" className="tp-label">声光报警 · 警示闸门 · 排水泵</text>
      </g>
      {/* edge labels */}
      <text x="168" y="30" className="tp-sub" textAnchor="middle">ZigBee</text>
      <text x="234" y="104" className="tp-sub">UART</text>
      <text x="272" y="54" className="tp-sub" textAnchor="middle">4G</text>
      <text x="228" y="196" className="tp-sub">GPIO</text>
      <text x="276" y="146" className="tp-sub">UART</text>
    </svg>
  )
}

export function NetworkOverlay({
  snap,
  onClose,
  onPick,
}: {
  snap: Snapshot
  onClose: () => void
  onPick: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [domain, setDomain] = useState<Domain | 'all'>('all')
  const net = snap.network
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DEVICES.filter((d) => {
      if (domain !== 'all' && d.domain !== domain) return false
      if (!q) return true
      return [d.id, d.name, d.model, d.location, d.role, d.address ?? ''].some((s) => s.toLowerCase().includes(q))
    })
  }, [query, domain])
  const byNode = useMemo(() => {
    const m: Record<string, number> = { A: 0, B: 0, C: 0, GW: 0 }
    for (const d of DEVICES) {
      if (d.kind === 'node') continue
      if (d.node) m[d.node] = (m[d.node] ?? 0) + 1
    }
    return m
  }, [])
  const extKeys: ExtensionKey[] = ['thermistor', 'photoresistor', 'vibration', 'irRedundant']
  return (
    <Modal
      wide
      className="pg-sheet"
      title="感知网络"
      subtitle="四域感知设备台账 · ZigBee 星型组网 · EC600M 4G/MQTT 上行 · 预留扩展通道"
      icon={<Network size={18} />}
      onClose={onClose}
    >
      <div className="pg-net">
        <div className="pg-net-main">
          <div className="pg-net-toolbar">
            <label className="pg-search">
              <Search size={14} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索设备编号 / 名称 / 型号 / 位置 / 地址"
                aria-label="搜索设备"
              />
            </label>
            <div className="pg-filter-chips" role="group" aria-label="按域筛选">
              <button type="button" className={cx('pg-filter-chip', domain === 'all' && 'is-active')} onClick={() => setDomain('all')}>
                全部 {DEVICES.length}
              </button>
              {ALL_DOMAINS.map((dm) => (
                <button
                  key={dm}
                  type="button"
                  className={cx('pg-filter-chip', domain === dm && 'is-active')}
                  style={{ ['--dc' as string]: DOMAIN_META[dm].color }}
                  onClick={() => setDomain(dm)}
                >
                  <i />
                  {DOMAIN_META[dm].short}
                </button>
              ))}
            </div>
            <span className="pg-net-count">
              显示 {list.length} / {DEVICES.length} 台
            </span>
          </div>
          <div className="pg-table-wrap">
            <table className="pg-table">
              <thead>
                <tr>
                  <th>设备</th>
                  <th>感知域</th>
                  <th>类型</th>
                  <th>接入</th>
                  <th>安装位置 / 角色</th>
                  <th>实时读数</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {list.map((d) => {
                  const r = readingFor(d.id, snap)
                  return (
                    <tr
                      key={d.id}
                      className={cx('pg-tr', `is-${r.state}`, `tier-${d.tier}`)}
                      tabIndex={0}
                      onClick={() => onPick(d.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onPick(d.id)
                        }
                      }}
                      title="点击定位到三维场景并查看设备详情"
                    >
                      <td>
                        <b>{d.id}</b>
                        <small>{d.name}</small>
                      </td>
                      <td>
                        <DomainTag domain={d.domain} short />
                      </td>
                      <td>{DEVICE_KIND_LABEL[d.kind]}</td>
                      <td>{d.node ? (d.node === 'GW' ? '网关 GW' : `节点 ${d.node}`) : '—'}</td>
                      <td className="pg-td-loc">
                        {d.location}
                        <small>{d.role}</small>
                      </td>
                      <td className="pg-td-val">
                        <span>{r.text}</span>
                        <small>{r.sub}</small>
                      </td>
                      <td>
                        <span className={cx('pg-read-state', `is-${r.state}`)}>{READ_TEXT[r.state]}</span>
                      </td>
                    </tr>
                  )
                })}
                {list.length === 0 && (
                  <tr>
                    <td colSpan={7} className="pg-empty-cell">
                      没有匹配「{query}」的设备，试试其他关键词或切换感知域筛选。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="pg-net-side">
          <div className="pg-side-card">
            <h3>
              <Radio size={14} /> ZigBee 星型组网（CC2530 · 2.4 GHz）
            </h3>
            {ZIGBEE_NODES.map((n) => {
              const st = net.nodes[n.id]
              return (
                <div key={n.id} className={cx('pg-node-row', st.online ? 'is-online' : 'is-offline')}>
                  <span className="pg-node-badge">{n.id}</span>
                  <div className="pg-node-main">
                    <b>{n.label}</b>
                    <small>
                      {n.domainLabel} · 接入 {byNode[n.id] ?? 0} 台 · RSSI {st.rssi} dBm · 缓存 {st.cached} 帧
                    </small>
                  </div>
                  <Toggle checked={st.online} onChange={(v) => engine.setNodeOnline(n.id, v)} label={`节点 ${n.id} 在线开关`} />
                </div>
              )
            })}
            <p className="pg-side-note">关闭节点可验证离线场景：该域数据冻结为末次有效值，网关缓存等待，恢复后补传缓存帧。</p>
          </div>

          <div className="pg-side-card">
            <h3>
              {net.fourGOnline ? <Cloud size={14} /> : <CloudOff size={14} />} EC600M · 4G Cat.1 / MQTT QoS1
            </h3>
            <div className="pg-kv-grid">
              <div>
                <small>链路状态</small>
                <b className={net.fourGOnline ? 'is-ok' : 'is-alert'}>{net.fourGOnline ? '在线' : '离线 · 缓存中'}</b>
              </div>
              <div>
                <small>已发布</small>
                <b>{net.published} 条</b>
              </div>
              <div>
                <small>补传完成</small>
                <b>{net.flushed} 条</b>
              </div>
              <div>
                <small>待补传缓存</small>
                <b className={net.pendingCache > 0 ? 'is-warn' : ''}>{net.pendingCache} 条</b>
              </div>
              <div>
                <small>最近主题</small>
                <b className="pg-mono">{net.lastTopic || '—'}</b>
              </div>
              <div>
                <small>最近同步</small>
                <b>{net.lastSync ? formatClock(net.lastSync) : '—'}</b>
              </div>
            </div>
            <div className="pg-side-actions">
              {net.fourGOnline ? (
                <button
                  type="button"
                  className="pg-btn is-sm"
                  disabled={snap.demo.active}
                  title={snap.demo.active ? '演练中由脚本控制' : '模拟 4G 断链：数据写入本地缓存，4 个周期后自动重连补传'}
                  onClick={() => engine.simulateFourGOutage()}
                >
                  <CloudOff size={13} /> 模拟 4G 断链
                </button>
              ) : (
                <button type="button" className="pg-btn is-sm is-primary" onClick={() => engine.reconnect4G()}>
                  <RefreshCw size={13} /> 立即重连并补传（{net.pendingCache}）
                </button>
              )}
            </div>
          </div>

          <div className="pg-side-card">
            <h3>
              <Network size={14} /> 双链组网拓扑
            </h3>
            <Topology snap={snap} />
            <p className="pg-side-note">蓝绿 = 在线链路；橙红 = 离线/缓存。拓扑随节点开关与 4G 断链实时变化。</p>
          </div>

          <div className="pg-side-card">
            <h3>
              <Cloud size={14} /> 云端消息（bim2027/pit）
            </h3>
            {net.messages.length === 0 ? (
              <p className="pg-side-note">等待边缘网关注册与遥测发布…</p>
            ) : (
              net.messages.slice(0, 6).map((m) => (
                <div key={m.id} className={cx('pg-msg', m.level >= 2 && 'is-hot', m.cached && 'is-cached')}>
                  <div className="pg-msg-top">
                    <code>{m.topic}</code>
                    <span>{formatShortTime(m.time)}</span>
                  </div>
                  <b>
                    {m.title}
                    {m.cached && <em>缓存补传</em>}
                  </b>
                  <small>{m.body}</small>
                </div>
              ))
            )}
          </div>

          <div className="pg-side-card">
            <h3>
              <SlidersHorizontal size={14} /> 预留扩展通道
            </h3>
            {extKeys.map((k) => {
              const meta = EXTENSION_META[k]
              const on = snap.extensions[k]
              return (
                <div key={k} className={cx('pg-ext-row', on && 'is-on')}>
                  <div>
                    <b>
                      {meta.label} <code>{meta.deviceId}</code>
                    </b>
                    <small>{meta.desc}</small>
                  </div>
                  <Toggle checked={on} onChange={(v) => engine.setExtension(k, v)} label={`${meta.label} 模拟接入`} />
                </div>
              )
            })}
          </div>
        </aside>
      </div>
    </Modal>
  )
}

// ============================================================================
// 分析预警
// ============================================================================

type AnaTab = 'dual' | 'coupling' | 'forecast' | 'stats' | 'ledger'

const ANA_TABS: { id: AnaTab; label: string; icon: ReactNode }[] = [
  { id: 'dual', label: '双控结构', icon: <ShieldAlert size={14} /> },
  { id: 'coupling', label: '降雨耦合', icon: <Waves size={14} /> },
  { id: 'forecast', label: '趋势预测', icon: <TrendingUp size={14} /> },
  { id: 'stats', label: '事件统计', icon: <BarChart3 size={14} /> },
  { id: 'ledger', label: '事件台账', icon: <FileText size={14} /> },
]

function corrCls(v: number): string {
  const a = Math.abs(v)
  return a >= 0.6 ? 'is-strong' : a >= 0.3 ? 'is-mid' : ''
}

function corrWord(v: number): string {
  const a = Math.abs(v)
  return a >= 0.6 ? '强相关' : a >= 0.3 ? '中等相关' : '弱相关'
}

function corrVal(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
}

function DualTab({ snap }: { snap: Snapshot }) {
  const t = snap.telemetry
  const g = snap.grading
  const T = snap.thresholds
  const w = T.weights
  const beamBlocked = t.beamBlocked || (snap.extensions.irRedundant && t.extIr)
  const humanActive = t.pir1 || t.pir2 || t.aiConfirmed
  const parts = [
    {
      key: 'D',
      label: '位移分量',
      formula: 'min(|累计位移| / 累计阈值, 1)',
      rawText: `${t.dispCum.toFixed(1)} / ${T.dispCum} mm`,
      raw: Math.min(Math.abs(t.dispCum) / T.dispCum, 1),
      weight: w.disp,
      color: DOMAIN_META.deform.color,
    },
    {
      key: 'W',
      label: '水耦合分量',
      formula: 'min(土壤含水率, 1)',
      rawText: `${(t.soil * 100).toFixed(1)}%`,
      raw: Math.min(Math.max(t.soil, 0), 1),
      weight: w.water,
      color: DOMAIN_META.water.color,
    },
    {
      key: 'E',
      label: '环境分量',
      formula: 'max(噪声, 烟雾, 空气) 归一化',
      rawText: t.envScore.toFixed(2),
      raw: Math.min(Math.max(t.envScore, 0), 1),
      weight: w.env,
      color: DOMAIN_META.env.color,
    },
    {
      key: 'H',
      label: '人员分量',
      formula: 'PIR 触发或 AI 确认置 1',
      rawText: humanActive ? '1（有活动）' : '0（无活动）',
      raw: humanActive ? 1 : 0,
      weight: w.human,
      color: DOMAIN_META.human.color,
    },
  ]
  const critRows = [
    { name: '累计位移', cond: `≥ ${T.dispCum} mm`, cur: `${t.dispCum.toFixed(1)} mm`, on: g.overCum, level: 'L3 双控叠加 / L2' },
    { name: '位移速率', cond: `≥ ${T.dispRate} mm/h`, cur: `${t.dispRate.toFixed(2)} mm/h`, on: g.overRate, level: 'L3 双控叠加 / L2' },
    { name: '速率突增', cond: `≥ ${(2 * T.dispRate).toFixed(1)} mm/h（2×）`, cur: `${t.dispRate.toFixed(2)} mm/h`, on: g.burstRate, level: 'L3 直接触发' },
    { name: '支护倾角', cond: `≥ ${T.tilt}°`, cur: `${t.tilt.toFixed(2)}°`, on: g.overTilt, level: 'L3（叠加含水率超限）/ L2' },
    { name: '场地含水率', cond: `≥ ${(T.soilHigh * 100).toFixed(0)}%`, cur: `${(t.soil * 100).toFixed(1)}%`, on: t.soil >= T.soilHigh, level: 'L3 叠加条件' },
    { name: '含水率上升速率', cond: `≥ ${T.soilRate}/h`, cur: `${t.soilRate.toFixed(2)}/h`, on: g.soilRapid, level: 'L1；叠加位移速率增大 → L2' },
    {
      name: '人员闯入双确认',
      cond: 'PIR 触发且 AI 确认',
      cur: `PIR ${t.pir1 || t.pir2 ? '触发' : '待机'} · AI ${t.aiConfirmed ? '确认' : '未确认'}`,
      on: g.intruderDual,
      level: 'L2；叠加对射遮挡 → L3',
    },
    { name: '临边红外对射', cond: '主对射或冗余通道遮挡', cur: beamBlocked ? '遮挡' : '通光', on: g.edgeOpen, level: 'L3 叠加条件' },
    {
      name: '环境指标超限',
      cond: `噪声 ≥ ${T.noise} dB / 烟雾 ≥ ${T.smoke} / 空气 ≥ ${T.air}`,
      cur: `噪声 ${t.noise.toFixed(1)} · 烟雾 ${t.smoke.toFixed(3)} · 空气 ${t.air.toFixed(2)}`,
      on: g.envExceeded,
      level: 'L2',
    },
    { name: '环境指标逼近', cond: '任一指标达到限值 90%', cur: `环境指数 ${t.envScore.toFixed(2)}`, on: g.envNear, level: 'L1' },
    { name: '综合风险指数', cond: `R > ${T.risk}`, cur: `R = ${g.riskIndex.toFixed(2)}`, on: g.riskIndex > T.risk, level: 'L1' },
  ]
  const maxPart = Math.max(...parts.map((p) => p.weight), 0.01)
  const ladder: { lv: Level; rule: string }[] = [
    { lv: 3, rule: '（累计超限 且 速率超限）或 速率 ≥ 2×阈值 或（倾角超限 且 含水率超限）或（人员双确认 且 临边对射遮挡）' },
    { lv: 2, rule: '累计位移 / 位移速率 / 倾角 / 人员双确认 / 环境超限 / 含水率骤升且位移速率增大，任一成立' },
    { lv: 1, rule: '综合风险指数 R 超阈值，或任一环境指标进入限值 90% 区间' },
    { lv: 0, rule: '全部指标处于安全区间，按 10 模拟分钟周期持续采集与预测' },
  ]
  return (
    <div className="pg-ana-tab">
      <div className="pg-ana-grid2">
        <section className="pg-card">
          <h3>
            <ShieldAlert size={14} /> 综合风险指数分解
          </h3>
          <p className="pg-formula">
            R = {w.disp}·D + {w.water}·W + {w.env}·E + {w.human}·H ={' '}
            <b style={{ color: LEVEL_META[g.level].color }}>{g.riskIndex.toFixed(3)}</b>
            <span>（阈值 {T.risk}）</span>
          </p>
          <div className="pg-wlist">
            {parts.map((p) => (
              <div key={p.key} className="pg-wrow">
                <div className="pg-wrow-head">
                  <span>
                    <i style={{ background: p.color }} />
                    <b>{p.label}</b>
                    <small>{p.formula}</small>
                  </span>
                  <span className="pg-wrow-num">
                    {p.rawText} × 权重 {p.weight} = <b>{(p.raw * p.weight).toFixed(3)}</b>
                  </span>
                </div>
                <div className="pg-wbar" title={`贡献 ${(p.raw * p.weight).toFixed(3)}（满权重 ${p.weight}）`}>
                  <span style={{ width: `${Math.min(100, ((p.raw * p.weight) / maxPart) * 100)}%`, background: p.color }} />
                </div>
              </div>
            ))}
          </div>
          <p className="pg-side-note">权重在「系统配置」中可调；分量均归一化到 [0,1] 后加权求和并限幅到 [0,1]。</p>
        </section>

        <section className="pg-card">
          <h3>
            <SlidersHorizontal size={14} /> 判级阶梯与当前状态
          </h3>
          <div className="pg-ladder">
            {ladder.map((l) => {
              const meta = LEVEL_META[l.lv]
              return (
                <div key={l.lv} className={cx('pg-ladder-row', g.level === l.lv && 'is-current')} style={{ ['--lv' as string]: meta.color }}>
                  <span className="pg-ladder-badge">
                    <LevelBadge level={l.lv} short />
                  </span>
                  <p>{l.rule}</p>
                  {g.level === l.lv && <em>当前</em>}
                </div>
              )
            })}
          </div>
          <div className="pg-hold-info">
            <span>原始判级 <b>L{g.rawLevel}</b></span>
            <span>最终输出 <b>L{g.level}</b></span>
            <span>降级迟滞 <b>{g.holdActive ? '保持中' : '未触发'}</b></span>
            <span>当前触发判据 <b>{g.triggers.length}</b> 项</span>
          </div>
          {g.triggers.length > 0 && (
            <div className="pg-trigger-chips">
              {g.triggers.map((tr) => (
                <span key={tr}>{tr}</span>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="pg-card">
        <h3>
          <ListChecks size={14} /> 双控判据逐项核对（实时）
        </h3>
        <div className="pg-table-wrap">
          <table className="pg-table pg-crit-table">
            <thead>
              <tr>
                <th>判据</th>
                <th>触发条件</th>
                <th>当前值</th>
                <th>判级作用</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {critRows.map((c) => (
                <tr key={c.name} className={cx(c.on && 'is-on')}>
                  <td>
                    <b>{c.name}</b>
                  </td>
                  <td>{c.cond}</td>
                  <td className="pg-mono">{c.cur}</td>
                  <td>{c.level}</td>
                  <td>
                    <span className={cx('pg-flag', c.on ? 'is-on' : 'is-off')}>{c.on ? '触发' : '未触发'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function CouplingTab({ snap }: { snap: Snapshot }) {
  const T = snap.thresholds
  const matrix = useMemo(() => correlationMatrix(snap.history, [6, 12, 24], 720), [snap.history])
  const pairs = useMemo(
    () => [
      { name: '雨量 → 含水率', lag: 6, r: lagCorrelation(snap.history, 'rain', 'soil', 6, 720), color: DOMAIN_META.water.color },
      { name: '雨量 → 位移速率', lag: 12, r: lagCorrelation(snap.history, 'rain', 'dispRate', 12, 720), color: DOMAIN_META.deform.color },
      { name: '含水率 → 位移速率', lag: 12, r: lagCorrelation(snap.history, 'soil', 'dispRate', 12, 720), color: DOMAIN_META.human.color },
      { name: '雨量 → 累计位移', lag: 24, r: lagCorrelation(snap.history, 'rain', 'dispCum', 24, 720), color: DOMAIN_META.env.color },
    ],
    [snap.history],
  )
  const chartData = useMemo(
    () =>
      snap.history.slice(-96).map((s) => ({
        label: formatClock(s.t),
        rain: +s.rain.toFixed(2),
        soil: +(s.soil * 100).toFixed(1),
        dispRate: +s.dispRate.toFixed(2),
        dispCum: +s.dispCum.toFixed(2),
      })),
    [snap.history],
  )
  return (
    <div className="pg-ana-tab">
      <div className="pg-pair-cards">
        {pairs.map((p) => (
          <div key={p.name} className="pg-pair-card" style={{ ['--dc' as string]: p.color }}>
            <small>
              {p.name} · 滞后 {p.lag} h
            </small>
            <b>{corrVal(p.r)}</b>
            <span>
              Pearson r · {corrWord(p.r)}
            </span>
          </div>
        ))}
      </div>

      <div className="pg-ana-grid2">
        <section className="pg-card">
          <h3>
            <Waves size={14} /> 降雨入渗过程（近 16 h）
          </h3>
          <div className="pg-chart">
            <ResponsiveContainer width="100%" height={236}>
              <ComposedChart data={chartData} margin={{ top: 10, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={TICK} axisLine={AX} tickLine={false} interval={11} />
                <YAxis yAxisId="l" tick={TICK} axisLine={false} tickLine={false} width={44} />
                <YAxis yAxisId="r" orientation="right" tick={TICK} axisLine={false} tickLine={false} width={44} />
                <Tooltip contentStyle={TT} labelStyle={LS} itemStyle={IS} />
                <Legend wrapperStyle={LEGEND} />
                <RBar yAxisId="l" dataKey="rain" name="雨强 mm/h" fill="#5cc7d4" opacity={0.6} barSize={3} />
                <Line yAxisId="r" type="monotone" dataKey="soil" name="土壤含水率 %" stroke="#8ed3a3" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="pg-side-note">
            当前雨强 {snap.telemetry.rain.toFixed(1)} mm/h · 含水率 {(snap.telemetry.soil * 100).toFixed(1)}%（上限 {(T.soilHigh * 100).toFixed(0)}%）· 上升速率 {snap.telemetry.soilRate.toFixed(2)}/h（阈值 {T.soilRate}/h）
          </p>
        </section>

        <section className="pg-card">
          <h3>
            <TrendingUp size={14} /> 位移响应过程（近 16 h）
          </h3>
          <div className="pg-chart">
            <ResponsiveContainer width="100%" height={236}>
              <ComposedChart data={chartData} margin={{ top: 10, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={TICK} axisLine={AX} tickLine={false} interval={11} />
                <YAxis yAxisId="l" tick={TICK} axisLine={false} tickLine={false} width={44} />
                <YAxis yAxisId="r" orientation="right" tick={TICK} axisLine={false} tickLine={false} width={44} />
                <Tooltip contentStyle={TT} labelStyle={LS} itemStyle={IS} />
                <Legend wrapperStyle={LEGEND} />
                <Line yAxisId="l" type="monotone" dataKey="dispRate" name="位移速率 mm/h" stroke="#e6a56f" strokeWidth={2} dot={false} />
                <Line yAxisId="r" type="monotone" dataKey="dispCum" name="累计位移 mm" stroke="#ee7169" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="pg-side-note">
            当前累计位移 {snap.telemetry.dispCum.toFixed(1)} mm（阈值 {T.dispCum} mm）· 速率 {snap.telemetry.dispRate.toFixed(2)} mm/h（阈值 {T.dispRate} mm/h）
          </p>
        </section>
      </div>

      <section className="pg-card">
        <h3>
          <ListChecks size={14} /> 滞后相关性矩阵（Pearson r，近 5 天 / 720 周期）
        </h3>
        <div className="pg-table-wrap">
          <table className="pg-table pg-corr-table">
            <thead>
              <tr>
                <th>滞后时间</th>
                <th>雨量 → 含水率</th>
                <th>雨量 → 位移速率</th>
                <th>含水率 → 位移速率</th>
                <th>雨量 → 累计位移</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.lag}>
                  <td>
                    <b>{row.lag} h</b>
                  </td>
                  <td className={corrCls(row.rainSoil)}>{corrVal(row.rainSoil)}</td>
                  <td className={corrCls(row.rainDisp)}>{corrVal(row.rainDisp)}</td>
                  <td className={corrCls(row.soilDisp)}>{corrVal(row.soilDisp)}</td>
                  <td className={corrCls(row.rainRise)}>{corrVal(row.rainRise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="pg-side-note">
          滞后按 10 模拟分钟周期对齐（6 h = 36 周期）。位移对降雨的响应存在入渗时滞：雨量先抬升含水率，含水率上升再驱动位移速率增大，这正是滑动回归预测中耦合系数的物理依据。
        </p>
      </section>
    </div>
  )
}

function ForecastTab({ snap }: { snap: Snapshot }) {
  const g = snap.grading
  const T = snap.thresholds
  const fs = snap.forecastStats
  const f = g.forecast
  const chartData = useMemo(() => {
    const hist = snap.history.slice(-60)
    const rows: { label: string; actual: number | null; forecast: number | null }[] = hist.map((s) => ({
      label: formatClock(s.t),
      actual: +s.dispCum.toFixed(2),
      forecast: null,
    }))
    if (rows.length) rows[rows.length - 1].forecast = rows[rows.length - 1].actual
    const anchor = snap.telemetry.dispCum
    const stepH = Math.max(1, Math.round(T.forecastHorizonH / 12))
    for (let k = 1; k <= 12; k++) {
      const h = Math.min(T.forecastHorizonH, k * stepH)
      rows.push({
        label: `+${h}h`,
        actual: null,
        forecast: +(anchor + g.predictedRate * h).toFixed(2),
      })
    }
    return rows
  }, [snap.history, snap.telemetry.dispCum, g.predictedRate, T.forecastHorizonH])
  const winTicks = Math.max(6, Math.round(T.forecastWinH * 6))
  return (
    <div className="pg-ana-tab">
      <div className="pg-stat-row">
        <div className={cx('pg-stat-card', g.predictedRate >= 2 * T.dispRate ? 'is-l3' : g.predictedRate >= T.dispRate ? 'is-l2' : 'is-l0')}>
          <small>当前预测速率</small>
          <b>
            {g.predictedRate.toFixed(2)} <em>mm/h</em>
          </b>
          <span>阈值 {T.dispRate} mm/h · 2× = {(2 * T.dispRate).toFixed(1)}</span>
        </div>
        <div className="pg-stat-card">
          <small>预测等级（外推 {T.forecastHorizonH} h）</small>
          <b>{g.predictedLevel === 0 ? '平稳 · L0' : g.predictedLevel === 2 ? 'L2 异常风险' : 'L3 危险风险'}</b>
          <span>当前实际等级 L{g.level}</span>
        </div>
        <div className="pg-stat-card">
          <small>回测命中率</small>
          <b>{fs.samples ? `${(fs.hitRate * 100).toFixed(1)}%` : '—'}</b>
          <span>
            命中 {fs.hits} · 漏报 {fs.misses} · 样本 {fs.samples}
          </span>
        </div>
        <div className="pg-stat-card">
          <small>平均提前量 / 误报率</small>
          <b>
            {fs.avgLeadMin} <em>min</em> / {(fs.falseRate * 100).toFixed(1)}%
          </b>
          <span>提前于速率越限前发出预测提醒</span>
        </div>
      </div>

      <section className="pg-card">
        <h3>
          <LineChartIcon size={14} /> 累计位移实测与回归外推（近 10 h + 未来 {T.forecastHorizonH} h）
        </h3>
        <div className="pg-chart">
          <ResponsiveContainer width="100%" height={272}>
            <LineChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={TICK} axisLine={AX} tickLine={false} interval={8} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} width={48} unit=" mm" />
              <Tooltip contentStyle={TT} labelStyle={LS} itemStyle={IS} />
              <Legend wrapperStyle={LEGEND} />
              <Line type="monotone" dataKey="actual" name="实测累计位移 mm" stroke="#e6a56f" strokeWidth={2.2} dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="forecast" name="回归预测外推 mm" stroke="#5cc7d4" strokeWidth={2.2} strokeDasharray="6 4" dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="pg-side-note">
          预测终点：{T.forecastHorizonH} h 后累计位移约 {(snap.telemetry.dispCum + g.predictedRate * T.forecastHorizonH).toFixed(1)} mm（按当前预测速率 {g.predictedRate.toFixed(2)} mm/h 线性外推；实际速率随降雨与入渗变化）。
        </p>
      </section>

      <div className="pg-ana-grid2">
        <section className="pg-card">
          <h3>
            <SlidersHorizontal size={14} /> 预测因子分解
          </h3>
          <div className="pg-kv-grid">
            <div>
              <small>位移趋势（OLS，窗口 {T.forecastWinH} h = {winTicks} 周期）</small>
              <b>{f.dispTrend.toFixed(3)} mm/h</b>
            </div>
            <div>
              <small>近期雨强（近 6 周期均值）</small>
              <b>{f.rainAvg.toFixed(2)} mm/h</b>
            </div>
            <div>
              <small>含水率趋势（OLS）</small>
              <b>{f.soilTrend.toFixed(3)} /h</b>
            </div>
            <div>
              <small>耦合系数</small>
              <b className="is-accent">×{f.coupled.toFixed(3)}</b>
            </div>
          </div>
          <p className="pg-formula">
            预测速率 = 位移趋势 × 耦合系数
            <span>耦合系数 = max(0, 1 + 0.5·min(雨强/10, 2) + 2·max(含水率趋势, 0))</span>
          </p>
          <p className="pg-formula">
            预测等级：预测速率 ≥ 2×速率阈值 → L3；≥ 速率阈值 → L2；否则平稳
          </p>
        </section>
        <section className="pg-card">
          <h3>
            <ListChecks size={14} /> 回测方法与统计
          </h3>
          <ul className="pg-help-list">
            <li>用每个历史时刻之前的 {winTicks} 个周期（{T.forecastWinH} h）窗口做 OLS 回归并计算预测速率与预测等级。</li>
            <li>向后看 12 个周期（2 h 模拟时间），若期间位移速率达到阈值则记为实际报警，验证预测 L2/L3 是否命中。</li>
            <li>命中 {fs.hits} 次 · 漏报 {fs.misses} 次 · 误报 {fs.samples ? Math.round(fs.falseRate * fs.samples) : 0} 次 · 有效样本 {fs.samples} 个。</li>
            <li>平均提前量 {fs.avgLeadMin} min（模拟时间），用于在位移速率真正越限前发出 L2/L3 预测提醒。</li>
          </ul>
          <div className="pg-meter-row">
            <div>
              <small>命中率</small>
              <b>{(fs.hitRate * 100).toFixed(1)}%</b>
            </div>
            <div>
              <small>误报率</small>
              <b>{(fs.falseRate * 100).toFixed(1)}%</b>
            </div>
            <div>
              <small>平均提前</small>
              <b>{fs.avgLeadMin} min</b>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

function StatsTab({ snap }: { snap: Snapshot }) {
  const stats = useMemo(() => computeEventStats(snap.events), [snap.events])
  const ai = aiConfirmMetrics(snap.aiStats)
  const maxZone = Math.max(1, ...stats.byZone.map((z) => z.count))
  const maxTrigger = Math.max(1, ...stats.byTrigger.map((z) => z.count))
  const maxPeriod = Math.max(1, ...stats.byPeriod.map((z) => z.count))
  return (
    <div className="pg-ana-tab">
      <div className="pg-stat-row">
        <div className="pg-stat-card">
          <small>预警事件总数</small>
          <b>{stats.total}</b>
          <span>覆盖 L1 / L2 / L3 三级预警</span>
        </div>
        <div className={cx('pg-stat-card', stats.active > 0 && 'is-l3')}>
          <small>当前报警中</small>
          <b>{stats.active}</b>
          <span>实时统计 alarm_state = 报警中</span>
        </div>
        <div className="pg-stat-card">
          <small>已处置闭环</small>
          <b>{stats.handled}</b>
          <span>handle_state = 已解除</span>
        </div>
        <div className="pg-stat-card">
          <small>平均响应时长</small>
          <b>
            {stats.avgResponseMin.toFixed(1)} <em>min</em>
          </b>
          <span>事件触发至处置完成的模拟时长</span>
        </div>
      </div>

      {stats.total === 0 ? (
        <section className="pg-card pg-empty-state">
          <Info size={16} />
          <p>暂无预警事件。可回到「态势总览」启动「一键完整演练」，或在控制台开启场景注入（降雨、位移加速、人员闯入等）后查看统计。</p>
        </section>
      ) : (
        <>
          <div className="pg-ana-grid2">
            <section className="pg-card">
              <h3>
                <BarChart3 size={14} /> 按等级分布
              </h3>
              <div className="pg-chart">
                <ResponsiveContainer width="100%" height={216}>
                  <BarChart data={stats.byLevel} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                    <XAxis dataKey="name" tick={TICK} axisLine={AX} tickLine={false} />
                    <YAxis allowDecimals={false} tick={TICK} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={TT} labelStyle={LS} itemStyle={IS} cursor={{ fill: 'rgba(92,199,212,.06)' }} />
                    <RBar dataKey="count" name="事件数" radius={[4, 4, 0, 0]} barSize={38}>
                      {stats.byLevel.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </RBar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="pg-card">
              <h3>
                <ShieldAlert size={14} /> 双控预警结构
              </h3>
              {stats.dual.length === 0 ? (
                <p className="pg-side-note">暂无结构分布数据</p>
              ) : (
                <div className="pg-chart">
                  <ResponsiveContainer width="100%" height={216}>
                    <PieChart>
                      <Pie data={stats.dual} dataKey="value" nameKey="name" innerRadius={46} outerRadius={76} paddingAngle={2} stroke="none">
                        {stats.dual.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TT} labelStyle={LS} itemStyle={IS} />
                      <Legend wrapperStyle={LEGEND} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
              <p className="pg-side-note">累计型 / 速率型 / 累计+速率双控 / 多参数与风险指数四类触发结构。</p>
            </section>
          </div>

          <div className="pg-ana-grid3">
            <section className="pg-card">
              <h3>按区域分布</h3>
              <div className="pg-hbars">
                {stats.byZone.map((z) => (
                  <div key={z.zone} className="pg-hbar">
                    <span>{z.zone}</span>
                    <div>
                      <i style={{ width: `${(z.count / maxZone) * 100}%` }} />
                    </div>
                    <b>{z.count}</b>
                  </div>
                ))}
              </div>
            </section>
            <section className="pg-card">
              <h3>按触发判据分布</h3>
              <div className="pg-hbars">
                {stats.byTrigger.map((z) => (
                  <div key={z.trigger} className="pg-hbar">
                    <span>{z.trigger}</span>
                    <div>
                      <i style={{ width: `${(z.count / maxTrigger) * 100}%`, background: 'var(--lv2)' }} />
                    </div>
                    <b>{z.count}</b>
                  </div>
                ))}
              </div>
            </section>
            <section className="pg-card">
              <h3>按时段分布（2 h 分箱）</h3>
              <div className="pg-hbars">
                {stats.byPeriod.slice(-8).map((z) => (
                  <div key={z.period} className="pg-hbar">
                    <span className="pg-mono">{z.period}</span>
                    <div>
                      <i style={{ width: `${(z.count / maxPeriod) * 100}%`, background: 'var(--lv1)' }} />
                    </div>
                    <b>{z.count}</b>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}

      <section className="pg-card">
        <h3>
          <Camera size={14} /> AI 复核与误报过滤
        </h3>
        <div className="pg-funnel-cards">
          <div>
            <small>PIR 触发次数</small>
            <b>{ai.triggers}</b>
          </div>
          <span>→</span>
          <div className="is-ok">
            <small>AI 确认闯入</small>
            <b>{ai.confirmed}</b>
          </div>
          <span>→</span>
          <div className="is-filter">
            <small>过滤误报</small>
            <b>{ai.filtered}</b>
          </div>
          <div className="pg-funnel-side">
            <small>误报降低比例</small>
            <b>{(ai.reduction * 100).toFixed(0)}%</b>
          </div>
          <div className="pg-funnel-side">
            <small>确认率</small>
            <b>{(ai.confirmRate * 100).toFixed(0)}%</b>
          </div>
          <div className="pg-funnel-side">
            <small>AI 抓拍留证</small>
            <b>{snap.actuators.aiCaptures} 帧</b>
          </div>
        </div>
        <p className="pg-side-note">
          热源干扰等引起的 PIR 误触发经 AI 视频复核后被过滤（不进入双确认，也不触发联动），有效降低误报；人员真实闯入时抓拍留证并上传云端。
        </p>
      </section>
    </div>
  )
}

function downloadCsv(snap: Snapshot) {
  const csv = '\uFEFF' + eventsToCsv(snap.events)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `pitguard-events-${formatDate(snap.time).replace(/-/g, '')}-${formatClock(snap.time).replace(':', '')}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function LedgerTab({ snap }: { snap: Snapshot }) {
  const events = useMemo(() => [...snap.events].reverse(), [snap.events])
  const pending = events.filter((e) => e.handle_state === '待处理')
  const closable = pending.filter((e) => e.alarm_state === '已解除')
  const active = events.filter((e) => e.alarm_state === '报警中')
  return (
    <div className="pg-ana-tab">
      <div className="pg-ledger-bar">
        <div className="pg-ledger-sum">
          <span>
            共 <b>{events.length}</b> 条事件
          </span>
          <span>
            报警中 <b className="is-alert">{active.length}</b>
          </span>
          <span>
            待处置 <b className="is-warn">{pending.length}</b>
          </span>
          <span>
            已闭环 <b className="is-ok">{events.length - pending.length}</b>
          </span>
        </div>
        <div className="pg-ledger-actions">
          <button
            type="button"
            className="pg-btn is-sm"
            disabled={closable.length === 0}
            title="将已解除但尚未标记处置的事件批量闭环"
            onClick={() => engine.resolveAllPendingEvents()}
          >
            <CheckCircle2 size={13} /> 批量处置闭环（{closable.length}）
          </button>
          <button type="button" className="pg-btn is-sm is-primary" disabled={events.length === 0} onClick={() => downloadCsv(snap)}>
            <Download size={13} /> 导出 CSV
          </button>
        </div>
      </div>
      {events.length === 0 ? (
        <section className="pg-card pg-empty-state">
          <Info size={16} />
          <p>事件台账为空。启动「一键完整演练」或注入场景后，预警事件会自动登记；每条记录包含位移、速率、倾角、雨量、含水率、环境指数、闯入状态与触发判据，可导出为 CSV 存档。</p>
        </section>
      ) : (
        <div className="pg-table-wrap pg-ledger-wrap">
          <table className="pg-table pg-ledger">
            <thead>
              <tr>
                <th>编号</th>
                <th>触发时间</th>
                <th>等级</th>
                <th>区域 / 节点</th>
                <th>现场快照与触发判据</th>
                <th>报警</th>
                <th>处置</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev: AlarmEvent) => {
                const meta = LEVEL_META[ev.warning_level]
                return (
                  <tr key={ev.event_id} className={cx(ev.alarm_state === '报警中' && 'is-active')}>
                    <td>
                      <b>#{ev.event_id}</b>
                      <small>{ev.source === 'demo' ? '演练' : '手动'}{ev.cached ? ' · 断链缓存' : ''}</small>
                    </td>
                    <td className="pg-mono">{formatShortTime(ev.event_time)}</td>
                    <td>
                      <LevelBadge level={ev.warning_level} short />
                    </td>
                    <td>
                      {ev.area_id}
                      <small>节点 {ev.node_id}</small>
                    </td>
                    <td className="pg-td-summary">
                      <span>{ev.summary}</span>
                      <div className="pg-trigger-chips">
                        {ev.triggers.map((tr) => (
                          <em key={tr} style={{ ['--tc' as string]: meta.color }}>
                            {tr}
                          </em>
                        ))}
                      </div>
                      <small className="pg-mono">
                        位移 {ev.disp_mm.toFixed(1)} mm · 速率 {ev.disp_rate.toFixed(2)} mm/h · 倾角 {ev.tilt_deg.toFixed(2)}° · 雨量 {ev.rain_mmh.toFixed(1)} mm/h · 含水率 {ev.soil_pct.toFixed(0)}% · 环境 {ev.env_idx} · 闯入 {ev.intruder_state} · {ev.temp_hum}
                      </small>
                    </td>
                    <td>
                      <span className={cx('pg-flag', ev.alarm_state === '报警中' ? 'is-alert' : 'is-off')}>{ev.alarm_state}</span>
                    </td>
                    <td>
                      <span className={cx('pg-flag', ev.handle_state === '待处理' ? 'is-warn' : 'is-off')}>{ev.handle_state}</span>
                      {ev.handled_at && <small className="pg-mono">{formatShortTime(ev.handled_at)}</small>}
                    </td>
                    <td>
                      {ev.handle_state === '待处理' ? (
                        <button type="button" className="pg-btn is-sm is-ghost" onClick={() => engine.acknowledgeEvent(ev.event_id)}>
                          处置完成
                        </button>
                      ) : (
                        <span className="pg-done-txt">
                          <CheckCircle2 size={13} /> 已闭环
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function AnalysisOverlay({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  const [tab, setTab] = useState<AnaTab>('dual')
  return (
    <Modal
      wide
      className="pg-sheet"
      title="分析预警"
      subtitle="双控判级结构 · 降雨—入渗—位移耦合 · 滑动回归预测与回测 · 事件统计与台账"
      icon={<LineChartIcon size={18} />}
      onClose={onClose}
      tabs={
        <div className="pg-tabs" role="tablist" aria-label="分析预警视图">
          {ANA_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={cx('pg-tab', tab === t.id && 'is-active')}
              onClick={() => setTab(t.id)}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'dual' && <DualTab snap={snap} />}
      {tab === 'coupling' && <CouplingTab snap={snap} />}
      {tab === 'forecast' && <ForecastTab snap={snap} />}
      {tab === 'stats' && <StatsTab snap={snap} />}
      {tab === 'ledger' && <LedgerTab snap={snap} />}
    </Modal>
  )
}

// ============================================================================
// 系统配置
// ============================================================================

type NumKey = 'dispCum' | 'dispRate' | 'tilt' | 'soilRate' | 'soilHigh' | 'noise' | 'smoke' | 'air' | 'risk' | 'forecastWinH' | 'forecastHorizonH'
type WKey = 'disp' | 'water' | 'env' | 'human'

const FIELDS: { key: NumKey; label: string; unit: string; step: number; min: number; max?: number; int?: boolean; hint: string }[] = [
  { key: 'dispCum', label: '累计位移阈值', unit: 'mm', step: 0.5, min: 1, hint: '累计位移达到该值触发超限；与速率同时超限 → L3 双控叠加' },
  { key: 'dispRate', label: '位移速率阈值', unit: 'mm/h', step: 0.1, min: 0.2, hint: '速率超限 → L2；达到 2× 视为速率突增 → L3' },
  { key: 'tilt', label: '支护倾角阈值', unit: '°', step: 0.1, min: 0.1, hint: '倾角超限 → L2；叠加含水率超限 → L3' },
  { key: 'soilRate', label: '含水率上升速率阈值', unit: '/h', step: 0.01, min: 0.01, hint: '含水率上升到该速率且位移速率增大 → L2' },
  { key: 'soilHigh', label: '场地含水率上限', unit: '', step: 0.01, min: 0.1, max: 0.99, hint: '比例值 0.1–0.99（0.70 = 70%），作为 L3 倾角叠加条件' },
  { key: 'noise', label: '施工噪声限值', unit: 'dB', step: 1, min: 20, hint: '超过限值 → 环境指标超限 L2' },
  { key: 'smoke', label: '烟雾浓度限值', unit: '%obs/m', step: 0.01, min: 0.01, hint: '超过限值 → 环境指标超限 L2' },
  { key: 'air', label: '空气质量指数限值', unit: '', step: 0.01, min: 0.05, hint: '超过限值 → 环境指标超限 L2' },
  { key: 'risk', label: '综合风险指数阈值', unit: '', step: 0.01, min: 0.05, max: 0.99, hint: 'R 超过该值 → 一级预警 L1' },
  { key: 'forecastWinH', label: '预测滑动窗口', unit: 'h', step: 1, min: 1, max: 24, int: true, hint: 'OLS 回归窗口长度（1–24 h，取整）' },
  { key: 'forecastHorizonH', label: '预测外推时长', unit: 'h', step: 1, min: 1, max: 72, int: true, hint: '预测曲线外推时长（1–72 h，取整）' },
]

const WEIGHT_FIELDS: { key: WKey; label: string; desc: string; color: string }[] = [
  { key: 'disp', label: '位移分量权重 D', desc: 'min(|累计位移| / 累计阈值, 1)', color: DOMAIN_META.deform.color },
  { key: 'water', label: '水耦合分量权重 W', desc: 'min(土壤含水率, 1)', color: DOMAIN_META.water.color },
  { key: 'env', label: '环境分量权重 E', desc: '归一化环境指数', color: DOMAIN_META.env.color },
  { key: 'human', label: '人员分量权重 H', desc: 'PIR 触发或 AI 确认', color: DOMAIN_META.human.color },
]

function cloneThresholds(t: Thresholds): Thresholds {
  return { ...t, weights: { ...t.weights } }
}

export function ConfigOverlay({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  const [draft, setDraft] = useState<Thresholds>(() => cloneThresholds(snap.thresholds))
  const [savedAt, setSavedAt] = useState(0)
  const T = snap.thresholds
  const errors: Partial<Record<NumKey, string>> = {}
  for (const f of FIELDS) {
    const v = draft[f.key]
    if (!Number.isFinite(v)) errors[f.key] = '请输入数值'
    else if (f.int && !Number.isInteger(v)) errors[f.key] = '需为整数'
    else if (v < f.min) errors[f.key] = `需 ≥ ${f.min}`
    else if (f.max !== undefined && v > f.max) errors[f.key] = `需 ≤ ${f.max}`
  }
  const hasErrors = Object.keys(errors).length > 0
  let diffCount = 0
  for (const f of FIELDS) if (Math.abs(draft[f.key] - T[f.key]) > 1e-9) diffCount += 1
  for (const wf of WEIGHT_FIELDS) if (Math.abs(draft.weights[wf.key] - T.weights[wf.key]) > 1e-9) diffCount += 1
  const weightSum = draft.weights.disp + draft.weights.water + draft.weights.env + draft.weights.human
  const dirty = diffCount > 0

  const apply = () => {
    if (hasErrors) return
    engine.setThresholds(cloneThresholds(draft))
    setSavedAt(Date.now())
  }
  const resetDraft = () => {
    setDraft(cloneThresholds(snap.thresholds))
  }
  const restoreDefaults = () => {
    const d = cloneThresholds(DEFAULT_THRESHOLDS)
    setDraft(d)
    engine.resetThresholds()
    setSavedAt(Date.now())
  }

  const extKeys: ExtensionKey[] = ['thermistor', 'photoresistor', 'vibration', 'irRedundant']
  const scenarios: { key: ScenarioKey; label: string }[] = [
    { key: 'rain', label: '模拟降雨' },
    { key: 'dispAccel', label: '位移加速' },
    { key: 'tilt', label: '支护倾斜' },
    { key: 'env', label: '环境超标' },
    { key: 'intruder', label: '人员闯入' },
  ]
  const tiers = [
    { tier: 'core', label: '核心配置' },
    { tier: 'optional', label: '可选扩展' },
    { tier: 'ai', label: 'AI 复核' },
    { tier: 'reserved', label: '预留扩展' },
  ] as const

  return (
    <Modal
      wide
      className="pg-sheet"
      title="系统配置"
      subtitle="阈值与权重下发 · 预留扩展接入 · 场景与运行控制 · 项目信息"
      icon={<Settings size={18} />}
      onClose={onClose}
    >
      <div className="pg-cfg">
        <section className="pg-card pg-cfg-thresholds">
          <h3>
            <SlidersHorizontal size={14} /> 阈值配置
            <span className="pg-card-hint">下发后边缘主控在下一观测周期生效，并重新执行预测回测</span>
          </h3>
          <div className="pg-form-grid">
            {FIELDS.map((f) => (
              <label key={f.key} className={cx('pg-field', errors[f.key] && 'is-error')} title={f.hint}>
                <span className="pg-field-label">
                  {f.label}
                  {f.unit && <em>{f.unit}</em>}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step={f.step}
                  value={Number.isFinite(draft[f.key]) ? draft[f.key] : ''}
                  onChange={(e) => {
                    const v = e.target.value === '' ? NaN : Number(e.target.value)
                    setDraft((d) => ({ ...d, [f.key]: v }))
                  }}
                  aria-invalid={!!errors[f.key]}
                />
                <small>{errors[f.key] ?? f.hint}</small>
              </label>
            ))}
          </div>
        </section>

        <section className="pg-card pg-cfg-weights">
          <h3>
            <Target size={14} /> 风险指数权重
            <span className={cx('pg-card-hint', Math.abs(weightSum - 1) > 0.001 && 'is-warn')}>
              当前权重和 {weightSum.toFixed(2)}
              {Math.abs(weightSum - 1) > 0.001 ? '（建议为 1.00）' : '（已归一）'}
            </span>
          </h3>
          <div className="pg-weight-rows">
            {WEIGHT_FIELDS.map((wf) => (
              <div key={wf.key} className="pg-weight-row" style={{ ['--dc' as string]: wf.color }}>
                <div className="pg-weight-head">
                  <span>
                    <i />
                    <b>{wf.label}</b>
                    <small>{wf.desc}</small>
                  </span>
                  <em>{draft.weights[wf.key].toFixed(2)}</em>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={Number.isFinite(draft.weights[wf.key]) ? Math.min(1, Math.max(0, draft.weights[wf.key])) : 0}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    setDraft((d) => ({ ...d, weights: { ...d.weights, [wf.key]: v } }))
                  }}
                  aria-label={wf.label}
                />
              </div>
            ))}
          </div>
          <p className="pg-formula">
            R = {draft.weights.disp.toFixed(2)}·D + {draft.weights.water.toFixed(2)}·W + {draft.weights.env.toFixed(2)}·E + {draft.weights.human.toFixed(2)}·H
            <span>当前实时 R = {snap.grading.riskIndex.toFixed(3)} · L1 阈值 {T.risk}</span>
          </p>
          <div className="pg-formula">
            判级参考：L3 &gt; L2 &gt; L1；当前原始判级 L{snap.grading.rawLevel} / 输出 L{snap.grading.level}（降级迟滞 1 周期）
          </div>
        </section>

        <div className="pg-cfg-actions">
          <button type="button" className="pg-btn is-primary" disabled={!dirty || hasErrors} onClick={apply}>
            <CheckCircle2 size={14} /> 应用并下发{diffCount > 0 ? `（${diffCount} 项修改）` : ''}
          </button>
          <button type="button" className="pg-btn" disabled={!dirty} onClick={resetDraft}>
            <RotateCcw size={14} /> 还原为生效值
          </button>
          <button type="button" className="pg-btn" onClick={restoreDefaults}>
            <RefreshCw size={14} /> 恢复默认阈值
          </button>
          {hasErrors && <span className="pg-form-err">存在 {Object.keys(errors).length} 项输入无效，请修正后再下发</span>}
          {savedAt > 0 && !hasErrors && (
            <span className="pg-form-ok" key={savedAt}>
              <CheckCircle2 size={13} /> 已下发至边缘主控（{formatClock(snap.time)}）并同步 MQTT 远程配置消息
            </span>
          )}
        </div>

        <div className="pg-ana-grid2">
          <section className="pg-card">
            <h3>
              <SlidersHorizontal size={14} /> 预留扩展接入（模拟）
            </h3>
            {extKeys.map((k) => {
              const meta = EXTENSION_META[k]
              const on = snap.extensions[k]
              return (
                <div key={k} className={cx('pg-ext-row', on && 'is-on')}>
                  <div>
                    <b>
                      {meta.label} <code>{meta.deviceId}</code>
                    </b>
                    <small>{meta.desc}</small>
                  </div>
                  <Toggle checked={on} onChange={(v) => engine.setExtension(k, v)} label={`${meta.label} 模拟接入`} />
                </div>
              )
            })}
            <p className="pg-side-note">扩展通道默认悬空未接入；开启后对应传感器在三维场景中由线框变为实体，并参与读数、判据（如冗余红外）与二级以上振动提醒。</p>
          </section>

          <section className="pg-card">
            <h3>
              <AlertTriangle size={14} /> 场景注入与联动测试
            </h3>
            <div className="pg-cfg-chip-row">
              {scenarios.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={cx('pg-toggle-chip', snap.scenario[s.key] && 'is-on')}
                  disabled={snap.demo.active}
                  aria-pressed={snap.scenario[s.key]}
                  onClick={() => engine.toggleScenario(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="pg-cfg-btn-row">
              <button type="button" className="pg-btn is-sm" disabled={snap.demo.active} onClick={() => engine.triggerPirFalseAlarm()}>
                <ShieldAlert size={13} /> 误报测试（热源干扰）
              </button>
              {snap.network.fourGOnline ? (
                <button type="button" className="pg-btn is-sm" disabled={snap.demo.active} onClick={() => engine.simulateFourGOutage()}>
                  <CloudOff size={13} /> 模拟 4G 断链
                </button>
              ) : (
                <button type="button" className="pg-btn is-sm is-primary" onClick={() => engine.reconnect4G()}>
                  <RefreshCw size={13} /> 重连并补传（{snap.network.pendingCache}）
                </button>
              )}
              <button type="button" className="pg-btn is-sm" onClick={() => engine.startDemo()} disabled={snap.demo.active}>
                <TrendingUp size={13} /> 启动完整演练
              </button>
              {snap.demo.active && (
                <button type="button" className="pg-btn is-sm is-warn" onClick={() => engine.stopDemo()}>
                  停止演练
                </button>
              )}
            </div>
            <h4 className="pg-sub-h">仿真速度与复位</h4>
            <div className="pg-cfg-btn-row">
              <Segmented
                size="sm"
                ariaLabel="仿真速度"
                value={snap.speed}
                onChange={(v) => engine.setSpeed(v)}
                options={SIM_SPEEDS.map((v) => ({ value: v, label: `${v}×`, title: `${v} 倍速（0.1× – 8×，1× = 每 1 秒推进 10 模拟分钟，快捷键 - / =）` }))}
              />
              <button type="button" className="pg-btn is-sm" onClick={() => engine.togglePause()}>
                {snap.paused ? '继续仿真' : '暂停仿真'}
              </button>
              <button type="button" className="pg-btn is-sm is-warn" onClick={() => engine.resetSimulation()}>
                <RotateCcw size={13} /> 复位现场
              </button>
            </div>
            <p className="pg-side-note">复位会清空事件台账、AI 统计与场景注入，恢复初始 576 周期（96 h）种子历史，并保留当前速度与阈值配置。</p>
          </section>
        </div>

        <section className="pg-card">
          <h3>
            <Info size={14} /> 项目与系统信息
          </h3>
          <div className="pg-info-grid">
            <div>
              <small>系统名称</small>
              <b>{BRAND.systemTitle}</b>
            </div>
            <div>
              <small>设计依据</small>
              <b>《基于 AIoT 的城市更新深基坑施工安全多参数协同监测与智能预警系统设计》</b>
            </div>
            <div>
              <small>品牌 / 产品</small>
              <b>
                {BRAND.name} {BRAND.latin} · {BRAND.product}
              </b>
            </div>
            <div>
              <small>组网与协议</small>
              <b>CC2530 ZigBee 2.4 GHz · EC600M 4G Cat.1 · MQTT QoS1 · {SIM.mqttTopic}</b>
            </div>
            <div>
              <small>仿真引擎</small>
              <b>
                每周期 {SIM.tickMs / 60000} 模拟分钟 · 种子历史 {SIM.seedTicks} 周期（{SIM.seedTicks / 6} h）· 最大 {SIM.maxHistory} 周期
              </b>
            </div>
            <div>
              <small>预测模型</small>
              <b>
                窗口 {T.forecastWinH} h（{(T.forecastWinH * 6) | 0} 周期）· 外推 {T.forecastHorizonH} h · 回测命中率 {(snap.forecastStats.hitRate * 100).toFixed(1)}%
              </b>
            </div>
            <div>
              <small>设备台账</small>
              <b>
                {tiers.map((t) => `${t.label} ${DEVICES.filter((d) => d.tier === t.tier).length} 台`).join(' · ')} · 合计 {DEVICES.length} 台
              </b>
            </div>
            <div>
              <small>生效阈值摘要</small>
              <b>
                累计 {T.dispCum} mm · 速率 {T.dispRate} mm/h · 倾角 {T.tilt}° · 含水率 {T.soilRate}/h · 噪声 {T.noise} dB · 烟雾 {T.smoke} · 空气 {T.air} · R {T.risk}
              </b>
            </div>
          </div>
          <p className="pg-side-note">
            <AlertTriangle size={12} /> {BRAND.demoNotice}。本系统为设计成果的交互式数字孪生演示，所有阈值、权重与联动逻辑均在前端仿真引擎中执行。
          </p>
        </section>
      </div>
    </Modal>
  )
}
