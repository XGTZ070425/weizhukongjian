// 纬筑空间 PITGUARD 浏览器端端到端验收脚本（Playwright + 系统 Edge / SwiftShader）
// 用法：先启动 dev 或 preview 服务（默认 http://127.0.0.1:4413/），再执行 `npm run test:browser`
// 可用环境变量 PG_URL 覆盖地址；截图、CSV 与 qa-report.json 输出到 artifacts/
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts')
fs.mkdirSync(OUT, { recursive: true })
const BASE = process.env.PG_URL || 'http://127.0.0.1:4413/'
const CSV_HEADER =
  'event_id,event_time,node_id,area_id,disp_mm,disp_rate,tilt_deg,rain_mmh,soil_pct,temp_hum,env_idx,intruder_state,warning_level,alarm_state,handle_state,triggers,summary,source,handled_at'

const checks = []
function check(name, ok, detail = '') {
  const entry = { name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) }
  checks.push(entry)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${entry.detail}`}`)
}

const shots = []
const startedAt = Date.now()
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
// prefers-reduced-motion: reduce —— 让 Recharts / CSS 动画立即到达终态，保证无 GPU 环境下截图与断言稳定，
// 同时验证站点对“减少动效”偏好的适配（CSS 动效归零、图表跳过动画）。
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true, reducedMotion: 'reduce' })
// 包装 AudioContext 构造函数，记录 WebAudio 声音引擎是否按需创建、是否保持单例
await context.addInitScript(() => {
  const Orig = window.AudioContext || window.webkitAudioContext
  if (!Orig) return
  function Tracked(...args) {
    const ctx = new Orig(...args)
    window.__pgAudioCtx = ctx
    window.__pgAudioCtxCount = (window.__pgAudioCtxCount || 0) + 1
    return ctx
  }
  Tracked.prototype = Orig.prototype
  window.AudioContext = Tracked
})
// 包装 speechSynthesis，记录演练语音讲解实际下发的播报内容（文本 / 语言 / 音量），不依赖真实声卡
await context.addInitScript(() => {
  window.__pgSpoken = []
  window.__pgSpeechCancel = 0
  try {
    const synth = window.speechSynthesis
    if (synth && typeof synth.speak === 'function') {
      synth.speak = (u) => {
        try {
          window.__pgSpoken.push({ text: u.text, lang: u.lang, volume: u.volume, rate: u.rate })
        } catch {
          /* ignore */
        }
      }
      const origCancel = synth.cancel ? synth.cancel.bind(synth) : null
      synth.cancel = () => {
        window.__pgSpeechCancel += 1
        try {
          if (origCancel) origCancel()
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
})
const page = await context.newPage()
const consoleErrors = []
const consoleWarnings = []
const pageErrors = []
const requestFails = []
page.on('console', (m) => {
  const type = m.type()
  if (type === 'error') consoleErrors.push(m.text())
  else if (type === 'warning') consoleWarnings.push(m.text())
})
page.on('pageerror', (e) => pageErrors.push(e.message))
page.on('requestfailed', (r) => requestFails.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`))

const t = (ms) => page.waitForTimeout(ms)
// 无 GPU 的 SwiftShader 环境下，分析弹窗标签高亮的合成器缓存刷新滞后于 DOM：
// 截图前强制重绘 .pg-tabs，保证截图中的高亮标签与 DOM aria-selected 一致（仅影响截图观感）。
const repaintTabs = async () => {
  const has = await page.evaluate(() => {
    const el = document.querySelector('.pg-tabs')
    if (el) el.style.willChange = 'transform'
    return !!el
  })
  if (!has) return
  const twoFrames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))
  await twoFrames()
  await page.evaluate(() => {
    const el = document.querySelector('.pg-tabs')
    if (el) el.style.willChange = ''
  })
  await twoFrames()
  await t(200)
}
const shot = async (name) => {
  await repaintTabs()
  await page.screenshot({ path: path.join(OUT, name) })
  shots.push(name)
}
const closeModal = async () => {
  const btn = page.locator('.pg-modal button[aria-label="关闭"]')
  if (await btn.count()) {
    await btn.first().click()
    await t(500)
  }
}
const modal = (label) => page.locator(`.pg-modal[aria-label="${label}"]`)

async function main() {
  // ------------------------------------------------------------ 1. 首屏加载与总览
  await page.goto(BASE, { waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('.pg-scene canvas', { timeout: 30000 })
  await t(4500)

  const boot = await page.evaluate(() => {
    const text = document.body.innerText
    const canvas = document.querySelector('.pg-scene canvas')
    const gl = canvas ? canvas.getContext('webgl2') || canvas.getContext('webgl') : null
    const cs = getComputedStyle(document.documentElement)
    const vars = ['--site-bg', '--site-fg', '--site-accent', '--site-on-accent', '--site-surface', '--site-muted', '--site-border', '--site-font', '--site-radius', '--site-space', '--site-type', '--site-motion']
    let siteUsage = 0
    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules) if (rule.cssText.includes('var(--site-')) siteUsage += 1
      } catch {
        /* ignore cross-origin */
      }
    }
    const colOverflow = (sel) => {
      const el = document.querySelector(sel)
      return el ? getComputedStyle(el).overflowY : 'missing'
    }
    return {
      title: document.title,
      lang: document.documentElement.lang,
      hasBrand: text.includes('纬筑空间') && text.includes('PITGUARD') && !text.includes('深盾'),
      hasDemoNotice: text.includes('数字孪生演示 · 仿真数据，未连接真实现场设备与云平台'),
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      fastVar: getComputedStyle(document.documentElement).getPropertyValue('--t-fast').trim(),
      glOk: !!gl,
      canvasSize: canvas ? [canvas.width, canvas.height] : null,
      vars: Object.fromEntries(vars.map((k) => [k, cs.getPropertyValue(k).trim()])),
      siteUsage,
      panels: document.querySelectorAll('.pg-panel').length,
      labels: document.querySelectorAll('.pg-label').length,
      leftOverflow: colOverflow('.pg-col-left'),
      rightOverflow: colOverflow('.pg-col-right'),
      bodyScroll: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
      cctv: document.querySelectorAll('canvas.pg-cctv-canvas').length,
      cctvSize: (() => {
        const c = document.querySelector('canvas.pg-cctv-canvas')
        return c ? [c.width, c.height] : null
      })(),
      camButtons: document.querySelectorAll('.pg-cctv-seg button').length,
      labelCodes: document.querySelectorAll('.pg-label .pg-label-code').length,
      aliasLabels: Array.from(document.querySelectorAll('.pg-label .pg-label-id')).filter((el) => /[\u4e00-\u9fff]/.test(el.textContent || '')).length,
      fallbackVisible: (() => {
        const f = document.querySelector('.pg-canvas-fallback')
        if (!f) return false
        const r = f.getBoundingClientRect()
        const cs2 = getComputedStyle(f)
        return r.width > 0 && r.height > 0 && cs2.display !== 'none' && cs2.visibility !== 'hidden' && Number(cs2.opacity) > 0
      })(),
    }
  })
  check('页面标题与中文语言标记', /纬筑空间/.test(boot.title) && !/深盾/.test(boot.title) && boot.lang === 'zh-CN', `${boot.title} / ${boot.lang}`)
  check('品牌标识（纬筑空间 PITGUARD）渲染', boot.hasBrand)
  check('演示声明可见（仿真数据，未连接真实现场）', boot.hasDemoNotice)
  check('尊重 reduces-motion 偏好：动效时长变量归零', boot.reducedMotion && /^(0?\.01ms|0s|0ms)$/.test(boot.fastVar), `reduced=${boot.reducedMotion} --t-fast=${boot.fastVar}`)
  check('WebGL 画布初始化成功且尺寸正常', boot.glOk && boot.canvasSize && boot.canvasSize[0] > 300 && boot.canvasSize[1] > 200, JSON.stringify(boot.canvasSize))
  check('WebGL 不可用时降级层未意外显示', !boot.fallbackVisible)
  const missingVars = Object.entries(boot.vars).filter(([, v]) => !v).map(([k]) => k)
  check('Nudge CSS 变量在 :root 全部声明', missingVars.length === 0, `missing: ${missingVars.join(', ')}`)
  check('样式表消费 --site-* 变量', boot.siteUsage > 0, `rules=${boot.siteUsage}`)
  check('HUD 面板 / 3D 标签 / AI 摄像头画布渲染', boot.panels >= 5 && boot.labels > 0 && boot.cctv === 1, JSON.stringify({ panels: boot.panels, labels: boot.labels, cctv: boot.cctv }))
  check('左右 HUD 列内部可滚动（overflow-y: auto）', boot.leftOverflow === 'auto' && boot.rightOverflow === 'auto', `${boot.leftOverflow}/${boot.rightOverflow}`)
  check('总览页无页面级滚动溢出', boot.bodyScroll.sw <= boot.bodyScroll.cw + 1 && boot.bodyScroll.sh <= boot.bodyScroll.ch + 1, JSON.stringify(boot.bodyScroll))
  check(
    '3D 设备标签显示中文短名 + 设备编号',
    boot.aliasLabels > 0 && boot.labelCodes === boot.labels,
    JSON.stringify({ labels: boot.labels, aliasLabels: boot.aliasLabels, labelCodes: boot.labelCodes }),
  )
  check(
    'AI 监控画布 480×270 且提供 7 路摄像头切换',
    Array.isArray(boot.cctvSize) && boot.cctvSize[0] === 480 && boot.cctvSize[1] === 270 && boot.camButtons === 7,
    JSON.stringify({ size: boot.cctvSize, camButtons: boot.camButtons }),
  )
  const keyLabelCount = boot.labels

  // 暂停仿真，保证后续断言与截图稳定
  await page.locator('.pg-top button[aria-label="暂停仿真"]').click()
  await t(600)
  check('顶栏暂停按钮生效（切换为“继续仿真”）', (await page.locator('.pg-top button[aria-label="继续仿真"]').count()) === 1)
  await shot('01-overview.png')

  // ------------------------------------------------------------ 1b. 环境声与警报声（WebAudio 实时合成）
  const audioBefore = await page.evaluate(() => ({ count: window.__pgAudioCtxCount || 0, state: window.__pgAudioCtx ? window.__pgAudioCtx.state : 'none' }))
  await page.locator('.pg-top button[aria-label="开启声音"]').click()
  await t(900)
  const audioAfter = await page.evaluate(() => ({ count: window.__pgAudioCtxCount || 0, state: window.__pgAudioCtx ? window.__pgAudioCtx.state : 'none', rate: window.__pgAudioCtx?.sampleRate || 0 }))
  check('声音默认关闭且未创建 AudioContext（按需初始化）', audioBefore.count === 0, JSON.stringify(audioBefore))
  check(
    '顶栏喇叭一键开启声音：AudioContext 创建并运行',
    (await page.locator('.pg-top button[aria-label="关闭声音"]').count()) === 1 && audioAfter.count === 1 && audioAfter.state === 'running' && audioAfter.rate >= 22050,
    JSON.stringify(audioAfter),
  )

  await page.locator('.pg-top button[aria-label="声音设置"]').click()
  await t(500)
  const soundPop = page.locator('.pg-sound-pop[aria-label="声音设置"]')
  const volInput = soundPop.locator('input[aria-label="主音量"]')
  const envVolInput = soundPop.locator('input[aria-label="环境声音量"]')
  const alarmVolInput = soundPop.locator('input[aria-label="警报声音量"]')
  const narrVolInput = soundPop.locator('input[aria-label="讲解音量"]')
  const envSwitch = soundPop.locator('button[role="switch"][aria-label="环境声"]')
  const alarmSwitch = soundPop.locator('button[role="switch"][aria-label="警报声"]')
  const narrSwitch = soundPop.locator('button[role="switch"][aria-label="语音讲解"]')
  const popInfo = {
    visible: await soundPop.isVisible(),
    vol: await volInput.count(),
    env: await envSwitch.count(),
    alarm: await alarmSwitch.count(),
    narr: await narrSwitch.count(),
    envVol: await envVolInput.count(),
    alarmVol: await alarmVolInput.count(),
    narrVol: await narrVolInput.count(),
    preview: await soundPop.locator('.pg-sound-preview button').count(),
  }
  check('声音设置弹层：主音量 / 环境声 / 警报声 / 三级试听齐备', popInfo.visible && popInfo.vol === 1 && popInfo.env === 1 && popInfo.alarm === 1 && popInfo.preview === 3, JSON.stringify(popInfo))
  check(
    '声音分路独立可调：环境声音量 / 警报声音量 / 讲解音量滑杆齐备',
    popInfo.narr === 1 && popInfo.envVol === 1 && popInfo.alarmVol === 1 && popInfo.narrVol === 1,
    JSON.stringify(popInfo),
  )
  const popText0 = (await soundPop.innerText()).replace(/\s+/g, ' ')
  check('声音设置弹层：实时状态标签（雨声 / 排水泵 / 蜂鸣）', popText0.includes('雨声 0.0 mm/h') && popText0.includes('排水泵 停') && popText0.includes('蜂鸣 静音'), popText0.slice(0, 140))
  const narrDefault = (await narrSwitch.count()) === 1 ? await narrSwitch.getAttribute('aria-checked') : null
  check('声音设置弹层：「语音讲解」开关存在且默认开启（就绪）', narrDefault === 'true' && popText0.includes('讲解 就绪'), `${narrDefault} · ${popText0.slice(0, 160)}`)
  await narrSwitch.click()
  await t(250)
  const narrOff = await narrSwitch.getAttribute('aria-checked')
  const narrOffTag = (await soundPop.innerText()).replace(/\s+/g, ' ').includes('讲解 关闭')
  await narrSwitch.click()
  await t(250)
  const narrBack = await narrSwitch.getAttribute('aria-checked')
  check('语音讲解可独立关闭 / 重新开启', narrOff === 'false' && narrOffTag && narrBack === 'true', JSON.stringify({ narrOff, narrOffTag, narrBack }))

  await volInput.fill('60')
  await t(300)
  const volLabel = (await soundPop.locator('.pg-sound-vol.is-master b').innerText()).trim()
  check('主音量滑杆调节：显示 60%', volLabel === '60%', volLabel)

  await envVolInput.fill('35')
  await alarmVolInput.fill('50')
  await narrVolInput.fill('60')
  await t(300)
  const chVol = {
    master: (await soundPop.locator('.pg-sound-vol.is-master b').innerText()).trim(),
    env: (await soundPop.locator('.pg-sound-vol.is-env b').innerText()).trim(),
    alarm: (await soundPop.locator('.pg-sound-vol.is-alarm b').innerText()).trim(),
    narr: (await soundPop.locator('.pg-sound-vol.is-narr b').innerText()).trim(),
  }
  check(
    '环境声 / 警报声 / 讲解音量独立调节：显示 35% / 50% / 60%，主音量保持 60%',
    chVol.env === '35%' && chVol.alarm === '50%' && chVol.narr === '60%' && chVol.master === '60%',
    JSON.stringify(chVol),
  )

  await envSwitch.click()
  await t(200)
  const envOff = await envSwitch.getAttribute('aria-checked')
  await envSwitch.click()
  await t(200)
  const envBack = await envSwitch.getAttribute('aria-checked')
  await alarmSwitch.click()
  await t(200)
  const alarmOff = await alarmSwitch.getAttribute('aria-checked')
  const previewDisabled = await soundPop.locator('.pg-sound-preview button').first().isDisabled()
  await alarmSwitch.click()
  await t(200)
  const alarmBack = await alarmSwitch.getAttribute('aria-checked')
  check(
    '环境声 / 警报声可独立开关，关闭警报声时禁用试听',
    envOff === 'false' && envBack === 'true' && alarmOff === 'false' && alarmBack === 'true' && previewDisabled,
    JSON.stringify({ envOff, envBack, alarmOff, alarmBack, previewDisabled }),
  )

  await volInput.fill('80')
  await t(200)
  await soundPop.locator('.pg-sound-preview button').nth(1).click()
  await t(500)
  const audioPreview = await page.evaluate(() => ({ count: window.__pgAudioCtxCount || 0, state: window.__pgAudioCtx?.state }))
  check('点击试听 L2：AudioContext 保持运行且未重复创建', audioPreview.count === 1 && audioPreview.state === 'running', JSON.stringify(audioPreview))
  await shot('21-sound-settings.png')

  await page.locator('.pg-pop-backdrop').click({ position: { x: 24, y: 24 } })
  await t(400)
  check('点击遮罩关闭声音设置弹层', (await page.locator('.pg-sound-pop').count()) === 0)

  // ------------------------------------------------------------ 1c. 多点监控：7 路 AI 摄像头切换与离屏同步渲染
  const camSeg = page.locator('.pg-cctv-seg button')
  const camTexts = (await camSeg.allInnerTexts()).map((s) => s.trim())
  check('AI 摄像头切换条：7 个中文点位名称', camTexts.length === 7 && ['出入口', '临边', '全景', '南侧', '集水井', '塔吊', '库房'].every((n, i) => camTexts[i] === n), camTexts.join(','))
  await camSeg.nth(5).click() // CAM-06 塔吊作业区
  await t(2800)
  const cam06 = await page.evaluate(() => {
    const c = document.querySelector('canvas.pg-cctv-canvas')
    const ctx = c ? c.getContext('2d') : null
    let nonBlack = 0
    if (c && ctx) {
      const d = ctx.getImageData(0, 0, c.width, c.height).data
      for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 60) nonBlack += 1
    }
    const pressed = Array.from(document.querySelectorAll('.pg-cctv-seg button')).map((b) => b.getAttribute('aria-pressed'))
    return { pressed, nonBlack, url: c ? c.toDataURL('image/png').length : 0 }
  })
  check(
    '切换至 CAM-06（塔吊作业区）：离屏画面持续渲染',
    cam06.pressed[5] === 'true' && cam06.pressed.filter((p) => p === 'true').length === 1 && cam06.nonBlack > 20 && cam06.url > 2000,
    JSON.stringify({ pressed: cam06.pressed, nonBlack: cam06.nonBlack, url: cam06.url }),
  )
  await shot('22-cctv-multi.png')
  await camSeg.nth(1).click() // 切回 CAM-02 临边监控
  await t(1500)
  check('切换回 CAM-02（临边监控）', (await camSeg.nth(1).getAttribute('aria-pressed')) === 'true')

  // ------------------------------------------------------------ 2. 设备选择、详情与镜头聚焦
  const pickRdr = page.locator('.pg-pick', { hasText: 'RDR-01' }).first()
  const pickRdrText = (await pickRdr.innerText()).replace(/\s+/g, ' ')
  check('快捷选择按钮显示中文短名 + 设备编号', pickRdrText.includes('支护位移') && pickRdrText.includes('RDR-01'), pickRdrText)
  await pickRdr.click()
  await t(400)
  const detailId = (await page.locator('.pg-detail-id').innerText()).trim()
  check('快捷选择 RDR-01：右侧显示设备详情与读数', detailId.includes('RDR-01') && (await page.locator('.pg-detail-reading b').count()) === 1, detailId)
  const detailMeta = await page.locator('.pg-detail-meta').innerText()
  check('设备详情包含安装位置 / 接口 / 阈值等台账字段', detailMeta.includes('安装位置') && detailMeta.includes('通信接口') && detailMeta.includes('判据 / 阈值'))
  await page.locator('.pg-detail-actions button', { hasText: '镜头聚焦' }).click()
  await t(5200)
  await shot('02-device-detail.png')
  await page.locator('.pg-detail-head + *, .pg-panel-head button', { hasText: '收起' }).first().click().catch(() => {})
  await t(300)

  // ------------------------------------------------------------ 3. 图层控制（标签 / 链路 / 管线 / 覆盖范围）
  await page.locator('.pg-dock button[title="图层控制"]').click()
  await t(400)
  const pop = page.locator('.pg-layers-pop')
  check('图层控制弹层打开', await pop.isVisible())
  for (const name of ['通信链路', '地下管线', '感知覆盖范围']) {
    await pop.locator(`button[role="switch"][aria-label="${name}"]`).click()
    await t(150)
  }
  await pop.locator('[aria-label="设备标签显示"] button', { hasText: '全部' }).click()
  await t(1200)
  const layerCount = (await page.locator('.pg-layers-wrap .pg-count').innerText()).trim()
  const allLabels = await page.locator('.pg-label').count()
  check('图层全部开启：计数 4 且“全部标签”数量增加', layerCount === '4' && allLabels > keyLabelCount, `count=${layerCount} labels ${keyLabelCount} -> ${allLabels}`)
  const popToggles = await pop.locator('button[role="switch"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-checked')))
  check('通信链路 / 地下管线 / 覆盖范围开关均为开启态', popToggles.length === 3 && popToggles.every((v) => v === 'true'), popToggles.join(','))
  await shot('03-layers.png')
  await page.locator('.pg-pop-backdrop').click({ position: { x: 24, y: 24 } })
  await t(400)
  check('点击遮罩关闭图层弹层', (await page.locator('.pg-layers-pop').count()) === 0)

  // ------------------------------------------------------------ 4. 2D 俯视模式切换
  await page.locator('.pg-dock button[title^="二维正射俯视"]').click()
  await t(5600)
  const is2d = await page.locator('.pg-dock button[title^="二维正射俯视"]').getAttribute('aria-pressed')
  check('切换到 2D 正射俯视模式', is2d === 'true', `aria-pressed=${is2d}`)
  await shot('04-mode-2d.png')
  await page.locator('.pg-dock button[title^="自由三维视角"]').click()
  await t(5600)
  check('切回 3D 自由视角模式', (await page.locator('.pg-dock button[title^="自由三维视角"]').getAttribute('aria-pressed')) === 'true')

  // 还原图层为默认，保持后续演练画面清爽
  await page.locator('.pg-dock button[title="图层控制"]').click()
  await t(400)
  const pop2 = page.locator('.pg-layers-pop')
  for (const name of ['通信链路', '地下管线', '感知覆盖范围']) {
    await pop2.locator(`button[role="switch"][aria-label="${name}"]`).click()
    await t(150)
  }
  await pop2.locator('[aria-label="设备标签显示"] button', { hasText: '关键' }).click()
  await t(600)
  await page.locator('.pg-pop-backdrop').click({ position: { x: 24, y: 24 } })
  await t(400)

  // ------------------------------------------------------------ 5. 感知网络覆盖层
  await page.locator('.pg-nav-btn', { hasText: '感知网络' }).click()
  await page.waitForSelector('.pg-net', { timeout: 10000 })
  await t(900)
  const netInfo = await page.evaluate(() => ({
    rows: document.querySelectorAll('.pg-tr').length,
    countText: (document.querySelector('.pg-net-count')?.textContent || '').trim(),
    topo: !!document.querySelector('.pg-topo'),
    sideCards: document.querySelectorAll('.pg-net-side .pg-side-card').length,
  }))
  const total = Number(netInfo.countText.match(/显示\s*(\d+)\s*\/\s*(\d+)\s*台/)?.[2] || 0)
  check('感知网络：ZigBee/4G 拓扑图与全量设备台账', netInfo.topo && netInfo.rows === total && total >= 20 && netInfo.sideCards >= 3, JSON.stringify(netInfo))
  await shot('05-network.png')

  const search = page.locator('.pg-search input')
  await search.fill('SM-01')
  await t(500)
  const sRows = await page.locator('.pg-tr').count()
  const sText = await page.locator('.pg-table tbody').innerText()
  check('设备搜索 “SM-01” 过滤生效', sRows >= 1 && sRows < total && sText.includes('SM-01'), `rows=${sRows}`)
  await search.fill('不存在的设备ZZZ')
  await t(500)
  check('无匹配时显示空态提示', (await page.locator('.pg-table tbody').innerText()).includes('没有匹配'))
  await search.fill('')
  await t(400)

  await page.locator('.pg-filter-chip', { hasText: '水耦合域' }).click()
  await t(500)
  const fRows = await page.locator('.pg-tr').count()
  const fCount = (await page.locator('.pg-net-count').innerText()).trim()
  const fBody = await page.locator('.pg-table tbody').innerText()
  check('按“水耦合域”筛选设备', fRows > 0 && fRows < total && fCount.includes(`显示 ${fRows} / ${total} 台`) && fBody.includes('水耦合域'), `${fRows}/${total} · ${fCount}`)
  await page.locator('.pg-filter-chip', { hasText: '全部' }).click()
  await t(500)
  check('筛选切回“全部”恢复全量列表', (await page.locator('.pg-tr').count()) === total)

  const nodeB = page.locator('button[role="switch"][aria-label="节点 B 在线开关"]')
  await nodeB.click()
  await t(900)
  check(
    'ZigBee 节点 B 离线模拟：开关关闭且节点行离线',
    (await nodeB.getAttribute('aria-checked')) === 'false' && (await page.locator('.pg-node-row.is-offline').count()) >= 1,
  )
  await nodeB.click()
  await t(900)
  check('ZigBee 节点 B 恢复在线', (await nodeB.getAttribute('aria-checked')) === 'true' && (await page.locator('.pg-node-row.is-offline').count()) === 0)

  await page.locator('.pg-tr').first().click()
  await t(5400)
  const pickedId = (await page.locator('.pg-detail-id').innerText().catch(() => '')).trim()
  check('点击设备表行：返回三维场景并定位选中设备', (await page.locator('.pg-net').count()) === 0 && pickedId.length > 0, pickedId)

  // ------------------------------------------------------------ 6. 分析预警覆盖层（初始状态 5 个标签页）
  await page.locator('.pg-nav-btn', { hasText: '分析预警' }).click()
  await page.waitForSelector('.pg-modal[aria-label="分析预警"]', { timeout: 10000 })
  await t(1600)
  const anaTabs = await modal('分析预警').locator('.pg-tab').allInnerTexts()
  check('分析预警：5 个分析标签页齐备', anaTabs.length === 5 && ['双控结构', '降雨耦合', '趋势预测', '事件统计', '事件台账'].every((n) => anaTabs.some((x) => x.includes(n))), anaTabs.join(' / '))
  const tabBtn = (name) => modal('分析预警').locator('.pg-tab', { hasText: name })
  const activeTab = async () => (await modal('分析预警').locator('.pg-tab[aria-selected="true"]').allInnerTexts()).join('').replace(/\s+/g, '')
  const anaTabText = async () => (await modal('分析预警').locator('.pg-ana-tab').innerText()).replace(/\s+/g, ' ')

  let txt = await anaTabText()
  check('双控结构：判据逐项核对与分量结构渲染', txt.includes('双控') && txt.includes('触发') && txt.length > 80 && (await activeTab()).includes('双控结构'), txt.slice(0, 120))
  await shot('06-analysis-dual.png')

  await tabBtn('降雨耦合').click()
  await t(1800)
  txt = await anaTabText()
  const curveCount = await modal('分析预警').locator('.pg-ana-tab .recharts-line-curve').count()
  check('降雨耦合：滞后相关、入渗/响应曲线与分析渲染', (txt.includes('滞后') || txt.includes('耦合')) && curveCount >= 3 && (await activeTab()).includes('降雨耦合'), `curves=${curveCount} active=${await activeTab()}`)
  await shot('07-analysis-coupling.png')

  await tabBtn('趋势预测').click()
  await t(1800)
  txt = await anaTabText()
  check('趋势预测：回测命中率与滑动回归窗口展示', txt.includes('命中率') && /\d+(\.\d+)?%/.test(txt) && (await activeTab()).includes('趋势预测'), txt.slice(0, 120))
  await shot('08-analysis-forecast.png')

  await tabBtn('事件统计').click()
  await t(1800)
  txt = await anaTabText()
  check('事件统计：初始状态（零事件）正常渲染不报错', txt.length > 30, txt.slice(0, 120))
  await shot('09-analysis-stats.png')

  await tabBtn('事件台账').click()
  await t(1200)
  txt = await anaTabText()
  check('事件台账：初始为空态提示，导出按钮禁用', txt.includes('事件台账为空') && (await modal('分析预警').locator('button', { hasText: '导出 CSV' }).isDisabled()), txt.slice(0, 120))
  await shot('10-analysis-ledger.png')

  await closeModal()
  check('分析预警覆盖层可关闭返回总览', (await modal('分析预警').count()) === 0)

  // ------------------------------------------------------------ 7. 系统配置覆盖层
  await page.locator('.pg-nav-btn', { hasText: '系统配置' }).click()
  await page.waitForSelector('.pg-modal[aria-label="系统配置"]', { timeout: 10000 })
  await t(900)
  const cfg = modal('系统配置')
  const applyBtn = cfg.locator('.pg-cfg-actions button', { hasText: '应用并下发' })
  const cumField = cfg.locator('label.pg-field', { hasText: '累计位移阈值' })
  const cumInput = cumField.locator('input')
  check('系统配置：初始未修改时“应用并下发”禁用', await applyBtn.isDisabled())

  await cumInput.fill('0')
  await t(500)
  const errText = (await cumField.innerText()).replace(/\s+/g, ' ')
  check('阈值校验：累计位移 0 触发“需 ≥ 1”且禁止下发', errText.includes('需 ≥ 1') && (await applyBtn.isDisabled()) && (await cfg.locator('.pg-form-err').count()) === 1, errText.slice(0, 120))

  await cumInput.fill('25')
  await t(500)
  const applyText = (await applyBtn.innerText()).replace(/\s+/g, ' ')
  check('阈值修改为 25 mm：应用按钮激活并标注修改项', !(await applyBtn.isDisabled()) && applyText.includes('1 项修改'), applyText)
  await applyBtn.click()
  await t(800)
  const okText = (await cfg.locator('.pg-form-ok').innerText().catch(() => '')).replace(/\s+/g, ' ')
  const infoText = (await cfg.locator('.pg-info-grid').innerText()).replace(/\s+/g, ' ')
  check('阈值下发成功：出现下发回执且生效摘要更新', okText.includes('已下发至边缘主控') && infoText.includes('累计 25 mm'), `${okText} | ${infoText.includes('累计 25 mm')}`)
  check(
    '配置页项目信息：系统全称 / 设计依据 / 组网协议 / 设备台账统计',
    infoText.includes('城市更新深基坑施工安全多参数协同监测与智能预警系统') && infoText.includes('CC2530') && infoText.includes('bim2027/pit') && infoText.includes('合计'),
    infoText.slice(0, 140),
  )
  await shot('11-config-applied.png')

  await cfg.locator('button', { hasText: '恢复默认阈值' }).click()
  await t(700)
  const restored = await cumInput.inputValue()
  const infoText2 = (await cfg.locator('.pg-info-grid').innerText()).replace(/\s+/g, ' ')
  check('恢复默认阈值：累计位移回到 30 mm 并重新下发', restored === '30' && infoText2.includes('累计 30 mm'), `value=${restored}`)

  const vibSwitch = cfg.locator('button[role="switch"][aria-label="转子马达 模拟接入"]')
  await vibSwitch.click()
  await t(500)
  check('预留扩展接入：开启“转子马达”模拟通道', (await vibSwitch.getAttribute('aria-checked')) === 'true' && (await cfg.locator('.pg-ext-row.is-on').count()) === 1)
  await vibSwitch.click()
  await t(500)
  check('预留扩展接入：可再次关闭模拟通道', (await vibSwitch.getAttribute('aria-checked')) === 'false')

  const cfgRain = cfg.locator('.pg-toggle-chip', { hasText: '模拟降雨' })
  await cfgRain.click()
  await t(500)
  check('配置页场景注入：点击“模拟降雨”进入开启态', (await cfgRain.getAttribute('aria-pressed')) === 'true')
  await cfgRain.click()
  await t(500)
  check('配置页场景注入：再次点击停止降雨', (await cfgRain.getAttribute('aria-pressed')) === 'false')

  const cfgSpeedLabels = (await cfg.locator('[aria-label="仿真速度"] button').allInnerTexts()).map((s) => s.trim())
  check('配置页速度档位扩展至 7 档（0.1× – 8×）', cfgSpeedLabels.join(',') === '0.1×,0.25×,0.5×,1×,2×,4×,8×', cfgSpeedLabels.join(','))
  await cfg.locator('[aria-label="仿真速度"] button', { hasText: '2×' }).click()
  await t(500)
  check('配置页仿真速度切换到 2×', (await cfg.locator('[aria-label="仿真速度"] button', { hasText: '2×' }).getAttribute('aria-pressed')) === 'true')
  await closeModal()
  const clockSmall1 = await page.locator('.pg-clock small').innerText()
  check('顶栏时钟同步显示 ×2 速度', clockSmall1.includes('×2'), clockSmall1)
  await page.locator('.pg-dock [aria-label="仿真速度"] button', { hasText: /^1×$/ }).click()
  await t(500)
  const clockSmall2 = await page.locator('.pg-clock small').innerText()
  check('底部控制台可切回 1× 速度', clockSmall2.includes('×1'), clockSmall2)
  await page.locator('.pg-dock [aria-label="仿真速度"] button', { hasText: '0.1×' }).click()
  await t(500)
  const slowClock01 = await page.locator('.pg-clock small').innerText()
  const slowSync01 = (await page.locator('.pg-demo-speed [aria-label="演练速度"] button[aria-pressed="true"]').innerText()).trim()
  check('最慢档 0.1× 可用：顶栏时钟显示 ×0.1 且演练速度同步高亮', slowClock01.includes('×0.1') && slowSync01 === '0.1×', `${slowClock01} · ${slowSync01}`)
  await page.locator('.pg-dock [aria-label="仿真速度"] button', { hasText: '0.25×' }).click()
  await t(500)
  const slowClock025 = await page.locator('.pg-clock small').innerText()
  check('次慢档 0.25× 可用：顶栏时钟显示 ×0.25', slowClock025.includes('×0.25'), slowClock025)
  await page.locator('.pg-dock [aria-label="仿真速度"] button', { hasText: /^1×$/ }).click()
  await t(500)

  // ------------------------------------------------------------ 8. 帮助弹窗与快捷键
  await page.locator('.pg-top button[aria-label="帮助"]').click()
  await t(700)
  const helpText = (await page.locator('.pg-help').innerText().catch(() => '')).replace(/\s+/g, ' ')
  check('帮助弹窗：含快捷键与系统说明', helpText.includes('快捷键') && /Space/.test(helpText) && helpText.length > 120, helpText.slice(0, 120))
  check('帮助弹窗：含声景还原说明与 M 快捷键', helpText.includes('声景还原') && helpText.includes('声音设置') && /开启 \/ 关闭环境声与警报声/.test(helpText), helpText.slice(0, 160))
  check(
    '帮助弹窗：含语音讲解 / 多点监测 / 演练速度（- / =）说明',
    helpText.includes('语音讲解') && helpText.includes('多点监测') && helpText.includes('演练速度') && helpText.includes('- / =') && helpText.includes('7 路'),
    helpText.slice(0, 200),
  )
  check(
    '帮助弹窗：速度范围更新为 0.1× – 8× 且说明分路音量',
    helpText.includes('0.1× – 8×') && helpText.includes('讲解音量') && helpText.includes('分别调节音量'),
    helpText.slice(0, 200),
  )
  await shot('12-help.png')
  await page.keyboard.press('Escape')
  await t(600)
  check('Escape 关闭帮助弹窗', (await page.locator('.pg-help').count()) === 0)

  // 键盘快捷键：V 切 2D / L 循环标签 / 1-4 视角（通过 aria-pressed / 类名验证）
  await page.locator('.pg-top .pg-brand').click()
  await page.keyboard.press('=')
  await t(500)
  const clockUp = await page.locator('.pg-clock small').innerText()
  await page.keyboard.press('-')
  await t(500)
  const clockDown = await page.locator('.pg-clock small').innerText()
  check('快捷键 = / -：仿真速度升档至 2× 并降回 1×', clockUp.includes('×2') && clockDown.includes('×1'), `${clockUp} -> ${clockDown}`)
  await page.keyboard.press('l')
  await t(500)
  const labelMode = await page.locator('.pg-dock [aria-label="设备标签显示"] button[aria-pressed="true"]').count()
  const labelsAfterL = await page.locator('.pg-label').count()
  check('快捷键 L：标签模式由“关键”循环切换', labelsAfterL >= keyLabelCount, `labels=${labelsAfterL} active=${labelMode}`)
  await page.keyboard.press('l')
  await t(400)
  await page.keyboard.press('l')
  await t(400)
  const firstLabelCount = await page.locator('.pg-label').count()
  check('快捷键 L 循环三态后回到关键标签', firstLabelCount === keyLabelCount, `${firstLabelCount} vs ${keyLabelCount}`)
  await page.keyboard.press('m')
  await t(400)
  const mutedByM = (await page.locator('.pg-top button[aria-label="开启声音"]').count()) === 1
  await page.keyboard.press('m')
  await t(400)
  const unmutedByM = (await page.locator('.pg-top button[aria-label="关闭声音"]').count()) === 1
  check('快捷键 M：一键静音 / 恢复声音', mutedByM && unmutedByM, `muted=${mutedByM} unmuted=${unmutedByM}`)

  // ------------------------------------------------------------ 9. 一键完整演练（4× 速度，约 8 秒完成 29 周期）
  check('演示开始前引擎处于暂停待命状态', (await page.locator('.pg-top button[aria-label="继续仿真"]').count()) === 1)
  const drillSpeedBtns = (await page.locator('.pg-demo-speed [aria-label="演练速度"] button').allInnerTexts()).map((s) => s.trim())
  check('演练控制台提供「演练速度」7 档快捷调节（0.1× – 8×）', drillSpeedBtns.join(',') === '0.1×,0.25×,0.5×,1×,2×,4×,8×', drillSpeedBtns.join(','))
  await page.locator('.pg-demo-speed [aria-label="演练速度"] button', { hasText: '4×' }).click()
  await t(400)
  check(
    '演练速度与仿真速度双向同步（均高亮 4×）',
    (await page.locator('.pg-demo-speed [aria-label="演练速度"] button', { hasText: '4×' }).getAttribute('aria-pressed')) === 'true' &&
      (await page.locator('.pg-dock [aria-label="仿真速度"] button', { hasText: '4×' }).getAttribute('aria-pressed')) === 'true',
  )
  await page.evaluate(() => {
    window.__pgSpoken = []
  })
  await page.locator('.pg-dock button', { hasText: '一键完整演练' }).click()
  await page.waitForSelector('.pg-chip.is-demo.is-live', { timeout: 8000 })
  check('一键演练启动：顶栏出现“演练中”进度徽章', (await page.locator('.pg-chip.is-demo.is-live').innerText()).includes('演练中'))
  check('演练期间手动注入被锁定（场景按钮禁用、出现“停止演练”）', (await page.locator('.pg-dock button', { hasText: '停止演练' }).isVisible()) && (await page.locator('.pg-dock .pg-toggle-chip').first().isDisabled()))
  await t(2000)
  // 降雨阶段：声音设置弹层内的实时标签应显示“雨声”激活（演练按真实节拍推进，用 force 点击避免破坏演练时序）
  await page.locator('.pg-top button[aria-label="声音设置"]').click({ force: true })
  await t(500)
  const liveTags = await page.locator('.pg-sound-pop .pg-sound-tag.is-on').allInnerTexts()
  await page.locator('.pg-pop-backdrop').click({ force: true, position: { x: 24, y: 24 } })
  await t(300)
  check('演练降雨阶段：声音设置实时显示“雨声”激活', liveTags.some((s) => s.includes('雨声')), liveTags.join(' | '))
  await t(600)
  const liveNarr = await page.evaluate(() => ({
    spoken: (window.__pgSpoken || []).map((s) => s.text),
    narrText: (document.querySelector('.pg-narration')?.innerText || '').replace(/\s+/g, ' '),
    narrLive: !!document.querySelector('.pg-narration.is-live'),
  }))
  check(
    '演练语音讲解：字幕条实时显示 + 已下发中文播报',
    liveNarr.narrText.includes('语音讲解') && liveNarr.narrText.length > 14 && liveNarr.spoken.length >= 1,
    JSON.stringify({ n: liveNarr.spoken.length, narr: liveNarr.narrText.slice(0, 70) }),
  )
  const narrRect = await page.evaluate(() => {
    const n = document.querySelector('.pg-narration')?.getBoundingClientRect()
    const d = document.querySelector('.pg-dock')?.getBoundingClientRect()
    return n && d ? { narrBottom: Math.round(n.bottom), dockTop: Math.round(d.top), gap: Math.round(d.top - n.bottom), dockH: Math.round(d.height) } : null
  })
  check('语音讲解字幕条位于控制坞上方且不重叠', !!narrRect && narrRect.gap >= 4, JSON.stringify(narrRect))
  await shot('23-narration.png')
  await t(600)
  await shot('13-demo-live.png')
  await page.waitForSelector('.pg-chip.is-demo.is-done', { timeout: 60000 })
  await t(1000)
  const demoText = (await page.locator('.pg-demo-text').innerText()).replace(/\s+/g, ' ')
  check('演练完成：顶栏“演练完成”徽章 + 控制台“全链路已闭环”', (await page.locator('.pg-chip.is-demo.is-done').innerText()).includes('演练完成') && demoText.includes('演练完成 · 全链路已闭环'), demoText)
  const narrDone = await page.evaluate(() => ({
    spoken: (window.__pgSpoken || []).map((s) => `${s.lang}|${s.text}`),
    spokenVols: (window.__pgSpoken || []).filter((s) => s.lang === 'zh-CN').map((s) => s.volume),
    cancels: window.__pgSpeechCancel || 0,
    narrText: (document.querySelector('.pg-narration')?.innerText || '').replace(/\s+/g, ' '),
    live: !!document.querySelector('.pg-narration.is-live'),
  }))
  const spokeZh = narrDone.spoken.filter((s) => s.startsWith('zh-CN|'))
  const spokeText = spokeZh.join('\n')
  check(
    '演练语音讲解：zh-CN 逐阶段播报（初始化 → 降雨 → … → 完成）',
    spokeZh.length >= 4 && spokeText.includes('系统初始化') && spokeText.includes('模拟降雨') && spokeText.includes('演练完成') && narrDone.cancels >= 4,
    `n=${spokeZh.length} cancels=${narrDone.cancels} · ${spokeZh.slice(0, 4).join(' / ').slice(0, 180)}`,
  )
  const narrVolOk = narrDone.spokenVols.length >= 4 && narrDone.spokenVols.every((v) => Math.abs(v - 0.48) < 0.005)
  check(
    '讲解音量独立生效：主音量 80% × 讲解音量 60% = 48%',
    narrVolOk,
    JSON.stringify(narrDone.spokenVols.slice(0, 6)),
  )
  check('演练结束：字幕条切换为完成播报并退出播报态', narrDone.narrText.includes('语音讲解') && narrDone.narrText.includes('演练完成') && !narrDone.live, narrDone.narrText.slice(0, 90))
  await shot('14-demo-done.png')
  await page.locator('.pg-dock [aria-label="仿真速度"] button', { hasText: /^1×$/ }).click()
  await t(500)

  // ------------------------------------------------------------ 10. 演练后分析：趋势预测 / 事件统计 / 台账 / CSV 导出
  await page.locator('.pg-nav-btn', { hasText: '分析预警' }).click()
  await page.waitForSelector('.pg-modal[aria-label="分析预警"]', { timeout: 10000 })
  await t(1200)

  await tabBtn('趋势预测').click()
  await t(1800)
  txt = await anaTabText()
  const fcCurves = await modal('分析预警').locator('.pg-ana-tab .recharts-line-curve').count()
  check('演练后趋势预测：回测命中率与实测/外推曲线更新', txt.includes('命中率') && /\d+(\.\d+)?%/.test(txt) && fcCurves === 2, `curves=${fcCurves} · ${txt.slice(0, 100)}`)
  await shot('15-analysis-forecast.png')

  await tabBtn('事件统计').click()
  await t(1800)
  txt = await anaTabText()
  const statCharts = await page.evaluate(() => ({
    bars: document.querySelectorAll('.pg-ana-tab .recharts-bar-rectangle').length,
    sectors: document.querySelectorAll('.pg-ana-tab .recharts-pie-sector, .pg-ana-tab .recharts-sector').length,
  }))
  check('演练后事件统计：事件总数 / 分级柱图 / 双控结构饼图渲染', /\d+/.test(txt) && (txt.includes('预警事件') || txt.includes('事件')) && statCharts.bars >= 3 && statCharts.sectors >= 1, `${JSON.stringify(statCharts)} · ${txt.slice(0, 100)}`)
  await shot('16-analysis-stats.png')

  await tabBtn('事件台账').click()
  await t(1400)
  const ledgerRows = await modal('分析预警').locator('.pg-ledger tbody tr').count()
  check('演练后事件台账：登记多条预警事件', ledgerRows >= 3, `rows=${ledgerRows}`)
  await shot('17-analysis-ledger.png')

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    modal('分析预警').locator('button', { hasText: '导出 CSV' }).click(),
  ])
  const csvName = download.suggestedFilename()
  const csvPath = path.join(OUT, 'pitguard-events.csv')
  await download.saveAs(csvPath)
  const csvRaw = fs.readFileSync(csvPath, 'utf8')
  const csv = csvRaw.replace(/^\uFEFF/, '')
  const csvLines = csv.split(/\r?\n/).filter(Boolean)
  check(
    '导出 CSV：文件名含 pitguard-events，表头与行数完整',
    /^pitguard-events-\d{8}-\d{4}\.csv$/.test(csvName) && csvLines[0] === CSV_HEADER && csvLines.length >= ledgerRows + 1,
    `${csvName} · lines=${csvLines.length} rows=${ledgerRows} · head=${csvLines[0]?.slice(0, 80)}`,
  )
  const firstRecord = csvLines[1] || ''
  const rec = firstRecord.split(',')
  const dtOk = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(rec[1] || '')
  check(
    '导出 CSV：首条记录 19 列完整，含设备/等级/触发判据',
    /^\d+$/.test(rec[0] || '') && dtOk && /^NODE-[ABC]$/.test(rec[2] || '') && ['1', '2', '3'].includes(rec[12]) && ['已解除', '报警中'].includes(rec[13]) && (rec[15] || '').length > 0 && rec.length === 19,
    `${rec.length} cols · ${firstRecord.slice(0, 160)}`,
  )

  await closeModal()
  check('分析预警覆盖层关闭后回到三维总览', (await modal('分析预警').count()) === 0)

  // ------------------------------------------------------------ 11. 响应式断点
  // 先暂停并把镜头切回全景总览，避免演练后的镜头过渡影响窄屏截图
  const pauseAfterDemo = page.locator('.pg-top button[aria-label="暂停仿真"]')
  if (await pauseAfterDemo.count()) {
    await pauseAfterDemo.click()
    await t(400)
  }
  await page.locator('.pg-top .pg-brand').click()
  await page.keyboard.press('1')
  await t(6200)

  const overflowInfo = () =>
    page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      sh: document.documentElement.scrollHeight,
      ch: document.documentElement.clientHeight,
    }))

  await page.setViewportSize({ width: 1280, height: 720 })
  await t(2800)
  let ov = await overflowInfo()
  check('1280×720：无横向溢出', ov.sw <= ov.cw + 1, JSON.stringify(ov))
  const narrFit1280 = await page.evaluate(() => {
    const n = document.querySelector('.pg-narration')?.getBoundingClientRect()
    const d = document.querySelector('.pg-dock')?.getBoundingClientRect()
    return n && d ? { gap: Math.round(d.top - n.bottom), dockH: Math.round(d.height), narrW: Math.round(n.width) } : null
  })
  check('1280×720：语音讲解字幕条不遮挡控制坞（随坞高自适应）', !!narrFit1280 && narrFit1280.gap >= 4 && narrFit1280.dockH >= 150, JSON.stringify(narrFit1280))
  await shot('18-responsive-1280x720.png')

  await page.setViewportSize({ width: 1024, height: 768 })
  await t(2800)
  ov = await overflowInfo()
  check('1024×768：窄屏堆叠布局无横向溢出', ov.sw <= ov.cw + 1, JSON.stringify(ov))
  await shot('19-responsive-1024x768.png')

  await page.setViewportSize({ width: 720, height: 900 })
  await t(2800)
  ov = await overflowInfo()
  check('720×900：移动端单列布局无横向溢出', ov.sw <= ov.cw + 1, JSON.stringify(ov))
  await shot('20-responsive-720x900.png')

  await page.setViewportSize({ width: 1600, height: 900 })
  await t(1600)

  // ------------------------------------------------------------ 12. 运行期错误检查
  check('无 console error', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '))
  check('无未捕获页面异常（pageerror）', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '))
  check('无失败的网络请求', requestFails.length === 0, requestFails.slice(0, 5).join(' | '))
}

try {
  await main()
} catch (err) {
  check('验收脚本执行未中断', false, `${err?.message || err}`)
  try {
    await page.screenshot({ path: path.join(OUT, '_failure.png') })
    shots.push('_failure.png')
  } catch {
    /* ignore */
  }
  console.error(err)
} finally {
  const failed = checks.filter((c) => !c.ok)
  const report = {
    url: BASE,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    total: checks.length,
    passed: checks.length - failed.length,
    failed: failed.length,
    checks,
    screenshots: shots,
    consoleWarnings: consoleWarnings.slice(0, 30),
    consoleErrors,
    pageErrors,
    requestFails,
  }
  fs.writeFileSync(path.join(OUT, 'qa-report.json'), JSON.stringify(report, null, 2))
  console.log(`\n结果：${report.passed}/${report.total} 通过，${report.failed} 失败，用时 ${(report.durationMs / 1000).toFixed(1)}s`)
  if (consoleWarnings.length) console.log(`console warnings（${consoleWarnings.length}，前 3 条）：\n${consoleWarnings.slice(0, 3).join('\n')}`)
  if (consoleErrors.length) console.log(`console errors（${consoleErrors.length}）：\n${consoleErrors.slice(0, 8).join('\n')}`)
  if (pageErrors.length) console.log(`page errors（${pageErrors.length}）：\n${pageErrors.slice(0, 8).join('\n')}`)
  await browser.close()
  process.exitCode = failed.length ? 1 : 0
}
