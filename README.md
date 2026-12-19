<h1 align="center">🛰️ 纬筑空间 · PITGUARD</h1>

<h3 align="center">城市更新深基坑施工安全多参数协同监测与智能预警系统 · 数字孪生</h3>

<p align="center"><em>🏗️ 在浏览器里，走进一座会感知、会预警、会演练的深基坑工地</em></p>

<p align="center">
  <a href="https://pitguard-twin-ztpj6qbmrew.qoder.zone"><img src="https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-%E5%B7%B2%E4%B8%8A%E7%BA%BF-22c55e?style=for-the-badge" alt="在线体验 · 已上线"></a>
  <img src="https://img.shields.io/badge/%E7%BA%AC%E7%AD%91%E7%A9%BA%E9%97%B4-PITGUARD-0ea5e9?style=for-the-badge" alt="纬筑空间 PITGUARD">
  <img src="https://img.shields.io/badge/%E6%BC%94%E7%A4%BA%E5%A3%B0%E6%98%8E-%E4%BB%BF%E7%9C%9F%E6%95%B0%E6%8D%AE%20%C2%B7%20%E6%9C%AA%E6%8E%A5%E7%9C%9F%E5%AE%9E%E7%8E%B0%E5%9C%BA-f59e0b?style=for-the-badge" alt="演示声明">
</p>
<p align="center">
  <img src="https://img.shields.io/badge/%E8%AE%BE%E5%A4%87-43%20%E5%8F%B0-14b8a6?style=for-the-badge" alt="43 台设备">
  <img src="https://img.shields.io/badge/%E6%91%84%E5%83%8F%E5%A4%B4-7%20%E8%B7%AF%E5%90%8C%E6%BA%90%20AI%20%E7%9B%91%E6%8E%A7-8b5cf6?style=for-the-badge" alt="7 路 AI 监控">
  <img src="https://img.shields.io/badge/%E6%84%9F%E7%9F%A5-%E5%9B%9B%E5%9F%9F%E5%8D%8F%E5%90%8C-06b6d4?style=for-the-badge" alt="四域协同">
  <img src="https://img.shields.io/badge/%E9%80%9F%E5%BA%A6-0.1%C3%97%20~%208%C3%97-f97316?style=for-the-badge" alt="速度 0.1× ~ 8×">
  <img src="https://img.shields.io/badge/%E6%B5%8B%E8%AF%95-46%20%E5%8D%95%E5%85%83%20%2B%20103%20%E6%B5%8F%E8%A7%88%E5%99%A8%20%C2%B7%20%E5%85%A8%E9%80%9A%E8%BF%87-16a34a?style=for-the-badge" alt="测试全通过">
</p>

<p align="center">
  <a href="artifacts/01-overview.png"><img src="artifacts/01-overview.png" alt="PITGUARD 态势总览" width="100%"></a>
</p>

<p align="center"><sub>🔗 在线体验：<a href="https://pitguard-twin-ztpj6qbmrew.qoder.zone">https://pitguard-twin-ztpj6qbmrew.qoder.zone</a></sub></p>

> 🟠 **演示声明**：本项目为数字孪生演示 · 仿真数据，未连接真实现场设备与云平台。页面顶栏常驻同一声明。

---

## ✨ 项目简介

依据设计文档《基于 AIoT 的城市更新深基坑施工安全多参数协同监测与智能预警系统设计》，**纬筑空间 PITGUARD** 把一个完整的深基坑安全监测与预警体系装进了浏览器：

| 🏗️ 场景真实 | 🛰️ 感知全面 | 🚨 预警闭环 | 🎮 操作自由 |
| :---: | :---: | :---: | :---: |
| 42 m × 32 m × 11.2 m 深基坑，内支撑、冠梁、集水坑、塔吊、挖掘机、围挡出入口、三侧既有建筑群，全部程序化建模 | 43 台设备覆盖**网络传输 / 变形 / 水耦合 / 环境安全 / 人员闯入 / 联动执行 / AI 视频**七大板块，台台有中文名、位置、读数与状态 | 双控判级 + 四域加权风险指数 + 滑动回归预测；L0–L3 四级预警驱动声光、闸门、水泵、抓拍、云推的完整闭环 | 注入降雨 / 扰动 / 闯入 / 误报 / 断链，调阈值、调音量、调速度（0.1×–8×），一键完整演练，随时暂停复位 |

