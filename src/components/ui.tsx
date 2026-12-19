import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { DOMAIN_META, LEVEL_META } from '../config'
import type { Domain, Level } from '../simulation/types'

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

export function LevelBadge({ level, short = true, big = false }: { level: Level; short?: boolean; big?: boolean }) {
  const meta = LEVEL_META[level]
  return (
    <span
      className={cx('pg-level-badge', `is-l${level}`, big && 'is-big')}
      style={{ ['--lv' as string]: meta.color }}
      title={meta.desc}
    >
      <i className="pg-level-dot" />
      {short ? meta.short : meta.name}
    </span>
  )
}

export function DomainTag({ domain, short = false }: { domain: Domain; short?: boolean }) {
  const meta = DOMAIN_META[domain]
  return (
    <span className="pg-domain-tag" style={{ ['--dc' as string]: meta.color }}>
      <i />
      {short ? meta.short : meta.label}
    </span>
  )
}

export function Spark({
  values,
  color = 'var(--accent)',
  width = 68,
  height = 20,
  fill = true,
}: {
  values: number[]
  color?: string
  width?: number
  height?: number
  fill?: boolean
}) {
  if (values.length < 2) {
    return <svg className="pg-spark" width={width} height={height} aria-hidden="true" />
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (width - 2) + 1
    const y = height - 2 - ((v - min) / span) * (height - 4)
    return [x, y] as const
  })
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = `${d} L${width - 1},${height} L1,${height} Z`
  return (
    <svg className="pg-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {fill && <path d={area} fill={color} opacity={0.13} />}
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Bar({
  value,
  max = 1,
  color = 'var(--accent)',
  marker,
}: {
  value: number
  max?: number
  color?: string
  marker?: number
}) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100
  return (
    <span className="pg-bar" role="presentation">
      <span className="pg-bar-fill" style={{ width: `${pct}%`, background: color }} />
      {marker !== undefined && (
        <span
          className="pg-bar-mark"
          style={{ left: `${Math.max(0, Math.min(1, marker / max)) * 100}%` }}
        />
      )}
    </span>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cx('pg-switch', checked && 'is-on')}
      onClick={() => onChange(!checked)}
    >
      <span className="pg-switch-knob" />
    </button>
  )
}

export interface SegOption<T extends string | number> {
  value: T
  label: ReactNode
  title?: string
  disabled?: boolean
  active?: boolean
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  size,
  ariaLabel,
  className,
}: {
  value: T
  options: SegOption<T>[]
  onChange: (v: T) => void
  disabled?: boolean
  size?: 'sm'
  ariaLabel?: string
  className?: string
}) {
  return (
    <div className={cx('pg-seg', size === 'sm' && 'is-sm', className)} role="group" aria-label={ariaLabel}>
      {options.map((o) => {
        const active = o.active ?? o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            title={o.title}
            disabled={disabled || o.disabled}
            aria-pressed={active}
            className={cx('pg-seg-btn', active && 'is-active')}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Modal({
  title,
  subtitle,
  icon,
  onClose,
  children,
  wide = false,
  tabs,
  className,
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  onClose: () => void
  children: ReactNode
  wide?: boolean
  tabs?: ReactNode
  className?: string
}) {
  return (
    <div
      className="pg-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className={cx('pg-modal', wide && 'is-wide', className)} role="dialog" aria-modal="true" aria-label={title}>
        <header className="pg-modal-head">
          <div className="pg-modal-titles">
            <h2>
              {icon}
              <span>{title}</span>
            </h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {tabs}
          <button type="button" className="pg-icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>
        <div className="pg-modal-body">{children}</div>
      </section>
    </div>
  )
}

export function Meter({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="pg-meter">
      <div className="pg-meter-head">
        <span>{label}</span>
        <b>{(value * 100).toFixed(0)}%</b>
      </div>
      <Bar value={value} max={1} color={color ?? 'var(--accent)'} />
    </div>
  )
}
