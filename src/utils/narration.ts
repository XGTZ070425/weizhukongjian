import { DEMO_STAGES } from '../config'

/**
 * 演练语音讲解脚本：与 DEMO_STAGES 的 8 个阶段一一对应（0..7），
 * 由浏览器 SpeechSynthesis（Web Speech API）按阶段切换实时播报，并同步显示字幕。
 */
export const DEMO_NARRATION: string[] = [
  '演练开始，系统初始化。ZigBee 三节点组网正常，4G 链路在线，各传感器进入连续监测。',
  '模拟降雨开始，雨量逐步升至每小时 20 毫米以上，土壤含水率快速上升，系统持续评估水耦合风险。',
  '支护结构位移加速，变化速率越过阈值，系统判定二级报警，声光警示启动。',
  '临边警戒区检测到人员闯入，PIR 红外与 AI 视频双确认，自动抓拍留证。',
  '风险升级为三级预警，闸门落杆封闭，排水泵强排启动，声光报警与云端推送全面联动。',
  '现场人员撤离，扰动停止，降雨减弱，各项监测指标开始回落。',
  '通过红外遥控撤防消音，系统复位，事件闭环。',
  '演练完成，全链路闭环，系统继续保持连续监测。',
]

export const DEMO_DONE_NARRATION = '演练完成，全链路闭环，系统继续保持连续监测。'

export function narrationForStage(stage: number): string {
  const i = Math.max(0, Math.min(DEMO_NARRATION.length - 1, Math.floor(stage)))
  return DEMO_NARRATION[i]
}

/** 当前环境是否具备浏览器语音合成能力 */
export function narrationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

class Narrator {
  private utter: SpeechSynthesisUtterance | null = null
  private speaking = false

  get supported(): boolean {
    return narrationSupported()
  }

  /** 选择中文（优先 zh-CN）系统语音，找不到时回退为默认语音 */
  private pickVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
    try {
      const voices = synth.getVoices()
      if (!voices || voices.length === 0) return null
      return (
        voices.find((v) => /^zh[-_]CN$/i.test(v.lang)) ??
        voices.find((v) => /^zh[-_]CN/i.test(v.lang)) ??
        voices.find((v) => /^zh[-_]?Hans/i.test(v.lang)) ??
        voices.find((v) => /^zh/i.test(v.lang)) ??
        null
      )
    } catch {
      return null
    }
  }

  speak(text: string, opts: { volume?: number } = {}) {
    if (!this.supported || !text) return
    try {
      const synth = window.speechSynthesis
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'zh-CN'
      u.rate = 1.04
      u.pitch = 1
      u.volume = Math.max(0, Math.min(1, opts.volume ?? 0.8))
      const voice = this.pickVoice(synth)
      if (voice) u.voice = voice
      u.onend = () => {
        if (this.utter === u) {
          this.utter = null
          this.speaking = false
        }
      }
      u.onerror = () => {
        if (this.utter === u) {
          this.utter = null
          this.speaking = false
        }
      }
      synth.cancel()
      this.utter = u
      this.speaking = true
      synth.speak(u)
      try {
        if (synth.paused) synth.resume()
      } catch {
        /* noop */
      }
    } catch {
      /* 语音合成不可用时静默降级：字幕仍然显示 */
    }
  }

  pause() {
    if (!this.supported || !this.speaking) return
    try {
      if (!window.speechSynthesis.paused) window.speechSynthesis.pause()
    } catch {
      /* noop */
    }
  }

  resume() {
    if (!this.supported || !this.speaking) return
    try {
      if (window.speechSynthesis.paused) window.speechSynthesis.resume()
    } catch {
      /* noop */
    }
  }

  cancel() {
    this.speaking = false
    this.utter = null
    if (!this.supported) return
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* noop */
    }
  }
}

export const narrator = new Narrator()