> 🧊 **零外部素材**：三维几何、纹理、图标、环境声、警报声全部由代码实时生成，无外部图片、字体、音频或 CDN 依赖。

---

## 🎯 核心亮点

| # | 能力 | 一句话亮点 |
| :---: | --- | --- |
| 🏗️ | **三维态势总览** | 基坑、建筑、场布、机械全场景；四域态势、9 项实时遥测、判级预测、设备详情、控制坞同屏呈现 |
| 🛰️ | **四域感知网络** | `NODE-A/B/C` → `GATEWAY-01` → `EC600M-01`（MQTT QoS 1）；支持节点断线与 4G 断链缓存补发 |
| 🚨 | **双控分级预警** | 单项越限 + 人员双确认（PIR × AI 复核 / 红外对射）进入判级，叠加风险权重与预测结果 |
| 🎥 | **7 路 AI 视频复核** | 480×270 离屏渲染**同一套三维场景**，机械、人员、积水、雨幕与主画面严格同步，画面带噪点 / 雨丝 / 扫描线 / OSD |
| 🎬 | **全流程演练** | 8 阶段自动推进，29 个 tick 闭环；演练速度 0.1×–8× 七档随调，最慢约 5 分钟、最快约 3.7 秒 |
| 🗣️ | **语音讲解** | Web Speech 中文逐段播报 + 底部字幕条；可单独开关与调节讲解音量，暂停即挂起、继续即续播 |
| 🔊 | **环境声与警报声** | WebAudio 实时合成：风噪、雨声、排水泵、闸门电机 + L1 / L2 / L3 分级蜂鸣；主音量总控 + 三条独立分路滑杆，可试听 |
| 📊 | **分析预警五页签** | 双控结构 · 降雨耦合 · 趋势预测 · 事件统计 · 事件台账（单条确认、批量处置、CSV 导出）|
| ⚙️ | **系统配置** | 阈值校验与远程下发回执、6 类场景注入、4 项预留扩展开关、速度 / 暂停 / 复位 |

---

## 📸 界面巡礼

| 🛰️ 态势总览 · 四域态势与实时遥测 | 🎛️ 声音设置 · 主音量 + 三条独立分路 |
| --- | --- |
| ![态势总览](artifacts/01-overview.png) | ![声音设置](artifacts/21-sound-settings.png) |
| **🎥 7 路 AI 摄像头 · 多点监控** | **🎬 演练进行时 · 机械与画面同步** |
| ![多路监控](artifacts/22-cctv-multi.png) | ![演练进行时](artifacts/13-demo-live.png) |
| **🗣️ 语音讲解字幕条** | **🔧 设备详情 · 实时读数与镜头聚焦** |
| ![语音讲解](artifacts/23-narration.png) | ![设备详情](artifacts/02-device-detail.png) |
| **📡 感知网络 · 拓扑与设备台账** | **⚙️ 系统配置 · 阈值下发回执** |
| ![感知网络](artifacts/05-network.png) | ![系统配置](artifacts/11-config-applied.png) |
| **📈 分析预警 · 趋势预测** | **🗺️ 2D 俯视模式** |
| ![趋势预测](artifacts/15-analysis-forecast.png) | ![2D 俯视](artifacts/04-mode-2d.png) |
| **📱 响应式 · 1280×720** | **📱 响应式 · 720×900** |
| ![1280 响应式](artifacts/18-responsive-1280x720.png) | ![720 响应式](artifacts/20-responsive-720x900.png) |

<details>
<summary>📷 展开更多截图（图层、双控判级、降雨耦合、统计、台账、帮助、演练完成 …）</summary>

