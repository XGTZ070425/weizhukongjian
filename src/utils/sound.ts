import type { Level } from '../simulation/types'

export interface SoundPrefs {
  enabled: boolean
  envOn: boolean
  alarmOn: boolean
  /** 演练语音讲解（Web Speech 中文播报） */
  narrOn: boolean
  /** 主音量（总控，作用于环境声 / 警报声 / 语音讲解） */
  volume: number
  /** 环境声音量（雨声 / 风噪 / 排水泵 / 闸门动作） */
  envVolume: number
  /** 警报声音量（L1–L3 分级蜂鸣与试听） */
  alarmVolume: number
  /** 语音讲解音量（中文播报） */
  narrVolume: number
}

export const DEFAULT_SOUND_PREFS: SoundPrefs = {
  enabled: false,
  envOn: true,
  alarmOn: true,
  narrOn: true,
  volume: 0.8,
  envVolume: 1,
  alarmVolume: 1,
  narrVolume: 1,
}

export interface SoundState {
  level: Level
  armed: boolean
  rain: number
  pumpOn: boolean
  gateClosed: boolean
  paused: boolean
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

interface Graph {
  ctx: AudioContext
  master: GainNode
  envBus: GainNode
  alarmBus: GainNode
  rainGain: GainNode
  pumpGain: GainNode
}

/**
 * WebAudio 环境声与警报声引擎（全部实时合成，无外部音频文件）：
 *  环境声 envBus：工地风噪底噪、随雨强连续的雨声、排水泵嗡鸣、闸门步进电机动作声
 *  警报声 alarmBus：L1 短促提示音 / L2 连续蜂鸣 / L3 高低频循环蜂鸣，带试听
 * 只在用户开启声音后创建 AudioContext；仿真暂停或页面隐藏时整条总线静默。
 */
class SiteAudio {
  private graph: Graph | null = null
  private prefs: SoundPrefs = { ...DEFAULT_SOUND_PREFS }
  private state: SoundState = { level: 0, armed: false, rain: 0, pumpOn: false, gateClosed: false, paused: true }
  private timer: number | null = null
  private nextAt = 0
  private alt = false
  private gateKnown = false

  get supported(): boolean {
    return typeof window !== 'undefined' && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext)
  }

  apply(prefs: SoundPrefs) {
    this.prefs = {
      ...prefs,
      volume: clamp(prefs.volume, 0, 1),
      envVolume: clamp(prefs.envVolume, 0, 1),
      alarmVolume: clamp(prefs.alarmVolume, 0, 1),
      narrVolume: clamp(prefs.narrVolume, 0, 1),
    }
    if (this.prefs.enabled) {
      if (!this.graph) this.build()
      const g = this.graph
      if (g && g.ctx.state === 'suspended') void g.ctx.resume().catch(() => undefined)
      this.nextAt = 0
    } else {
      this.stopTimer()
    }
    this.mix()
    this.syncAlarm()
  }

  update(next: SoundState) {
    const prev = this.state
    this.state = next
    const gateChanged = this.gateKnown && next.gateClosed !== prev.gateClosed
    this.gateKnown = true
    const g = this.graph
    if (gateChanged && g && this.prefs.enabled && this.prefs.envOn && !next.paused && g.ctx.state === 'running') {
      this.playGateMotor(next.gateClosed)
    }
    if (!g) return
    const rainNorm = clamp(next.rain / 20, 0, 1)
    this.ramp(g.rainGain.gain, 0.34 * Math.pow(rainNorm, 0.8), 0.7)
    this.ramp(g.pumpGain.gain, next.pumpOn ? 0.42 : 0, 0.3)
    if (next.paused !== prev.paused || next.level !== prev.level || next.armed !== prev.armed) this.nextAt = 0
    this.mix()
    this.syncAlarm()
  }

  preview(level: Level) {
    const g = this.graph
    if (!g || !this.prefs.enabled || !this.prefs.alarmOn) return
    if (g.ctx.state === 'suspended') void g.ctx.resume().catch(() => undefined)
    const hit = (delay: number, fn: () => void) => {
      if (delay <= 0) fn()
      else window.setTimeout(() => fn(), delay)
    }
    const av = this.prefs.alarmVolume
    if (level === 1) {
      hit(0, () => this.beep(880, 0.2, 'square', 0.65 * av, g.master))
    } else if (level === 2) {
      hit(0, () => this.beep(988, 0.3, 'square', 0.8 * av, g.master))
      hit(520, () => this.beep(988, 0.3, 'square', 0.8 * av, g.master))
    } else {
      hit(0, () => this.beep(1046, 0.24, 'sawtooth', 0.95 * av, g.master))
      hit(260, () => this.beep(784, 0.24, 'sawtooth', 0.95 * av, g.master))
      hit(520, () => this.beep(1046, 0.24, 'sawtooth', 0.95 * av, g.master))
    }
  }

