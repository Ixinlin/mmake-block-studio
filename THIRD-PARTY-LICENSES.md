# 第三方组件与许可声明

本文件列出 Mmake（掌控图形化编程）随仓库分发的第三方组件及其许可，
是 `LICENSE` 第 5 条（再分发条件）与 `NOTICE` 的配套说明。

> 本仓库采用 **Mmake 非商业使用许可协议 1.1**
> （`LicenseRef-Mmake-NonCommercial-1.1`）。该协议参照 Apache License 2.0
> 的体例拟订，但附加了非商业限制，**不是** Apache 2.0，也不与之兼容。
> 第三方组件依其**各自原始许可**独立适用，本项目的非商业限制不适用于
> 这些组件本身。

## 1. Google Blockly（唯一随仓库分发的第三方代码库）

| 项目 | 内容 |
|---|---|
| 组件 | Google Blockly（压缩运行时 + 简体中文语言包） |
| 随仓库分发的路径 | `vendor/blockly/` |
| 文件 | `blockly_compressed.js`、`blocks_compressed.js`、`javascript_compressed.js`、`python_compressed.js`、`msg/zh-hans.js`、`media/` |
| 用途 | 提供图形化积木工作区、积木定义、JavaScript / Python 代码生成器与中文界面文案 |
| 版权 | Copyright 2012 Google LLC 及 Blockly 贡献者 |
| 许可 | **Apache License, Version 2.0** |
| 上游仓库 | <https://github.com/google/blockly> |
| 许可全文 | <https://www.apache.org/licenses/LICENSE-2.0> |

说明：

- 本仓库分发的是上游已构建（压缩）产物，未对 Blockly 源文件作修改。
- Apache 2.0 允许商用、修改与再分发，但要求保留版权/许可声明、
  标注被修改的文件并传递 NOTICE。为便于合规，本仓库另提供 `NOTICE`。
- 若你基于 Mmake 再分发，请一并保留 `vendor/blockly/` 中的原始文件、
  本文件与 `NOTICE`；需要 Apache 2.0 许可全文时，请从上文链接获取并
  随你的分发物附上。
- 本项目的非商业限制**不适用于** Blockly 组件本身；但 Mmake 自研部分
  （`js/`、`css/`、`index.html`、示例工程等）仍受 `LICENSE` 约束。

## 2. 外部服务与硬件（不随仓库分发代码）

下列服务或硬件在运行时可能被访问，但其 SDK、固件或服务端代码
**不包含在本仓库中**，使用时须遵守各自的条款：

| 名称 | 关系 | 说明 |
|---|---|---|
| 讯飞开放平台 | 可选 AI 能力 | 语音识别/合成、图像与文字识别走其 Web API；仓库不内置任何凭据，需在「AI 设置」中自行填写 |
| MQTT Broker（默认公共服务器等） | 可选在线通道 | 物联网示例可通过 WebSocket 连接；默认地址可在界面中修改，服务可用性不由本项目控制 |
| SIoT / 掌控IOT | 可选物联网平台 | 提供设置窗口与积木，平台本体需自行部署或使用在线服务 |
| mPython / 掌控板 | 目标硬件 | 生成的 MicroPython 代码在掌控板固件上运行；本仓库不包含其固件与 mPython 源码 |

## 3. 明确未随本仓库分发的内容

- **教材示例数据**：湘科版教材配套的示例工程与图片素材未随开源版分发；
  `js/textbook-examples.js` 在构建时替换为空壳。仓库内 `docs/reference/`
  仅保留三个不含凭据的官方参考程序（水位传感器、旋钮电位器、有源蜂鸣器），
  用于导入兼容性测试。
- **API 凭据**：讯飞 `APPID / APIKey / APISecret`、打包用一次性密钥等
  均不进入仓库，构建脚本会做凭据残留自检。
- **Windows 桌面版 EXE**：`dist/Mmake.exe` 不属于源码仓库内容，
  由 `tools/build-exe.js` 自行构建。

## 4. 自研部分

除 `vendor/blockly/` 外，`js/`、`css/`、`index.html`、`docs/`、`tools/`
及各 `test-r*.js` 中的代码、文档、示例工程与素材，均为本项目原创，
版权归 i心灵空间 / Mmake 所有，适用 `LICENSE`。

## 5. 有疑问时

若你打算把本仓库用于商业场景，或对某一依赖的许可状态有疑问，
请先联系权利人取得书面确认：2477938069@qq.com（公众号：i心灵空间）。