| | |
| --- | --- |
| ![图层](artifacts/03-layers.png) | ![双控结构](artifacts/06-analysis-dual.png) |
| ![降雨耦合](artifacts/07-analysis-coupling.png) | ![事件统计](artifacts/16-analysis-stats.png) |
| ![事件台账](artifacts/17-analysis-ledger.png) | ![帮助](artifacts/12-help.png) |
| ![演练完成](artifacts/14-demo-done.png) | ![1024 响应式](artifacts/19-responsive-1024x768.png) |

</details>

---

## 🚀 快速开始

<p>
  <img src="https://img.shields.io/badge/Node.js-22.12%2B%20%EF%BC%88%E6%8E%A8%E8%8D%9024%EF%BC%89-3c873a?style=flat-square" alt="Node.js">
  <img src="https://img.shields.io/badge/npm-ci%20%E5%8D%B3%E7%94%A8-cb3837?style=flat-square" alt="npm ci">
  <img src="https://img.shields.io/badge/WebGL2-%E5%BF%85%E9%9C%80-049ef4?style=flat-square" alt="WebGL2">
</p>

```sh
# 📦 安装依赖
npm ci

# 🧑‍💻 本地开发（默认 http://127.0.0.1:4413）
npm run dev

# 🏗️ 生产构建 → dist/
npm run build

# 🌐 以静态构建预览
npm run preview

# 🧪 引擎单元测试（46 项）
npm test

# 🎭 Playwright 端到端验收（103 项，需先启动 dev 或 preview）
npm run test:browser
```

> 💡 `dist/` 是完整静态构建，资源使用相对路径（`base: './'`），可部署在任意子目录；请通过 HTTP 访问，不要直接 `file://` 打开。

---

## 🧭 功能详解

### 🏗️ 态势总览（3D 数字孪生）

- 🤖 **动态机械**：东侧挖掘机（回转平台摆动、动臂 / 斗杆 / 铲斗联动、警示灯）与场地中央塔吊（塔臂回转、变幅小车、吊钩起落、障碍灯）随仿真时钟运动；暂停即定格，倍速改节拍，阴影、倒影与监控画面同步。
- 🏷️ **中文设备名**：全部 43 台设备配置中文短名（如 `RDR-01` → 支护位移、`IMU-01` → 支护倾角）；3D 标签显示「中文短名 · 设备编号 · 实时读数」，悬停看全称。
- ⌨️ **快捷键**：

  | 按键 | 作用 | 按键 | 作用 |
  | :---: | --- | :---: | --- |
  | `1` `2` `3` `4` | 总览 / 基坑 / 北侧 / 东侧视角 | `V` / `2D` | 切换 3D / 正交俯视 |
  | `L` | 设备标签：关键 → 全部 → 关闭 | `-` / `=` | 降低 / 提高速度（0.1×–8×）|
  | `M` | 开关声音 | `?` | 帮助弹窗 |

- 🗂️ **图层**：通信链路（ZigBee / 4G / BLE）、地下管线、感知覆盖范围（按 7 路摄像头朝向与视场角动态绘制）可叠加显示。
- 🔍 **设备详情**：点击场景设备、右侧快捷设备或 HUD 标注弹出详情卡（实时读数、单位、安装位置、节点归属、状态与角色），支持一键“镜头聚焦”，随仿真实时刷新。
- 🚨 **告警联动可视化**：L0–L3 分级声光节奏、警示闸门抬杆 / 落杆、排水泵启停与积水水位、AI 抓拍与检测框、闯入人员沿临边路径移动。
- 🎥 **演练镜头编排**：演练推进到关键阶段自动切换视角并切到 `CAM-02` 临边复核画面。
- 📍 **多点监测**：`IMU-03` 南侧支护倾角、`SM-03` 南坡土壤含水率、`SN-02` 东侧场界噪声与既有测点形成多点对照。

### 🎥 多点监控（7 路 AI 摄像头）

> `CAM-01` 出入口 · `CAM-02` 临边 · `CAM-03` 全景 · `CAM-04` 基坑南侧临边 · `CAM-05` 集水井排水区 · `CAM-06` 塔吊作业区 · `CAM-07` 库房与南侧通道

