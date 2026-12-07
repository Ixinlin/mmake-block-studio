# 掌控图形化编程（Mmake）

<img src="docs/logo/Mmake.png" alt="Mmake logo" width="120" align="right">

面向中小学**信息科技 / 人工智能**课堂的掌控板图形化编程平台。拖积木即可生成
**MicroPython** 代码，通过 WebSerial 一键上传到掌控板；同时提供**虚拟仿真**与
**舞台演示**，没有硬件也能上课。

> 纯前端单页应用，数据保存在浏览器本地，不上传服务器。当前版本 `20261206t`，Windows EXE `1.1.35.0`。

**在线体验：<https://mmake4.kicp.fun/>**　|　**官网：<https://xinlin.kicp.fun/>**　|　**源码：<https://github.com/Ixinlin/mmake-block-studio>**

---

## 界面预览

| 积木编程 + 舞台演示 | 虚拟仿真 + 掌控IOT / MQTT |
|---|---|
| <img src="docs/shot-r90-stage.png" alt="积木编程与舞台演示" width="100%"> | <img src="docs/shot-r85-cards.png" alt="虚拟仿真与物联网卡片" width="100%"> |
| **硬件接线面板** | **真机状态回投（示例⑧）** |
| <img src="docs/shot-r72-wire.png" alt="硬件接线面板" width="100%"> | <img src="docs/shot-r91-fan.png" alt="真机按键控制风扇" width="100%"> |

---

## 核心功能

| 模块 | 说明 |
|---|---|
| **积木编程** | 基于 Blockly 10 的中文积木，按「控制 / 逻辑 / 屏幕显示 / 运动 / 外观 / 变量 / 掌控板 / 高级」分类；C 形积木自动包裹，工具箱飞出层拖出后保持展开并可一键收起 |
| **代码生成** | 实时生成可读 MicroPython，格式对齐 mPython 官方示例；下载的 `.py` 可直接烧录 |
| **示例程序** | 左上角菜单 12 项：8 个入门示例 + 掌控IOT 收发 2 个 + MQTT 物联灯收发 2 个；35 个教材官方 mxml 数据保留但不显示在菜单，可导入工程照常使用 |
| **上传真机** | WebSerial 直连掌控板，raw REPL 写入 `main.py`；上传时附带状态回传，真机动作会同步到舞台与虚拟仿真 |
| **虚拟仿真** | 2D 掌控板 + 拓展设备卡片：A/B 键、触摸、摇晃、传感器滑杆、风扇 / 电机 / 舵机 / RFID / 模拟小车等都能模拟运行 |
| **舞台演示** | 交通路口、客厅、书房、校园等情景；元素可拖动，土壤湿度 / PM2.5 / 麦克风 / 气压 / 颜色 / 角度可直接在舞台调参 |
| **拓展库** | 40+ 传感器 / 执行器，支持拖线接线、悬停看介绍、开关式添加；覆盖舵机、RFID、MQTT、掌控IOT、SIoT、ML5 等 |
| **素材库** | 上传图片 / 表情 / 元素 / 音乐 / 情景；背景图片上传后可在外观模块用「切换舞台背景为…」积木调用 |
| **手机端** | 竖屏 / 横屏自适应，不锁方向，可缩放；舞台与仿真面板可收起，按钮位置针对小屏优化 |

---

## 快速开始

### 1. 在线版（推荐课堂使用）

浏览器打开 **<https://mmake4.kicp.fun/>**，建议使用 **Edge / Chrome / Chromium 内核浏览器**
（上传真机依赖 WebSerial）。首次打开点击左上角「示例」选一个程序，再点右上角 ▶ 运行即可。

### 2. Windows 桌面版

下载 `Mmake.exe` 双击运行。程序把网页解密释放到 `%LOCALAPPDATA%\Mmake\web`，
再用 Edge / Chrome 打开后自身退出，没有常驻后台进程。
需要 Win7 兼容：产物是 **32 位 exe**，PE 子系统版本 5.01，Win7 / 10 / 11 均可运行。

> 没有 Edge / Chrome 时可执行 `Mmake.exe --serve`，由程序起本地 HTTP 服务并给出访问地址。

### 3. 源码运行

```bash
git clone https://github.com/Ixinlin/mmake-block-studio.git
cd mmake-block-studio
npx serve .
```

也可以直接用浏览器打开 `index.html`；`file://` 属于安全上下文，WebSerial 可用。

---

## 教学示例速览

