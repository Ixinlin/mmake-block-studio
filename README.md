<div align="center">

<img src="docs/logo/Mmake.png" alt="Mmake logo" width="120">

# 掌控图形化编程（Mmake）

**面向中小学「信息科技 / 人工智能」课堂的掌控板图形化编程与硬件虚拟仿真平台**

拖积木 → 生成 MicroPython → 虚拟仿真 / 舞台演示 → 一键上传真机。
**没有硬件，也能把实验课上完。**

[![license](https://img.shields.io/badge/license-Mmake%20Non--Commercial%201.1-blue)](LICENSE)
[![platform](https://img.shields.io/badge/platform-Web%20%7C%20Windows-lightgrey)]()
[![browser](https://img.shields.io/badge/browser-Edge%20%2F%20Chrome-green)]()
[![version](https://img.shields.io/badge/version-4.11.41-orange)]()

**在线体验：<https://mmake4.kicp.fun/>**　·　**官网：<https://xinlin.kicp.fun/>**　·　**源码：<https://github.com/Ixinlin/mmake-block-studio>**

</div>

---

## 目录

- [Mmake 是什么](#mmake-是什么)
- [界面预览](#界面预览)
- [4.11.41 更新要点](#41141-更新要点)
- [核心功能](#核心功能)
- [课堂怎么用](#课堂怎么用)
- [示例程序](#示例程序)
- [快速开始](#快速开始)
- [技术架构](#技术架构)
- [开发与构建](#开发与构建)
- [AI 功能（可选）](#ai-功能可选)
- [已知限制](#已知限制)
- [许可与第三方组件](#许可与第三方组件)
- [参与贡献](#参与贡献)

---

## Mmake 是什么

Mmake 是一个**纯前端单页应用**：打开浏览器就能用，不需要安装客户端、不需要注册账号、不需要部署服务器，也不需要买齐硬件。

它把一堂信息科技实验课需要的东西放进了同一个页面：

| 区域 | 内容 |
|---|---|
| 左侧 | 中文积木工具箱，按「控制 / 逻辑 / 屏幕显示 / 运动 / 外观 / 变量 / 掌控板 / 高级」分类 |
| 中间 | Blockly 工作区，拖出积木即可拼装程序 |
| 右侧（上） | **舞台演示**：交通路口、客厅、书房、校园等情景，元素会按程序动起来 |
| 右侧（下） | **虚拟仿真**：可更换主控的 2D / 3D 掌控板 + 拓展设备卡片，传感器给值、执行器出效果 |
| 顶部 | 示例、新建、打开、保存、AI 设置、掌控IOT、连接设备、更换主控、▶ 运行、上传控制器、代码 |

学生拼好积木后，平台会同时做三件事：
1. 实时生成可读的 **MicroPython 代码**（右上角 `</> 代码` 切换查看）；
2. 把积木编译成 JS，在**舞台与虚拟仿真**里跑出看得见的效果；
3. 需要时通过 **WebSerial** 把 `.py` 写进掌控板，真机动作还会回投到舞台。

> 一句话：**同一个程序，既能看积木、能看代码、能在虚拟世界里跑、也能烧进真板子。**

### 它解决的四个课堂难题

| 课堂上的真实困难 | Mmake 的做法 |
|---|---|
| 传感器/掌控板一套几千元，全班四五十人配不齐 | 40 余种虚拟设备，点一下「添加」即可，每人一台电脑就能动手 |
| 接线接错、板子烧了，半节课都在排查 | 拖动连线，接错拖回来重来；仿真面板实时显示状态 |
| 物联网单元要服务器、账号、主题，机房网络还不让连外网 | 浏览器多标签 / 局域网多设备 / 掌控IOT 在线通道，三种方式都不用搭服务器 |
| 「如果…否则…」讲了很多遍，学生还是没感觉 | 舞台情景把逻辑演出来：避障小车遇行人让行、遇车辆超车，控制台还打印每条判断 |

### 设计原则

- **零部署**：纯静态网页，双击 `index.html` 也能用（`file://` 属于安全上下文，WebSerial 可用）。
- **数据不出本机**：工程、素材、AI 凭据全部存浏览器 `localStorage`，没有后端、不上传学生数据。
- **先仿真、后真机**：流程与调试先在虚拟环境跑通，等硬件到位再上手，替代不了「摸到实物」，但能省掉大半试错时间。
- **课堂优先**：C 形积木自动包裹、工具箱拖出后保持展开、循环默认「重复直到条件满足」，都是为减少课堂上的无效操作。
- **多端可用**：桌面浏览器为主，手机 / 平板竖屏横屏自适应，方便分组展示。

当前版本 **Mmake 4.11.41**（网页缓存标记 `20261220b`）；Windows 离线版 `Mmake4.11.41.exe`，与在线版功能同步。

---

## 界面预览

| 积木编程 + 舞台演示 | 虚拟仿真 + 掌控IOT / MQTT |
|---|---|
| <img src="docs/shot-r90-stage.png" alt="积木编程与舞台演示" width="100%"> | <img src="docs/shot-r85-cards.png" alt="虚拟仿真与物联网卡片" width="100%"> |
| **硬件接线面板** | **真机状态回投（示例⑧）** |
| <img src="docs/shot-r72-wire.png" alt="硬件接线面板" width="100%"> | <img src="docs/shot-r91-fan.png" alt="真机按键控制风扇" width="100%"> |
| **心率血氧模块（矢量图卡片）** | **掌控板 3.0 的 3D 模型** |
| <img src="docs/shot-r96-heart-art.png" alt="心率血氧模块矢量图" width="100%"> | <img src="docs/shot-r97-board3-3d.png" alt="掌控板 3.0 3D 模型" width="100%"> |
| **掌控板 3.0 的 2D 功能标注** | **传感器弹窗贴板显示** |
| <img src="docs/shot-r98-board3-2d.png" alt="掌控板 3.0 的 2D 功能标注" width="100%"> | <img src="docs/shot-r95-panel-dock.png" alt="传感器弹窗贴板显示" width="100%"> |
| **3.0 离线语音 AI 积木与 1–5 行彩屏** | **素材库上传彩图** |
| <img src="docs/shot-r99-toolbox.png" alt="离线语音 AI 积木与 TFT 彩屏" width="100%"> | <img src="docs/shot-r99-matlib-color.png" alt="素材库彩色图片" width="100%"> |
| **舞台路灯联动 LED 模块** | **旧版 Chrome 新建变量弹窗** |
| <img src="docs/shot-r100-roadlamp-on.png" alt="舞台路灯与 LED 联动" width="100%"> | <img src="docs/shot-r101-old-chrome.png" alt="旧版 Chrome 弹窗兼容" width="100%"> |

---

## 4.11.41 更新要点

这一版做了三轮打磨（R99–R101）：把掌控板 3.0 的**离线语音 AI、全彩 TFT 屏与彩色素材**补齐，让**舞台路灯与拓展库 LED 模块真正联动**，顺手修掉旧版 Chrome 里新建变量 / 列表弹窗不显示的问题。

| 分类 | 更新内容 |
|---|---|
| 离线语音 AI | 切到 3.0 后「掌控板」分类下方出现**离线语音AI**（洋红 `#e6199c`），含语音识别 5 块 + 语音合成 2 块：`zk_asr3_init/add/clear/update/id`、`zk_tts3_init/say`；`buildToolboxXml(devices, board)` 改为主控感知，2.0 下不显示。`project.js` 双向映射官方 `esp32s3ASR*` / `esp32s3TTS*`，官方 `.mxml` 直接导入；生成的 MicroPython 用 `import audio` / `sr.*` / `tts.*`，仿真侧有 `asr3` / `tts3` 运行时 |
| 3.0 全彩 TFT | 屏按 **1.47" 全彩 TFT、320×172** 重画：`faceFront3()` 内屏 212×114（≈1.86:1），CSS `.b3-scene.model3 .b3-oled` 同步对齐，丝印与 2D 标注改为 `1.47" TFT · 320x172` |
| 屏幕积木 | 3.0 下「屏幕显示」换成 **1–5 行制**的 `zk_tft_text_line`（8 色下拉）与 `zk_tft_clear_line`；仿真侧 `line5color` / `clearLine5`，Python 按每行 34px 排版、颜色以注释标出，不生成 3.0 固件没有的 OLED 颜色 API |
| 素材库彩图 | `fileToBitmap(file, {color})` 与 `thumbURL(rec)` 走真彩 / 1bit 位图双轨，新增 `colorImageMode` 直通避免 `colorize3Screen()` 改写彩图；3.0 上传、缩略图、预览、上屏全是彩色，切回 2.0 自动恢复黑白 |
| 舞台路灯 | 新增 `LIB.roadLamp`（「路灯」，校园分类，150×240），老的「校园灯」保留。`roadLampSource()` 依次读 **LED 模块 / 拓展板 M1·M2 口灯 / RGB 灯带 / 继电器 / 场景开关**，灯带颜色还会决定路灯颜色；无灯源时按「光线 < 400 自动亮」兜底（对应湘科版六上《节能路灯与逻辑运算控制》）。亮灯有光锥、地面光斑与呼吸光晕；点击路灯直接写回 LED 亮度并记住上次值 |
| 教学情景 | 新增预置情景**「节能路灯」**：马路 + 2 盏路灯 + 斑马线 + 光线传感器，自动带入 `ledModule` / `lightExt` 设备 |
| 旧版浏览器兼容 | `css/style.css` 里 26 处 `inset:0` 补上 `top/right/bottom/left` 长写法（旧版 Chrome <87 会整条忽略，导致 `position:fixed` 遮罩落到视口外）；`width:min()` 改为 px + `max-width` 逐级回退，Flex `gap` 改相邻 `margin-left`。实测复现修复后，新建变量 / 列表弹窗在旧版 CSS 环境下正常居中 |
| 回归 | 新增 `test/test-r99.js` ~ `test/test-r101.js` 与 `tools/browser-check-r99.js` ~ `r101.js`，全量 **4172 项 / 77 文件全绿** |

> 详细清单见官网发布页 <https://xinlin.kicp.fun/> 与 `Mmake4.11.41操作手册`；对应测试 `test/test-r99.js` ~ `test/test-r101.js`、浏览器校验 `tools/browser-check-r99.js` ~ `r101.js`。

---

## 核心功能

### 1. 积木编程

基于 Blockly 10 的中文积木，八大分类各自配色；支持 C 形积木自动包裹、工具箱飞出层拖出后保持展开并可一键收起。循环块默认「重复直到条件满足」，文本、列表、字典、逻辑判断等常用积木齐备。

### 2. 代码生成

实时生成格式对齐 mPython 官方示例的 MicroPython，积木改动即时反映到代码。生成的 `.py` 可直接下载、烧录；Python → 积木的反向解析（`py2blocks.js`）可把官方参考程序还原成可编辑的积木工程。

### 3. 虚拟仿真

掌控板（2.0 / 3.0）完整模拟 A/B 键、触摸、摇晃、OLED 或 TFT 屏幕、蜂鸣器与引脚；右上角可「更换主控」，3D 模型支持拖拽旋转、翻面与灯光模拟，2D 视图带功能标注与引脚说明。板载传感器调节弹窗贴板子左侧显示、不遮挡板面；拓展设备以卡片形式呈现，传感器用滑杆给值，执行器实时显示状态：

- 风扇功率可在舞台快速调参，**0 即停转**；
- 直流电机默认静止，给正转 / 反转才转；
- 舵机可拖角度，RFID 点卡片即模拟刷卡，不需读卡器；
- 颜色传感器支持红、绿、蓝、黄、紫、白、黑七色切换；
- 心率血氧模块（MAX30102）可测心率 BPM 与血氧饱和度；2.0 的 OLED 支持「显示在第几行 / 清除第几行」，3.0 的 1.47" TFT（320×172）支持 1–5 行彩色文字与彩色图片上屏。
- 切到 3.0 后左侧多出「离线语音AI」分类，可拼语音识别与合成积木并生成官方 `audio.sr` / `audio.tts` 代码。

### 4. 舞台演示

交通路口、客厅、书房、校园、节能路灯等情景，元素可拖动。土壤湿度、PM2.5、麦克风、气压、颜色、角度等传感器可直接在舞台点开参数卡调节，不必回到积木里翻。素材库上传的背景图片，可用外观积木「切换舞台背景为…」调用；新增的「路灯」元素会和拓展库 LED 模块、RGB 灯带、继电器等联动开关灯，也能点一下手动控制。

### 5. 拓展设备与接线

40 余种传感器 / 执行器覆盖舵机、RFID、MQTT、掌控IOT、SIoT、ML5 等；在拓展库里点击即「添加 / 取消」开关式切换。硬件接线面板支持拖动连线、悬停查看设备介绍，并提供「清空连接」「一键连接」。

### 6. 物联网

| 方式 | 典型用法 |
|---|---|
| 同一浏览器多标签 | 一台电脑开两个标签页，一个发一个收，机房最省事 |
| 局域网 / 同一 WiFi 多设备 | 教室几台电脑之间直接互发，真硬件与虚拟仿真可混用 |
| 掌控IOT 在线通道 | 同一套 `client_id / user / password` + 同一主题即可跨设备互通 |

MQTT 积木覆盖初始化、连接、订阅、发送、接收触发与离线消息；底层走 **MQTT over WebSocket + BroadcastChannel 双通道**，带消息去重、自回显过滤、断线 3 秒重连与订阅重放，同 `client_id` 自动加设备后缀避免互踢。掌控IOT 采用「项目 → 主题 → 设备」三层结构，设置窗口可悬浮置顶，边设参数边看仿真，主题详情自带折线图与柱状图。

### 7. 素材库与 AI（可选）

素材库支持上传图片、表情、元素、音乐、情景与背景图片。AI 能力（语音识别/合成、人脸、文字、物体识别）走讯飞开放平台，凭据仅在「⚙ AI 设置」里由使用者自行填写并保存在本地；不填写不影响其余功能。摄像头 / ML5 相关的识别演示在本机完成，数据不出本机。

### 8. 工程与真机

- 工程可新建 / 保存 / 打开 / 导入官方 `.mxml` / 导出，课间切换班级不用重搭。
- WebSerial 直连掌控板，raw REPL 写入 `main.py`；下载的 `.py` 干净无调试代码。
- 上传运行期间注入 `__ZKB_HW__|设备|数值` 状态行，串口解析后驱动舞台与仿真卡片，实现**真机 → 网页**的状态回投。
- 控制台带时间戳输出，学生汇报「程序为什么这么走」有据可查。

---

## 课堂怎么用

### 一节课 40 分钟

| 时间 | 环节 | 教师做什么 | 学生看到什么 |
|---|---|---|---|
| 5 min | 情境导入 | 载入示例，点 ▶ 跑一遍 | 小车 / 风扇 / 红绿灯动起来 |
| 10 min | 拖积木 | 讲「输入—处理—输出」 | 积木与代码一一对应 |
| 10 min | 舞台调试 | 故意留一个 Bug | 控制台打印每条判断，定位问题 |
| 10 min | 改参数再跑 | 让学生改传感器阈值 | 输入变了，输出当场变化 |
| 5 min | 小结迁移 | 切到代码视图对照 | 从图形化过渡到文本编程 |

### 三个典型教学场景

| 课标单元 | 用哪个示例 | 用到的能力 | 学生能观察到的现象 |
|---|---|---|---|
| 算法与程序（条件/循环） | ④ 超声波避障小车 | 双程序并行、探测线测距、条件分支 | 遇行人停下让行，遇车辆确认安全后左转 45° 超车 |
| 过程与控制（输入—处理—输出） | ⑧ 按键控制风扇 | A/B 键、风扇功率、真机回投 | 按 A 开、按 B 关，虚拟板与舞台同步 |
| 物联网（发布/订阅） | 掌控IOT 或 MQTT 物联灯 收发 | 订阅同一主题、消息面板 | 两个标签页之间消息「飞」过去 |

> 建议顺序：先在 Mmake 里把流程和调试跑通，等真硬件到位，再用 mPython 上手，学生会快很多。

---

## 示例程序

左上角「示例」菜单共 **12 项**，载入时右侧舞台情景自动切换、所需拓展设备自动添加并接线：

| 编号 | 名称 | 主要内容 |
|---|---|---|
| ① | 你好，掌控板 | OLED 屏幕显示 Hello，认识「启动 → 输出」 |
| ② | 按键控制彩灯 | A/B 键触发，认识事件与分支 |
| ③ | 温湿度实时显示 | 读取传感器、循环刷新与格式化输出 |
| ④ | 超声波避障小车 | 行人与小车双程序并行、测距判断与让行/超车 |
| ⑤ | 光线感应台灯 | 模拟量阈值与条件控制 |
| ⑥ | 无线广播控灯 | 设备间广播通信 |
| ⑦ | 天气播报站 | 变量与变量监视器、随机量与区间处理 |
| ⑧ | 按键控制风扇 | 真机状态回投：虚拟板与舞台同步 |
| — | MQTT 物联灯 ① / ② | 发送消息 / 接收消息，订阅同一主题实测互通 |
| — | 掌控IOT ① / ② | 发送消息 / 接收消息，同一套凭据跨设备互通 |

另有 **35 个教材官方 `.mxml` 示例数据**（八年级上/下册）保留在工程中，菜单里默认隐藏，导入工程后照常可用；教材配套素材未随开源版分发。

---

## 快速开始

### 1. 在线版（课堂推荐）

浏览器打开 **<https://mmake4.kicp.fun/>**，建议使用 **Edge / Chrome / Chromium 内核浏览器**（上传真机依赖 WebSerial）。首次打开点左上角「示例」选一个程序，再点右上角 ▶ 运行即可。

| 浏览器 | 积木 / 仿真 / 舞台 | 上传真机 | 说明 |
|---|---|---|---|
| Edge / Chrome 及国产 Chromium | ✅ | ✅ | 推荐 |
| Firefox / Safari | ✅ | ❌ | 无 WebSerial，其余功能可用 |
| 手机 / 平板浏览器 | ✅ | ❌ | 竖屏横屏自适应，适合展示 |

### 2. Windows 桌面版

下载 `Mmake.exe` 双击运行。程序把网页解密释放到 `%LOCALAPPDATA%\Mmake\web`，再用 Edge / Chrome 打开后自身退出，**没有常驻后台进程**。产物为 32 位 exe，PE 子系统版本 5.01，Win7 / 10 / 11 均可运行。没有 Edge / Chrome 时可执行 `Mmake.exe --serve`，由程序起本地 HTTP 服务并给出访问地址。

### 3. 源码运行

```bash
git clone https://github.com/Ixinlin/mmake-block-studio.git
cd mmake-block-studio
npx serve .
```

也可以直接用浏览器打开 `index.html`；`file://` 属于安全上下文，WebSerial 可用。仓库为纯静态站点，无需 `npm install` 即可运行网页；安装依赖只是为了跑测试。

---

## 技术架构

### 数据流

```
   积木（Blockly XML）
        │
        ├── gen-python.js ──→ MicroPython ──→ WebSerial ──→ 掌控板真机
        │                                              └──→ __ZKB_HW__ 状态回投
        ├── gen-sim.js ────→ JS 指令 ──→ sim-engine.js
        │                                    │
        │                          ZKB.state.devices（统一状态模型）
        │                                    │
        │                    ┌───────────────┴───────────────┐
        │                    ▼                               ▼
        │              sim-board.js                     stage.js
        │             （2D / 3D 虚拟板 / 卡片）         （SVG 舞台情景）
        │
        └── mqtt-bus.js ──→ BroadcastChannel（本机多标签）
                          └→ MQTT over WebSocket（跨设备）
```

真机与虚拟仿真共用 `ZKB.state.devices` 状态模型，因此同一套积木无需改动即可在两种环境运行。

### 模块划分

| 分组 | 主要文件 |
|---|---|
| 积木与代码 | `blocks-defs.js`、`device-blocks.js`、`toolbox.js`、`gen-python.js`、`gen-sim.js`、`py2blocks.js`、`project.js` |
| 仿真与设备 | `devices.js`、`device-intro.js`、`sim-board.js`、`sim-engine.js`、`wirelib.js`、`board3d.js`、`mqtt-bus.js`、`siot-config.js` |
| 舞台与素材 | `stage.js`、`stage-scene.js`、`matlib.js`、`music-lib.js`、`oled-image.js` |
| AI 与扩展 | `xfyun.js`、`ai-config.js`、`vision.js`、`vision-ai.js`、`ml5.js`、`speech.js`、`qrcode.js` |
| 工程与主控 | `store.js`、`serial-link.js`、`examples.js`、`examples-grade8.js`、`textbook-examples.js`、`app.js` |

### 关键技术点

- **上传协议**：raw REPL 时序 `\r\n\x03\x03` → `\r\n\x01` → 横幅 → 命令 + `\x04` → `OK` + stdout`\x04`stderr`\x04`>`。写入采用「先按 UTF-8 字节切分，再逐块转义」，避免转义序列被切断。
- **仿真执行**：积木编译成 JS 后由 `sim-engine` 异步解释执行，支持等待、循环、C 形包裹与并行程序。
- **官方工程兼容**：`project.js` 完成官方 `.mxml` 类型 / shadow 字段重映射，补教材列表、字典、等待块映射，并修复引脚写在 `<value>` 中导致 SCL 被默认 P1 覆盖的问题。
- **舞台参数卡**：SVG 舞台内用 `foreignObject` 承载交互控件，参数改动直接写回状态模型。
- **跨设备通信**：本地通道与在线通道统一去重、过滤自回显、断线重连与订阅重放。
- **无后端**：所有持久化走 `localStorage`，素材以本地图片数据保存，无服务端接口。

### 目录结构

```
index.html              入口
css/style.css           全部样式
js/                     积木定义、工具箱、代码生成、仿真运行时、舞台、串口、工程存取
vendor/blockly/         Blockly 10 运行时（Apache-2.0，唯一第三方代码库）
docs/logo/              logo 素材
docs/reference/         三个不含凭据的官方参考程序
docs/shot-*.png         README 界面预览截图
tools/                  构建、打包脚本与真浏览器校验（browser-check-r*.js）
test/                   各轮功能回归测试 test-r*.js（4.11.39 起统一收进此目录）
LICENSE                 Mmake 非商业使用许可协议 1.1
NOTICE                  版权与第三方归属声明
THIRD-PARTY-LICENSES.md 第三方组件许可说明
```

---

## 开发与构建

```bash
npm install                       # 开发依赖：jsdom / playwright
node tools/run-tests.js           # 全部回归测试（自动识别 test/ 目录）
node tools/run-tests.js r98       # 只跑第九十八轮
```

| 脚本 | 作用 |
|---|---|
| `tools/build-publish.js` | 生成 `publish/`：可托管的干净网页，抹掉内置凭据 |
| `tools/build-repo.js` | 生成本开源仓库目录（运行时、构建脚本、测试、README、LICENSE、NOTICE） |
| `tools/build-exe.js` | 一键打包 `dist/Mmake.exe`，含密钥注入、图标、版本资源与兼容性自检 |
| `tools/setup-py38.js` | 准备 Python 3.8 32 位 + PyInstaller 5.13.2，用于打 Win7 可用 exe |
| `tools/make-icon.js` | 由 `docs/logo/Mmake-source.png` 生成圆角 logo 与 ICO |
| `tools/run-tests.js` | 汇总运行 `test/` 下全部 `test-r*.js`（本地开发目录放根目录时也能识别）；`tools/browser-check-r*.js` 为真浏览器校验 |

回归测试统一放在 `test/` 目录：`test/test-rNN.js` 用 `path.resolve(__dirname, '..')` 定位仓库根，浏览器校验脚本仍留在 `tools/`。

提交前请确保 `node tools/run-tests.js` 全绿；新增功能补一份 `test/test-rNN.js` 与 `tools/browser-check-rNN.js`。

---

## AI 功能（可选）

语音识别 / 合成、人脸、文字、物体识别走讯飞开放平台。本仓库**不内置任何 API 凭据**，在界面右上角「⚙ AI 设置」里填自己的 `APPID / APIKey / APISecret` 即可，凭据仅存浏览器 `localStorage`。不填也能正常使用其余功能，只是识别类积木会返回 401。

---

## 已知限制

| 限制 | 说明 |
|---|---|
| 上传真机 | 仅 Chromium 内核浏览器（Edge / Chrome / 国产 Chromium）支持 WebSerial |
| Windows 7 | 自带 Edge 不支持 WebSerial；需 Chrome 109 或更早版本，或仍支持 Win7 的国产 Chromium 浏览器；另需 KB2999226（UCRT），否则 `python38.dll` 加载失败 |
| 很旧的 Chrome | 4.11.41 已把 `inset:0`、`width:min()`、Flex `gap` 改成带长写法回退的形式，新建变量 / 列表弹窗可正常显示；但 `app.js` 用了 `async/await`，主界面仍需 Chrome 55+ |
| 蓝牙 BLE HID | 只能模拟按键 / 鼠标事件，真机效果取决于电脑 / 手机的配对 |
| MQTT | 默认走虚拟通道；连真实 broker 需填 WebSocket 地址，公共服务器延迟与可用性不受本项目控制 |
| 教材示例 | 湘科版配套示例数据未随开源版分发，`textbook-examples.js` 在构建时替换为空壳 |
| 桌面版 | `Mmake.exe` 为本地打包产物，不在源码仓库内，需用 `tools/build-exe.js` 自行构建 |

---

## 许可与第三方组件

本项目采用 **[Mmake 非商业使用许可协议 1.1](LICENSE)**（`LicenseRef-Mmake-NonCommercial-1.1`）。

> **重要**：该协议参照 **Apache License 2.0** 的条款体系与术语定义拟订，包含版权许可、专利许可、再分发条件、NOTICE 传递、贡献提交、商标、免责担保、责任限制等完整条款；但附加了**非商业使用限制**，因此**不是** Apache 2.0、也**不与之兼容**，且**未通过 OSI 开源认证**。本项目属于「源码可见 + 限非商业使用」（source-available），而非严格意义的开源软件。协议附录 C 给出了逐条差异对照。

| 使用方式 | 是否需要书面授权 |
|---|---|
| 个人学习、自学研究、本地修改 | 不需要 |
| 各级各类学校的日常课堂教学、公开课、校本课程、教研 | 不需要 |
| 非营利教研活动、教学竞赛、公益培训、科研 | 不需要 |
| 非营利前提下撰写介绍、评测与教程 | 不需要 |
| 收费课程 / 培训、付费课件包、收费 SaaS / 托管 | **需要** |
| 嵌入商业产品、商业项目交付、广告或流量变现 | **需要** |
| 销售、出租、再许可本软件或衍生作品 | **需要** |

再分发时须保留 `LICENSE`、`NOTICE`、版权声明，标注被修改的文件，并遵守第 4 条非商业限制。商用授权请联系 **2477938069@qq.com**（公众号：i心灵空间）。

### 第三方组件

| 组件 | 许可 | 位置 | 说明 |
|---|---|---|---|
| Google Blockly 10 | Apache License 2.0 | `vendor/blockly/` | 唯一随仓库分发的第三方代码库；版权归 Google LLC 及贡献者 |

完整归属声明见 [NOTICE](NOTICE)，依赖与许可说明见 [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md)。第三方组件依其各自许可独立适用，本项目的非商业限制不适用于这些组件本身。讯飞、SIoT、掌控IOT、mPython / 掌控板等为外部服务或目标硬件，其代码不包含在本仓库中。

---

## 参与贡献

欢迎提 Issue / PR。提交前请：

1. `node tools/run-tests.js` 全绿；
2. 新增功能补一份 `test/test-rNN.js` 与 `tools/browser-check-rNN.js`；
3. 不要把任何密钥、内网地址、学生个人信息写进代码或测试；
4. 贡献默认按 `LICENSE` 第 6 条提交，仍受非商业限制约束；包含第三方代码时请标明来源与许可。

如果课上踩了什么坑、想要哪类示例，也欢迎在 Issue 里说——这个项目的更新基本都来自真实课堂反馈。

---

<div align="center">

版权所有 © 2026 i心灵空间 / Mmake　·　公众号：**i心灵空间**　·　邮箱：2477938069@qq.com

在线体验 <https://mmake4.kicp.fun/>　|　官网 <https://xinlin.kicp.fun/>

</div>