- 🎞️ 每路摄像头以 480×270 离屏实时渲染**同一套三维场景**，不是视频文件；镜头带轻微手持晃动。
- 🌧️ 逐帧噪点、滚动亮带、随 `RG-01` 雨强连续变化的斜雨丝、暗角与扫描线；OSD 顶栏显示通道 / 分辨率 / 帧计数 / 边缘 AI 同步状态，副栏显示演练阶段、暂停与倍速，底栏显示抓拍帧数、红外对射状态与实时雨强。
- 🧠 「AI 视频复核」漏斗（PIR 触发 → AI 确认 → 误报过滤）与确认率统计随仿真更新。

### 🎬 全流程演练与语音讲解

```mermaid
flowchart LR
  S1["① 系统初始化"] --> S2["② 模拟降雨"] --> S3["③ 位移加速<br/>L2 二级报警"] --> S4["④ 人员闯入<br/>AI 确认"] --> S5["⑤ 三级联动"] --> S6["⑥ 人员撤离"] --> S7["⑦ 遥控消音复位"] --> S8["🎉 演练完成"]

  classDef hot fill:#fff1e6,stroke:#f97316,color:#7c2d12;
  classDef ok  fill:#e6fbf3,stroke:#16a34a,color:#14532d;
  class S3,S4,S5 hot;
  class S8 ok;
```

- ⏱️ **速度随调**：控制坞「演练速度」、底部「仿真速度」、配置页速度、顶栏倍速徽章四处实时同步，共 **0.1× / 0.25× / 0.5× / 1× / 2× / 4× / 8×** 七档，也可用 `-` / `=` 逐档调整。

  | 倍速 | tick 节拍（`1000 / speed` ms） | 全程 29 tick 约耗时 |
  | :---: | :---: | :---: |
  | 🐢 0.1× | 每 10 秒 1 周期 | 约 5 分钟 |
  | 🐢 0.25× | 每 4 秒 1 周期 | 约 2 分钟 |
  | 🚶 0.5× | 每 2 秒 1 周期 | 约 1 分钟 |
  | 🏃 1× | 每 1 秒 1 周期 | 约 29 秒 |
  | 🏇 2× | 每 0.5 秒 1 周期 | 约 15 秒 |
  | ⚡ 4× | 每 0.25 秒 1 周期 | 约 7.5 秒 |
  | 🚀 8× | 每 0.125 秒 1 周期 | 约 3.7 秒 |

- 🔔 **阶段产物**：演练产生并可闭环 3 条事件（L1 含水率快速上升、L2 位移速率超限、L3 累计位移超限 + 人员闯入 / 临边越线）；完成后可到“分析预警”复盘预测、统计与台账。
- 🗣️ **语音讲解**：按 8 个阶段用浏览器内置 `SpeechSynthesis`（`zh-CN`，优先中文系统语音）逐段朗读讲解词（`src/utils/narration.ts`），画面中央底部同步显示字幕条；无语音环境仍显示字幕。可单独开关与调音量；仿真暂停时挂起，继续后从当前阶段续播。

### 🔊 环境声与警报声（WebAudio 实时合成）

- 🔈 顶栏喇叭按钮（或 `M`）一键开关；右侧小箭头打开“声音设置”弹层；首次开启时才创建 `AudioContext`，遵循浏览器自动播放策略。
- 🌧️ **环境声**：工地风噪底噪、随雨强由 0 连续增强至 20 mm/h 以上的雨声、排水泵运行嗡鸣、警示闸门动作声。
- 🚨 **警报声**：按布防状态与预警等级输出 L1 短促（880 Hz）、L2 连续（988 Hz 脉冲）、L3 循环（1046 / 784 Hz 锯齿波交替）；撤防或等级归零即停。
- 🎚️ **分路音量**：主音量（总控，默认 80%）+ **环境声音量 / 警报声音量 / 讲解音量** 三条独立滑杆（各 0–100%）；环境声 / 警报声 / 语音讲解可独立开关；实时状态标签（雨声 mm/h、排水泵、蜂鸣等级、讲解状态）与 L1–L3 试听。
- 🧮 讲解实际播报音量 = 主音量 × 讲解音量；仿真暂停或页面切到后台时自动静默。