  dispose() {
    this.stopTimer()
    const g = this.graph
    this.graph = null
    this.gateKnown = false
    if (g) {
      try {
        void g.ctx.close().catch(() => undefined)
      } catch {
        /* noop */
      }
    }
  }

  // ------------------------------------------------------------ audio graph

  private build() {
    if (this.graph || !this.supported) return
    try {
      const Ctor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!
      const ctx = new Ctor()
      const master = ctx.createGain()
      master.gain.value = 0
      master.connect(ctx.destination)
      const envBus = ctx.createGain()
      envBus.gain.value = 0
      envBus.connect(master)
      const alarmBus = ctx.createGain()
      alarmBus.gain.value = 0
      alarmBus.connect(master)

      // 工地风噪：棕噪声 → 低通，慢速 LFO 起伏
      const wind = ctx.createBufferSource()
      wind.buffer = this.noiseBuffer(ctx, 'brown', 4)
      wind.loop = true
      const windLp = ctx.createBiquadFilter()
      windLp.type = 'lowpass'
      windLp.frequency.value = 420
      windLp.Q.value = 0.4
      const windGain = ctx.createGain()
      windGain.gain.value = 0.075
      const windLfo = ctx.createOscillator()
      windLfo.frequency.value = 0.07
      const windLfoGain = ctx.createGain()
      windLfoGain.gain.value = 0.035
      windLfo.connect(windLfoGain)
      windLfoGain.connect(windGain.gain)
      wind.connect(windLp)
      windLp.connect(windGain)
      windGain.connect(envBus)
      wind.start()
      windLfo.start()

      // 雨声：高频嘶声层 + 低频雨幕层，整体由 rainGain 随雨强调制
      const rainGain = ctx.createGain()
      rainGain.gain.value = 0
      rainGain.connect(envBus)
      const hiss = ctx.createBufferSource()
      hiss.buffer = this.noiseBuffer(ctx, 'white', 3.5)
      hiss.loop = true
      const hissHp = ctx.createBiquadFilter()
      hissHp.type = 'highpass'
      hissHp.frequency.value = 900
      hissHp.Q.value = 0.3
      const hissLp = ctx.createBiquadFilter()
      hissLp.type = 'lowpass'
      hissLp.frequency.value = 7200
      hissLp.Q.value = 0.25
      const hissGain = ctx.createGain()
      hissGain.gain.value = 0.72
      hiss.connect(hissHp)
      hissHp.connect(hissLp)
      hissLp.connect(hissGain)
      hissGain.connect(rainGain)
      hiss.start()
      const curtain = ctx.createBufferSource()
      curtain.buffer = this.noiseBuffer(ctx, 'white', 4)
      curtain.loop = true
      const curtainBp = ctx.createBiquadFilter()
      curtainBp.type = 'bandpass'
      curtainBp.frequency.value = 520
      curtainBp.Q.value = 0.5
      const curtainGain = ctx.createGain()
      curtainGain.gain.value = 0.55
      curtain.connect(curtainBp)
      curtainBp.connect(curtainGain)
      curtainGain.connect(rainGain)
      curtain.start()

      // 排水泵：48 Hz 锯齿 + 96 Hz 三角 → 低通 → 11 Hz 脉动
      const pumpGain = ctx.createGain()
      pumpGain.gain.value = 0
      pumpGain.connect(envBus)
      const pumpAm = ctx.createGain()
      pumpAm.gain.value = 0.68
      const pumpLp = ctx.createBiquadFilter()
      pumpLp.type = 'lowpass'
      pumpLp.frequency.value = 250
      pumpLp.Q.value = 0.9
      pumpLp.connect(pumpAm)
      pumpAm.connect(pumpGain)
      const pumpOsc = ctx.createOscillator()
      pumpOsc.type = 'sawtooth'
      pumpOsc.frequency.value = 48
      const pumpOscGain = ctx.createGain()
      pumpOscGain.gain.value = 0.34
      pumpOsc.connect(pumpOscGain)
      pumpOscGain.connect(pumpLp)
      const pumpOsc2 = ctx.createOscillator()
      pumpOsc2.type = 'triangle'
      pumpOsc2.frequency.value = 96
      const pumpOsc2Gain = ctx.createGain()
      pumpOsc2Gain.gain.value = 0.16
      pumpOsc2.connect(pumpOsc2Gain)
      pumpOsc2Gain.connect(pumpLp)
      const pumpLfo = ctx.createOscillator()
      pumpLfo.type = 'sine'
      pumpLfo.frequency.value = 11
      const pumpLfoGain = ctx.createGain()
      pumpLfoGain.gain.value = 0.28
      pumpLfo.connect(pumpLfoGain)
      pumpLfoGain.connect(pumpAm.gain)
      pumpOsc.start()
      pumpOsc2.start()
      pumpLfo.start()

      this.graph = { ctx, master, envBus, alarmBus, rainGain, pumpGain }
    } catch {
      this.graph = null
    }
  }