| 示例 | 用途 |
|---|---|
| ④ 超声波避障小车 | 行人 / 小车双程序并行，车头探测线测距，遇行人让行、遇车辆超车，舞台实时演示 |
| ⑧ 按键控制风扇 | 按 A 开风扇、按 B 关风扇；虚拟仿真点板上按键，上传真机后舞台与仿真卡片同步 |
| MQTT 物联灯 | 两个标签页分别载入发送 / 接收示例，订阅同一主题即可互发互收 |
| 掌控IOT 收发 | 同一套 `client_id / user / password`，通过在线 MQTT 通道跨设备互通 |

---

## 开发与构建

```bash
npm install                       # 开发依赖：jsdom / playwright
node tools/run-tests.js           # 全部回归测试
node tools/run-tests.js r91       # 只跑第九十一轮
```

| 脚本 | 作用 |
|---|---|
| `tools/build-publish.js` | 生成 `publish/`：可托管的干净网页，抹掉内置凭据 |
| `tools/build-repo.js` | 生成本开源仓库目录（运行时、构建脚本、测试、README、LICENSE） |
| `tools/build-exe.js` | 一键打包 `dist/Mmake.exe`，含密钥注入、图标、版本资源与兼容性自检 |
| `tools/setup-py38.js` | 准备 Python 3.8 32 位 + PyInstaller 5.13.2，用于打 Win7 可用 exe |
| `tools/make-icon.js` | 由 `docs/logo/Mmake-source.png` 生成圆角 logo 与 ICO |

目录结构：

```
index.html              入口
css/style.css           全部样式
js/                     积木定义、工具箱、代码生成、仿真运行时、舞台、串口、工程存取
vendor/blockly/         Blockly 10 运行时
docs/logo/              logo 素材
docs/reference/         官方参考程序
tools/                  构建、打包、测试脚本
test-r*.js              各轮功能回归测试
```

技术要点：

- **上传协议**：raw REPL 时序 `\r\n\x03\x03` → `\r\n\x01` → 横幅 → 命令 + `\x04` → `OK` + stdout`\x04`stderr`\x04`>`。写入采用「先按 UTF-8 字节切分，再逐块转义」，避免转义序列被切断。
- **仿真**：积木编译成 JS 后由 `sim-engine` 异步解释执行，与真机共用 `ZKB.state.devices` 状态模型。
- **真机回投**：上传 / REPL 运行时注入状态行 `__ZKB_HW__|<设备>|<数值>`，串口解析后驱动舞台与仿真卡片；下载的 `.py` 不带回传代码。
- **跨设备**：MQTT over WebSocket 与 BroadcastChannel 双通道，断线重连、消息去重、同 `client_id` 自动加后缀避免互踢。

---

## AI 功能（可选）

语音识别 / 合成、人脸、文字、物体识别走讯飞开放平台。
本仓库**不内置任何 API 凭据**，在界面右上角「⚙ AI 设置」里填自己的
`APPID / APIKey / APISecret` 即可，凭据仅存浏览器 localStorage。
不填也能正常使用其余功能，只是识别类积木会返回 401。

---

## 已知限制

- 上传真机仅支持 Chromium 内核浏览器（Edge / Chrome / 国产 Chromium 浏览器）。
- Windows 7 自带 Edge 不支持 WebSerial；需 Chrome 109 或更早版本，或仍支持 Win7 的国产 Chromium 浏览器。
- Windows 7 还需 KB2999226（通用 C 运行库 UCRT），否则 `python38.dll` 加载失败。
- 蓝牙 BLE HID 只能模拟按键 / 鼠标事件，真机效果取决于电脑 / 手机的配对。
- MQTT 默认走虚拟通道；连真实 broker 需填 WebSocket 地址，公共服务器延迟与可用性不受本项目控制。
- 教材（湘科版）示例数据未随开源版分发。

---

## 参与贡献

欢迎提 Issue / PR。提交前请：

1. `node tools/run-tests.js` 全绿；
2. 新增功能补一份 `test-rNN.js` 与 `tools/browser-check-rNN.js`；
3. 不要把任何密钥、内网地址、学生个人信息写进代码或测试。

---

## 许可

本项目采用 [Mmake 非商业使用许可协议](LICENSE)（LicenseRef-Mmake-NonCommercial-1.0）：
**允许个人学习、课堂教学与科研使用；未经版权所有者书面许可，不得用于任何商业用途。**
修改与衍生作品须保留署名，并以同一协议共享。商用请联系作者取得授权。

---

版权所有 © 2026 i心灵空间 / Mmake　·　公众号：**i心灵空间**　·　邮箱：2477938069@qq.com