### 📡 感知网络

- 🕸️ 拓扑：`NODE-A/B/C`（CC2530 ZigBee）→ `GATEWAY-01`（边缘主控 + 协调器）→ `EC600M-01`（4G Cat.1，MQTT QoS 1，主题 `bim2027/pit`），另有 BLE 本地巡检与 AI 摄像头复核链路，实时显示在线 / 离线与数据流。
- 📒 设备台账（43 条）：搜索（编号或中文短名）、按域筛选、点选设备回总览聚焦；可模拟节点断线 / 恢复与 4G 断链，观察断链缓存、重连补发与离线设备读数冻结。

### 📊 分析预警

| 页签 | 内容 |
| --- | --- |
| 🎯 **双控结构** | 逐项判据的当前值、阈值与触发结果，以及综合风险指数的四域分量结构 |
| 🌧️ **降雨耦合** | 雨量、浅层 / 深层含水率、位移速率曲线，滞后相关与入渗响应分析 |
| 📈 **趋势预测** | 滑动回归外推曲线（实测 + 外推）、回测命中率、预测窗口与预测时限 |
| 🥧 **事件统计** | 分级 / 分区 / 触发类型统计图表与 AI 复核漏斗 |
| 📋 **事件台账** | 全部预警事件（时间、节点、区域、关键读数、判据、来源、处置状态），支持单条确认、批量处置与 CSV 导出 |

### ⚙️ 系统配置

- 🎚️ **阈值**：累计位移 30 mm、位移速率 3 mm/h、倾角 1.5°、含水率速率 0.15、含水率高位 0.7、噪声 70 dB、烟雾 0.15、空气 0.6、风险指数 0.55、预测窗口 6 h、预测时限 24 h；带输入校验、“应用并下发”回执（同步 MQTT 远程配置消息）、“还原为生效值”与“恢复默认阈值”。
- 🧪 **场景注入**：模拟降雨、人工扰动（位移加速）、人员闯入、PIR 误报、红外遥控布防 / 撤防（`IRRX-01`）、4G 断链。
- 🧩 **预留扩展**：热敏电阻、光敏模块、转子马达、冗余红外通道，开启后接入对应 `EXT-*` 设备并参与读数与联动。
- 🕹️ **仿真控制**：暂停 / 继续、速度七档、复位、帮助。

---

## 🗺️ 系统架构

```mermaid
flowchart LR
  subgraph SENSE["🛰️ 感知层 · 四域终端"]
    A1["变形感知域<br/>RDR · IMU · GYRO"]
    A2["水耦合感知域<br/>RG · DHT · SM · PCF"]
    A3["环境与安全域<br/>AQ · SN · SMK"]
    A4["人员闯入感知域<br/>PIR · BEAM"]
    A5["AI 视频 7 路<br/>CAM-01 ~ CAM-07"]
  end
  subgraph NET["📡 ZigBee 汇聚"]
    N1["NODE-A"]
    N2["NODE-B"]
    N3["NODE-C"]
  end
  subgraph EDGE["🧠 边缘主控"]
    GW["GATEWAY-01<br/>CC2530 协调器 · 双控判级<br/>风险指数 · 回归预测 · 事件闭环"]
  end
  subgraph ACT["⚡ 联动执行"]
    E1["LED / OLED / 蜂鸣器"]
    E2["RELAY-01 → 排水泵 PUMP-01"]
    E3["STEP-01 → 警示闸门"]
    E4["AI 抓拍 · 闯入追踪"]
  end
  CLOUD["☁️ 4G Cat.1 · EC600M-01<br/>MQTT QoS 1 · bim2027/pit"]
  UI["🖥️ 数字孪生大屏<br/>态势总览 · 分析预警 · 全流程演练"]

  A1 --> N1 --> GW
  A2 --> N2 --> GW
  A3 --> N3 --> GW
  A4 --> GW
  A5 --> GW
  GW --> E1 & E2 & E3 & E4
  GW --> CLOUD
  GW --> UI
```

