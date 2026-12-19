import type { IntruderState } from '../simulation/types'

export type CctvCameraId =
  | 'CAM-01'
  | 'CAM-02'
  | 'CAM-03'
  | 'CAM-04'
  | 'CAM-05'
  | 'CAM-06'
  | 'CAM-07'

export interface CctvBox {
  x: number
  y: number
  w: number
  h: number
}

/** bridge between the DOM AI-video panel and the offscreen renderer inside the R3F canvas */
export interface CctvOsd {
  time: string
  intruderState: IntruderState
  aiConfirmed: boolean
  confidence: number
  beamBlocked: boolean
  captures: number
  intruderTicks: number
  intruderLeaving: number
  rain: number
  speed: number
  paused: boolean
  demoActive: boolean
  stageLabel: string
}

export const cctvBridge: {
  canvas: HTMLCanvasElement | null
  cameraId: CctvCameraId
  osd: CctvOsd
  box: CctvBox | null
  suspended: boolean
  frames: number
  fps: number
} = {
  canvas: null,
  cameraId: 'CAM-02',
  osd: {
    time: '--:--:--',
    intruderState: 'none',
    aiConfirmed: false,
    confidence: 0,
    beamBlocked: false,
    captures: 0,
    intruderTicks: 0,
    intruderLeaving: 0,
    rain: 0,
    speed: 1,
    paused: false,
    demoActive: false,
    stageLabel: '',
  },
  box: null,
  suspended: false,
  frames: 0,
  fps: 0,
}

export const CCTV_RES = { w: 480, h: 270 }
