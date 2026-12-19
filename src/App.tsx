import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { Volume2 } from 'lucide-react'
import { CAMERA_PRESETS, DEVICE_MAP, SIM_SPEEDS } from './config'
import { Scene, type LayerState } from './scene/Scene'
import { cctvBridge, type CctvCameraId } from './scene/cctv'
import { ControlDock, HelpModal, LeftColumn, RightColumn, Toasts, TopBar } from './components/Panels'
import { AnalysisOverlay, ConfigOverlay, NetworkOverlay } from './components/Overlays'
import { cx } from './components/ui'
import { engine } from './simulation/engine'
import type { AppView, CameraPreset, Level, Notice, Vec3, ViewMode } from './simulation/types'
import { DEFAULT_SOUND_PREFS, siteAudio, type SoundPrefs } from './utils/sound'
import { DEMO_DONE_NARRATION, DEMO_NARRATION, narrator, narrationForStage } from './utils/narration'

const PRESET_ORDER: CameraPreset[] = ['overview', 'pit', 'north', 'east']

/** camera preset applied automatically as the scripted drill enters key stages */
const DEMO_STAGE_PRESET: CameraPreset[] = ['overview', 'pit', 'pit', 'east', 'east', 'east', 'east', 'overview']

export default function App() {
  const snap = useSyncExternalStore(engine.subscribe, engine.getSnapshot)
  const snapRef = useRef(snap)
  snapRef.current = snap

  const [view, setView] = useState<AppView>('overview')
  const [helpOpen, setHelpOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [layers, setLayers] = useState<LayerState>({ labels: 'key', links: false, pipes: false, coverage: false })
  const [viewMode, setViewMode] = useState<ViewMode>('3D')
  const [preset, setPreset] = useState<CameraPreset>('overview')
  const [presetNonce, setPresetNonce] = useState(0)
  const [focus, setFocus] = useState<{ target: Vec3; nonce: number } | null>(null)
  const [zoom, setZoom] = useState<{ dir: 1 | -1; nonce: number } | null>(null)
  const [cameraId, setCameraId] = useState<CctvCameraId>('CAM-02')
  const [sound, setSound] = useState<SoundPrefs>(DEFAULT_SOUND_PREFS)
  const [toasts, setToasts] = useState<Notice[]>([])
  const [narration, setNarration] = useState('')
  const [dockH, setDockH] = useState(190)
  const speakKeyRef = useRef('')

  // ------------------------------------------------------------ engine lifecycle
  useEffect(() => {
    engine.start()
    const onVisibility = () => {
      if (document.hidden) engine.pauseForBackground()
      else if (snapRef.current.backgroundPaused) engine.resume()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      engine.stop()
    }
  }, [])

  // ------------------------------------------------------------ site audio (environment + alarm)
  useEffect(() => {
    siteAudio.apply(sound)
  }, [sound])
  useEffect(
    () => () => {
      siteAudio.dispose()
      narrator.cancel()
    },
    [],
  )
  useEffect(() => {
    siteAudio.update({
      level: snap.grading.level,
      armed: snap.actuators.armed,
      rain: snap.telemetry.rain,
      pumpOn: snap.actuators.pumpOn,
      gateClosed: snap.actuators.gateClosed,
      paused: snap.paused || snap.backgroundPaused,
    })
  }, [
    snap.grading.level,
    snap.actuators.armed,
    snap.telemetry.rain,
    snap.actuators.pumpOn,
    snap.actuators.gateClosed,
    snap.paused,
    snap.backgroundPaused,
  ])

  // ------------------------------------------------------------ narration bar tracks dock height
  useEffect(() => {
    const el = document.querySelector('.pg-dock')
    if (!el) return
    const update = () => setDockH(Math.ceil(el.getBoundingClientRect().height))
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ------------------------------------------------------------ AI camera bridge
  useEffect(() => {
    cctvBridge.cameraId = cameraId
  }, [cameraId])

  // ------------------------------------------------------------ drill voice narration（按演练阶段播报 + 字幕）
  useEffect(() => {
    const last = DEMO_NARRATION.length - 1
    const stage = snap.demo.active ? Math.max(0, Math.min(last, snap.demo.stage)) : -1
    const finished = snap.demo.completed || stage === last
    const key = stage >= 0 && !finished ? `stage-${stage}` : finished && (snap.demo.active || snap.demo.completed) ? 'done' : ''
    const text = key === 'done' ? DEMO_DONE_NARRATION : key ? narrationForStage(stage) : ''
    const pausedNow = snap.paused || snap.backgroundPaused
    const live = sound.enabled && sound.narrOn && !pausedNow && sound.narrVolume > 0 && sound.volume > 0

    if (!key) {
      setNarration((prev) => (prev ? '' : prev))
      if (speakKeyRef.current) {
        speakKeyRef.current = ''
        narrator.cancel()
      }
      return
    }
    setNarration((prev) => (prev === text ? prev : text))
    if (!live) {
      // 暂停时挂起播报；关闭语音 / 音量归零时取消，重新开启后从当前阶段重播
      if (pausedNow) narrator.pause()
      else if (speakKeyRef.current) {
        speakKeyRef.current = ''
        narrator.cancel()
      }
      return
    }
    if (speakKeyRef.current !== key) {
      speakKeyRef.current = key
      narrator.speak(text, { volume: Math.round(sound.volume * sound.narrVolume * 1000) / 1000 })
    } else {
      narrator.resume()
    }
  }, [
    snap.demo.active,
    snap.demo.stage,
    snap.demo.completed,
    snap.paused,
    snap.backgroundPaused,
    sound.enabled,
    sound.narrOn,
    sound.volume,
    sound.narrVolume,
  ])

  // ------------------------------------------------------------ notices -> toasts
  const seenNoticeRef = useRef(-1)
  useEffect(() => {
    const notices = snap.notices
    if (seenNoticeRef.current < 0) {
      seenNoticeRef.current = notices.reduce((m, n) => Math.max(m, n.id), 0)
      return
    }
    const fresh = notices.filter((n) => n.id > seenNoticeRef.current)
    if (!fresh.length) return
    seenNoticeRef.current = fresh.reduce((m, n) => Math.max(m, n.id), seenNoticeRef.current)
    const add = fresh.slice(-3)
    setToasts((t) => [...t, ...add].slice(-5))
    const ids = new Set(add.map((n) => n.id))
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => !ids.has(x.id)))
    }, 5600)
  }, [snap.notices])

  // ------------------------------------------------------------ demo camera choreography
  useEffect(() => {
    if (!snap.demo.active) return
    const idx = Math.max(0, Math.min(DEMO_STAGE_PRESET.length - 1, snap.demo.stage))
    const next = DEMO_STAGE_PRESET[idx]
    setPreset(next)
    setPresetNonce((n) => n + 1)
    setCameraId('CAM-02')
  }, [snap.demo.active, snap.demo.stage])

  // ------------------------------------------------------------ actions
  const applyPreset = useCallback((p: CameraPreset) => {
    setPreset(p)
    setPresetNonce((n) => n + 1)
  }, [])

  const focusDevice = useCallback((id: string) => {
    const def = DEVICE_MAP[id]
    if (!def) return
    setSelectedId(id)
    const target: Vec3 = def.target ?? def.position
    setFocus((f) => ({ target, nonce: (f?.nonce ?? 0) + 1 }))
  }, [])

  const pickDevice = useCallback(
    (id: string) => {
      setView('overview')
      focusDevice(id)
    },
    [focusDevice],
  )

  const cycleLabels = useCallback(() => {
    setLayers((l) => ({ ...l, labels: l.labels === 'key' ? 'all' : l.labels === 'all' ? 'off' : 'key' }))
  }, [])

  const toggleSound = useCallback(() => setSound((s) => ({ ...s, enabled: !s.enabled })), [])
  const changeSound = useCallback((patch: Partial<SoundPrefs>) => setSound((s) => ({ ...s, ...patch })), [])
  const previewAlarm = useCallback((level: Level) => siteAudio.preview(level), [])

  const handleZoom = useCallback((dir: 1 | -1) => {
    setZoom((z) => ({ dir, nonce: (z?.nonce ?? 0) + 1 }))
  }, [])

  const handleViewMode = useCallback((m: ViewMode) => setViewMode(m), [])

  const handleNav = useCallback((v: AppView) => {
    setView(v)
  }, [])

  // ------------------------------------------------------------ keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Space' && !(t && (t.tagName === 'BUTTON' || t.tagName === 'A'))) {
        e.preventDefault()
        engine.togglePause()
        return
      }
      if (e.key === 'Escape') {
        if (helpOpen) setHelpOpen(false)
        else if (view !== 'overview') setView('overview')
        else setSelectedId(null)
        return
      }
      if (e.key >= '1' && e.key <= '4') {
        applyPreset(PRESET_ORDER[Number(e.key) - 1])
        return
      }
      if (e.key === 'v' || e.key === 'V') {
        setViewMode((m) => (m === '3D' ? '2D' : '3D'))
        return
      }
      if (e.key === 'l' || e.key === 'L') {
        cycleLabels()
        return
      }
      if (e.key === 'm' || e.key === 'M') {
        toggleSound()
        return
      }
      if (e.key === '-' || e.key === '_' || e.key === '=' || e.key === '+') {
        const speeds: readonly number[] = SIM_SPEEDS
        const cur = snapRef.current.speed
        let i = 0
        for (let k = 0; k < speeds.length; k++) if (Math.abs(speeds[k] - cur) < Math.abs(speeds[i] - cur)) i = k
        const up = e.key === '=' || e.key === '+'
        const ni = Math.max(0, Math.min(speeds.length - 1, i + (up ? 1 : -1)))
        if (ni !== i) engine.setSpeed(speeds[ni])
        return
      }
      if (e.key === '?') setHelpOpen((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [applyPreset, cycleLabels, helpOpen, toggleSound, view])

  const suspended = view !== 'overview' || helpOpen

  return (
    <div className={cx('pg-app', `level-${snap.grading.level}`, view !== 'overview' && 'has-overlay')}>
      <TopBar
        snap={snap}
        view={view}
        onNav={handleNav}
        onHelp={() => setHelpOpen(true)}
        sound={sound}
        onToggleSound={toggleSound}
        onSoundChange={changeSound}
        onPreviewAlarm={previewAlarm}
      />
      <main className="pg-stage" style={{ '--pg-dock-h': `${dockH}px` } as CSSProperties}>
        <Scene
          snap={snap}
          selectedId={selectedId}
          onSelect={setSelectedId}
          layers={layers}
          viewMode={viewMode}
          preset={preset}
          presetNonce={presetNonce}
          focus={focus}
          zoom={zoom}
          suspended={suspended}
        />
        <LeftColumn snap={snap} />
        <RightColumn
          snap={snap}
          cameraId={cameraId}
          onCamera={setCameraId}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onFocus={focusDevice}
          onOpenAnalysis={() => setView('analysis')}
        />
        <ControlDock
          snap={snap}
          viewMode={viewMode}
          preset={preset}
          layers={layers}
          onPreset={applyPreset}
          onViewMode={handleViewMode}
          onZoom={handleZoom}
          onLayers={setLayers}
          onCycleLabels={cycleLabels}
        />
        <Toasts toasts={toasts} />
        {narration && (
          <div className={cx('pg-narration', snap.demo.active && 'is-live')} role="status" aria-live="polite">
            <span className="pg-narration-tag">
              <Volume2 size={13} />
              语音讲解
            </span>
            <p>{narration}</p>
          </div>
        )}
      </main>

      {view === 'network' && <NetworkOverlay snap={snap} onClose={() => setView('overview')} onPick={pickDevice} />}
      {view === 'analysis' && <AnalysisOverlay snap={snap} onClose={() => setView('overview')} />}
      {view === 'config' && <ConfigOverlay snap={snap} onClose={() => setView('overview')} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      <span className="pg-sr" aria-live="polite">
        {`当前等级 ${snap.grading.levelName}，${CAMERA_PRESETS[preset].label}`}
      </span>
    </div>
  )
}