> 🧩 权威引擎为 `src/simulation/engine.ts`（`PitGuardEngine`），是全站唯一的现场时钟与状态来源，所有界面组件只订阅状态、不各自造数。

---

## 📟 设备台账（43 台 · 39 台启用）

| 域 | 数量 | 设备 |
| --- | :---: | --- |
| 📡 网络传输域 | 5 | `NODE-A` / `NODE-B` / `NODE-C`（CC2530 ZigBee 节点，分别汇聚变形、水耦合、环境安全域）、`GATEWAY-01`（边缘主控 + 协调器）、`EC600M-01`（4G Cat.1） |
| 📐 变形感知域 | 6 | `RDR-01` 围护结构累计水平位移、`RDR-02` 既有建筑侧地表沉降、`IMU-01` 冠梁/支护倾斜、`IMU-02` 既有住宅 2# 楼倾斜、`GYRO-01` 倾角冗余校核、`IMU-03` 南侧支护倾角 · 多点对照 |
| 💧 水耦合感知域 | 7 | `RG-01` 雨量、`DHT-01` 温湿度、`PCF-01` PCF8591T 多路模拟量数字化、`SM-01` 0.3 m 浅层含水率、`SM-02` 0.9 m 深层含水率、`SM-03` 南侧边坡土壤含水率探针 · 多点对照、`EXT-TH` 热敏电阻（预留） |
| 🌿 环境与安全域 | 6 | `AQ-01` 空气质量、`SN-01` 施工噪声、`SN-02` 东侧场界噪声 · 多点对照、`SMK-01` 烟雾、`SMK-ENV` ADC 数字化、`EXT-LDR` 光敏模块（预留） |
| 🚶 人员闯入感知域 | 5 | `PIR-01` 出入口接近、`PIR-02` 临边通道接近、`BEAM-01` 红外对射越线、`EXT-VIB` 转子马达（预留）、`EXT-IR` 冗余红外（预留） |
| ⚡ 联动执行域 | 7 | `OLED-01` SSD1306 现场状态显示、`LED-01`、`BUZZER-01`、`IRRX-01` 红外遥控布防/撤防、`RELAY-01` 水泵电源、`STEP-01` 警示闸门、`PUMP-01` 排水泵 |
| 🎥 AI 视频 | 7 | `CAM-01` 出入口复核、`CAM-02` 临边越线复核、`CAM-03` 场地全景巡检、`CAM-04` 基坑南侧临边、`CAM-05` 集水井排水区、`CAM-06` 塔吊作业区、`CAM-07` 库房与南侧通道 |

> 🏷️ **层级统计**：`core 23` · `optional 9` · `ai 7` · `reserved 4`；`IMU-03`、`SM-03`、`SN-02` 挂接既有 ZigBee 节点，`CAM-04`–`CAM-07` 接入边缘网关 RTSP 通道 CH4–CH7。
> 🗺️ **区域**：`north-pit` 北侧支护 · `north-ground` 北侧地表 · `north-building` 既有住宅 · `gate-east` 东侧出入口 · `edge-east` 东侧临边 · `env-site` 场界环境 · `gateway` 值班室网关。

---

## 🧠 仿真模型与预警规则

| 维度 | 机制 |
| --- | --- |
| ⏱️ **时间** | 每个仿真 tick = 10 分钟现场时间；初始加载 576 个 tick（4 天）确定性种子历史，基准时间 2026-07-18 16:00；刷新页面即重置 |
| 🔗 **读数链路** | 现场状态（降雨、扰动、闯入、在线性、扩展接入）→ 确定性模型 → 采集数字化 → ZigBee 汇聚 → 网关判级，不存在随机跳变的“假读数” |
| ⚖️ **双控判级** | 单项越限（位移、速率、倾角、含水率速率 / 高位、噪声、烟雾、空气）+ 人员双确认（PIR 疑似 + AI 复核，或红外对射）进入 `gradeRaw`，叠加风险权重（位移 0.45 / 水 0.25 / 环境 0.15 / 人员 0.15）与预测结果 → **L0 正常 · L1 关注 · L2 异常 · L3 危险** |
| 📈 **预测** | `predictFromWindow` 对窗口样本做一元线性回归外推至预测时限；`backtestForecast` 滚动回测计算命中率 |
| 🔁 **联动闭环** | L2 及以上驱动 LED / 蜂鸣器分级声光；L3 或人员临边触发闸门、排水泵、摄像头抓拍与 MQTT 云端推送；事件记录触发、判据、处置与闭环时间，用于统计与 CSV 导出 |
| 📴 **断链** | 节点离线时其下设备读数冻结并标记离线；4G 断链时边缘侧缓存上报消息，恢复后补发（QoS 1） |