  private noiseBuffer(ctx: AudioContext, kind: 'white' | 'brown', seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    if (kind === 'white') {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    } else {
      let last = 0
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
        data[i] = last * 3.2
      }
    }
    return buf
  }

  // ------------------------------------------------------------ mixing

  private mix() {
    const g = this.graph
    if (!g) return
    const { enabled, envOn, alarmOn, volume, envVolume, alarmVolume } = this.prefs
    const silent = this.state.paused
    this.ramp(g.master.gain, enabled ? volume * 0.6 : 0, 0.1)
    this.ramp(g.envBus.gain, enabled && envOn && !silent ? envVolume : 0, 0.15)
    this.ramp(g.alarmBus.gain, enabled && alarmOn && !silent ? alarmVolume : 0, 0.04)
  }

  private ramp(param: AudioParam, value: number, tc: number) {
    const g = this.graph
    if (!g) return
    try {
      param.setTargetAtTime(value, g.ctx.currentTime, tc)
    } catch {
      param.value = value
    }
  }

  // ------------------------------------------------------------ alarm beeps

  private alarmActive(): boolean {
    const { enabled, alarmOn } = this.prefs
    const { paused, armed, level } = this.state
    return enabled && alarmOn && !paused && armed && level > 0
  }

  private syncAlarm() {
    if (this.alarmActive()) {
      if (this.timer === null) {
        this.timer = window.setInterval(() => this.tick(), 45)
      }
    } else {
      this.stopTimer()
    }
  }

  private stopTimer() {
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
  }

  private tick() {
    const g = this.graph
    if (!g || !this.alarmActive() || g.ctx.state !== 'running') return
    const level = this.state.armed ? this.state.level : 0
    if (level <= 0) return
    const now = performance.now()
    if (now < this.nextAt) return
    if (level === 1) {
      this.beep(880, 0.2, 'square', 0.65)
      this.nextAt = now + 2600
    } else if (level === 2) {
      this.beep(988, 0.3, 'square', 0.8)
      this.nextAt = now + 520
    } else {
      this.alt = !this.alt
      this.beep(this.alt ? 1046 : 784, 0.24, 'sawtooth', 0.95)
      this.nextAt = now + 270
    }
  }

  private beep(freq: number, dur: number, type: OscillatorType, gainMul: number, target?: AudioNode) {
    const g = this.graph
    const dest = target ?? g?.alarmBus
    if (!g || !dest) return
    try {
      const ctx = g.ctx
      const t0 = ctx.currentTime
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t0)
      const peak = 0.1 * gainMul
      env.gain.setValueAtTime(0.0001, t0)
      env.gain.exponentialRampToValueAtTime(peak, t0 + 0.012)
      env.gain.setValueAtTime(peak, t0 + Math.max(0.02, dur - 0.03))
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      osc.connect(env)
      env.connect(dest)
      osc.start(t0)
      osc.stop(t0 + dur + 0.03)
    } catch {
      /* noop */
    }
  }

  // ------------------------------------------------------------ gate motor

  private playGateMotor(closing: boolean) {
    const g = this.graph
    if (!g) return
    try {
      const ctx = g.ctx
      const t0 = ctx.currentTime
      const base = closing ? 90 : 104
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(base, t0)
      osc.frequency.linearRampToValueAtTime(base * 0.82, t0 + 0.85)
      const osc2 = ctx.createOscillator()
      osc2.type = 'square'
      osc2.frequency.setValueAtTime(base * 1.5, t0)
      const mix = ctx.createGain()
      mix.gain.value = 0.5
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 640
      lp.Q.value = 1.1
      const chop = ctx.createGain()
      chop.gain.value = 0.6
      const lfo = ctx.createOscillator()
      lfo.type = 'square'
      lfo.frequency.value = 36
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 0.4
      lfo.connect(lfoGain)
      lfoGain.connect(chop.gain)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t0)
      env.gain.exponentialRampToValueAtTime(0.1, t0 + 0.05)
      env.gain.setValueAtTime(0.1, t0 + 0.72)
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.92)
      osc.connect(mix)
      osc2.connect(mix)
      mix.connect(lp)
      lp.connect(chop)
      chop.connect(env)
      env.connect(g.envBus)
      const end = t0 + 0.96
      osc.start(t0)
      osc2.start(t0)
      lfo.start(t0)
      osc.stop(end)
      osc2.stop(end)
      lfo.stop(end)
    } catch {
      /* noop */
    }
  }
}

export const siteAudio = new SiteAudio()