---

## 🛠️ 技术栈

<p>
  <img src="https://img.shields.io/badge/React-19-61dafb?style=for-the-badge&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.9">
  <img src="https://img.shields.io/badge/Three.js-WebGL2-049ef4?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/Vite-7-646cff?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 7">
</p>
<p>
  <img src="https://img.shields.io/badge/WebAudio-%E5%AE%9E%E6%97%B6%E5%90%88%E6%88%90-ff6b6b?style=for-the-badge" alt="WebAudio 实时合成">
  <img src="https://img.shields.io/badge/Web%20Speech-%E4%B8%AD%E6%96%87%E6%92%AD%E6%8A%A5-a855f7?style=for-the-badge" alt="Web Speech 中文播报">
  <img src="https://img.shields.io/badge/Playwright-E2E-2ead33?style=for-the-badge" alt="Playwright E2E">
</p>

- 🧱 **前端**：React 19 · TypeScript 5.9 · Vite 7
- 🧊 **三维**：three.js · @react-three/fiber 9 · @react-three/drei
- 📊 **图表与图标**：Recharts · lucide-react
- 🔊 **声音与语音**：WebAudio API（实时合成，无音频文件）· Web Speech API（`SpeechSynthesis` 中文播报）
- 🧪 **测试**：tsx（引擎单元测试）· Playwright（驱动本机 Microsoft Edge + SwiftShader）
- 🎨 **样式**：原生 CSS 变量与 `--site-*` 变量消费（外观、圆角、间距、字号、动效），尊重 `prefers-reduced-motion`

---

## 📁 目录结构

```text
AERON/
├─ 🏠 index.html                 页面入口与元信息
├─ 📜 public/THIRD-PARTY-NOTICES.txt   第三方依赖许可清单（构建时复制到 dist/）
├─ 🧩 src/
│  ├─ main.tsx / App.tsx         应用入口与整体编排
│  ├─ config.ts                  品牌、配色、时间、速度档位、阈值、43 台设备定义与中文短名
│  ├─ styles.css                 全部样式与设计变量（--site-* 消费）
│  ├─ 🧠 simulation/             types.ts · analytics.ts 判级/预测/统计/CSV · engine.ts 仿真引擎
│  ├─ 🏗️ scene/                  Site.tsx 场地与机械动画 · Devices.tsx 设备模型
│  │                             Scene.tsx 相机/图层/离屏监控 · cctv.ts AI 抓拍桥
│  │                             fx.tsx 动画与特效 · textures.ts 程序化纹理
│  ├─ 🎛️ components/             Panels.tsx 顶栏/左右列/控制坞/帮助
│  │                             Overlays.tsx 感知网络/分析预警/系统配置 · ui.tsx 基础组件
│  └─ 🔧 utils/                  sound.ts 声音引擎 · narration.ts 语音讲解 · deviceValue.ts 读数格式化
├─ 🧪 tests/
│  ├─ engine.test.ts             46 项引擎单元测试
│  └─ browser.mjs                103 项 Playwright 浏览器验收
├─ 📸 artifacts/                 验收截图 01–23 · qa-report.json · pitguard-events.csv
├─ 📦 dist/                      静态构建产物（线上站点由它发布）
├─ 📖 README.md / LICENSES.md
└─ 🗂️ 站点描述文件（由 Qoder Sites 系统生成，请勿手动修改）
```

---

## 🧪 测试与验收

| 套件 | 数量 | 结果 | 命令 |
| --- | :---: | :---: | --- |
| ⚙️ 引擎单元测试（tsx --test） | 46 项 | ✅ 全部通过 | `npm test` |
| 🎭 浏览器端到端验收（Playwright） | 103 项 | ✅ 全部通过 | `npm run test:browser` |

```sh
# 引擎单元测试
npm test

# 浏览器验收（终端 A 起服务，终端 B 跑脚本；目标地址可用 PG_URL 覆盖）
npm run build && npm run preview
npm run test:browser
```

<details>
<summary>🔍 展开查看覆盖范围</summary>

- 🧪 **单元测试**：种子历史与初始事件、各传感器读数与断链冻结、多点监测点位、中文别名完整性与唯一性、讲解脚本与阶段对应、分路音量默认值、判级与阈值校验、联动执行器、演练推进与闭环、预测与回测、统计与 CSV 导出、复位 / 暂停 / 速度 0.1–8× 钳制等。
- 🎭 **浏览器验收**：首屏与 3D 渲染、品牌标识、中文标签、`--site-*` 变量消费、暂停、声音引擎（按需创建 `AudioContext`、分路滑杆与独立调节、独立开关、试听、快捷键 `M`、实时雨声、讲解音量 = 主音量 × 讲解音量生效）、7 路 AI 摄像头与切换、设备详情与聚焦、图层、2D/3D、感知网络、分析预警五页签、系统配置（校验 / 下发 / 回执 / 扩展 / 场景 / 速度 7 档含 0.1× 与 0.25×）、帮助弹窗、快捷键、演练速度与仿真速度同步、完整演练闭环、语音讲解逐阶段 `zh-CN` 播报与字幕、演练后预测 / 统计 / 台账、CSV 下载逐列校验、三种窄屏（1280×720、1024×768、720×900）无横向溢出、无 console error / pageerror / 失败请求。
- 📄 结果写入 `artifacts/qa-report.json` 并输出截图与 CSV；任意检查失败进程以非零码退出。

</details>

---

## ⚠️ 已知边界

- 🧪 本项目为前端仿真演示：无真实 ZigBee / 4G / MQTT 链路、无真实传感器、无云端与后端，读数由确定性模型生成；刷新页面即重置。
- 🧊 3D 场景为程序化工程模型，尺寸与设备位置按设计文档比例还原，不是实测点云或 BIM 模型。
- 🎚️ 设备型号、协议字段与阈值按设计文档默认值实现，可在“系统配置”中调整；阈值修改仅作用于当前会话。
- 🖥️ 需要 WebGL2；不可用时场景区域显示降级提示，面板、图表与台账仍可使用。
- 🌐 浏览器验收仅针对脚本列出的本机 Edge 视口，未对 Firefox / Safari / 移动真机作兼容性声明。
- 🔊 声音由 WebAudio 实时合成，需用户点击开启；不支持 WebAudio 的环境静默降级，其余功能不受影响。
- 🗣️ 语音讲解音色取决于操作系统语音包（优先 `zh-CN`）；无语音合成能力的环境只显示字幕不发声。
- 🎥 监控画面为主场景同源渲染的“仿真实时画面”，不是真实摄像头视频流。

---

## 🤝 团队与许可

- 👥 **制作团队**：纬筑空间 PITGUARD
- 📜 **资源与依赖许可**：见 [`LICENSES.md`](LICENSES.md) —— 所有图像、纹理、模型与图标均由代码或本地依赖生成，无外部媒体素材与真实监测数据
- 🧾 `artifacts/` 中的截图、CSV 与 QA 报告为项目运行时实际产出
- 🏷️ 品牌名称、读数、事件与场地坐标为虚构或仿真内容

<p align="center"><sub>🛰️ 纬筑空间 PITGUARD · 城市更新深基坑施工安全多参数协同监测与智能预警系统数字孪生</sub></p>
<p align="center"><sub>⚠️ 仿真演示 · 未连接真实现场设备与云平台 · Made with ❤️ by 纬筑空间</sub></p>
