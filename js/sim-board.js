/* ============================================================
 * sim-board.js —— 虚拟仿真：掌控板 + 拓展设备卡片 + 交互状态
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});

  /* ---------------- 事件总线 ---------------- */
  var bus = {
    handlers: {},
    on: function (evt, fn) { (this.handlers[evt] || (this.handlers[evt] = [])).push(fn); },
    emit: function (evt, arg) {
      (this.handlers[evt] || []).forEach(function (fn) { try { fn(arg); } catch (e) { console.error(e); } });
    },
    clear: function () { this.handlers = {}; }
  };

  /* ---------------- 仿真状态 ---------------- */
  var state = {
    btn: { A: false, B: false },
    touch: { P: false, Y: false, T: false, H: false, O: false, N: false },
    light: 500, sound: 120, soundBurst: 0,
    randomMode: { sound: false, light: false },
    accel: { x: 0, y: 0, z: 1 },
    pins: {},
    /* 第一百零五轮：板载 RGB 灯默认熄灭。以前初值是三颗红色灯珠，
       主控切到 3.0 时 renderBoard() 会调 refreshRGB()，没运行任何程序
       灯珠就红着发光晕；现在空闲态（未运行 / 已停止）统一为全灭，
       亮度 80% 只作为积木「设置彩灯亮度」的默认值保留。 */
    rgb: { brightness: 0.8, dots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },
    /* 通讯网络仿真状态（物联网情境） */
    net: {
      wifi: { connected: false, ssid: '' },
      radio: { group: 7, lastMsg: '', on: true },
      ntp: { synced: false },
      mqtt: {
        connected: false, host: '', lastTopic: '', lastMsg: '',
        clientId: '', user: '', pwd: '', wsUrl: '',
        /* 第八十一轮：卡片下拉当前主题（自动同步积木订阅） */
        topic: 'classroom/light',
        /* 第八十二轮：卡片下拉里保留的主题（可手动删除 / 由积木订阅自动添加） */
        topicOptions: ['DFRobot/Seifer', 'classroom/light'],
        /* 第七十六轮：订阅清单与收发记录 */
        subs: [], history: []
      },
      /* 第八十轮：掌控IOT 大卡（同一局域网多设备互传数据） */
      iot: { name: '掌控板A', topic: '', history: [], peers: [] },
      /* 第六十轮：蓝牙（BLE HID，无线） */
      ble: { on: false, name: '', connected: false, keys: [] },
      asr: { text: '开灯' },
      weatherCity: '北京'
    },
    /* 第六十轮：「询问…并等待回答」的答案 */
    answer: '',
    devices: {
      dht: { t: 26, h: 55 },
      ultrasonic: { cm: 30 },
      ir: { obs: false },
      servo: { angle: 90 },
      heater: { on: false, power: 0 },
      car: { x: 40, y: 50, deg: 90, l: 0, r: 0, obstacles: [], stageObs: [],
             _sx: 60, _sy: 250, _sdeg: 0 },
      motor: { vel: 0 },
      pump: { on: false, power: 0 },
      color: { name: 'red', r: 255, g: 30, b: 30, c: 315 },
      camera: { target: 'face', label: '人脸' },
      mic: { v: 100, burst: 0 },
      /* 巡线小车（第十四轮）：电机 + 循迹器 + 超声波 */
      traceCar: { l: 0, r: 0, auto: true, line: '离线', dist: 200, target: '' },
      lightExt: { v: 900 },
      soil: { v: 2000 },
      /* 第六十二轮：雨滴传感器雨量（0~100%），AO 模拟值 = wet/100*4095 */
      rain: { wet: 20 },
      /* 第六十八轮：水质 TDS(ppm) / 溶解氧(mg/L) 仿真初值 */
      tds: { ppm: 120 }, oxygen: { mg: 8.2 },
      /* 第七十轮：水位 / 旋钮（0~100%）、有源蜂鸣器开关 */
      water: { pct: 35 }, knob: { pct: 50 }, activeBuzzer: { on: false },
      pm25: { v: 35 },
      baro: { p: 1013 },
      button: { on: false },
      fan: { on: false, power: 0 },
      /* —— DFRobot 新增硬件 —— */
      tracker: { ch: { L2: 0, L1: 0, C: 1, R1: 0, R2: 0 } },  // 1=检测到黑线
      powerMeter: { v: 5.0, a: 0.12, w: 0.6 },
      gravity: { r: 120, g: 200, b: 240, l: 560 },
      angle: { deg: 45 },
      irTx: { last: 0 },
      irRx: { code: '' },
      relay: { on: false },
      ledModule: { bright: 60 },
      rgbStrip: { r: 0, g: 0, b: 0, leds: null },
      buzzer: { on: false },
      remote: { code: '', dir: '' },
      /* 第三十六轮：新增人体红外与 MP3 模块的默认状态 */
      pir: { on: false, count: 0 },
      /* 第一百零六轮：MP3 增加曲目序号 / 播放模式 / 串口 / 暂停态 */
      mp3: { playing: false, name: '', volume: 15, song: 0, mode: 0,
             com: '1', tx: '16', rx: '-', paused: false },
      /* 第九十四轮：心率血氧模块（MAX30102）默认状态。
         ⚠ 必须预置，否则 bindCardEvents 里的 DV 会捕获一个空对象，
         按钮 / 运行时后建 state.devices.heartRate 时 painter 读不到新值。 */
      heartRate: { init: false, ir_D: 0, red_D: 0, measuring: false }
    },
    /* 硬件连接关系（由 wirelib 写入；未连接的硬件不参与工作） */
    connected: {},
    added: []
  };

  /* UI 刷新钩子（由本模块实现，引擎调用） */
  var ui = {};

  /* ============================================================
   * 第五十轮：设备卡片的「实时绘制函数」
   *   painters[设备实例 id] = function () { 读 state.devices[id] → 改 DOM }
   * 卡片重建时清空重登记；visualLoop 里周期性调用，
   * 于是「程序改了设备状态」和「学生在卡片上拖动」都能立刻反映到画面。
   * ============================================================ */
  var painters = {};

  /* ============================================================
   * 第九十四轮：虚拟仿真的主控型号与正 / 背面
   *   默认是「掌控板」（2.0），可切到「掌控板 3.0」；
   *   切换结果记在 localStorage，刷新页面后保持。
   * ============================================================ */
  var MAIN_BOARD_KEY = 'zkb_main_board_v1';
  var mainBoard = 'mpython2';
  var boardSide = 'front';
  /* 第九十七轮：掌控板 3.0 默认显示 3D 立体模型，
     也可切回官方产品图（那张图仍保留 A/B / 金手指 / 传感器热区） */
  var BOARD3_MODE_KEY = 'zkb_board3_mode_v1';
  var board3Mode = '3d';
  try {
    var savedBoard = localStorage.getItem(MAIN_BOARD_KEY);
    if (savedBoard === 'mpython3' || savedBoard === 'mpython2') mainBoard = savedBoard;
    if (localStorage.getItem(BOARD3_MODE_KEY) === 'photo') board3Mode = 'photo';
  } catch (e) { }

  /* ============================================================
   * 掌控板（2.0）SVG（外层 HTML 定位 + SVG 元件 + OLED canvas 叠加）
   * ============================================================ */
  function legacyBoardHTML() {
    return '' +
      '<div class="zk-board" style="position:relative;width:380px;height:236px;user-select:none">' +
      '<svg viewBox="0 0 420 260" width="380" height="236" style="position:absolute;inset:0">' +
      // PCB
      '<rect x="6" y="6" width="408" height="248" rx="20" fill="#2b2f36" stroke="#171a1e" stroke-width="2"/>' +
      // USB-C
      '<rect x="188" y="0" width="44" height="14" rx="4" fill="#9aa3ad"/><rect x="196" y="3" width="28" height="7" rx="2" fill="#5b6775"/>' +
      // A / B 按键
      '<g class="board-pressable" data-act="btn" data-key="A"><circle cx="78" cy="42" r="17" fill="#b98f33"/><circle cx="78" cy="42" r="7" fill="#23272d"/></g>' +
      '<text x="78" y="80" text-anchor="middle" fill="#c9d1d9" font-size="20" font-weight="bold">A</text>' +
      '<g class="board-pressable" data-act="btn" data-key="B"><circle cx="342" cy="42" r="17" fill="#b98f33"/><circle cx="342" cy="42" r="7" fill="#23272d"/></g>' +
      '<text x="342" y="80" text-anchor="middle" fill="#c9d1d9" font-size="20" font-weight="bold">B</text>' +
      // RGB 灯珠
      '<circle id="rgb-0" cx="190" cy="30" r="5" fill="#0d1013" stroke="#2c333a" stroke-width="1"/>' +
      '<circle id="rgb-1" cx="212" cy="30" r="5" fill="#0d1013" stroke="#2c333a" stroke-width="1"/>' +
      '<circle id="rgb-2" cx="234" cy="30" r="5" fill="#0d1013" stroke="#2c333a" stroke-width="1"/>' +
      // 麦克风（点击打开声音调节面板）
      '<g class="board-pressable" data-act="sensor" data-k="sound" title="点击调节麦克风数值 / 随机仿真">' +
      '<circle cx="32" cy="128" r="11" fill="#23272d" stroke="#4a525c" stroke-width="2"/>' +
      '<g stroke="#8a93a0" stroke-width="1.6"><line x1="28" y1="125" x2="28" y2="131"/><line x1="32" y1="123" x2="32" y2="133"/><line x1="36" y1="125" x2="36" y2="131"/></g></g>' +
      '<g class="board-pressable" data-act="sensor" data-k="sound">' +
      '<circle cx="388" cy="128" r="11" fill="#23272d" stroke="#4a525c" stroke-width="2"/>' +
      '<g stroke="#8a93a0" stroke-width="1.6"><line x1="384" y1="125" x2="384" y2="131"/><line x1="388" y1="123" x2="388" y2="133"/><line x1="392" y1="125" x2="392" y2="131"/></g></g>' +
      // 光线传感器（点击打开光照调节面板）
      '<g class="board-pressable" data-act="sensor" data-k="light" title="点击调节光线数值 / 随机仿真">' +
      '<circle cx="210" cy="196" r="9" fill="#15181c" stroke="#3a414c"/><circle cx="210" cy="196" r="3.4" fill="#6b5e22"/></g>' +
      // 触摸焊盘 P Y T H O N
      touchPadHTML() +
      // 丝印
      '<text x="210" y="178" text-anchor="middle" fill="#8a93a0" font-size="13" letter-spacing="2">掌 控 板</text>' +
      '</svg>' +
      // OLED（HTML canvas 叠加，坐标按 viewBox 比例）
      '<canvas id="oled-canvas" width="128" height="64" style="position:absolute;left:27.6%;top:33%;width:44.8%;height:38.5%;background:#05070a;border-radius:3px"></canvas>' +
      '<button id="btn-shake" style="position:absolute;right:2px;top:88px;height:26px;padding:0 10px;border:1px solid #4a525c;border-radius:13px;background:#3a414c;color:#e8ebef;font-size:12px;cursor:pointer">摇晃</button>' +
      '</div>';
  }

  /* ============================================================
   * 第九十四轮：掌控板 3.0 仿真板
   * 正面 / 背面用官方产品图（assets/board3-front.png、board3-back.png），
   * 交互层用透明热区覆盖，仍走 bindBoardEvents 的 [data-act] 协议，
   * 所以 A/B 按键、触摸、麦克风 / 光线调节、OLED 显示都不失效。
   * 第九十五轮：按「正面 / 背面功能介绍图」逐点校准热区——
   *   A/B 金色圆环、左右两对麦克风圆孔、屏幕下方的光敏传感器、
   *   底部 PYTHON 六个金色触摸焊盘，并加按下高亮反馈。
   * ============================================================ */
  /* 正面热区（百分比相对 380×356 的产品图）：[类名, 动作, 键, 提示, left, top, w, h] */
  var B3_HOTS = [
    ['b3-hot b3-a', 'btn', 'A', '按键 A（可点击）', 22.8, 8.6, 12, 12],
    ['b3-hot b3-b', 'btn', 'B', '按键 B（可点击）', 66.8, 8.6, 12, 12],
    ['b3-hot b3-sensor b3-mic', 'sensor', 'sound', '麦克风 1 · 点击调节板载传感器', 4.8, 39.5, 10, 10],
    ['b3-hot b3-sensor', 'sensor', 'sound', '麦克风 1 下方感应孔 · 点击调节板载传感器', 4.8, 52.5, 10, 10],
    ['b3-hot b3-sensor', 'sensor', 'sound', '麦克风 2 · 点击调节板载传感器', 85, 39.5, 10, 10],
    ['b3-hot b3-sensor', 'sensor', 'sound', '麦克风 2 下方感应孔 · 点击调节板载传感器', 85, 52.5, 10, 10],
    ['b3-hot b3-sensor b3-light', 'sensor', 'light', '光敏传感器 · 点击调节板载传感器', 46, 71.5, 8, 8]
  ];
  /* 底部 PYTHON 金手指：中心位置按正面功能介绍图校准（单位 %） */
  var B3_PADS = [['P', 7.5], ['Y', 20], ['T', 33], ['H', 48], ['O', 68], ['N', 87]];

  function b3HotHTML() {
    var html = B3_HOTS.map(function (h) {
      var box = 'left:' + h[4] + '%;top:' + h[5] + '%;width:' + h[6] + '%;height:' + h[7] + '%';
      return '<div class="' + h[0] + '" data-act="' + h[1] + '" ' +
        (h[1] === 'btn' ? 'data-key="' + h[2] + '"' : 'data-k="' + h[2] + '"') +
        ' title="' + h[3] + '" aria-label="' + h[3] + '" style="' + box + '"></div>';
    }).join('');
    html += B3_PADS.map(function (p) {
      return '<div class="b3-touch" data-act="touch" data-key="' + p[0] + '"' +
        ' title="触摸焊盘 ' + p[0] + '（PYTHON 金手指，可点击）"' +
        ' aria-label="触摸焊盘 ' + p[0] + '"' +
        ' style="left:' + (p[1] - 6.5) + '%;width:13%"></div>';
    }).join('');
    return html;
  }

  function board3HTML() {
    var back = boardSide === 'back';
    var tag = back ? '掌控板 3.0 · 背面' : '掌控板 3.0 · 正面';
    var hot = '';
    if (!back) {
      hot = b3HotHTML() +
        '<canvas id="oled-canvas" width="128" height="64" class="b3-oled"></canvas>';
    }
    return '' +
      '<div class="zk-board zk-board3" style="position:relative;width:380px;height:356px;user-select:none">' +
      '<img class="b3-photo" src="assets/board3-' + (back ? 'back' : 'front') + '.png" alt="' + tag + '">' +
      '<span class="b3-board-tag">' + tag + '</span>' +
      hot +
      '<button id="btn-shake" class="b3-side-btn" title="摇晃掌控板">摇晃</button>' +
      '<button id="btn-board-flip" class="b3-side-btn" title="切换正面 / 背面">' +
      (back ? '🔄 翻回正面' : '🔄 看背面') + '</button>' +
      '<button id="btn-board-model" class="b3-side-btn b3-model-btn" ' +
      'title="切换为 3D 立体模型（可模拟 RGB 灯光与屏幕发光）">🧊 3D 模型</button>' +
      '</div>';
  }

  function boardHTML() {
    return mainBoard === 'mpython3' ? board3HTML() : legacyBoardHTML();
  }

  /* 第一百零五轮：空闲态复位板载 RGB 灯（没运行任何程序 / 停止运行后）。
     只清三颗灯珠颜色并把亮度还原为 80% 默认值，再刷新板面；
     传感器、拓展设备与屏幕内容都不动。运行中由积木说了算，
     调用方必须先判断 ZKB.SimEngine.isRunning()。 */
  function resetIdleRGB() {
    state.rgb.dots = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    state.rgb.brightness = 0.8;
    try { if (ZKB.SimBoard && ZKB.SimBoard.refreshRGB) ZKB.SimBoard.refreshRGB(); }
    catch (e) { /* 板面尚未就绪时忽略，下一次刷新会带上新状态 */ }
  }

  /* 重新渲染仿真板（更换主控 / 翻面时调用）。
     ⚠ 虚拟仿真主视图实际由 board3d.js 的 build() 接管，
     所以切回「掌控板」时要重建 3D 板，不能只塞 2D SVG。 */
  function renderBoard() {
    var wrap = document.getElementById('sim-board-wrap');
    if (!wrap) return;
    if (mainBoard === 'mpython3' && board3Mode === 'photo') {
      wrap.innerHTML = board3HTML();
      bindBoardEvents();
    } else if (ZKB.Board3D && ZKB.Board3D.build) {
      ZKB.Board3D.build(mainBoard);
      if (ZKB.Board3D.renderDevices) ZKB.Board3D.renderDevices();
    } else {
      wrap.innerHTML = legacyBoardHTML();
      bindBoardEvents();
    }
    /* sim-engine 的 oled.init() 每次都会重新查画布：3.0 模式下
       3D 板不在 DOM 里，会自动回退到 #oled-canvas，屏幕不会失效。 */
    try { if (ZKB.SimEngine && ZKB.SimEngine.oled) ZKB.SimEngine.oled.show(); } catch (e) { }
    try { if (ZKB.SimBoard) ZKB.SimBoard.refreshRGB(); } catch (e) { }
    /* 第九十五轮：板子换了尺寸/位置，已打开的传感器面板要重新贴到左缘 */
    applySensorDock();
  }
  /* 启动时由 app.js 在 Board3D.build() 之后调用：
     只有用户上次选了 3.0 才需要把 3D 板换成产品图。 */
  function applyMainBoard() {
    /* 第一百零五轮：启动时（含上次记住主控为 3.0）按空闲态熄灭板载灯 */
    if (!(ZKB.SimEngine && ZKB.SimEngine.isRunning && ZKB.SimEngine.isRunning()))
      resetIdleRGB();
    if (ZKB.Board3D && ZKB.Board3D.setMainBoard) ZKB.Board3D.setMainBoard(mainBoard);
    /* 第九十九轮：启动时若记住的主控是 3.0，工具箱也要显示 3.0 专属积木 */
    if (mainBoard === 'mpython3') {
      try { if (ZKB.rebuildToolbox) ZKB.rebuildToolbox(); } catch (e) { }
    }
    if (mainBoard !== 'mpython3') { syncBoardSwitchUI(); return; }
    if (board3Mode !== 'photo') { renderBoard(); syncBoardSwitchUI(); return; }
    var wrap = document.getElementById('sim-board-wrap');
    if (!wrap) return;
    wrap.innerHTML = board3HTML();
    bindBoardEvents();
    syncBoardSwitchUI();
    try { if (ZKB.SimEngine && ZKB.SimEngine.oled) ZKB.SimEngine.oled.show(); } catch (e) { }
  }

  function syncBoardSwitchUI() {
    var btn = document.getElementById('btn-board-switch');
    if (btn) btn.textContent = mainBoard === 'mpython3' ? '🔄 主控：掌控板 3.0' : '🔄 更换主控';
    var menu = document.getElementById('board-switch-menu');
    if (menu) menu.querySelectorAll('[data-board]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-board') === mainBoard);
    });
  }

  function setBoard3Mode(v) {
    var next = (v === 'photo') ? 'photo' : '3d';
    if (next === board3Mode) return;
    board3Mode = next;
    try { localStorage.setItem(BOARD3_MODE_KEY, board3Mode); } catch (e) { }
    renderBoard();
    if (ZKB.log) ZKB.log('掌控板 3.0 显示方式：' +
      (board3Mode === '3d' ? '3D 立体模型（可模拟灯光）' : '官方产品图'), 'log-sim');
  }

  function setMainBoard(v) {
    var next = (v === 'mpython3') ? 'mpython3' : 'mpython2';
    if (next === mainBoard) return;
    mainBoard = next;
    boardSide = 'front';
    /* 第九十七轮：先告诉 3D 模块当前主控，再重建 3D 场景 */
    if (ZKB.Board3D && ZKB.Board3D.setMainBoard) {
      try { ZKB.Board3D.setMainBoard(mainBoard); } catch (e) { }
    }
    try { localStorage.setItem(MAIN_BOARD_KEY, mainBoard); } catch (e) { }
    renderBoard();
    syncBoardSwitchUI();
    if (ZKB.log) ZKB.log('虚拟仿真主控已切换为：' +
      (mainBoard === 'mpython3' ? '掌控板 3.0' : '掌控板'), 'log-sim');
    /* 第一百零四轮：屏幕逻辑坐标随主控切换（掌控板 128×64 /
       掌控板 3.0 的 320×172），重设虚拟屏变换后再刷画面。 */
    try { if (ZKB.SimEngine && ZKB.SimEngine.oled) ZKB.SimEngine.oled.init(); } catch (e) { }
    /* 第一百零五轮：主控切换后若没有运行程序，板载灯保持熄灭。
       renderBoard() 重建了灯珠 SVG，必须再刷一次空闲状态；
       运行中则不动灯光，交给积木程序控制。 */
    try {
      if (!(ZKB.SimEngine && ZKB.SimEngine.isRunning && ZKB.SimEngine.isRunning()))
        resetIdleRGB();
    } catch (e) { }
    /* 第九十九轮：主控切换后，左侧积木区同步换成 3.0 的离线语音AI 与
       1~5 行彩屏积木；素材库缩略图、当前屏幕画面也按新主控重刷。 */
    try { if (ZKB.rebuildToolbox) ZKB.rebuildToolbox(); } catch (e) { }
    try { if (ZKB.MatLib && ZKB.MatLib.refreshImages) ZKB.MatLib.refreshImages(); } catch (e) { }
    try {
      var cur = ZKB.OledImage && ZKB.OledImage.current && ZKB.OledImage.current();
      if (cur && cur.id && ZKB.OledImage.show) ZKB.OledImage.show(cur.id);
    } catch (e) { }
  }
  function setBoardSide(side) {
    if (mainBoard !== 'mpython3') return;
    boardSide = (side === 'back') ? 'back' : 'front';
    renderBoard();
  }
  function initBoardSwitch() {
    var btn = document.getElementById('btn-board-switch');
    var menu = document.getElementById('board-switch-menu');
    if (!btn || !menu) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.classList.toggle('hidden');
      syncBoardSwitchUI();
    });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-board]') : null;
      if (!b) return;
      setMainBoard(b.getAttribute('data-board'));
      menu.classList.add('hidden');
    });
    document.addEventListener('click', function (e) {
      if (e.target === btn || menu.contains(e.target)) return;
      menu.classList.add('hidden');
    });
    syncBoardSwitchUI();
  }

  /* ============================================================
   * 第二十五轮：掌控板语音小窗口
   * 点击屏幕下方右侧的「语音小圆点」弹出，内容为语音转文字 +
   * 文字转语音两块，与 ZKB.Speech 共用同一份状态，积木跑出来的
   * 结果也会同步显示在这里。
   * ============================================================ */
  function voicePanelHTML() {
    return '' +
      '<div class="zk-voice" id="voice-panel" hidden>' +
      '<div class="zk-voice-hd"><span class="zk-voice-ic">🎤🔊</span>' +
      '<b>AI 语音</b>' +
      '<button class="zk-voice-x" id="voice-close" title="关闭">×</button></div>' +
      /* ---- 语音转文字 ---- */
      '<div class="zk-voice-sec">' +
      '<div class="zk-voice-t">🎤 语音转文字</div>' +
      '<div class="zk-voice-row">' +
      '<select id="vp-asr-cmd" class="zk-voice-sel" title="留空＝随机听一句"></select>' +
      '<button id="vp-asr-run" class="zk-voice-btn primary">开始聆听</button>' +
      '</div>' +
      '<div class="zk-voice-out">听到：<b id="vp-asr-text">—</b>' +
      '<span class="zk-voice-conf">置信度 <b id="vp-asr-conf">—</b></span></div>' +
      '</div>' +
      /* ---- 文字转语音 ---- */
      '<div class="zk-voice-sec">' +
      '<div class="zk-voice-t">🔊 文字转语音</div>' +
      '<div class="zk-voice-row">' +
      '<input type="text" id="vp-tts-text" class="zk-voice-inp" value="你好，我是掌控板" maxlength="60">' +
      '<select id="vp-tts-rate" class="zk-voice-sel">' +
      '<option value="0.7">慢</option><option value="1" selected>正常</option>' +
      '<option value="1.4">快</option><option value="1.8">很快</option></select>' +
      '</div>' +
      '<div class="zk-voice-row">' +
      '<button id="vp-tts-play" class="zk-voice-btn primary">▶ 朗读</button>' +
      '<button id="vp-tts-stop" class="zk-voice-btn">■ 停止</button>' +
      '</div>' +
      '<div class="zk-voice-out">状态：<b id="vp-tts-st">空闲</b></div>' +
      '</div>' +
      '<div class="zk-voice-tip">提示：积木「启动语音转文字 / 朗读」的结果也会显示在这里</div>' +
      '</div>';
  }

  function openVoicePanel() {
    var panel = document.getElementById('voice-panel');
    if (!panel) return;
    panel.hidden = false;
    paintVoiceDot(true);
    placeVoicePanel();
    bindVoicePanel();
  }
  /* 把小窗贴到掌控板左侧。
     注意：3D 场景容器宽度就等于板宽（约 450px），绝对定位在场景内左侧放不下，
     所以这里用 fixed 定位 + 板子实测视口坐标，小窗挂到 body 上浮在板子左侧。
     板子带 rotateX 透视，必须用 getBoundingClientRect 实测而不是读样式值。 */
  function placeVoicePanel() {
    var panel = document.getElementById('voice-panel');
    var board = document.getElementById('b3-board-wrap');
    if (!panel || !board) return;
    var bb = board.getBoundingClientRect();
    /* 第六十九轮：主界面可整体缩放，板子实测坐标是「视觉像素」，
       offsetWidth 是「布局像素」，写入 fixed 的 left/top 又要换回布局像素。 */
    var uz = (ZKB.getUiScale && ZKB.getUiScale()) || 1;
    var pw = (panel.offsetWidth || 252) * uz;
    var ph = (panel.offsetHeight || 240) * uz;
    var gap = 12 * uz;
    var left = bb.left - pw - gap;
    /* 左侧空间不足时改浮到右侧；再不行就压住板子左侧内缘，保证一定可见 */
    if (left < 8) {
      var right = bb.right + gap;
      left = (right + pw <= window.innerWidth) ? right : Math.max(8, bb.left + gap);
    }
    /* 垂直居中对齐板子（小圆点就在板子屏幕下方，视觉上更连贯） */
    var top = bb.top + bb.height / 2 - ph / 2;
    top = Math.max(8, Math.min(top, window.innerHeight - ph - 8));
    panel.style.left = Math.round(left / uz) + 'px';
    panel.style.top = Math.round(top / uz) + 'px';
  }
  function closeVoicePanel() {
    var panel = document.getElementById('voice-panel');
    if (panel) panel.hidden = true;
    paintVoiceDot(false);
  }
  /* 正反两面的语音小圆点一起高亮 */
  function paintVoiceDot(on) {
    var dots = document.querySelectorAll('.b3-voice-dot');
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', !!on);
  }
  function toggleVoicePanel() {
    var panel = document.getElementById('voice-panel');
    if (!panel) return;
    if (panel.hidden) openVoicePanel(); else closeVoicePanel();
  }

  function touchPadHTML() {
    var pads = [
      { k: 'P', x: 62 }, { k: 'Y', x: 112 }, { k: 'T', x: 162 },
      { k: 'H', x: 210 }, { k: 'O', x: 258 }, { k: 'N', x: 308 }
    ];
    return pads.map(function (p) {
      return '<g class="board-pressable" data-act="touch" data-key="' + p.k + '">' +
        '<rect x="' + (p.x - 16) + '" y="212" width="32" height="30" rx="6" fill="#b98f33"/>' +
        '<rect x="' + (p.x - 8) + '" y="220" width="16" height="14" rx="3" fill="#2b2f36"/>' +
        '<text x="' + p.x + '" y="252" text-anchor="middle" fill="#c9d1d9" font-size="13" font-weight="bold">' + p.k + '</text></g>';
    }).join('');
  }

  /* ============================================================
   * 设备卡片
   * ============================================================ */

  /* 宽卡片设备（第十八轮）：
   * 这几类设备的控件天然偏宽——小车模型要放下地图+4 个操作按钮、
   * RGB 灯带要完整排开16 颗灯、巡线小车有 5 个电机按钮、
   * 红外遥控器是方向键盘 + 说明文字。挤在单列（控件区仅 131px）
   * 会大量折行、比例失调，故让其跨两列显示为「大卡片」，
   * 图标相应放大；其余设备一律用常规单列尺寸，保持整齐一致。*/
  /* 第五十二轮：把「带仿真画面的执行器」也升为宽卡片。
   *
   * 实测单列宽度只有 220px（控件区约 131px），而这几类卡片要同时放
   * 「可视化画面 + 读数 + 滑杆 + 若干快捷按钮」：
   *   LED 模块 239px、角度传感器 216px、人体红外 197px、功率计 185px、
   *   AS7341 173px、风扇 166px、巡线探针 165px、继电器 153px
   * 而同一行旁边的传感器卡片只有 147px —— 一行里高低相差近 100px，
   * 下面拖出一大片空白，非常参差。
   * 让它们跨两列（451px）后：控件能横排、高度回落到 130 左右，
   * 而且独占一行，不会再和单列卡片拼行。
   */
  var WIDE_DEVICES = {
    car: 1, rgbStrip: 1, traceCar: 1, remote: 1, weather: 1, camera: 1,
    ledModule: 1, relay: 1, pir: 1, fan: 1, angle: 1,
    tracker: 1, powerMeter: 1, gravity: 1,
    ml5: 1,   /* 第七十二轮：ML5 取景框 + 五个能力按钮，宽卡才放得下 */
    /* 第六十一轮：MQTT 有几个输入框 + 两个通道按钮，窄卡片挤成一列很难看；
       画笔要放色块 + 粗细读数，也给它两格宽。 */
    mqtt: 1, pen: 1,
    /* 第八十轮：掌控IOT 用「大卡」—— 局域网设备列表 + 收发记录都放得下 */
    iot: 1
  };
  /* 这些卡片的控件区自带「设备仿真画面」（灯珠 / 雷达 / 表盘 / 探针…），
     已经能说明这是什么设备，不必再并排一个 64/88px 的静态图标。
     留着反而会挤掉控件宽度，还出现「卡片里有两个灯珠」的重复感。 */
  var SIM_VISUAL = {
    ledModule: 1, relay: 1, pir: 1, fan: 1, motor: 1,
    servo: 1, angle: 1, tracker: 1,
    ml5: 1,    /* 第七十二轮：ML5 卡片自带取景框 */
    iot: 1,    /* 第八十轮：掌控IOT 大卡自带标题 + 设备列表，不再并排大图标 */
    /* 第八十一轮：MQTT 卡片改为「左上角小图标 + 下方功能」，类似数字继电器 */
    mqtt: 1
    /* powerMeter / gravity 没有图形化画面（只有读数、滑杆和色块），
       隐藏图标反而让卡片失去主视觉，所以它们保留静态图标。 */
  };
  function isWide(id) {
    return !!WIDE_DEVICES[ZKB.baseOf(id)];
  }
  function hasSim(id) {
    return !!SIM_VISUAL[ZKB.baseOf(id)];
  }

  function cardHTML(id) {
    var meta = ZKB.deviceMeta(id);
    var pinTag = meta.pins.length ? meta.pins.join(' / ') : '底座';
    var wide = isWide(id);
    /* 宽卡片图标放大 88px（尺寸由 CSS 的 .dev-card.wide 规则控制，与两格宽度匹配） */
    var ico = wide ? 88 : 64;
    /* 第三十四轮：卡片上标出「已连接 / 未连接」，
       让学生一眼看出哪些硬件还没接线（没连线就不能运行程序） */
    var connTag = connTagHTML(id);
    /* 第五十二轮：有自带仿真画面的卡片加 has-sim，CSS 里会隐藏并列的静态图标 */
    var sim = hasSim(id);
    var cls = 'dev-card' + (wide ? ' wide' : '') + (sim ? ' has-sim' : '');
    var html = '<div class="' + cls + '" id="card-' + id + '" data-dev="' + id + '">' +
      '<div class="card-del" data-del="' + id + '" title="移除">×</div>' +
      '<div class="card-head">' + ZKB.deviceIcon(id, 22) + '<span>' + ZKB.deviceName(id) + '</span>' +
      connTag +
      '<span class="pin-tag">' + pinTag + '</span></div>' +
      '<div class="card-body">' +
      (sim ? '' : '<div class="card-icon">' + ZKB.deviceIcon(id, ico) + '</div>') +
      '<div class="ctrl">' + cardCtrl(id) + '</div></div></div>';
    return html;
  }

  /* 连接状态标签：需接线的设备显示「已连接 P13」/「未连接」，
     板载 / 无线设备不显示 */
  function connTagHTML(id) {
    if (!ZKB.WireLib || !ZKB.WireLib.requiresConnection) return '';
    if (!ZKB.WireLib.requiresConnection(id)) return '';
    var port = ZKB.SimBoard && ZKB.SimBoard.portOf ? ZKB.SimBoard.portOf(id) : null;
    if (port) {
      return '<span class="conn-tag ok" title="已连接到扩展板接口 ' + port + '">已连接 ' + port + '</span>';
    }
    return '<span class="conn-tag warn" title="还没连线，请到「硬件连接」中完成连线">未连接</span>';
  }

  function cardCtrl(id) {
    var base = ZKB.baseOf(id);
    switch (base) {
      /* 红外遥控器：可点击方向键控制小车 */
      case 'remote':
        return '<div class="val">当前按键 <b id="v-remote-dir">无</b></div>' +
          '<div class="pad-wrap">' +
          '<div class="dpad">' +
          '<button class="dp dp-up" data-dir="up" title="向上">▲</button>' +
          '<button class="dp dp-left" data-dir="left" title="向左">◀</button>' +
          '<button class="dp dp-mid" data-dir="ok" title="确定">OK</button>' +
          '<button class="dp dp-right" data-dir="right" title="向右">▶</button>' +
          '<button class="dp dp-down" data-dir="down" title="向下">▼</button>' +
          '</div>' +
          '<div class="pad-info">点击方向键即可控制小车电机<br>（也可编写程序响应按键）</div>' +
          '</div>';
      /* RGB 灯带：逐颗点亮预览 */
      case 'rgbStrip':
        return '<div class="val">灯带 16 颗　亮灯 <b id="v-strip-n">0</b> 颗</div>' +
          '<div class="strip-wrap"><div class="strip" id="card-strip"></div></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-strip="r">红</span>' +
          '<span class="chip-btn" data-strip="g">绿</span>' +
          '<span class="chip-btn" data-strip="b">蓝</span>' +
          '<span class="chip-btn" data-strip="off">全灭</span>' +
          '<span class="chip-btn" data-strip="all">全亮</span>' +
          '</div>';
      case 'expboard':
        return '<div class="val">拓展板已连接：P0~P28 扩展接口可用</div>' +
          '<div class="chip-row"><span class="chip-btn">VCC</span><span class="chip-btn">GND</span>' +
          '<span class="chip-btn">4PIN×N</span></div>';
      case 'dht':
        return '<div class="val">温度 <b id="v-dht-t">26</b> ℃　湿度 <b id="v-dht-h">55</b> %</div>' +
          slider('dht-t', '温度', -10, 50, 26) + slider('dht-h', '湿度', 0, 100, 55);
      /* 第六十二轮：雨滴传感器 —— 拖「雨量」，模拟值跟着变，
         「读取模拟引脚 P0 ≥ 200」这类程序就能在仿真里跑起来 */
      case 'rain':
        return '<div class="val">模拟值 <b id="v-rain-val">819</b> / 4095</div>' +
          '<div class="val">雨量 <b id="v-rain-wet">20</b> %</div>' +
          slider('rain', '雨量（0 无雨 · 100 暴雨）', 0, 100, 20);
      /* 第六十八轮：水质监测两件套 —— 拖滑杆造数据，引脚积木按接线读 ADC */
      case 'tds':
        return '<div class="val">TDS <b id="v-tds-ppm">120</b> ppm</div>' +
          '<div class="val">模拟值 <b id="v-tds-adc">342</b> / 4095</div>' +
          slider('tds', 'TDS 浓度（0 纯净水 · 1000 高溶解物）', 0, 1000, 120);
      case 'oxygen':
        return '<div class="val">溶解氧 <b id="v-oxygen-mg">8.2</b> mg/L</div>' +
          '<div class="val">模拟值 <b id="v-oxygen-adc">1973</b> / 4095</div>' +
          slider('oxygen', '溶解氧（0 缺氧 · 15 饱和）', 0, 15, 8.2, 0.1);
      /* 第七十轮：水位 / 旋钮拖滑杆造模拟量；蜂鸣器可手动开关试听 */
      case 'water':
        return '<div class="val">水位 <b id="v-water-pct">35</b> %</div>' +
          '<div class="val">模拟值 <b id="v-water-adc">1433</b> / 4095</div>' +
          slider('water', '水位（0 无水 · 100 满水）', 0, 100, 35);
      case 'knob':
        /* 第七十五轮：仿真卡片也用同一张矢量图（与硬件连接面板一致） */
        return '<div class="knob-card-vec">' +
          ((ZKB.devMeta3D && ZKB.devMeta3D.knob && ZKB.devMeta3D.knob.thumb) ?
            ZKB.devMeta3D.knob.thumb() : '') + '</div>' +
          '<div class="val">旋钮位置 <b id="v-knob-pct">50</b> %</div>' +
          '<div class="val">模拟值 <b id="v-knob-adc">2048</b> / 4095</div>' +
          slider('knob', '旋钮位置（0 最小 · 100 最大）', 0, 100, 50);
      case 'activeBuzzer':
        return '<div class="val">状态 <b id="v-abuzzer">关闭</b>　' +
          '（高电平响 · 低电平停）</div>' +
          '<div class="chip-row"><span class="chip-btn" data-abuzzer="1">🔔 打开</span>' +
          '<span class="chip-btn" data-abuzzer="0">关闭</span></div>';
      /* 第七十三轮：机器学习(ML5) —— 真实摄像头取景框 + 训练面板入口 */
      case 'ml5':
        return '<div class="ml5-card-view ml5-view"><canvas class="ml5-card-canvas" ' +
          'width="220" height="124"></canvas>' +
          '<span class="ml5-card-badge">ML5</span></div>' +
          '<div class="val">识别结果 <b id="v-ml5-result">（点「训练面板」采集样本）</b></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-ml5="panel">训练面板</span>' +
          '<span class="chip-btn" data-ml5="cam">摄像头</span>' +
          '<span class="chip-btn" data-ml5="knn">KNN</span>' +
          '<span class="chip-btn" data-ml5="face">人脸</span>' +
          '<span class="chip-btn" data-ml5="pose">姿态</span>' +
          '<span class="chip-btn" data-ml5="obj">物体</span></div>';
      case 'ultrasonic':
        return '<div class="val">距离 <b id="v-ultra">30</b> cm</div>' +
          slider('ultra', '障碍物距离', 2, 200, 30);
      case 'servo':
        return '<div class="servo-wrap"><svg viewBox="0 0 60 52" width="60" height="52">' +
          '<rect x="6" y="20" width="48" height="26" rx="4" fill="#2f6fb2"/>' +
          '<rect x="2" y="26" width="5" height="9" rx="2" fill="#245a92"/>' +
          '<rect x="53" y="26" width="5" height="9" rx="2" fill="#245a92"/>' +
          '<circle cx="30" cy="20" r="8" fill="#245a92"/>' +
          '<g class="servo-horn" style="transform-box:view-box;transform-origin:30px 20px">' +
          '<rect x="27" y="-6" width="6" height="26" rx="3" fill="#e8edf2"/>' +
          '<circle cx="30" cy="-1" r="1.8" fill="#9aa6b0"/>' +
          '<circle cx="30" cy="8" r="1.8" fill="#9aa6b0"/>' +
          '</g>' +
          '<circle cx="30" cy="20" r="3.2" fill="#c9d4de"/>' +
          '</svg></div>' +
          '<div class="val">角度 <b id="v-servo">90</b>°</div>' +
          '<div class="val" id="v-servo-pin" style="font-size:10px;color:#9aa3af">引脚：P1（servo(1)）</div>' +
          '<div class="chip-row"><span class="chip-btn" data-servo="0">0°</span><span class="chip-btn" data-servo="90">90°</span>' +
          '<span class="chip-btn" data-servo="180">180°</span></div>';
      case 'ir':
        return '<div class="val">状态：<b id="v-ir">无障碍物</b></div>' +
          '<div class="chip-row"><span class="chip-btn" id="ir-toggle">放置 / 移开障碍物</span></div>';
      case 'heater':
        return '<div class="val">功率 <b id="v-heater">0</b>%</div>' + slider('heater', '加热功率', 0, 100, 0);
      case 'car':
        return '<canvas id="car-map" width="150" height="92" style="width:100%;max-width:150px;aspect-ratio:150/92;border:1px solid #dfe4ea;border-radius:6px;background:#f3faf5;cursor:crosshair" title="点击地图放置障碍物，右键障碍物移除"></canvas>' +
          '<div class="val">状态 <b id="v-car-state">停止</b>　左轮 <b id="v-car-l">0</b>　右轮 <b id="v-car-r">0</b>　方向 <b id="v-car-deg">90</b>°</div>' +
          '<div class="chip-row">' +
          [['f', '前进'], ['b', '后退'], ['l', '左转'], ['r', '右转'], ['s', '停止']].map(function (d) {
            return '<span class="chip-btn' + (d[0] === 's' ? ' on' : '') + '" data-car-dir="' + d[0] + '">' + d[1] + '</span>';
          }).join('') + '</div>' +
          slider('car', '车速', 0, 100, 60) +
          '<div class="chip-row"><span class="chip-btn" id="car-clear-obs">清除障碍物</span>' +
          '<span class="chip-btn" id="car-reset-pos">复位小车</span></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">左键放障碍物 / 右键移除 / 障碍 <b id="v-car-obs">0</b> 个 / 前方 <b id="v-car-dist">--</b> cm</div>';
      case 'motor':
        return '<div class="rotor-wrap"><svg viewBox="0 0 66 46" width="66" height="46">' +
          '<rect x="4" y="14" width="30" height="24" rx="5" fill="#5a6672"/>' +
          '<rect x="4" y="14" width="7" height="24" rx="3" fill="#48525c"/>' +
          '<rect x="34" y="23" width="10" height="5" fill="#9aa6b0"/>' +
          '<g transform="translate(50,25)">' +
          '<g class="motor-spin">' +
          [0, 90, 180, 270].map(function (a) {
            return '<path d="M0,0 Q9,-7 15,-2 Q9,4 0,0Z" fill="#8ecae6" transform="rotate(' + a + ')"/>';
          }).join('') +
          '</g><circle r="3.4" fill="#4a5560"/></g>' +
          '</svg></div>' +
          '<div class="val">状态 <b id="v-motor-state">停止</b>　转速 <b id="v-motor">0</b></div>' +
          '<div class="chip-row"><span class="chip-btn" data-motor="60">正转</span><span class="chip-btn" data-motor="-60">反转</span>' +
          '<span class="chip-btn on" data-motor="0">停止</span></div>';
      case 'pump':
        return '<div class="val">状态 <b id="v-pump">关闭</b>　功率 <b id="v-pump-p">0</b>%</div>' +
          slider('pump', '水泵功率', 0, 100, 0);
      case 'color':
        return '<div class="val">识别：<b id="v-color">红色</b></div>' +
          '<div class="chip-row">' +
          [['red', '红'], ['green', '绿'], ['blue', '蓝'], ['yellow', '黄'], ['purple', '紫'], ['white', '白'], ['black', '黑']]
            .map(function (p) { return '<span class="chip-btn" data-color="' + p[0] + '">' + p[1] + '</span>'; }).join('') +
          '</div>';
      case 'camera':
        /* 第二十四轮布局：左上角图标 + 右侧取景框 → 下方摄像头按钮 → 再下三大识别面板 */
        return '<div class="cam-wrap">' +
          /* ---- 第一层：左上角图标 + 右侧摄像头画面 ---- */
          '<div class="cam-top">' +
          '<div class="cam-logo" id="cam-logo" title="AI 摄像头">' + ZKB.deviceIcon(id, 56) + '</div>' +
          '<div class="cam-viewbox" id="cam-view" title="点击切换识别目标">' +
          '<div class="cam-screen" id="cam-fallback">' +
          '<span id="cam-label">人脸</span></div></div>' +
          '</div>' +
          /* ---- 第二层：摄像头按钮（状态提示并入按钮区，保持 .cam-wrap 只有三段） ---- */
          '<div class="cam-btns">' +
          '<span class="chip-btn primary" id="cam-shot">📸 拍照识别</span>' +
          '<span class="chip-btn" id="cam-real">📷 调用电脑摄像头</span>' +
          '<span class="chip-btn" id="cam-upload">🖼️ 上传图片</span>' +
          '<span class="chip-btn" id="cam-clear">✕ 清除画面</span>' +
          '<span class="cam-src" id="cam-real-st">未调用摄像头时使用模拟识别；也可上传图片模拟</span>' +
          '</div>' +
          /* ---- 第三层：文字识别 / 人脸识别 / 物体识别 ---- */
          '<div class="cam-panels">' +
          /* 文字识别 */
          '<div class="cam-panel" data-cam="ocr">' +
          '<div class="cam-sub">🔤 文字识别</div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-vmode="text">印刷文字</span>' +
          '<span class="chip-btn" data-vmode="number">印刷数字</span></div>' +
          '<div class="val">结果：<b id="v-vis-ocr">—</b></div>' +
          '</div>' +
          /* 人脸识别 */
          '<div class="cam-panel" data-cam="face">' +
          '<div class="cam-sub">😊 人脸识别</div>' +
          '<div class="chip-row"><span class="chip-btn" id="face-add">＋ 录入人脸</span>' +
          '<span class="chip-btn" id="face-verify">🔍 人脸验证</span></div>' +
          '<div class="face-list" id="face-list"></div>' +
          '<div class="val">姓名 <b id="v-face-name">—</b>　性别 <b id="v-face-gender">—</b></div>' +
          '<div class="val">简介 <b id="v-face-bio">—</b></div>' +
          '<div class="val">情绪 <b id="v-face-emo">—</b></div>' +
          '</div>' +
          /* 物体识别 */
          '<div class="cam-panel" data-cam="obj">' +
          '<div class="cam-sub">📦 物体识别</div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-vcat="car">车型</span>' +
          '<span class="chip-btn" data-vcat="animal">动物</span>' +
          '<span class="chip-btn" data-vcat="plant">植物</span>' +
          '<span class="chip-btn" data-vcat="dish">菜品</span>' +
          '<span class="chip-btn" data-vcat="fruit">果蔬</span></div>' +
          '<div class="val">结果：<b id="v-vis-obj">—</b></div>' +
          '<div class="val">置信度：<b id="v-vis-conf">—</b>%</div>' +
          '</div>' +
          '</div></div>';
      case 'mic':
        return '<div class="val">音量 <b id="v-mic">100</b></div>' +
          '<div class="chip-row"><span class="chip-btn" id="mic-burst">制造声音</span></div>' +
          slider('mic', '环境音量', 0, 4095, 100) +
          '<div class="chip-row"><span class="chip-btn" id="mic-real">🎙️ 调用电脑麦克风</span></div>' +
          '<div class="val" id="mic-real-st" style="font-size:10px;color:#9aa3af">未调用时使用「制造声音」按钮模拟</div>';
      case 'robot':
        return '<div class="val">巡线机器人（超声波 + AI 摄像头 + 语音）</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">已同步舞台「机器人」元素<br>' +
          '用「机器人」分类积木控制巡线 / 测距 / 识别</div>' +
          '<div class="chip-row"><span class="chip-btn" id="robot-go-stage">舞台出发 / 停止</span></div>';
      case 'traceCar':
        return '<div class="val">电机 左 <b id="v-tc-l">0</b>　右 <b id="v-tc-r">0</b></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-tc="f">前进</span><span class="chip-btn" data-tc="b">后退</span>' +
          '<span class="chip-btn" data-tc="l">左转</span><span class="chip-btn" data-tc="r">右转</span>' +
          '<span class="chip-btn" data-tc="s">停止</span></div>' +
          '<div class="chip-row"><span class="chip-btn" id="tc-auto">自动巡线：开</span></div>' +
          '<div class="val">循线 <b id="v-tc-line">离线</b>　前方 <b id="v-tc-dist">--</b> cm</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">自动巡线需在舞台上布置「赛道黑线」元素</div>';
      case 'lightExt':
        return '<div class="val">光照 <b id="v-light-ext">900</b></div>' + slider('light-ext', '光照强度', 0, 4095, 900);
      case 'soil':
        return '<div class="val">湿度 <b id="v-soil">2000</b></div>' + slider('soil', '土壤湿度', 0, 4095, 2000);
      case 'pm25':
        return '<div class="val">浓度 <b id="v-pm25">35</b> μg/m³</div>' + slider('pm25', 'PM2.5', 0, 250, 35);
      case 'baro':
        return '<div class="val">气压 <b id="v-baro">1013</b> hPa</div>' + slider('baro', '大气压', 950, 1050, 1013);
      case 'button':
        return '<div class="val">状态：<b id="v-btn">未按下</b></div>' +
          '<div class="chip-row"><span class="chip-btn" id="btn-press">按下 / 松开</span></div>';
      case 'fan':
        /* 第五十二轮：画面与读数并排（宽卡片里不再是「一个大圆 + 左下角两行字」） */
        return '<div class="ctrl-row">' +
          '<div class="fan-wrap"><svg viewBox="0 0 64 64" width="76" height="76">' +
          '<circle cx="32" cy="32" r="29" fill="none" stroke="#8794a3" stroke-width="2"/>' +
          '<circle cx="32" cy="32" r="20" fill="none" stroke="#a6b2c0" stroke-width="1.4"/>' +
          /* 第八十七轮：功率 0 时扇叶必须静止，初始不挂 spin，
             由 paintFan 按功率决定是否添加动画类 */
          '<g transform="translate(32,32)"><g class="fan-spin">' +
          [0, 120, 240].map(function (a) {
            return '<path d="M0,0 C0,-15 9,-21 13,-13 C16,-7 6,-2 0,0Z" fill="#5fb3d4" ' +
              'transform="rotate(' + a + ')"/>';
          }).join('') +
          '</g><circle r="4.6" fill="#3a414c"/></g>' +
          '</svg></div>' +
          '<div class="ctrl-col">' +
          '<div class="val">功率 <b id="v-fan">0</b>%</div>' +
          slider('fan', '风扇功率', 0, 100, 0) +
          '</div></div>';

      /* 第九十四轮：心率血氧模块（MAX30102）
         卡片上直接显示最近一次测量结果，并提供「模拟测量」按钮，
         不运行程序也能讲清「初始化 → 测量 → 读值」三步。 */
      case 'heartRate':
        return '<div class="val">心率 <b id="v-hr-bpm">0</b> BPM　血氧 <b id="v-hr-spo2">0</b> %</div>' +
          '<div class="val" id="v-hr-state" style="font-size:10px;color:#9aa3af">尚未测量（可运行「启动测量」积木）</div>' +
          '<div class="chip-row"><span class="chip-btn" id="hr-measure">▶ 模拟测量（30-60秒）</span></div>';

      /* —— 通讯网络 —— */
      case 'wifi':
        return '<div class="val">状态：<b id="v-wifi">未连接</b></div>' +
          '<div class="val" id="v-wifi-ssid" style="font-size:10px;color:#9aa3af">运行「连接 WiFi」积木后自动联网</div>' +
          '<div class="chip-row"><span class="chip-btn" id="wifi-toggle">模拟联网 / 断网</span></div>';
      case 'radio':
        return '<div class="val">频道 <b id="v-radio-g">7</b>　最后收到 <b id="v-radio-msg">—</b></div>' +
          '<input type="text" id="radio-in" value="你好" style="width:90px;font-size:11px;padding:2px 4px">' +
          '<div class="chip-row"><span class="chip-btn" id="radio-test">模拟收到广播</span></div>';
      case 'ntp':
        return '<div class="val">对时：<b id="v-ntp">未同步</b></div>' +
          '<div class="val" id="v-ntp-time" style="font-size:13px">— —</div>' +
          '<div class="chip-row"><span class="chip-btn" id="ntp-test">模拟对时成功</span></div>';
      case 'mqtt': {
        /* 第八十二轮：下拉只保留常用主题，可手动删除，积木订阅时自动追加，
           不再把 SIoT 全部主题一股脑塞进来。 */
        var mqttTopics = (state.net.mqtt.topicOptions ||
          ['DFRobot/Seifer', 'classroom/light']).slice();
        var curTopic = state.net.mqtt.topic || 'classroom/light';
        if (mqttTopics.indexOf(curTopic) < 0) mqttTopics.unshift(curTopic);
        var mqttOpts = mqttTopics.map(function (t) {
          var v = String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          return '<option value="' + v + '"' + (t === curTopic ? ' selected' : '') + '>' + v + '</option>';
        }).join('');
        /* 第八十一轮：布局改为「图标在左上角（card-head 小图标），功能全在下方」 */
        return '<div class="mqtt-top">' +
          '<div class="val">状态：<b id="v-mqtt">未连接</b></div>' +
          '<div class="val mqtt-lan">在线通道：<b id="v-mqtt-lan">本地模式</b></div>' +
          /* R82：客户端 / 订阅主题与下方参数重复，视觉上去掉；DOM 保留供旧脚本读取 */
          '<div class="mqtt-top-extra hidden">' +
          '<div class="val" id="v-mqtt-cid">客户端：—</div>' +
          '<div class="val mqtt-subs">订阅主题：<b id="v-mqtt-subs">—</b></div></div>' +
          '<div class="mqtt-log" id="v-mqtt-log"></div></div>' +
          '<div class="mqtt-grid">' +
          '<label class="mqtt-field">客户端ID<input type="text" id="mqtt-client" ' +
          'value="' + String(state.net.mqtt.clientId || '').replace(/"/g, '&quot;') + '"></label>' +
          '<label class="mqtt-field">服务器IP<input type="text" id="mqtt-server" ' +
          'placeholder="ws://… 或 127.0.0.1" value="' +
          String(state.net.mqtt.host || '').replace(/"/g, '&quot;') + '"></label>' +
          '<label class="mqtt-field">用户名<input type="text" id="mqtt-user" value="' +
          String(state.net.mqtt.user || '').replace(/"/g, '&quot;') + '"></label>' +
          '<label class="mqtt-field">密码<input type="text" id="mqtt-pwd" value="' +
          String(state.net.mqtt.pwd || '').replace(/"/g, '&quot;') + '"></label>' +
          '<label class="mqtt-field">主题<select id="mqtt-topic">' + mqttOpts + '</select>' +
          '<span class="mqtt-topic-del" id="mqtt-topic-del" title="删除当前主题">×</span></label>' +
          '<label class="mqtt-field">消息<input type="text" id="mqtt-msg" value="on"></label>' +
          '</div>' +
          '<div class="chip-row"><span class="chip-btn" id="mqtt-publish">▶ 发送消息</span>' +
          '<span class="chip-btn" id="mqtt-inject">↓ 模拟下发</span>' +
          '<span class="chip-btn" id="mqtt-save">保存参数</span>' +
          '<span class="chip-btn" id="mqtt-connect">连接</span>' +
          '<span class="chip-btn" id="mqtt-disconnect">断开</span>' +
          '<span class="chip-btn" id="mqtt-clear">清空记录</span></div>' +
          '<div class="mqtt-btn-tip">▶ 发送消息＝本板发布，同主题订阅者（含其它标签页）都能收到；' +
          '↓ 模拟下发＝外部服务器推一条消息给本板。两者方向相反，不会重复。<br>' +
          '同一 WiFi 下多台设备：填相同客户端ID / 服务器IP / 用户名 / 密码与主题，即可互发互收。</div>';
      }
      /* 第八十轮：掌控IOT 大卡 —— 同一局域网多个设备互传数据 */
      case 'iot': {
        /* 第八十一轮：主题名自动同步为「项目名称/设备名称」（如 DFRobot/Seifer） */
        var iotTopics = [];
        try {
          if (ZKB.SIoTConfig && ZKB.SIoTConfig.topicsOf) {
            iotTopics = ZKB.SIoTConfig.topicsOf().filter(function (t) { return t.indexOf('/') >= 0; });
          }
        } catch (e) { }
        if (state.net.iot && state.net.iot.topic && iotTopics.indexOf(state.net.iot.topic) < 0) {
          iotTopics.unshift(state.net.iot.topic);
        }
        if (!iotTopics.length) iotTopics = ['classroom/light'];
        var defTopic = iotTopics[0];
        var iotOpts = iotTopics.map(function (t) {
          var v = String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          return '<option value="' + v + '">' + v + '</option>';
        }).join('');
        return '<div class="iot-sim-head"><b>掌控IOT · 局域网数据互通</b>' +
          '<span class="iot-lan">在线通道：<b id="v-iot-lan">本地模式</b></span>' +
          '<span id="v-iot-count">设备 1 台</span></div>' +
          '<div class="iot-sim-peers" id="v-iot-peers"></div>' +
          '<div class="mqtt-grid">' +
          '<label class="mqtt-field">设备名<input type="text" id="iot-sim-name" value="掌控板A"></label>' +
          '<label class="mqtt-field">主题<select id="iot-sim-topic">' + iotOpts + '</select></label>' +
          '<label class="mqtt-field">消息<input type="text" id="iot-sim-msg" value="on"></label>' +
          '</div>' +
          '<div class="chip-row"><span class="chip-btn" id="iot-sim-send">发送给局域网设备</span>' +
          '<span class="chip-btn" id="iot-sim-clear">清空记录</span></div>' +
          '<div class="mqtt-log" id="v-iot-log"></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '主题自动同步为「项目名称/设备名称」；同一 WiFi 下多台设备填相同 client_id / user / password ' +
          '并订阅同一主题，即可互发互收（在线通道自动连接，断网时本机标签页仍可互通）</div>';
      }
      /* 第六十一轮：画笔卡片 —— 实时显示「颜色 / 粗细 / 落笔状态」 */
      case 'pen':
        return '<div class="pen-state">' +
          '<span class="pen-swatch" id="v-pen-swatch" title="当前笔色"></span>' +
          '<div class="pen-readouts">' +
          '<div class="val">颜色 <b id="v-pen-hex">#0000ff</b></div>' +
          '<div class="val">粗细 <b id="v-pen-size">1</b> px　状态 <b id="v-pen-down">抬笔</b></div>' +
          '<div class="pen-holder" id="v-pen-holder">跟随：—</div>' +
          '</div></div>' +
          '<div class="chip-row"><span class="chip-btn" id="pen-clear">全部擦除</span></div>';
      case 'ble':
        return '<div class="val">蓝牙：<b id="v-ble">未开启</b></div>' +
          '<div class="val" id="v-ble-name" style="font-size:10px;color:#9aa3af">运行「开启蓝牙键盘」积木后出现</div>' +
          '<div class="chip-row"><span class="chip-btn" id="ble-toggle">模拟连接 / 断开</span></div>' +
          '<div class="val" id="v-ble-keys" style="font-size:10px;color:#9aa3af;margin-top:4px">最近按键：—</div>';
      case 'asr':
        return '<div class="val">识别到：<b id="v-asr">开灯</b></div>' +
          '<div class="chip-row">' +
          [['开灯', 0], ['关灯', 1], ['开风扇', 2], ['关风扇', 3], ['播放音乐', 4], ['停止', 5]]
            .map(function (p) { return '<span class="chip-btn" data-asr="' + p[0] + '">' + p[0] + '</span>'; }).join('') +
          '</div>';
      case 'weather':
        return '<div class="wx-top">' +
          '<div class="wx-city-line">' +
          '<b id="v-weather-city">北京</b>' +
          '<span class="wx-src" id="v-weather-src">未查询</span>' +
          '<span class="chip-btn" id="wx-refresh" title="重新联网查询">↻ 刷新</span>' +
          '</div>' +
          /* 六项数据区（与天气积木的六个取值一一对应） */
          '<div class="wx-grid" id="wx-grid">' +
          [['text', '天气现象', '—'], ['high', '最高温', '—'], ['low', '最低温', '—'],
          ['humidity', '湿度', '—'], ['wind', '风向', '—'], ['windLevel', '风力', '—']]
            .map(function (p) {
              return '<div class="wx-cell" data-wx="' + p[0] + '">' +
                '<span class="wx-k">' + p[1] + '</span>' +
                '<span class="wx-v" id="wx-' + p[0] + '">' + p[2] + '</span></div>';
            }).join('') +
          '</div>' +
          '<div class="val" id="v-weather-now">点击城市查询真实天气；无网络时按月份模拟</div>' +
          '</div>' +
          /* 城市库：内置 + 手动添加 */
          '<div class="wx-citybox">' +
          '<div class="wx-sub">城市库（点击查询）</div>' +
          '<div class="wx-cities" id="wx-cities"></div>' +
          '<div class="wx-add">' +
          '<input type="text" id="wx-new" placeholder="输入城市名，如：成都" maxlength="12">' +
          '<span class="chip-btn primary" id="wx-add-btn">＋ 添加城市</span>' +
          '<span class="wx-hint" id="wx-msg">点击 × 可移除手动添加的城市</span>' +
          '</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '数据已同步到积木「城市 □ 的天气 □」，六个选项对应上方六项</div>' +
          '</div>';
      /* ---------- 第二十九轮：八年级新增硬件 ---------- */
      case 'magnetic':
        return '<div class="val">方位角 <b id="v-mag">0</b> °（0=正北 90=正东）</div>' +
          slider('mag', '磁场方位角', 0, 359, 0) +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-magdir="0">正北</span>' +
          '<span class="chip-btn" data-magdir="90">正东</span>' +
          '<span class="chip-btn" data-magdir="180">正南</span>' +
          '<span class="chip-btn" data-magdir="270">正西</span>' +
          '<span class="chip-btn" id="mag-cal">校准</span>' +
          '<span class="chip-btn" id="mag-peel">去皮</span>' +
          '</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">提示：先点「校准」，再转动板子测方位角</div>';
      case 'gps':
        return '<div class="val">状态：<b id="v-gps">未定位</b>　卫星 <b id="v-gps-n">0</b> 颗</div>' +
          '<div class="val" id="v-gps-loc" style="font-size:11px">经度 —　纬度 —　海拔 —</div>' +
          '<div class="val" id="v-gps-time" style="font-size:10px;color:#9aa3af">UTC —</div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" id="gps-search">模拟搜星（8 颗）</span>' +
          '<span class="chip-btn" id="gps-lost">丢失信号</span>' +
          '</div>' +
          /* 第三十三轮：调用电脑真实定位 */
          '<div class="chip-row">' +
          '<span class="chip-btn primary" id="gps-real" title="调用浏览器 Geolocation API，取电脑/手机的实际位置">' +
          '📍 用电脑定位（真实数据）</span>' +
          '</div>' +
          '<div class="val" id="gps-real-info" style="font-size:10px;color:#9aa3af"></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '真实模块要 outdoors 才能搜到星，室内基本无信号。<br>' +
          '「用电脑定位」需用 http://localhost 打开页面并允许定位权限。</div>';
      case 'rfid':
        return '<div class="val">已读卡号：<b id="v-rfid">—</b></div>' +
          '<div class="val" id="v-rfid-pins" style="font-size:10px;color:#9aa3af">SDA=P1　SCL=P0</div>' +
          '<div class="chip-row" id="rfid-cards">' +
          [['1380013800', '卡A'], ['1380013801', '卡B'], ['1380013802', '卡C']]
            .map(function (p) { return '<span class="chip-btn" data-rfid="' + p[0] + '">' + p[1] + '</span>'; }).join('') +
          '</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">点击卡片即模拟刷卡；「扫描」积木会读出卡号</div>';
      case 'speech2':
        return '<div class="val">识别到：<b id="v-asr2">—</b></div>' +
          '<div class="chip-row">' +
          [['开灯', 0], ['关灯', 1], ['开风扇', 2], ['关风扇', 3], ['停止', 4]]
            .map(function (p) { return '<span class="chip-btn" data-asr2="' + p[0] + '">' + p[0] + '</span>'; }).join('') +
          '</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">离线识别模块不联网，只能识别这几条固定指令</div>';
      case 'qrcode':
        return '<div class="val">二维码内容：<b id="v-qr">—</b></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '积木「屏幕生成二维码」会把内容画到OLED 上，扫码枪可真读</div>';

      /* ============================================================
       * 第五十轮：补齐原来只有图标、没有任何可视化的执行器 / 传感器
       *
       * 之前 ledModule / relay / pir / mp3 / tracker / powerMeter /
       * gravity / angle / irTx / irRx 在 cardCtrl 里都落到 default，
       * 卡片上只剩一个图标 —— 程序把 LED 调到 100% 也完全看不出来，
       * 舞台那边虽然会亮，但学生分不清「是程序生效了还是本来就这样」。
       * 这里给每块都补上「看得见的输出」，并在 visualLoop 里实时同步。
       * ============================================================ */

      /* LED 模块：灯珠 + 光晕 + 亮度滑杆 + 快捷档位 */
      case 'ledModule':
        return '<div class="ctrl-row"><div class="led-sim">' +
          '<svg viewBox="0 0 120 78" width="100%" height="78" preserveAspectRatio="xMidYMid meet">' +
          '<ellipse id="led-glow" cx="60" cy="46" rx="26" ry="26" fill="#ffd24a" opacity="0"/>' +
          '<rect x="14" y="34" width="92" height="26" rx="5" fill="#2b3038" ' +
          'stroke="#454f5a" stroke-width="1.4"/>' +
          '<circle id="led-base" cx="60" cy="47" r="10.6" fill="#0b0e11" ' +
          'stroke="#5a5040" stroke-width="1.4"/>' +
          '<circle id="led-lens" cx="60" cy="47" r="8.2" fill="#3a3126"/>' +
          '<circle id="led-hot" cx="60" cy="47" r="3.4" fill="#fff" opacity="0"/>' +
          '</svg></div>' +
          /* 第五十二轮：画面与读数左右并排（ctrl-row 窄的时候自动折成上下），
             原来六行竖排把卡片顶到 240px 高，比同区的宽卡片高出 90px */
          '<div class="ctrl-col">' +
          '<div class="val">亮度 <b id="v-led">60</b>%　<b id="v-led-on">点亮</b></div>' +
          slider('led', '亮度', 0, 100, 60) +
          '</div></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-led="0">关灯</span>' +
          '<span class="chip-btn" data-led="50">50%</span>' +
          '<span class="chip-btn" data-led="100">全亮</span>' +
          '</div>' +
          '<div class="val tip">运行后灯珠实时变化，舞台台灯同步变亮</div>';

      /* 数字继电器：触点状态 + 指示灯 */
      case 'relay':
        return '<div class="val">触点 <b id="v-relay">断开</b></div>' +
          '<div class="relay-box">' +
          '<span class="relay-led" id="relay-led"></span>' +
          '<span class="relay-txt" id="relay-txt">常开触点断开</span></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-relay="1">吸合</span>' +
          '<span class="chip-btn" data-relay="0">断开</span></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '程序打开继电器时，舞台上的「电器」同步通电</div>';

      /* 人体红外：有人 / 无人 + 触发次数 */
      case 'pir':
        return '<div class="val">状态：<b id="v-pir">无人</b>　触发 <b id="v-pir-n">0</b> 次</div>' +
          /* 第五十二轮：雷达条里补上文字，否则宽卡片中间只有一个小圆点，空得很 */
          '<div class="pir-radar" id="pir-radar"><span class="pir-dot"></span>' +
          '<span class="pir-txt" id="pir-txt">感应范围内无人</span></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" id="pir-toggle">有人经过 / 无人</span>' +
          '<span class="chip-btn" id="pir-reset">计数清零</span></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          'PIR 只能判断「有人 / 无人」，测不出距离</div>';

      /* MP3 模块：音量 + 曲目 + 播放状态 + 播放模式（第一百零六轮） */
      case 'mp3':
        return '<div class="val">音量 <b id="v-mp3-vol">15</b>/30　<b id="v-mp3-st">停止</b></div>' +
          '<div class="val">曲目 <b id="v-mp3-name">—</b>　<b id="v-mp3-song"></b></div>' +
          '<div class="val">模式 <b id="v-mp3-mode">单曲不循环</b></div>' +
          slider('mp3', '音量', 0, 30, 15) +
          '<div class="chip-row">' +
          '<span class="chip-btn" data-mp3="play">▶ 播放第1首</span>' +
          '<span class="chip-btn" data-mp3="next">⏭ 下一首</span>' +
          '<span class="chip-btn" data-mp3="stop">■ 停止</span></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '仿真用电脑扬声器 / 音箱发声，曲目取自「素材 → 音乐素材」</div>';

      /* 五路巡线传感器：5 个探针的压线状态 */
      case 'tracker':
        return '<div class="val">压线 <b id="v-trk-n">1</b> / 5 路</div>' +
          '<div class="trk-row" id="trk-row">' +
          ['L2', 'L1', 'C', 'R1', 'R2'].map(function (k) {
            return '<span class="trk-dot" data-trk="' + k + '" title="' + k + '">' + k + '</span>';
          }).join('') + '</div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" id="trk-center">回到中线</span></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '深色 = 该路压在黑线上。小车在赛道上行驶时实时变化</div>';

      /* 数字功率计：电压 / 电流 / 功率 */
      case 'powerMeter':
        return '<div class="val">电压 <b id="v-pw-v">5.00</b> V　电流 <b id="v-pw-a">0.12</b> A</div>' +
          '<div class="val">功率 <b id="v-pw-w">0.60</b> W</div>' +
          slider('pw', '负载电流(mA)', 0, 500, 120) +
          '<div class="val" style="font-size:10px;color:#9aa3af">拖动改变电流，功率 = 电压 × 电流</div>';

      /* AS7341 颜色传感器：RGB 分量 + 亮度 */
      case 'gravity':
        return '<div class="val">R <b id="v-gr-r">120</b>　G <b id="v-gr-g">200</b>　B <b id="v-gr-b">240</b></div>' +
          '<div class="val">环境亮度 <b id="v-gr-l">560</b></div>' +
          '<div class="chip-row" id="gr-swatches"></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">点色块切换被测物体的颜色</div>';

      /* 角度传感器：角度 + 快捷档位 */
      case 'angle':
        /* 第五十二轮：表盘与读数并排；四个快捷角度挪到滑杆下面一行，整体降了约 50px */
        return '<div class="ctrl-row">' +
          '<div class="ang-dial"><span class="ang-needle" id="ang-needle"></span></div>' +
          '<div class="ctrl-col">' +
          '<div class="val">角度 <b id="v-ang">45</b>°</div>' +
          slider('ang', '旋转角度', 0, 300, 45) +
          '</div></div>' +
          '<div class="chip-row">' +
          [0, 90, 180, 300].map(function (a) {
            return '<span class="chip-btn" data-ang="' + a + '">' + a + '°</span>';
          }).join('') + '</div>';

      /* 红外发射：最近发出的码值 */
      case 'irTx':
        return '<div class="val">最近发出：<b id="v-irtx">—</b></div>' +
          '<div class="chip-row">' +
          ['0x0C', '0x18', '0x5E'].map(function (c) {
            return '<span class="chip-btn" data-irtx="' + c + '">' + c + '</span>';
          }).join('') + '</div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '同时添加「红外接收模块」才能收到自己发的码</div>';

      /* 红外接收：最近收到的码值 */
      case 'irRx':
        return '<div class="val">最近收到：<b id="v-irrx">—</b></div>' +
          '<div class="chip-row">' +
          '<span class="chip-btn" id="irrx-inject">模拟收到 0x0C</span></div>' +
          '<div class="val" style="font-size:10px;color:#9aa3af">' +
          '也可以点「红外遥控器」卡片的方向键</div>';
      default: return '';
    }
  }
  function setTxt(card, id, v) {
    var el = card.querySelector('#' + id);
    if (el) el.textContent = v;
  }
  /* 第七十三轮：ML5 卡片只负责结果文字 —— 取景框由 js/ml5.js 直接画 */
  function paintMl5Card(card) {
    if (!ZKB.Ml5 || !card) return;
    var s = ZKB.Ml5._state(1) || {};
    var txt = '（未启动）';
    if (s.knn && s.knn.running && s.knn.label) {
      txt = 'KNN：' + s.knn.label + '（' + s.knn.conf + '）';
    } else if (s.rec && s.rec.name) {
      txt = '人脸：' + s.rec.name + '（' + s.rec.conf + '）';
    } else if (s.knn && s.knn.samples && s.knn.samples.length) {
      txt = 'KNN 已采集 ' + s.knn.samples.length + ' 个样本';
    } else if (s.obj && s.obj.on && s.obj.label) {
      txt = '物体：' + s.obj.label;
    } else if (s.pose && s.pose.on) {
      txt = '姿态追踪中（17 个关键点）';
    } else if (s.face && s.face.on) {
      txt = '检测到 ' + ((s.face.faces || []).length) + ' 张脸';
    }
    setTxt(card, 'v-ml5-result', txt);
    try { if (ZKB.Ml5._paintCard) ZKB.Ml5._paintCard(); } catch (e) { }
  }
  /* 第六十八轮：step 可选，溶解氧需要 0.1 mg/L 的小数精度 */
  function slider(id, label, min, max, val, step) {
    return '<label style="font-size:10px;color:#9aa3af">' + label +
      '<input type="range" id="sl-' + id + '" min="' + min + '" max="' + max +
      '" step="' + (step || 1) + '" value="' + val + '"></label>';
  }

  /* ---------------- 颜色卡片预设 ---------------- */
  var COLOR_PRESETS = {
    red: { r: 255, g: 30, b: 30, c: 315, label: '红色' },
    green: { r: 30, g: 230, b: 60, c: 320, label: '绿色' },
    blue: { r: 40, g: 70, b: 255, c: 330, label: '蓝色' },
    yellow: { r: 250, g: 220, b: 40, c: 470, label: '黄色' },
    purple: { r: 190, g: 40, b: 220, c: 300, label: '紫色' },
    white: { r: 250, g: 250, b: 250, c: 760, label: '白色' },
    black: { r: 15, g: 15, b: 18, c: 25, label: '黑色' }
  };
  /* 第八十九轮：颜色预设供舞台模式的颜色传感器参数卡复用，
     保证虚拟仿真与舞台点选的是同一套红/绿/蓝/黄/紫/白/黑。 */
  ZKB.COLOR_PRESETS = COLOR_PRESETS;
  var CAM_TARGETS = [['face', '人脸'], ['person', '行人'], ['object', '物体'], ['color', '颜色'], ['qrcode', '二维码']];

  /* ---------- AI 摄像头辅助 ---------- */
  function camEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 人脸录入对话框：支持「上传人脸图片」与「摄像头拍照」两种取材方式，
     再填姓名 / 性别 / 简介，确认后回调 onSave(name, gender, bio, imgDataUrl)。*/
  function openFaceDialog(onSave) {
    var old = document.getElementById('face-dlg');
    if (old) old.parentNode.removeChild(old);
    var wrap = document.createElement('div');
    wrap.id = 'face-dlg';
    wrap.className = 'face-dlg';
    wrap.innerHTML =
      '<div class="face-dlg-box">' +
      '<div class="face-dlg-title">录入人脸信息</div>' +
      '<div class="face-dlg-shot" id="fd-prev"><span>还没有人脸照片<br>请上传图片或用摄像头拍照</span></div>' +
      '<div class="chip-row">' +
      '<label class="chip-btn primary">📁 上传人脸图片<input type="file" id="fd-file" accept="image/*" hidden></label>' +
      '<span class="chip-btn" id="fd-shoot">📷 摄像头拍照</span>' +
      '<span class="chip-btn" id="fd-clear">清除</span>' +
      '</div>' +
      '<div class="fd-row"><label>姓名</label><input type="text" id="fd-name" placeholder="如：张小明" maxlength="12"></div>' +
      '<div class="fd-row"><label>性别</label>' +
      '<select id="fd-gender"><option value="male">男</option><option value="female">女</option></select></div>' +
      '<div class="fd-row"><label>简介</label><input type="text" id="fd-bio" placeholder="如：三年级二班班长" maxlength="30"></div>' +
      '<div class="chip-row" style="justify-content:flex-end;margin-top:8px">' +
      '<span class="chip-btn" id="fd-cancel">取消</span>' +
      '<span class="chip-btn primary" id="fd-ok">保存人脸</span>' +
      '</div></div>';
    document.body.appendChild(wrap);
    var img = '';
    var prev = wrap.querySelector('#fd-prev');
    function setImg(src) {
      img = src || '';
      prev.innerHTML = img
        ? '<img src="' + img + '" alt="人脸">'
        : '<span>还没有人脸照片<br>请上传图片或用摄像头拍照</span>';
    }
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    function close() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    wrap.querySelector('#fd-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { setImg(String(rd.result)); };
      rd.readAsDataURL(f);
    });
    wrap.querySelector('#fd-shoot').addEventListener('click', function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        ZKB.toast && ZKB.toast('当前环境不支持调用摄像头，可改用「上传人脸图片」');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: true }).then(function (st) {
        var v = document.createElement('video');
        v.autoplay = true; v.muted = true; v.setAttribute('playsinline', '');
        v.srcObject = st;
        v.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:6px';
        prev.innerHTML = ''; prev.appendChild(v);
        var shoot = wrap.querySelector('#fd-shoot');
        shoot.textContent = '✔ 拍下这张';
        shoot.onclick = function () {
          var cv = document.createElement('canvas');
          cv.width = 96; cv.height = 72;
          cv.getContext('2d').drawImage(v, 0, 0, 96, 72);
          var keep = cv.toDataURL('image/jpeg', 0.6);
          st.getTracks().forEach(function (t) { t.stop(); });
          setImg(keep);
          shoot.textContent = '📷 重拍';
          shoot.onclick = null;
          shoot.onclick = function () { close(); openFaceDialog(onSave); };
        };
      }).catch(function () {
        ZKB.toast && ZKB.toast('无法调用摄像头，可改用「上传人脸图片」');
      });
    });
    wrap.querySelector('#fd-clear').addEventListener('click', function () { setImg(''); });
    wrap.querySelector('#fd-cancel').addEventListener('click', close);
    wrap.querySelector('#fd-ok').addEventListener('click', function () {
      var nm = wrap.querySelector('#fd-name').value.trim();
      if (!nm) { ZKB.toast && ZKB.toast('请填写姓名'); return; }
      onSave(nm, wrap.querySelector('#fd-gender').value,
        wrap.querySelector('#fd-bio').value.trim(), img);
      close();
    });
  }

  /* ============================================================
   * 真实硬件调用（第十三轮）
   *   AI 摄像头 → 申请调用电脑摄像头，采集画面做主色识别
   *   板载麦克风 → 申请调用电脑麦克风，以真实音量作为读数
   *   调用失败 / 不支持时回退为虚拟模拟数据
   * ============================================================ */
  var CAM_COLOR_NAMES = [
    ['红色', 230, 50, 50], ['橙色', 240, 150, 40], ['黄色', 235, 215, 60],
    ['绿色', 60, 175, 80], ['青色', 60, 195, 195], ['蓝色', 60, 110, 225],
    ['紫色', 150, 80, 195], ['白色', 232, 232, 232], ['黑色', 38, 38, 42]
  ];
  function nearestColorName(r, g, b) {
    var best = '物体', bd = Infinity;
    CAM_COLOR_NAMES.forEach(function (c) {
      var d = (c[1] - r) * (c[1] - r) + (c[2] - g) * (c[2] - g) + (c[3] - b) * (c[3] - b);
      if (d < bd) { bd = d; best = c[0]; }
    });
    return best;
  }

  /* ---- AI 摄像头画面装载辅助 ----
     三种取景来源（电脑摄像头 / 上传图片 / 模拟）都归到setView，
     保证识别逻辑只读DV.realBrightness / DV.realHue，不必关心画面从哪来。*/

  /* 在取景框里放一个<img>（上传图片用） */
  function setViewImg(card, src, label) {
    var view = card.querySelector('#cam-view');
    if (!view) return;
    view.querySelectorAll('img,video').forEach(function (n) { n.parentNode.removeChild(n); });
    var fb = card.querySelector('#cam-fallback');
    if (fb) fb.style.display = 'none';
    var im = document.createElement('img');
    im.src = src;
    im.alt = label || '画面';
    view.appendChild(im);
  }

  /* 从一张已加载的图片抽取平均色/亮度，写入 DV 并回显主色 */
  function analyzeImg(DV, img) {
    try {
      var cv = document.createElement('canvas');
      cv.width = 32; cv.height = 18;
      var cx = cv.getContext('2d');
      cx.drawImage(img, 0, 0, 32, 18);
      var dd = cx.getImageData(0, 0, 32, 18).data;
      var r = 0, g = 0, b = 0, n = 0;
      for (var i = 0; i < dd.length; i += 4) { r += dd[i]; g += dd[i + 1]; b += dd[i + 2]; n++; }
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
      DV.realHue = [r, g, b];
      DV.realBrightness = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      DV.real = true;
      DV.srcKind = 'upload';
      DV.target = 'color';
      DV.label = nearestColorName(r, g, b);
      return true;
    } catch (e) { return false; }
  }

  /* ---- AI 摄像头：调用电脑摄像头 ---- */
  function startRealCamera(id, card) {
    var DV = state.devices[id];
    if (!DV) return;
    if (DV._realStream) { stopRealCamera(id, card); return; }
    var stEl = card && card.querySelector('#cam-real-st');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (stEl) stEl.textContent = '不支持调用摄像头，可改用「上传图片」模拟';
      ZKB.toast && ZKB.toast('当前环境不支持调用电脑摄像头，可用「上传图片」模拟');
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: true }).then(function (stream) {
      DV._realStream = stream;
      var view = card.querySelector('#cam-view');
      var fb = card.querySelector('#cam-fallback');
      if (fb) fb.style.display = 'none';
      var v = document.createElement('video');
      v.autoplay = true; v.muted = true;
      v.setAttribute('playsinline', '');
      v.srcObject = stream;
      if (view) view.appendChild(v);
      DV._realVideo = v;
      DV.srcKind = 'cam';
      if (stEl) stEl.textContent = '📷 已调用电脑摄像头：识别画面主色与亮度';
      var btn = card.querySelector('#cam-real');
      if (btn) btn.textContent = '🔴 停用摄像头';
      /* 每 0.6s 抽帧计算平均色 → 识别为主色名称 */
      var cv = document.createElement('canvas');
      cv.width = 32; cv.height = 18;
      var cx2 = cv.getContext('2d');
      DV._realTimer = setInterval(function () {
        try {
          cx2.drawImage(v, 0, 0, 32, 18);
          var dd = cx2.getImageData(0, 0, 32, 18).data;
          var r = 0, g = 0, b = 0, n = 0;
          for (var i = 0; i < dd.length; i += 4) { r += dd[i]; g += dd[i + 1]; b += dd[i + 2]; n++; }
          r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
          DV.target = 'color';
          DV.label = nearestColorName(r, g, b);
          /* 记录平均亮度，供 AI 视觉的文字识别 / 情绪识别使用 */
          DV.realBrightness = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          DV.real = true;
        } catch (e) { /* 忽略抽帧失败 */ }
      }, 600);
      ZKB.toast && ZKB.toast('已调用电脑摄像头，实时采集画面');
    }).catch(function () {
      if (stEl) stEl.textContent = '摄像头不可用，可用「上传图片」模拟';
      ZKB.toast && ZKB.toast('无法调用电脑摄像头（未授权或不存在），可用「上传图片」模拟');
    });
  }

  /* ---- AI 摄像头：上传图片模拟摄像头 ----
     上传后从图片里取平均色与平均亮度，等效于「摄像头拍到了一张这样的画面」，
     文字识别的置信度、人脸情绪、物体主色匹配都会跟着这张图走。*/
  function uploadCameraImage(id, card, file) {
    var DV = state.devices[id];
    if (!DV || !file) return;
    if (!/^image\//.test(file.type || '')) {
      ZKB.toast && ZKB.toast('请选择图片文件（jpg / png / bmp…）');
      return;
    }
    var rd = new FileReader();
    rd.onload = function () {
      var src = String(rd.result || '');
      if (!src) return;
      /* 先放图，再等解码完成抽帧（img.onload 才能拿到像素，file:// 下 canvas 才不脏）*/
      var im = new Image();
      im.onload = function () {
        setViewImg(card, src, '上传的画面');
        if (!analyzeImg(DV, im)) {
          ZKB.toast && ZKB.toast('这张图片无法读取像素，已按模拟识别处理');
        }
        var stEl = card.querySelector('#cam-real-st');
        var info = '🖼️ 已上传图片（' + (file.name || '未命名') + '）：' +
          (DV.label || '主色未知') +
          '，亮度 ' + (DV.realBrightness == null ? '—' : DV.realBrightness);
        if (stEl) stEl.textContent = info;
        ZKB.log && ZKB.log('AI 摄像头·上传图片模拟：' + info, 'log-sim');
        ZKB.toast && ZKB.toast('已用上传的图片模拟摄像头画面');
        /* 画面已就绪，顺手跑一次当前选中的识别，让卡片立刻有结果 */
        var shot = card.querySelector('#cam-shot');
        if (shot) shot.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      };
      im.onerror = function () { ZKB.toast && ZKB.toast('图片解码失败，请换一张试试'); };
      im.src = src;
    };
    rd.readAsDataURL(file);
  }

  /* 清除画面，回到纯模拟识别 */
  function clearCameraView(id, card) {
    var DV = state.devices[id];
    if (DV) {
      DV.real = false;
      DV.realHue = null;
      DV.realBrightness = null;
      DV.srcKind = 'sim';
      if (DV._vision) DV._vision = null;
    }
    if (card) {
      var view = card.querySelector('#cam-view');
      if (view) view.querySelectorAll('img,video').forEach(function (n) { n.parentNode.removeChild(n); });
      var fb = card.querySelector('#cam-fallback');
      if (fb) fb.style.display = '';
      var stEl = card.querySelector('#cam-real-st');
      if (stEl) stEl.textContent = '未调用摄像头时使用模拟识别；也可上传图片模拟';
    }
  }
  function stopRealCamera(id, card) {
    var DV = state.devices[id];
    if (!DV) return;
    if (DV._realTimer) { clearInterval(DV._realTimer); DV._realTimer = null; }
    if (DV._realStream) {
      DV._realStream.getTracks().forEach(function (t) { t.stop(); });
      DV._realStream = null;
    }
    if (DV._realVideo && DV._realVideo.parentNode) {
      DV._realVideo.parentNode.removeChild(DV._realVideo);
    }
    DV._realVideo = null;
    DV.real = false;
    /* 若当前画面来自上传图片，一并清掉，回到纯模拟 */
    if (DV.srcKind === 'upload') {
      DV.srcKind = 'sim';
      DV.realHue = null;
      DV.realBrightness = null;
    }
    if (card) {
      var fb = card.querySelector('#cam-fallback');
      if (fb) fb.style.display = '';
      var stEl = card.querySelector('#cam-real-st');
      if (stEl) stEl.textContent = '未调用摄像头时使用模拟识别；也可上传图片模拟';
      var btn = card.querySelector('#cam-real');
      if (btn) btn.textContent = '📷 调用电脑摄像头';
    }
  }

  /* ---- 板载麦克风：调用电脑麦克风（真实音量优先） ---- */
  var realMic = { on: false, stream: null, ctx: null, timer: null };
  function toggleRealMic() {
    var stEl = document.getElementById('sp-mic-real-st');
    var btn = document.getElementById('sp-mic-real');
    if (realMic.on) { stopRealMic(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (stEl) stEl.textContent = '当前：模拟数据（不支持调用麦克风）';
      ZKB.toast && ZKB.toast('当前环境不支持调用电脑麦克风，以虚拟仿真数据为准');
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      var src = ctx.createMediaStreamSource(stream);
      var an = ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      var buf = new Uint8Array(an.fftSize);
      realMic.on = true;
      realMic.stream = stream;
      realMic.ctx = ctx;
      state.micRealOn = true;
      state.randomMode.sound = false;   // 真实麦克风优先，关闭随机仿真
      realMic.timer = setInterval(function () {
        an.getByteTimeDomainData(buf);
        var sum = 0;
        for (var i = 0; i < buf.length; i++) {
          var d = (buf[i] - 128) / 128;
          sum += d * d;
        }
        var rms = Math.sqrt(sum / buf.length);            // 0..1
        var v = Math.round(Math.min(1, rms * 3.2) * 4095); // 映射到 0..4095
        state.sound = v;
        bus.emit('sensor_sound', v);
        var panel = document.getElementById('sensor-panel');
        if (panel && !panel.classList.contains('hidden')) syncPanelUI();
      }, 100);
      if (stEl) stEl.textContent = '当前：电脑麦克风（实际音量）';
      if (btn) btn.textContent = '🔴 停用电脑麦克风';
      ZKB.toast && ZKB.toast('已调用电脑麦克风，以实际音量为准');
    }).catch(function () {
      if (stEl) stEl.textContent = '当前：模拟数据（麦克风不可用）';
      ZKB.toast && ZKB.toast('无法调用电脑麦克风，以虚拟仿真中的模拟数据为准');
    });
  }
  function stopRealMic() {
    if (realMic.timer) { clearInterval(realMic.timer); realMic.timer = null; }
    if (realMic.stream) {
      realMic.stream.getTracks().forEach(function (t) { t.stop(); });
      realMic.stream = null;
    }
    if (realMic.ctx && realMic.ctx.close) { realMic.ctx.close(); }
    realMic.ctx = null;
    realMic.on = false;
    state.micRealOn = false;
    var stEl = document.getElementById('sp-mic-real-st');
    var btn = document.getElementById('sp-mic-real');
    if (stEl) stEl.textContent = '当前：模拟数据';
    if (btn) btn.textContent = '🎙️ 使用电脑麦克风';
  }

  /* ---- 拓展库「麦克风」设备：调用电脑麦克风收录声音（第十四轮） ----
     真实音量优先写入该设备的读数（zk_mic 积木读取），
     并同步卡片显示；不支持 / 未授权时回退为「制造声音」按钮 + 滑杆模拟。 */
  var extMic = { on: false, stream: null, ctx: null, timer: null, devId: null };
  function toggleExtMic(id, card) {
    var DV = state.devices[id];
    if (!DV) return;
    if (extMic.on) { stopExtMic(card); return; }
    var stEl = card && card.querySelector('#mic-real-st');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (stEl) stEl.textContent = '不支持调用麦克风，使用「制造声音」模拟';
      ZKB.toast && ZKB.toast('当前环境不支持调用电脑麦克风，可使用「制造声音」按钮模拟声音大小');
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      var src = ctx.createMediaStreamSource(stream);
      var an = ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      var buf = new Uint8Array(an.fftSize);
      extMic.on = true;
      extMic.stream = stream;
      extMic.ctx = ctx;
      extMic.devId = id;
      extMic.timer = setInterval(function () {
        an.getByteTimeDomainData(buf);
        var sum = 0;
        for (var i = 0; i < buf.length; i++) {
          var d = (buf[i] - 128) / 128;
          sum += d * d;
        }
        var rms = Math.sqrt(sum / buf.length);             // 0..1
        var v = Math.round(Math.min(1, rms * 3.2) * 4095); // 映射到 0..4095
        DV.v = v;                                          // zk_mic 积木读取此值
        /* 同步卡片显示（虚拟仿真中正确显示实时音量） */
        var out = card && card.querySelector('#v-mic');
        if (out) out.textContent = v;
        var sl = card && card.querySelector('#sl-mic');
        if (sl) sl.value = v;
        bus.emit('sensor_mic', v);
      }, 100);
      if (stEl) stEl.textContent = '当前：电脑麦克风（实际音量）';
      var btn = card && card.querySelector('#mic-real');
      if (btn) btn.textContent = '🔴 停用电脑麦克风';
      ZKB.toast && ZKB.toast('已调用电脑麦克风，麦克风读数以实际音量为准');
    }).catch(function () {
      if (stEl) stEl.textContent = '麦克风不可用，使用「制造声音」模拟';
      ZKB.toast && ZKB.toast('无法调用电脑麦克风（未授权或不存在），可使用「制造声音」按钮模拟声音大小');
    });
  }
  function stopExtMic(card) {
    if (extMic.timer) { clearInterval(extMic.timer); extMic.timer = null; }
    if (extMic.stream) {
      extMic.stream.getTracks().forEach(function (t) { t.stop(); });
      extMic.stream = null;
    }
    if (extMic.ctx && extMic.ctx.close) { extMic.ctx.close(); }
    extMic.ctx = null;
    extMic.on = false;
    extMic.devId = null;
    if (card) {
      var stEl = card.querySelector('#mic-real-st');
      if (stEl) stEl.textContent = '未调用时使用「制造声音」按钮模拟';
      var btn = card.querySelector('#mic-real');
      if (btn) btn.textContent = '🎙️ 调用电脑麦克风';
    }
  }

  /* ============================================================
   * 初始化
   * ============================================================ */
  function init() {
    document.getElementById('sim-board-wrap').innerHTML = boardHTML();
    bindBoardEvents();
    initBoardSwitch();
    bindSensorPanel();
    applySensorDock();
    /* 窗口 / 左右分栏尺寸变化时，贴板位置要跟着重算 */
    (function () {
      var pending = false;
      window.addEventListener('resize', function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; applySensorDock(); });
      });
    })();
    renderDeviceGrid();
    requestAnimationFrame(visualLoop);
  }

  /* ---------------- 板载麦克风 / 光线 调节浮层 ---------------- */
  /* ---- 第二十四轮：板载传感器面板里的「AI 语音」实操区 ----
     语音转文字：选指令（留空＝随机听一句）→ 开始聆听 → 回显文字与置信度
     文字转语音：输入文字 + 语速 → 朗读 / 停止 → 回显朗读状态
     这块 UI 与 ZKB.Speech 共用同一份状态，积木跑出来的结果也会显示在这里。*/
  function bindVoicePanel() {
    if (!ZKB.Speech) return;
    var SP = ZKB.Speech;
    /* 第二十五轮：语音 UI 有两处（传感器面板 #sp- 前缀、掌控板语音小窗 #vp- 前缀），
       这里按前缀同时绑定一套逻辑，两者共用 ZKB.Speech 的同一份状态。*/
    ['sp', 'vp'].forEach(function (p) {
      var cmdSel = document.getElementById(p + '-asr-cmd');
      var asrText = document.getElementById(p + '-asr-text');
      var asrConf = document.getElementById(p + '-asr-conf');
      var asrRun = document.getElementById(p + '-asr-run');
      var ttsText = document.getElementById(p + '-tts-text');
      var ttsRate = document.getElementById(p + '-tts-rate');
      var ttsPlay = document.getElementById(p + '-tts-play');
      var ttsStop = document.getElementById(p + '-tts-stop');
      var ttsSt = document.getElementById(p + '-tts-st');
      if (!cmdSel && !ttsPlay) return;   /* 该前缀不在当前页，跳过 */

      /* 下拉：随机 + 课堂常用指令（只填一次，避免重复 open 时叠加 option） */
      if (cmdSel && !cmdSel.options.length) {
        var html = '<option value="">（随机听一句）</option>';
        SP.ASR_COMMANDS.forEach(function (c) { html += '<option value="' + c + '">' + c + '</option>'; });
        cmdSel.innerHTML = html;
      }

      function paint() {
        if (asrText) asrText.textContent = SP.asrText() || '—';
        if (asrConf) asrConf.textContent = SP.asrConf() + '%';
        if (ttsSt) {
          ttsSt.textContent = SP.speaking() ? '朗读中…'
            : (SP.lastText() ? '已念完：' + SP.lastText() : '空闲');
        }
      }
      /* 记到元素上，避免同一个容器被重复绑定（重复 openSensorPanel 场景）*/
      var markKey = 'zkVoiceBound';
      if (cmdSel && cmdSel[markKey]) return;
      if (cmdSel) cmdSel[markKey] = true;
      else if (ttsPlay) ttsPlay[markKey] = true;

      if (asrRun) asrRun.addEventListener('click', function () {
        /* 用板载麦克风当前音量驱动置信度：声音小就识别不准 */
        SP.asrStart(cmdSel ? cmdSel.value : '', state.sound);
        paint();
        ZKB.toast && ZKB.toast('🎤 听到：' + SP.asrText() + '（' + SP.asrConf() + '%）');
      });
      if (ttsPlay) ttsPlay.addEventListener('click', function () {
        var txt = ttsText ? ttsText.value : '';
        if (!txt.trim()) { ZKB.toast && ZKB.toast('请先输入要朗读的文字'); return; }
        SP.speak(txt, Number(ttsRate ? ttsRate.value : 1), 1, 1);
        paint();
        /* 朗读结束后刷新一次状态（Web Speech 的 onend 会稍晚触发） */
        setTimeout(paint, 300);
        setTimeout(paint, 1200);
        SP.waitDone(12000).then(paint);
      });
      if (ttsStop) ttsStop.addEventListener('click', function () {
        SP.stop();
        paint();
      });

      /* 积木运行时通过 zk-speech 事件同步 UI */
      try {
        window.addEventListener('zk-speech', paint);
      } catch (e) { }
      paint();
    });
  }

  /* 第九十五轮：面板按掌控板的实际几何位置贴到它左侧，不遮挡板子。
     与第九十四轮「固定在仿真区左上角 / 工具箱右边」不同，这里每次打开、
     切换主控、翻面、窗口缩放时都重新测量板子位置，保证始终紧邻左缘。
     左侧空间不够时（窗口很窄、工具箱占满），临时给 #sim-scroll 加左内边距
     把板子往右推一点，再把面板放在腾出的空位里。 */
  function applySensorDock() {
    var view = document.getElementById('sim-view');
    var panel = document.getElementById('sensor-panel');
    var scroll = document.getElementById('sim-scroll');
    if (!view || !panel) return;
    var open = !panel.classList.contains('hidden');
    if (!open) {
      view.classList.remove('sensor-open');
      if (scroll) scroll.style.paddingLeft = '';
      return;
    }
    /* 老师手动拖过面板后尊重手动位置，直到下次重新打开面板 */
    if (panel.dataset.manual === '1') { view.classList.remove('sensor-open'); return; }

    var GAP = 10;
    var pw = panel.offsetWidth || 168;
    var ph = panel.offsetHeight || 250;
    var vr = view.getBoundingClientRect();
    var tb = document.querySelector('.blocklyToolboxDiv');
    /* 面板可以溢出到左侧积木工作区，但不能盖住工具箱、也不能跑出屏幕 */
    var minLeft = Math.max(8, (tb ? tb.getBoundingClientRect().right : 0) + 10);
    var board = boardRect();
    if (!board) {
      view.classList.remove('sensor-open');
      if (scroll) scroll.style.paddingLeft = '';
      panel.style.left = '8px';
      panel.style.top = '8px';
      return;
    }
    var want = board.left - GAP - pw;
    var need = Math.max(0, minLeft - want);
    if (need > 0 && scroll) {
      /* #sim-scroll 里板子居中；内容放不下时内边距会 1:1 把板子右移 */
      scroll.style.paddingLeft = (14 + need) + 'px';
      board = boardRect() || board;
      want = board.left - GAP - pw;
      need = Math.max(0, minLeft - want);
      view.classList.add('sensor-open');
    } else {
      view.classList.remove('sensor-open');
      if (scroll) scroll.style.paddingLeft = '';
    }
    var left = Math.max(minLeft - need, want);
    var top = Math.max(8, Math.min(Math.max(8, view.clientHeight - ph - 8),
      board.top + 6 - vr.top));
    panel.style.left = Math.round(left - vr.left) + 'px';
    panel.style.top = Math.round(top) + 'px';
  }
  /* 掌控板本体矩形：3.0 是 .zk-board3，普通掌控板是 Board3D 的 #b3-board */
  function boardRect() {
    var wrap = document.getElementById('sim-board-wrap');
    if (!wrap) return null;
    var el = wrap.querySelector('.zk-board3, .zk-board, #b3-board');
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return (r.width > 0 && r.height > 0) ? r : null;
  }
  function openSensorPanel(focusKey) {
    var panel = document.getElementById('sensor-panel');
    if (!panel) return;
    delete panel.dataset.manual;      /* 重新打开时回到贴板左侧的自动位置 */
    panel.classList.remove('hidden');
    applySensorDock();
    syncPanelUI();
    if (focusKey) {
      var sl = document.getElementById('sp-' + focusKey);
      /* 热区是在 mousedown 里唤起弹窗的，浏览器随后会把焦点交回 body；
         延到下一帧再把焦点放到对应滑杆上，老师点完就能直接按方向键调数值。 */
      if (sl) setTimeout(function () { try { sl.focus(); } catch (e) { } }, 0);
    }
  }
  function syncPanelUI() {
    ['sound', 'light'].forEach(function (k) {
      var v = Math.round(state[k]);
      var sl = document.getElementById('sp-' + k);
      var num = document.getElementById('sp-' + k + '-num');
      var dice = document.querySelector('.sp-dice[data-k="' + k + '"]');
      if (sl) sl.value = v;
      if (num) num.value = v;
      if (dice) dice.classList.toggle('active', !!state.randomMode[k]);
    });
  }
  function setSensor(k, v) {
    state[k] = Math.max(0, Math.min(4095, Math.round(v)));
    state.randomMode[k] = false;   // 手动调节后关闭随机模式
    syncPanelUI();
    /* 派发传感器变化事件：运行中的程序可据此重绘（屏幕/灯光等） */
    bus.emit('sensor_' + k, state[k]);
  }
  function bindSensorPanel() {
    var panel = document.getElementById('sensor-panel');
    if (!panel) return;
    document.getElementById('sp-close').addEventListener('click', function () {
      panel.classList.add('hidden');
      delete panel.dataset.manual;
      applySensorDock();
    });
    /* 第九十四轮：标题栏可拖动，窄栏时老师能自己把面板挪到不挡板子的位置 */
    (function () {
      var head = panel.querySelector('.sp-head');
      var view = document.getElementById('sim-view');
      if (!head || !view) return;
      head.addEventListener('mousedown', function (e) {
        if (e.target.id === 'sp-close') return;
        var r0 = panel.getBoundingClientRect(), v0 = view.getBoundingClientRect();
        var dx = e.clientX - r0.left, dy = e.clientY - r0.top;
        panel.classList.add('dragging');
        panel.dataset.manual = '1';
        view.classList.remove('sensor-open');
        var sc = document.getElementById('sim-scroll');
        if (sc) sc.style.paddingLeft = '';
        panel.style.left = (r0.left - v0.left) + 'px';
        panel.style.top = (r0.top - v0.top) + 'px';
        var move = function (ev) {
          /* 允许拖到 #sim-view 左侧之外（负 left），面板才能停在积木工作区 */
          var minLeft = 10 - v0.left;
          panel.style.left = Math.max(minLeft, Math.min(view.clientWidth - 60,
            ev.clientX - v0.left - dx)) + 'px';
          panel.style.top = Math.max(0, Math.min(view.clientHeight - 40,
            ev.clientY - v0.top - dy)) + 'px';
        };
        var up = function () {
          panel.classList.remove('dragging');
          document.removeEventListener('mousemove', move);
          document.removeEventListener('mouseup', up);
        };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
        e.preventDefault();
      });
    })();
    bindVoicePanel(panel);
    /* 真实麦克风：申请调用电脑麦克风，以实际音量为准；
       无法调用时保持虚拟模拟数据（滑杆 / 🎲 随机） */
    var rm = document.getElementById('sp-mic-real');
    if (rm) rm.addEventListener('click', toggleRealMic);
    ['sound', 'light'].forEach(function (k) {
      var sl = document.getElementById('sp-' + k);
      var num = document.getElementById('sp-' + k + '-num');
      var dice = document.querySelector('.sp-dice[data-k="' + k + '"]');
      sl.addEventListener('input', function () { setSensor(k, sl.value); });
      num.addEventListener('change', function () { setSensor(k, num.value); });
      dice.addEventListener('click', function () {
        state.randomMode[k] = !state.randomMode[k];
        ZKB.toast && ZKB.toast((k === 'sound' ? '麦克风' : '光线') +
          (state.randomMode[k] ? '随机仿真已开启 🎲' : '随机仿真已关闭'));
        syncPanelUI();
      });
    });
  }

  /* ============================================================
   * 板载交互（供 2D 卡片视图与 3D 模型共用）
   * ============================================================ */
  function pressBtn(k, down) {
    if (!(k in state.btn)) return;
    state.btn[k] = !!down;
    if (down) bus.emit('button' + k);
  }
  function pressTouch(p, down) {
    if (!(p in state.touch)) return;
    state.touch[p] = !!down;
    if (down) bus.emit('touch' + p);
  }
  /* 摇晃：mode 决定三轴加速度特征（由 board3d 的下拉框传入）
     updown 上下 → Y 轴大、Z 轴抬升
     leftright 左右 → X 轴大、Z 轴抬升
     fwbw 前后 → Z 轴瞬间反向（冲击）
     rotate 旋转 → X/Y 呈圆周（Z 轴旋转）
     random 随机 → 三轴随机

     第三十九轮：新增可选参数 p —— board3d 生成的视觉参数。
     传入时按 p 的方向与幅度换算加速度，保证「看到的动作」与
     「读到的加速度」严格一致（尤其随机模式：每次方向都不同）。 */
  var SHAKE_AXIS = {
    updown: function () {
      return {
        x: Math.round((Math.random() - .5) * 12) / 100,
        y: (Math.random() > .5 ? 1 : -1) * (1.6 + Math.random() * .8),
        z: 1.1
      };
    },
    leftright: function () {
      return {
        x: (Math.random() > .5 ? 1 : -1) * (1.6 + Math.random() * .8),
        y: Math.round((Math.random() - .5) * 12) / 100,
        z: 1.1
      };
    },
    fwbw: function () {
      /* 前后：Z 轴由 +1 猛冲 -1（相当于撞击） */
      return { x: 0, y: 0, z: -(1.8 + Math.random() * .6) };
    },
    rotate: function () {
      var a = Math.random() * Math.PI * 2;
      var r = 1.2 + Math.random() * 1.2;
      return {
        x: Math.round(Math.cos(a) * r * 100) / 100,
        y: Math.round(Math.sin(a) * r * 100) / 100,
        z: 1
      };
    },
    random: function () {
      return {
        x: Math.round((Math.random() - .5) * 3 * 100) / 100,
        y: Math.round((Math.random() - .5) * 3 * 100) / 100,
        z: Math.round((.2 + Math.random() * 1.8) * 100) / 100
      };
    }
  };

  /* 按视觉参数换算加速度（dx/dy/dz/rz → x/y/z） */
  function accelFromParams(p) {
    if (!p) return null;
    var mag = 1.6 + Math.random() * 0.8;
    /* dz 前后推拉 → Z 轴冲击；rz 旋转 → X/Y 圆周；dx/dy 平移 → 对应轴 */
    var ax = p.dx ? p.dx * mag : 0;
    var ay = p.dy ? p.dy * mag : 0;
    var az = p.dz ? p.dz * (1.8 + Math.random() * 0.6) : 1.1;
    if (p.rz) {
      var a = Math.random() * Math.PI * 2;
      var r = 1.2 + Math.random() * 1.2;
      ax = Math.round(Math.cos(a) * r * 100) / 100;
      ay = Math.round(Math.sin(a) * r * 100) / 100;
      az = 1;
    }
    return {
      x: Math.round(ax * 100) / 100,
      y: Math.round(ay * 100) / 100,
      z: Math.round(az * 100) / 100
    };
  }

  function doShake(mode, params) {
    var fn = SHAKE_AXIS[mode] || SHAKE_AXIS.updown;
    /* 第三十九轮：随机模式用 board3d 传来的视觉参数换算加速度，
       保证「看到的动作方向」与「读到的加速度」严格一致
       （随机模式每次方向都不同，数据必须跟着变）。
       其余固定模式沿用各自稳定的算法，读数更可预期。 */
    var acc = (mode === 'random' && params) ? accelFromParams(params) : null;
    state.accel = acc || fn();
    /* 视觉晃动反馈（2D 视图）—— 第三十九轮：同样按方向变量化 */
    var board = document.querySelector('#sim-board-wrap .zk-board');
    if (board) {
      board.classList.remove('shaking');
      void board.offsetWidth;
      board.classList.add('shaking');
      if (params) {
        board.style.setProperty('--shake-dx', (params.dx * 5) + 'px');
        board.style.setProperty('--shake-dy', (params.dy * 4) + 'px');
        board.style.setProperty('--shake-dz', String(params.dz || 0));
        board.style.setProperty('--shake-rz', (params.rz * 2) + 'deg');
      }
    }
    /* 立即派发"当摇晃掌控板时"事件 */
    bus.emit('shake');
    /* 0.6 秒后加速度回归静置状态 */
    setTimeout(function () { state.accel = { x: 0, y: 0, z: 1 }; }, 600);
  }

  function bindBoardEvents() {
    var wrap = document.getElementById('sim-board-wrap');
    if (!wrap) return;
    /* 第九十四轮：更换主控 / 翻面会重建 wrap.innerHTML，
       代理挂在不变的 wrap 上即可；加标记避免重复绑定导致一次点击触发两遍。 */
    if (wrap.dataset.zkBound) return;
    wrap.dataset.zkBound = '1';
    /* 按键 /触摸：按下触发事件
       注意（第二十五轮）：虚拟仿真主视图用的是3D 板（board3d.js 的 .b3-pressable），
       它的按键/触摸/传感器/语音点击都走 board3d 自己的委托。
       这里必须排除 .b3-pressable，否则同一次点击会被两个委托各处理一次
       （语音小圆点会出现「开关两次＝没反应」）。*/
    wrap.addEventListener('mousedown', function (e) {
      var el = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el || el.classList.contains('b3-pressable')) return;
      var act = el.getAttribute('data-act');
      /* 第九十五轮：3.0 产品图上没有立体按键，按下时给一层高亮，
         让学生看得见「A / B / 金手指 / 传感器」确实被点到了。 */
      if (el.classList.contains('b3-hot') || el.classList.contains('b3-touch')) {
        el.classList.add('pressed');
      }
      if (act === 'btn') pressBtn(el.getAttribute('data-key'), true);
      else if (act === 'touch') pressTouch(el.getAttribute('data-key'), true);
      else if (act === 'sensor') openSensorPanel(el.getAttribute('data-k'));
      else if (act === 'voice') toggleVoicePanel();
    });
    /* 语音小窗口的关闭按钮（3D 板里的同一按钮在 board3d 中也有一份绑定，
       stopPropagation 已避免重复，这里只兜底非 3D 场景）*/
    wrap.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'voice-close') closeVoicePanel();
      /* 第九十四轮：摇晃 / 翻面按钮改走代理，重建板子后不必重新绑定 */
      if (e.target && e.target.id === 'btn-shake') {
        var B3 = ZKB.Board3D;
        if (B3 && B3.doShake) { B3.doShake(); return; }
        doShake();
      }
      if (e.target && e.target.id === 'btn-board-flip') {
        setBoardSide(boardSide === 'back' ? 'front' : 'back');
      }
      if (e.target && e.target.id === 'btn-board-model') {
        setBoard3Mode('3d');
      }
    });
    document.addEventListener('mouseup', function () {
      state.btn.A = state.btn.B = false;
      ['P', 'Y', 'T', 'H', 'O', 'N'].forEach(function (p) { state.touch[p] = false; });
      wrap.querySelectorAll('.pressed').forEach(function (el) { el.classList.remove('pressed'); });
    });
  }

  /* ---------------- 设备添加/移除（第十四轮：每类设备仅可添加 1 个，名称不带序号） ---------------- */
  var MAX_INST = 1;
  /* 某基础 id 的全部实例 id 列表（按序号升序） */
  function instancesOf(base) {
    base = ZKB.baseOf(base);
    return state.added.filter(function (x) { return ZKB.baseOf(x) === base; })
      .sort(function (a, b2) { return ZKB.instNo(a) - ZKB.instNo(b2); });
  }
  function addDevice(id) {
    var base = ZKB.baseOf(id);
    var insts = instancesOf(base);
    if (insts.length) {
      if (!ZKB.multipliable(base)) { ZKB.toast && ZKB.toast('该设备已经添加'); return; }
      if (insts.length >= MAX_INST) {
        ZKB.toast && ZKB.toast('「' + ZKB.deviceMeta(base).name + '」最多添加 ' + MAX_INST + ' 个');
        return;
      }
    }
    /* 找 1~4 中未被占用的最小序号（移除中间实例后可补位） */
    var n = 1;
    while (n <= MAX_INST && state.added.indexOf(ZKB.instId(base, n)) >= 0) n++;
    var newId = ZKB.instId(base, n);
    state.added.push(newId);
    /* 实例 2~4 克隆独立状态（与 1 号互不影响） */
    if (newId !== base && state.devices[base] && !state.devices[newId]) {
      state.devices[newId] = JSON.parse(JSON.stringify(state.devices[base]));
    }
    renderDeviceGrid();
    ZKB.toast && ZKB.toast('已添加：' + ZKB.deviceName(newId));
    ZKB.onDevicesChanged && ZKB.onDevicesChanged(state.added.slice());
  }
  function removeDevice(id) {
    state.added = state.added.filter(function (x) { return x !== id; });
    /* 移除摄像头设备时停止真实画面采集 */
    if (ZKB.baseOf(id) === 'camera') stopRealCamera(id, null);
    /* 移除麦克风设备时停止真实声音采集 */
    if (ZKB.baseOf(id) === 'mic' && extMic.on) stopExtMic(null);
    /* 清理该实例的独立状态与连接关系 */
    if (id !== ZKB.baseOf(id)) delete state.devices[id];
    if (state.connected && state.connected[id]) delete state.connected[id];
    /* 第四十轮：同步断开「硬件连接」界面里该设备的连线。
       否则设备已经删了，界面上却还挂着线、接口还显示绿色「已占用」。 */
    if (ZKB.WireLib && ZKB.WireLib.removeDeviceConns) {
      var n = ZKB.WireLib.removeDeviceConns(id);
      if (n > 0) ZKB.toast('已断开 ' + n + ' 条连接，接口恢复初始状态');
    }
    renderDeviceGrid();
    ZKB.onDevicesChanged && ZKB.onDevicesChanged(state.added.slice());
  }
  function hasDevice(id) {
    if (state.added.indexOf(id) >= 0) return true;
    /* 基础 id 查询：任一实例存在即视为已添加 */
    return instancesOf(id).length > 0;
  }

    /* ---------------- 灯带卡片渲染（d 为该实例状态） ---------------- */
  function renderStripCard(card, d) {
    var wrap = card.querySelector('#card-strip');
    if (!wrap) return;
    d = d || state.devices.rgbStrip;
    var N = 16;
    if (!d.leds || d.leds.length !== N) {
      d.leds = [];
      for (var i = 0; i < N; i++) d.leds.push({ on: 0, r: d.r || 0, g: d.g || 0, b: d.b || 0 });
    }
    var on = 0;
    var html = '';
    for (var k = 0; k < N; k++) {
      var L = d.leds[k];
      var col = L.on ? 'rgb(' + L.r + ',' + L.g + ',' + L.b + ')' : '#2c3036';
      if (L.on) on++;
      html += '<i class="sl-led' + (L.on ? ' on' : '') + '" style="background:' + col + '"></i>';
    }
    wrap.innerHTML = html;
    var n = card.querySelector('#v-strip-n');
    if (n) n.textContent = on;
  }

  /* ---------------- 巡线小车卡片（第十四轮） ---------------- */
  function traceCarState() {
    if (!state.devices.traceCar) {
      state.devices.traceCar = { l: 0, r: 0, auto: true, line: '离线', dist: 200, target: '' };
    }
    return state.devices.traceCar;
  }
  function refreshTraceCard() {
    var d = traceCarState();
    var card = document.getElementById('card-traceCar');
    if (!card) return;
    var set = function (sel, txt) { var e = card.querySelector(sel); if (e) e.textContent = txt; };
    set('#v-tc-l', d.l || 0); set('#v-tc-r', d.r || 0);
    set('#v-tc-line', d.line || '离线');
    set('#v-tc-dist', d.dist == null ? '--' : d.dist);
    set('#tc-auto', '自动巡线：' + (d.auto ? '开' : '关'));
    card.classList.toggle('running', !!(d.l || d.r));
  }

  function renderDeviceGrid() {
    var host = document.getElementById('sim-devices');
    if (!state.added.length) {
      painters = {};
      host.innerHTML = '<div class="empty-hint">点击左下角「＋ 拓展」添加传感器、执行器等设备</div>';
      return;
    }
    /* 卡片整批重建 → 旧的绘制函数全部作废（DOM 已不存在） */
    painters = {};
    host.innerHTML = state.added.map(cardHTML).join('');
    state.added.forEach(bindCardEvents);
  }

  /* ============================================================
   * 第八十轮：掌控IOT 大卡 —— 同一局域网多个设备传输数据
   * 设备发现走 MqttBus 的 BroadcastChannel 心跳；消息收发走 publish/onMessage。
   * ============================================================ */
  var iotBound = false;
  function iotState() {
    if (!state.net.iot) {
      state.net.iot = { name: '掌控板A', topic: 'classroom/light', history: [], peers: [] };
    }
    return state.net.iot;
  }
  function iotPush(dir, topic, msg, who) {
    var s = iotState();
    s.history = s.history || [];
    /* 同一时刻发出的同一条消息只显示一行：
       本地页内回环 + 其它窗口回显会各来一次，合并成「↕ 自发自收」。 */
    var last = s.history[s.history.length - 1];
    if (last && last.topic === String(topic) && last.msg === String(msg) &&
        (Date.now() - (last.at || 0)) < 1200) {
      if (last.dir !== dir) last.both = true;
      return;
    }
    s.history.push({ dir: dir, topic: String(topic), msg: String(msg),
      who: who || '', at: Date.now() });
    if (s.history.length > 40) s.history = s.history.slice(-40);
  }
  function bindIotBus() {
    if (iotBound || !ZKB.MqttBus) return;
    iotBound = true;
    if (ZKB.MqttBus.onPeers) {
      ZKB.MqttBus.onPeers(function (list) {
        iotState().peers = list || [];
        refreshNetUI();
      });
    }
    ZKB.MqttBus.onMessage(function (topic, msg, via) {
      if (via === 'local') return;   /* 本地 publish 已由按钮记过一行 */
      iotPush('in', topic, msg,
        via === 'virtual' ? '局域网设备' : (via === 'real' ? '服务器' : '设备'));
      refreshNetUI();
    });
  }
  function bindIotCard(card) {
    bindIotBus();
    var s = iotState();
    var nameIn = card.querySelector('#iot-sim-name');
    var topicIn = card.querySelector('#iot-sim-topic');
    var msgIn = card.querySelector('#iot-sim-msg');
    if (nameIn) {
      nameIn.value = s.name || (ZKB.MqttBus && ZKB.MqttBus.localName ?
        ZKB.MqttBus.localName() : '掌控板A');
      nameIn.addEventListener('change', function () {
        s.name = nameIn.value.trim() || '掌控板A';
        if (ZKB.MqttBus && ZKB.MqttBus.setPeerName) ZKB.MqttBus.setPeerName(s.name);
      });
    }
    if (topicIn) {
      var has = Array.prototype.some.call(topicIn.options, function (o) { return o.value === s.topic; });
      if (!has) s.topic = (topicIn.options[0] && topicIn.options[0].value) || 'classroom/light';
      topicIn.value = s.topic;
    }
    var send = card.querySelector('#iot-sim-send');
    if (send) send.addEventListener('click', function () {
      var topic = (topicIn && topicIn.value || '').trim() || 'classroom/light';
      var msg = msgIn ? msgIn.value : '';
      s.topic = topic;
      if (ZKB.MqttBus) {
        if (ZKB.MqttBus.setPeerName) ZKB.MqttBus.setPeerName(s.name || '掌控板A');
        iotPush('out', topic, msg, s.name || '本机');
        ZKB.MqttBus.publish(topic, msg);
      }
      refreshNetUI();
      if (ZKB.toast) ZKB.toast('已发送给局域网设备：' + topic);
    });
    var clear = card.querySelector('#iot-sim-clear');
    if (clear) clear.addEventListener('click', function () {
      s.history = [];
      refreshNetUI();
    });
    if (ZKB.MqttBus && ZKB.MqttBus.setPeerName && s.name) ZKB.MqttBus.setPeerName(s.name);
    refreshNetUI();
  }

  /* ---------------- 卡片内控件（实例感知：DV 为该实例的独立状态） ---------------- */
  function bindCardEvents(id) {
    var card = document.getElementById('card-' + id);
    if (!card) return;
    var base = ZKB.baseOf(id);
    /* 该实例的独立状态（实例 2~4 已在 addDevice 时克隆；兜底再克隆一次） */
    if (!state.devices[id] && state.devices[base]) {
      state.devices[id] = JSON.parse(JSON.stringify(state.devices[base]));
    }
    var DV = state.devices[id] || state.devices[base] || {};
    var del = card.querySelector('.card-del');
    if (del) del.addEventListener('click', function () { removeDevice(id); });

    /* ---- 红外遥控器：方向键 ---- */
    if (base === 'remote') {
      card.querySelectorAll('.dp').forEach(function (b) {
        b.addEventListener('click', function () {
          var dir = b.getAttribute('data-dir');
          var out = card.querySelector('#v-remote-dir');
          var CN = { up: '上', down: '下', left: '左', right: '右', ok: '确定' };
          if (out) out.textContent = CN[dir] || dir;
          /* 联动小车电机（与程序运行时的行为一致） */
          var car = state.devices.car;
          if (car) {
            if (dir === 'up') { car.l = 55; car.r = 55; }
            else if (dir === 'down') { car.l = -55; car.r = -55; }
            else if (dir === 'left') { car.l = -55; car.r = 55; }
            else if (dir === 'right') { car.l = 55; car.r = -55; }
          }
          DV.dir = dir;
          bus.emit('remote_' + dir);
          if (ZKB.log) ZKB.log('遥控器按下「' + (CN[dir] || dir) + '」', 'log-sim');
        });
      });
    }

    /* ---- RGB 灯带：预览与快捷按钮 ---- */
    if (base === 'rgbStrip') {
      renderStripCard(card, DV);
      card.querySelectorAll('[data-strip]').forEach(function (b) {
        b.addEventListener('click', function () {
          var act = b.getAttribute('data-strip');
          var d = DV;
          if (!d.leds) { d.leds = []; for (var i = 0; i < 16; i++) d.leds.push({ on: 0, r: 0, g: 0, b: 0 }); }
          var col = act === 'r' ? [255, 0, 0] : act === 'g' ? [0, 255, 0] :
            act === 'b' ? [0, 0, 255] : act === 'all' ? [255, 200, 60] : [0, 0, 0];
          d.leds.forEach(function (L) {
            if (act === 'off') { L.on = 0; L.r = L.g = L.b = 0; }
            else { L.on = 1; L.r = col[0]; L.g = col[1]; L.b = col[2]; }
          });
          d.r = col[0]; d.g = col[1]; d.b = col[2];
          renderStripCard(card, DV);
          bus.emit('strip');
        });
      });
    }

    var bindSl = function (slId, fn) {
      var sl = card.querySelector('#' + slId);
      if (sl) sl.addEventListener('input', function () { fn(parseFloat(sl.value)); });
    };
    if (base === 'dht') {
      bindSl('sl-dht-t', function (x) { DV.t = x; card.querySelector('#v-dht-t').textContent = x; });
      bindSl('sl-dht-h', function (x) { DV.h = x; card.querySelector('#v-dht-h').textContent = x; });
    }
    if (base === 'ultrasonic') {
      bindSl('sl-ultra', function (x) { DV.cm = x; card.querySelector('#v-ultra').textContent = x; });
    }
    if (base === 'rain') {
      bindSl('sl-rain', function (x) {
        DV.wet = x;
        setTxt(card, 'v-rain-wet', x);
        setTxt(card, 'v-rain-val', Math.round(x / 100 * 4095));
      });
    }
    if (base === 'tds') {
      bindSl('sl-tds', function (x) {
        DV.ppm = x;
        setTxt(card, 'v-tds-ppm', x);
        setTxt(card, 'v-tds-adc', Math.round(x * 2.3 / 3.3 * 4095 / 1000));
      });
    }
    if (base === 'oxygen') {
      bindSl('sl-oxygen', function (x) {
        DV.mg = x;
        setTxt(card, 'v-oxygen-mg', x);
        setTxt(card, 'v-oxygen-adc', Math.round(x * 1600 / 8.25 * 4095 / 3300));
      });
    }
    /* 第七十轮：水位 / 旋钮滑杆 + 蜂鸣器手动开关 */
    if (base === 'water') {
      bindSl('sl-water', function (x) {
        DV.pct = x;
        setTxt(card, 'v-water-pct', x);
        setTxt(card, 'v-water-adc', Math.round(x / 100 * 4095));
      });
    }
    if (base === 'knob') {
      bindSl('sl-knob', function (x) {
        DV.pct = x;
        setTxt(card, 'v-knob-pct', x);
        setTxt(card, 'v-knob-adc', Math.round(x / 100 * 4095));
      });
    }
    if (base === 'activeBuzzer') {
      card.querySelectorAll('[data-abuzzer]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var v = Number(btn.getAttribute('data-abuzzer'));
          DV.on = !!v;
          setTxt(card, 'v-abuzzer', v ? '响（高电平）' : '关闭（低电平）');
          /* 运行过一次后 runtime() 可用，顺带真的发出 / 停止提示音 */
          try {
            var rt = ZKB.SimEngine && ZKB.SimEngine.runtime && ZKB.SimEngine.runtime();
            if (rt && rt.activeBuzzer) rt.activeBuzzer(0, v);
          } catch (e) { }
          bus.emit('activeBuzzer', v);
        });
      });
    }
    /* 第七十三轮：ML5 快捷入口（训练面板 / 摄像头 / KNN / 人脸 / 姿态 / 物体） */
    if (base === 'ml5') {
      card.querySelectorAll('[data-ml5]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var act = btn.getAttribute('data-ml5'), M = ZKB.Ml5;
          if (!M) return;
          var s = M._state(1);
          try {
            if (act === 'panel') M.openPanel();
            else if (act === 'cam') M.setCamOn(!(s.cam && s.cam.on));
            else if (act === 'knn') {
              if (s.knn && s.knn.running) M.knnDetect(1, 'off');
              else if (s.knn && s.knn.samples.length) M.knnDetect(1, 'on');
              else { M.openPanel(); ZKB.toast && ZKB.toast('先在训练面板采集样本'); }
            } else if (act === 'face') M.faceMark(1, s.face && s.face.on ? 'off' : 'on');
            else if (act === 'pose') M.poseMark(1, s.pose && s.pose.on ? 'off' : 'on');
            else if (act === 'obj') M.objRun(1, s.obj && s.obj.on ? 'off' : 'on');
          } catch (e) { }
          paintMl5Card(card);
        });
      });
      paintMl5Card(card);
    }
    if (base === 'servo') {
      card.querySelectorAll('[data-servo]').forEach(function (b) {
        b.addEventListener('click', function () {
          var a = parseInt(b.getAttribute('data-servo'), 10);
          DV.angle = a;
          var out = card.querySelector('#v-servo');
          if (out) out.textContent = a;
          var horn = card.querySelector('.servo-horn');
          if (horn) horn.style.transform = 'rotate(' + (a - 90) + 'deg)';
        });
      });
    }
    if (base === 'ir') {
      card.querySelector('#ir-toggle').addEventListener('click', function () {
        DV.obs = !DV.obs;
        card.querySelector('#v-ir').textContent = DV.obs ? '有障碍物' : '无障碍物';
        card.classList.toggle('running', DV.obs);
        if (DV.obs) bus.emit('ir');
      });
    }
    if (base === 'heater') {
      bindSl('sl-heater', function (x) {
        DV.power = x; DV.on = x > 0;
        card.querySelector('#v-heater').textContent = x;
      });
    }
    if (base === 'pump') {
      bindSl('sl-pump', function (x) {
        DV.power = x; DV.on = x > 0;
        card.querySelector('#v-pump').textContent = x > 0 ? '打开' : '关闭';
        card.querySelector('#v-pump-p').textContent = x;
      });
    }
    if (base === 'motor') {
      card.querySelectorAll('[data-motor]').forEach(function (b) {
        b.addEventListener('click', function () {
          DV.vel = parseInt(b.getAttribute('data-motor'), 10);
          /* 第九十轮：统一走 painter，卡片与舞台元素显示同一套状态 */
          if (painters[id]) painters[id]();
          bus.emit('sensor-change', { dev: 'motor' });
        });
      });
    }
    if (base === 'color') {
      card.querySelectorAll('[data-color]').forEach(function (b) {
        b.addEventListener('click', function () {
          var name = b.getAttribute('data-color'), pre = COLOR_PRESETS[name];
          Object.assign(DV, { name: name }, pre);
          card.querySelector('#v-color').textContent = pre.label;
          card.querySelectorAll('.chip-btn').forEach(function (c) { c.classList.remove('on'); });
          b.classList.add('on');
        });
      });
    }
    if (base === 'camera') {
      var lb = card.querySelector('#cam-label');
      if (lb) lb.textContent = DV.label || '人脸';
      var viewEl = card.querySelector('#cam-view');
      if (viewEl) viewEl.addEventListener('click', function (e) {
        /* 点击的是画面本身才切换目标；点到画面里的 img/video 不切换 */
        if (e.target.tagName === 'IMG' || e.target.tagName === 'VIDEO') return;
        var cur = DV.target;
        var idx = CAM_TARGETS.findIndex(function (p) { return p[0] === cur; });
        if (idx < 0) idx = 0;
        var next = CAM_TARGETS[(idx + 1) % CAM_TARGETS.length];
        DV.target = next[0];
        DV.label = next[1];
        var l2 = card.querySelector('#cam-label');
        if (l2) l2.textContent = next[1];
      });
      /* 调用电脑摄像头（真实画面采集，主色识别；失败回退模拟） */
      var realBtn = card.querySelector('#cam-real');
      if (realBtn) realBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        startRealCamera(id, card);
      });
      /* 上传图片模拟摄像头（无摄像头设备时的替代方案） */
      var upBtn = card.querySelector('#cam-upload');
      if (upBtn) upBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.style.display = 'none';
        document.body.appendChild(inp);
        inp.addEventListener('change', function () {
          var f = inp.files && inp.files[0];
          uploadCameraImage(id, card, f);
          inp.parentNode && inp.parentNode.removeChild(inp);
        });
        inp.click();
      });
      /* 清除画面、拍照、三大识别的绑定统一放在本段末尾（需要 paint* 函数已就绪） */

      /* ===== 第二十三轮：AI 摄像头三大识别面板 ===== */
      var V = ZKB.Vision;
      /* 该卡片对应的摄像头实例序号（camera → 1，camera2 → 2 …） */
      var instNo = Number(String(id).replace(/^camera/, '')) || 1;
      var paintOcr = function () {
        var el = card.querySelector('#v-vis-ocr');
        if (!el) return;
        var m = V._vis(instNo);
        el.textContent = !m.ocrMode ? '—'
          : (m.ocrMode === 'number'
            ? (m.ocrNumber == null ? '未识别到数字' : m.ocrNumber)
            : (m.ocrText || '未识别到文字'));
      };
      var paintObj = function () {
        var el = card.querySelector('#v-vis-obj');
        var cf = card.querySelector('#v-vis-conf');
        var m = V._vis(instNo);
        if (el) el.textContent = m.objCat
          ? (V.CAT_EMOJI[m.objCat] || '') + ' ' + (m.objLabel || '未识别') : '—';
        if (cf) cf.textContent = m.objCat ? Math.round(m.confidence || 0) : '—';
      };
      var paintFace = function () {
        var m = V._vis(instNo);
        var n = card.querySelector('#v-face-name');
        var g = card.querySelector('#v-face-gender');
        var b = card.querySelector('#v-face-bio');
        var e2 = card.querySelector('#v-face-emo');
        if (n) n.textContent = m.verifyName || '—';
        if (g) g.textContent = m.verifyGender || '—';
        if (b) b.textContent = m.verifyBio || '—';
        if (e2) e2.textContent = m.emotion ? (V.EMOTION_CN[m.emotion] || m.emotion) : '—';
      };
      var paintFaces = function () {
        var box = card.querySelector('#face-list');
        if (!box) return;
        var list = V.faceList();
        if (!list.length) { box.innerHTML = '<span class="face-empty">尚未录入人脸</span>'; return; }
        box.innerHTML = list.map(function (f) {
          return '<span class="face-chip" data-face-name="' + camEsc(f.name) + '">' +
            (f.img ? '<img src="' + f.img + '" alt="">' : '👤') +
            camEsc(f.name) + '<i class="face-del" data-face-del="' + camEsc(f.name) + '">×</i></span>';
        }).join('');
        box.querySelectorAll('.face-del').forEach(function (x) {
          x.addEventListener('click', function (e) {
            e.stopPropagation();
            V.removeFace(x.getAttribute('data-face-del'));
            paintFaces();
            ZKB.refreshFaceBlocks && ZKB.refreshFaceBlocks();
            paintFace();
          });
        });
      };
      /* 拍照：按当前活动面板执行对应识别。
         亮度优先取电脑摄像头的实时平均亮度（未调用时按中间亮度模拟）。 */
      var bri01 = function () {
        if (DV.real && DV.realBrightness != null) return DV.realBrightness / 255;
        return 0.55;
      };
      var activeMode = { kind: 'face', ocr: 'text', cat: 'car' };
      var setActive = function (kind, el, groupSel) {
        activeMode.kind = kind;
        card.querySelectorAll(groupSel).forEach(function (c) { c.classList.remove('on'); });
        if (el) el.classList.add('on');
      };
      var shot = function () {
        if (activeMode.kind === 'ocr') {
          V.ocrStart(instNo, activeMode.ocr);
          paintOcr();
        } else if (activeMode.kind === 'obj') {
          V.objStart(instNo, activeMode.cat);
          paintObj();
        } else {
          /* 人脸验证：优先用 face-chip 上选中的姓名，未选则取人脸库第一位 */
          var picked = card.querySelector('.face-chip.on');
          var nm = (picked && picked.getAttribute('data-face-name')) ||
            (V.faceList()[0] ? V.faceList()[0].name : '');
          V.verify(instNo, nm, bri01());
          paintFace();
        }
      };
      var shotBtn = card.querySelector('#cam-shot');
      if (shotBtn) shotBtn.addEventListener('click', function (e) { e.stopPropagation(); shot(); });

      card.querySelectorAll('[data-vmode]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          activeMode.ocr = b.getAttribute('data-vmode');
          setActive('ocr', b, '[data-vmode]');
        });
      });
      card.querySelectorAll('[data-vcat]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          activeMode.cat = b.getAttribute('data-vcat');
          setActive('obj', b, '[data-vcat]');
        });
      });
      /* 点击人脸 chip 选中要验证的人 */
      card.addEventListener('click', function (e) {
        var chip = e.target.closest && e.target.closest('.face-chip');
        if (!chip || e.target.classList.contains('face-del')) return;
        card.querySelectorAll('.face-chip').forEach(function (c) { c.classList.remove('on'); });
        chip.classList.add('on');
        activeMode.kind = 'face';
      });
      var vbtn = card.querySelector('#face-verify');
      if (vbtn) vbtn.addEventListener('click', function (e) {
        e.stopPropagation();
        setActive('face', vbtn, '#face-verify');
        shot();
      });
      var addBtn = card.querySelector('#face-add');
      if (addBtn) addBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openFaceDialog(function (nm, gd, bio, img) {
          V.registerFace(nm, gd, bio, img);
          paintFaces();
          ZKB.refreshFaceBlocks && ZKB.refreshFaceBlocks();
          paintFace();
        });
      });
      /* 统一重绘入口：清除画面后要把三个结果位一起复位 */
      var paintAll = function () { paintFaces(); paintOcr(); paintObj(); paintFace(); };
      paintAll();
      /* 人脸库被外部改动（如别处调用 Vision.registerFace）时，
         卡片上的名单与结果位需要同步刷新 */
      ZKB.SimBoard._camPainters[id] = function () { paintFaces(); paintFace(); };
      /* 「清除画面」按钮定义在 paintAll 之前，需延后绑定 */
      var clrBtn2 = card.querySelector('#cam-clear');
      if (clrBtn2) clrBtn2.addEventListener('click', function (e) {
        e.stopPropagation();
        clearCameraView(id, card);
        paintAll();
      });
    }
    if (base === 'mic') {
      card.querySelector('#mic-burst').addEventListener('mousedown', function () { DV.burst = 1; });
      bindSl('sl-mic', function (x) { DV.v = x; card.querySelector('#v-mic').textContent = x; });
      /* 调用电脑麦克风收录声音（真实音量优先；失败回退模拟） */
      var micRealBtn = card.querySelector('#mic-real');
      if (micRealBtn) micRealBtn.addEventListener('click', function () { toggleExtMic(id, card); });
    }
    if (base === 'robot') {
      var rg = card.querySelector('#robot-go-stage');
      if (rg) rg.addEventListener('click', function () {
        if (ZKB.Stage && ZKB.Stage.robotCmd) {
          var rs = ZKB.Stage.robotState && ZKB.Stage.robotState();
          var ok = ZKB.Stage.robotCmd(rs && rs.running ? 'stop' : 'go');
          if (!ok) ZKB.toast && ZKB.toast('请先在舞台模式添加「机器人」元素（素材库 → 机器人）');
        }
      });
    }
    if (base === 'traceCar') {
      /* 电机按钮：手动驱动（自动巡线关闭） */
      card.querySelectorAll('[data-tc]').forEach(function (b) {
        b.addEventListener('click', function () {
          var dir = b.getAttribute('data-tc');
          var d = traceCarState();
          d.auto = false;
          if (dir === 'f') { d.l = 60; d.r = 60; }
          else if (dir === 'b') { d.l = -60; d.r = -60; }
          else if (dir === 'l') { d.l = -60; d.r = 60; }
          else if (dir === 'r') { d.l = 60; d.r = -60; }
          else { d.l = 0; d.r = 0; }
          refreshTraceCard();
        });
      });
      /* 自动巡线开关：沿舞台「赛道黑线」行驶 */
      var tcAuto = card.querySelector('#tc-auto');
      if (tcAuto) tcAuto.addEventListener('click', function () {
        var d = traceCarState();
        d.auto = !d.auto;
        d.l = d.r = 0;
        refreshTraceCard();
        ZKB.toast && ZKB.toast(d.auto ? '巡线小车：自动巡线开启' : '巡线小车：自动巡线关闭');
      });
      refreshTraceCard();
    }
    if (base === 'lightExt') {
      bindSl('sl-light-ext', function (x) { DV.v = x; card.querySelector('#v-light-ext').textContent = x; });
    }
    if (base === 'soil') {
      bindSl('sl-soil', function (x) { DV.v = x; card.querySelector('#v-soil').textContent = x; });
    }
    if (base === 'pm25') {
      bindSl('sl-pm25', function (x) { DV.v = x; card.querySelector('#v-pm25').textContent = x; });
    }
    if (base === 'baro') {
      bindSl('sl-baro', function (x) { DV.p = x; card.querySelector('#v-baro').textContent = x; });
    }
    if (base === 'button') {
      var btnPress = card.querySelector('#btn-press');
      if (btnPress) btnPress.addEventListener('click', function () {
        DV.on = !DV.on;
        card.querySelector('#v-btn').textContent = DV.on ? '按下' : '未按下';
        card.classList.toggle('running', DV.on);
      });
    }
    /* 第九十四轮：心率血氧模块 —— 卡片上「模拟测量」按钮，
       与运行时 S.hr.measure() 共用 state.devices.heartRate 状态 */
    if (base === 'heartRate') {
      var hrBtn = card.querySelector('#hr-measure');
      if (hrBtn) hrBtn.addEventListener('click', function () {
        var d = state.devices[id] || state.devices.heartRate ||
          (state.devices.heartRate = { init: false, ir_D: 0, red_D: 0, measuring: false });
        d.init = true;
        d.ir_D = 60 + Math.floor(Math.random() * 41);
        d.red_D = 95 + Math.floor(Math.random() * 5);
        if (ZKB.log) ZKB.log('心率血氧测量完成：' + d.ir_D + ' BPM / ' + d.red_D + '%', 'log-sim');
        bus.emit('sensor_heartRate');
      });
    }
    if (base === 'fan') {
      bindSl('sl-fan', function (x) {
        DV.power = x; DV.on = x > 0;
        card.querySelector('#v-fan').textContent = x;
        card.classList.toggle('running', x > 0);
        var blade = card.querySelector('.fan-wrap .fan-spin');
        if (blade) {
          if (x > 0) { blade.classList.add('spin'); blade.style.setProperty('--spin-dur', Math.max(0.12, 1.2 - x / 100 * 1.05) + 's'); }
          else { blade.classList.remove('spin'); }
        }
      });
    }

    /* ============================================================
     * 第五十轮：新增可视化设备的交互 + 实时绘制函数
     *
     * 每个 paint() 只做「读 DV → 改 DOM」，既能被本地交互调用，
     * 也会被 visualLoop 里的 syncLiveCards() 周期性调用，
     * 于是「程序改了状态」和「学生在卡片上操作」两条路都会立刻反映到画面。
     * ============================================================ */
    if (base === 'ledModule') {
      var paintLed = function () {
        var b = Math.max(0, Math.min(100, Number(DV.bright) || 0));
        var k = b / 100;
        var lens = card.querySelector('#led-lens');
        var glow = card.querySelector('#led-glow');
        var hot = card.querySelector('#led-hot');
        var pct = card.querySelector('#led-pct');
        var vl = card.querySelector('#v-led');
        var von = card.querySelector('#v-led-on');
        var sl = card.querySelector('#sl-led');
        if (lens) {
          lens.setAttribute('fill', k > 0.01
            ? 'rgb(' + Math.round(140 + 115 * k) + ',' +
            Math.round(120 + 105 * k) + ',' + Math.round(70 + 60 * k) + ')'
            : '#3a3126');
        }
        if (glow) glow.setAttribute('opacity', (k * 0.55).toFixed(3));
        if (hot) hot.setAttribute('opacity', (k * 0.92).toFixed(3));
        if (pct) pct.textContent = Math.round(b) + '%';
        if (vl) vl.textContent = Math.round(b);
        if (von) von.textContent = b > 0 ? '点亮' : '熄灭';
        /* 滑杆不要抢用户正在拖的那个 */
        if (sl && document.activeElement !== sl) sl.value = Math.round(b);
        card.classList.toggle('running', b > 0);
      };
      painters[id] = paintLed;
      paintLed();
      var ledSl = card.querySelector('#sl-led');
      if (ledSl) ledSl.addEventListener('input', function () {
        DV.bright = parseFloat(ledSl.value) || 0;
        DV.on = DV.bright > 0;
        paintLed();
      });
      card.querySelectorAll('[data-led]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          DV.bright = parseFloat(btn.getAttribute('data-led')) || 0;
          DV.on = DV.bright > 0;
          paintLed();
        });
      });
    }

    if (base === 'relay') {
      var paintRelay = function () {
        var on = !!DV.on;
        var led = card.querySelector('#relay-led');
        var txt = card.querySelector('#relay-txt');
        var v = card.querySelector('#v-relay');
        if (led) led.classList.toggle('on', on);
        if (txt) txt.textContent = on ? '常开触点吸合（通电）' : '常开触点断开';
        if (v) v.textContent = on ? '吸合' : '断开';
        card.classList.toggle('running', on);
      };
      painters[id] = paintRelay;
      paintRelay();
      card.querySelectorAll('[data-relay]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          /* DV 就是 state.devices.relay 本体（实例 1 没有后缀），
             直接改就等于改了引擎读到的那份状态 */
          DV.on = btn.getAttribute('data-relay') === '1';
          paintRelay();
        });
      });
    }

    if (base === 'pir') {
      var paintPir = function () {
        var on = !!DV.on;
        var v = card.querySelector('#v-pir');
        var n = card.querySelector('#v-pir-n');
        var radar = card.querySelector('#pir-radar');
        var txt = card.querySelector('#pir-txt');
        if (v) v.textContent = on ? '检测到有人' : '无人';
        if (n) n.textContent = DV.count || 0;
        if (radar) radar.classList.toggle('on', on);
        if (txt) txt.textContent = on ? '检测到人体红外变化' : '感应范围内无人';
        card.classList.toggle('running', on);
      };
      painters[id] = paintPir;
      paintPir();
      var pirT = card.querySelector('#pir-toggle');
      if (pirT) pirT.addEventListener('click', function () {
        DV.on = !DV.on;
        if (DV.on) DV.count = (DV.count || 0) + 1;
        paintPir();
        if (DV.on) bus.emit('ir');
      });
      var pirR = card.querySelector('#pir-reset');
      if (pirR) pirR.addEventListener('click', function () {
        DV.count = 0;
        paintPir();
      });
    }

    if (base === 'mp3') {
      var paintMp3 = function () {
        var st = card.querySelector('#v-mp3-st');
        var nm = card.querySelector('#v-mp3-name');
        var vol = card.querySelector('#v-mp3-vol');
        var song = card.querySelector('#v-mp3-song');
        var mode = card.querySelector('#v-mp3-mode');
        var sl = card.querySelector('#sl-mp3');
        if (st) st.textContent = DV.paused ? '已暂停' : (DV.playing ? '播放中' : '停止');
        if (nm) nm.textContent = DV.name || '—';
        if (song) song.textContent = DV.song ? '第' + DV.song + '首' : '';
        if (mode) mode.textContent = ['单曲不循环', '单曲循环', '全部循环', '随机播放'][DV.mode || 0];
        if (vol) vol.textContent = DV.volume == null ? 15 : DV.volume;
        if (sl && document.activeElement !== sl) sl.value = DV.volume == null ? 15 : DV.volume;
        card.classList.toggle('running', !!DV.playing && !DV.paused);
      };
      painters[id] = paintMp3;
      paintMp3();
      var mp3Sl = card.querySelector('#sl-mp3');
      if (mp3Sl) mp3Sl.addEventListener('input', function () {
        /* 第一百零六轮：滑杆同时调节电脑扬声器音量 */
        var E = ZKB.SimEngine && ZKB.SimEngine.mp3;
        if (E && E.setVolume) E.setVolume(parseFloat(mp3Sl.value) || 0);
        else DV.volume = parseFloat(mp3Sl.value) || 0;
        paintMp3();
      });
      card.querySelectorAll('[data-mp3]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var act = btn.getAttribute('data-mp3');
          /* 第一百零六轮：卡片按钮走仿真引擎，真的用扬声器发声 */
          var E = ZKB.SimEngine && ZKB.SimEngine.mp3;
          if (E) {
            if (act === 'play') E.playSong(1);
            else if (act === 'next') E.cmd('playNext');
            else E.cmd('stop');
          } else {
            if (act === 'play') { DV.playing = true; DV.name = DV.name || '001'; }
            else { DV.playing = false; }
          }
          paintMp3();
        });
      });
    }

    if (base === 'tracker') {
      var paintTrk = function () {
        var ch = DV.ch || {};
        var n = 0;
        card.querySelectorAll('[data-trk]').forEach(function (d) {
          var k2 = d.getAttribute('data-trk');
          var on = !!ch[k2];
          if (on) n++;
          d.classList.toggle('on', on);
        });
        var cnt = card.querySelector('#v-trk-n');
        if (cnt) cnt.textContent = n;
      };
      painters[id] = paintTrk;
      paintTrk();
      var trkC = card.querySelector('#trk-center');
      if (trkC) trkC.addEventListener('click', function () {
        DV.ch = { L2: 0, L1: 0, C: 1, R1: 0, R2: 0 };
        paintTrk();
      });
      card.querySelectorAll('[data-trk]').forEach(function (d) {
        d.addEventListener('click', function () {
          var k2 = d.getAttribute('data-trk');
          DV.ch = DV.ch || {};
          DV.ch[k2] = DV.ch[k2] ? 0 : 1;
          paintTrk();
        });
      });
    }

    if (base === 'powerMeter') {
      var paintPw = function () {
        var vv = DV.v == null ? 5 : DV.v;
        var aa = DV.a == null ? 0.12 : DV.a;
        var set = function (sid, txt) { var e = card.querySelector(sid); if (e) e.textContent = txt; };
        set('#v-pw-v', vv.toFixed(2));
        set('#v-pw-a', aa.toFixed(2));
        set('#v-pw-w', (vv * aa).toFixed(2));
        var sl = card.querySelector('#sl-pw');
        if (sl && document.activeElement !== sl) sl.value = Math.round(aa * 1000);
      };
      painters[id] = paintPw;
      paintPw();
      var pwSl = card.querySelector('#sl-pw');
      if (pwSl) pwSl.addEventListener('input', function () {
        DV.a = (parseFloat(pwSl.value) || 0) / 1000;
        DV.w = (DV.v || 5) * DV.a;
        paintPw();
      });
    }

    if (base === 'gravity') {
      var GR_COLORS = [
        ['红', 220, 60, 50], ['绿', 60, 190, 90], ['蓝', 60, 110, 230],
        ['黄', 230, 200, 60], ['白', 240, 240, 240],
      ];
      var paintGr = function () {
        var set = function (sid, txt) { var e = card.querySelector(sid); if (e) e.textContent = txt; };
        set('#v-gr-r', DV.r == null ? 0 : Math.round(DV.r));
        set('#v-gr-g', DV.g == null ? 0 : Math.round(DV.g));
        set('#v-gr-b', DV.b == null ? 0 : Math.round(DV.b));
        set('#v-gr-l', DV.l == null ? 0 : Math.round(DV.l));
      };
      painters[id] = paintGr;
      paintGr();
      var sw = card.querySelector('#gr-swatches');
      if (sw) {
        sw.innerHTML = GR_COLORS.map(function (c, i) {
          return '<span class="chip-btn" data-gr="' + i + '" style="border-left:4px solid rgb(' +
            c[1] + ',' + c[2] + ',' + c[3] + ')">' + c[0] + '</span>';
        }).join('');
        sw.querySelectorAll('[data-gr]').forEach(function (b) {
          b.addEventListener('click', function () {
            var c = GR_COLORS[parseInt(b.getAttribute('data-gr'), 10)] || GR_COLORS[0];
            DV.r = c[1]; DV.g = c[2]; DV.b = c[3];
            DV.l = Math.round(0.299 * c[1] + 0.587 * c[2] + 0.114 * c[3]) * 3;
            paintGr();
          });
        });
      }
    }

    if (base === 'angle') {
      var paintAng = function () {
        var deg = DV.deg == null ? 45 : DV.deg;
        var v = card.querySelector('#v-ang');
        var nd = card.querySelector('#ang-needle');
        var sl = card.querySelector('#sl-ang');
        if (v) v.textContent = Math.round(deg);
        if (nd) nd.style.transform = 'rotate(' + deg + 'deg)';
        if (sl && document.activeElement !== sl) sl.value = Math.round(deg);
      };
      painters[id] = paintAng;
      paintAng();
      var angSl = card.querySelector('#sl-ang');
      if (angSl) angSl.addEventListener('input', function () {
        DV.deg = parseFloat(angSl.value) || 0;
        paintAng();
      });
      card.querySelectorAll('[data-ang]').forEach(function (b) {
        b.addEventListener('click', function () {
          DV.deg = parseFloat(b.getAttribute('data-ang')) || 0;
          paintAng();
        });
      });
    }

    if (base === 'irTx') {
      var paintIrTx = function () {
        var e = card.querySelector('#v-irtx');
        if (e) e.textContent = DV.last ? '0x' + Number(DV.last).toString(16).toUpperCase() : '—';
      };
      painters[id] = paintIrTx;
      paintIrTx();
      card.querySelectorAll('[data-irtx]').forEach(function (b) {
        b.addEventListener('click', function () {
          DV.last = parseInt(b.getAttribute('data-irtx'), 16);
          paintIrTx();
        });
      });
    }

    if (base === 'irRx') {
      var paintIrRx = function () {
        var e = card.querySelector('#v-irrx');
        if (e) e.textContent = DV.code ? '0x' + Number(DV.code).toString(16).toUpperCase() : '—';
      };
      painters[id] = paintIrRx;
      paintIrRx();
      var inj = card.querySelector('#irrx-inject');
      if (inj) inj.addEventListener('click', function () {
        DV.code = 0x0C;
        paintIrRx();
        bus.emit('ir');
      });
    }

    /* 风扇 / 直流电机 / 舵机 / 加热 / 水泵：程序驱动时也要看得见变化 */
    if (base === 'fan') {
      var paintFan = function () {
        var p = Math.max(0, Math.min(100, Number(DV.power) || 0));
        var v = card.querySelector('#v-fan');
        if (v) v.textContent = Math.round(p);
        var blade = card.querySelector('.fan-wrap .fan-spin');
        if (blade) {
          if (p > 0) {
            blade.classList.add('spin');
            blade.style.setProperty('--spin-dur', Math.max(0.12, 1.2 - p / 100 * 1.05) + 's');
          } else { blade.classList.remove('spin'); }
        }
        var sl = card.querySelector('#sl-fan');
        if (sl && document.activeElement !== sl) sl.value = Math.round(p);
        card.classList.toggle('running', p > 0);
      };
      painters[id] = paintFan;
    }

    /* 第九十四轮：心率血氧卡片实时读数（程序运行与卡片按钮都能刷新） */
    if (base === 'heartRate') {
      var paintHr = function () {
        var d = DV || {};
        var bpm = card.querySelector('#v-hr-bpm'), spo = card.querySelector('#v-hr-spo2');
        var stt = card.querySelector('#v-hr-state');
        if (bpm) bpm.textContent = d.ir_D || 0;
        if (spo) spo.textContent = d.red_D || 0;
        if (stt) stt.textContent = d.init
          ? (d.ir_D ? '测量完成（最近一次读数）' : '已初始化，等待测量')
          : '尚未测量（可运行「启动测量」积木）';
        card.classList.toggle('running', !!d.ir_D);
      };
      painters[id] = paintHr;
    }

    /* 第八十九轮：舞台模式切换颜色后，仿真卡片的识别结果与按钮高亮同步 */
    if (base === 'color') {
      var paintColor = function () {
        var nm = DV.name || 'red';
        var pre = COLOR_PRESETS[nm];
        var v = card.querySelector('#v-color');
        if (v && pre) v.textContent = pre.label;
        card.querySelectorAll('[data-color]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-color') === nm);
        });
      };
      painters[id] = paintColor;
    }

    if (base === 'motor') {
      var paintMotor = function () {
        var vv = Number(DV.vel) || 0;
        var v = card.querySelector('#v-motor');
        if (v) v.textContent = vv;
        var st = card.querySelector('#v-motor-state');
        if (st) st.textContent = vv === 0 ? '停止' : (vv > 0 ? '正转' : '反转');
        var blade = card.querySelector('.motor-spin');
        if (blade) {
          /* 第九十轮：默认不挂 .spin，点正转 / 反转或程序驱动后才开始转 */
          if (vv === 0) blade.classList.remove('spin');
          else {
            blade.classList.add('spin');
            blade.style.setProperty('--spin-dur', Math.max(0.08, 0.9 - Math.abs(vv) / 100 * 0.8) + 's');
            blade.style.animationDirection = vv > 0 ? 'normal' : 'reverse';
          }
        }
        card.classList.toggle('running', vv !== 0);
        card.querySelectorAll('[data-motor]').forEach(function (b) {
          var bv = parseInt(b.getAttribute('data-motor'), 10);
          b.classList.toggle('on', bv === 0 ? vv === 0 : (vv !== 0 && (bv > 0) === (vv > 0)));
        });
      };
      painters[id] = paintMotor;
      paintMotor();
    }

    if (base === 'servo') {
      var paintServo = function () {
        var a = DV.angle == null ? 90 : DV.angle;
        var v = card.querySelector('#v-servo');
        if (v) v.textContent = Math.round(a);
        var horn = card.querySelector('.servo-horn');
        if (horn) horn.style.transform = 'rotate(' + (a - 90) + 'deg)';
      };
      paintServo();
      painters[id] = function () {
        var a = DV.angle == null ? 90 : DV.angle;
        var horn = card.querySelector('.servo-horn');
        if (horn) horn.style.transform = 'rotate(' + (a - 90) + 'deg)';
        paintServo();
      };
    }

    if (base === 'pump') {
      painters[id] = function () {
        var p = Math.max(0, Math.min(100, Number(DV.power) || 0));
        var v = card.querySelector('#v-pump');
        var vp = card.querySelector('#v-pump-p');
        var sl = card.querySelector('#sl-pump');
        if (v) v.textContent = p > 0 ? '打开' : '关闭';
        if (vp) vp.textContent = Math.round(p);
        if (sl && document.activeElement !== sl) sl.value = Math.round(p);
        card.classList.toggle('running', p > 0);
      };
    }

    if (base === 'heater') {
      painters[id] = function () {
        var p = Math.max(0, Math.min(100, Number(DV.power) || 0));
        var v = card.querySelector('#v-heater');
        var sl = card.querySelector('#sl-heater');
        if (v) v.textContent = Math.round(p);
        if (sl && document.activeElement !== sl) sl.value = Math.round(p);
        card.classList.toggle('running', p > 0);
      };
    }

    /* —— 小车：点击地图放置障碍物，右键移除；方向 / 车速 / 状态实时回显 —— */
    if (base === 'car') {
      bindCarMap(card, DV);
      painters[id] = function () {
        var deg = card.querySelector('#v-car-deg');
        if (deg) deg.textContent = Math.round(DV.deg || 0);
        var obs = card.querySelector('#v-car-obs');
        if (obs) obs.textContent = (DV.obstacles || []).length;
        var moving = (DV.l || 0) !== 0 || (DV.r || 0) !== 0;
        var sv = card.querySelector('#v-car-state');
        if (sv) {
          if (!moving) sv.textContent = '停止';
          else if (DV._stopped) sv.textContent = '避障停车';
          else if (DV._dist != null && DV._dist < 30) sv.textContent = '前方障碍';
          else sv.textContent = ['f', 'b', 'l', 'r'].indexOf(DV._dir) >= 0
            ? ({ f: '前进', b: '后退', l: '左转', r: '右转' }[DV._dir]) : '行驶中';
        }
        var dir = DV._dir;
        if (!dir || (dir !== 's' && !moving)) dir = 's';
        card.querySelectorAll('[data-car-dir]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-car-dir') === dir);
        });
        var sl = card.querySelector('#sl-car');
        if (sl && document.activeElement !== sl && moving) {
          sl.value = Math.round(Math.abs((DV.l || 0) + (DV.r || 0)) / 2);
        }
      };
      painters[id]();
    }

    /* —— 通讯网络卡片 —— */
    if (base === 'wifi') {
      card.querySelector('#wifi-toggle').addEventListener('click', function () {
        var n = state.net.wifi;
        n.connected = !n.connected;
        n.ssid = n.connected ? '教室WiFi' : '';
      });
    }
    if (base === 'radio') {
      card.querySelector('#radio-test').addEventListener('click', function () {
        var msg = card.querySelector('#radio-in').value || '你好';
        state.net.radio.lastMsg = msg;
        bus.emit('radio');
      });
    }
    if (base === 'ntp') {
      card.querySelector('#ntp-test').addEventListener('click', function () {
        state.net.ntp.synced = true;
      });
    }
    if (base === 'mqtt') {
      var mqttRuntime = function () {
        return (ZKB.SimEngine && ZKB.SimEngine.runtime) ? ZKB.SimEngine.runtime() : null;
      };
      card.querySelector('#mqtt-inject').addEventListener('click', function () {
        var topic = (card.querySelector('#mqtt-topic').value || '').trim();
        var msg = card.querySelector('#mqtt-msg').value || '';
        if (!topic) { if (ZKB.toast) ZKB.toast('请先填写主题'); return; }
        state.net.mqtt.connected = true;
        if (ZKB.SimEngine.injectMqtt) ZKB.SimEngine.injectMqtt(topic, msg, 'manual');
        refreshNetUI();
      });
      /* 第七十六轮：连接 / 断开 / 清空，直接驱动仿真运行时 */
      var connBtn = card.querySelector('#mqtt-connect');
      if (connBtn) connBtn.addEventListener('click', function () {
        var rt = mqttRuntime();
        if (rt && rt.mqttDoConnect) rt.mqttDoConnect();
        else {
          state.net.mqtt.connected = true;
          if (ZKB.toast) ZKB.toast('MQTT 虚拟通道已连接');
          refreshNetUI();
        }
      });
      var disBtn = card.querySelector('#mqtt-disconnect');
      if (disBtn) disBtn.addEventListener('click', function () {
        var rt = mqttRuntime();
        if (rt && rt.mqttDisconnect) rt.mqttDisconnect();
        else {
          state.net.mqtt.connected = false;
          if (ZKB.MqttBus && ZKB.MqttBus.close) ZKB.MqttBus.close();
          refreshNetUI();
        }
      });
      var clearBtn = card.querySelector('#mqtt-clear');
      if (clearBtn) clearBtn.addEventListener('click', function () {
        var rt = mqttRuntime();
        if (rt && rt.mqttClearHistory) rt.mqttClearHistory();
        else { state.net.mqtt.history = []; refreshNetUI(); }
      });
      /* 第八十一轮：客户端ID / 服务器IP / 用户名 / 密码可直接设置并保存 */
      var saveBtn = card.querySelector('#mqtt-save');
      if (saveBtn) saveBtn.addEventListener('click', function () {
        var g = function (id) { var e = card.querySelector('#' + id); return e ? e.value : ''; };
        state.net.mqtt.clientId = (g('mqtt-client') || '').trim();
        state.net.mqtt.host = (g('mqtt-server') || '').trim();
        /* 第八十五轮：填 ws:// / wss:// 直接作为在线通道地址；填 IP 自动拼局域网端口 */
        state.net.mqtt.wsUrl = /^wss?:\/\//i.test(state.net.mqtt.host) ? state.net.mqtt.host : '';
        state.net.mqtt.user = (g('mqtt-user') || '').trim();
        state.net.mqtt.pwd = g('mqtt-pwd') || '';
        state.net.mqtt.topic = g('mqtt-topic') || 'classroom/light';
        refreshNetUI();
        if (ZKB.toast) ZKB.toast('MQTT 连接参数已保存');
      });
      var topicSel = card.querySelector('#mqtt-topic');
      if (topicSel) topicSel.addEventListener('change', function () {
        state.net.mqtt.topic = topicSel.value;
      });
      /* 第八十五轮：连接按钮统一打开在线通道。
         留空 / 127.0.0.1 用公共在线代理，填 ws:// 或局域网 IP 用自建 broker。 */
      if (connBtn) connBtn.addEventListener('click', function () {
        var host = state.net.mqtt.host || '';
        if (ZKB.MqttBus && ZKB.MqttBus.open) {
          ZKB.MqttBus.open({
            wsUrl: state.net.mqtt.wsUrl || '',
            host: host,
            clientId: state.net.mqtt.clientId,
            user: state.net.mqtt.user, pwd: state.net.mqtt.pwd
          });
          state.net.mqtt.connected = true;
          var info = ZKB.MqttBus.lanStatus ? ZKB.MqttBus.lanStatus() : null;
          if (ZKB.toast) ZKB.toast('正在连接在线 MQTT 通道：' + (info ? info.url : host));
          refreshNetUI();
        }
      });
      /* 第八十二轮：手动删除当前主题（至少保留一个） */
      var delTopic = card.querySelector('#mqtt-topic-del');
      if (delTopic) delTopic.addEventListener('click', function () {
        var sel = card.querySelector('#mqtt-topic');
        var cur = sel ? sel.value : '';
        var arr = (state.net.mqtt.topicOptions || []).filter(function (t) { return t !== cur; });
        if (!arr.length) arr = ['classroom/light'];
        state.net.mqtt.topicOptions = arr;
        state.net.mqtt.topic = arr[0];
        if (ZKB.SimBoard && ZKB.SimBoard.rerenderCards) ZKB.SimBoard.rerenderCards();
        if (ZKB.toast) ZKB.toast('已删除主题「' + cur + '」');
      });
      /* 第八十二轮：模拟「发送消息」（与「模拟服务器下发」的接收方向相反） */
      var pubBtn = card.querySelector('#mqtt-publish');
      if (pubBtn) pubBtn.addEventListener('click', function () {
        var sel = card.querySelector('#mqtt-topic');
        var topic = sel ? sel.value : '';
        var msgEl = card.querySelector('#mqtt-msg');
        var msg = msgEl ? msgEl.value : '';
        if (!topic) { if (ZKB.toast) ZKB.toast('请先选择主题'); return; }
        state.net.mqtt.connected = true;
        var rt = mqttRuntime();
        if (rt && rt.mqttPub) rt.mqttPub(topic, msg);
        else if (ZKB.MqttBus) ZKB.MqttBus.publish(topic, msg);
        refreshNetUI();
      });
    }
    /* 第八十轮：掌控IOT 大卡 —— 局域网设备发现 + 收发 */
    if (base === 'iot') {
      bindIotCard(card);
    }
    /* 第六十轮：蓝牙卡片 —— 模拟「电脑已连上这块板子」 */
    if (base === 'ble') {
      var bt = card.querySelector('#ble-toggle');
      if (bt) bt.addEventListener('click', function () {
        state.net.ble.connected = !state.net.ble.connected;
        if (state.net.ble.connected && !state.net.ble.on) {
          state.net.ble.on = true;
          state.net.ble.name = state.net.ble.name || 'mpy_hid';
        }
        refreshNetUI();
      });
    }
    if (base === 'asr') {
      card.querySelectorAll('[data-asr]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.net.asr.text = b.getAttribute('data-asr');
          card.querySelector('#v-asr').textContent = state.net.asr.text;
        });
      });
    }
    /* 第六十一轮：画笔卡片 —— 一键清掉舞台笔迹 */
    if (base === 'pen') {
      var pc = card.querySelector('#pen-clear');
      if (pc) pc.addEventListener('click', function () {
        if (ZKB.Stage && ZKB.Stage.penClear) ZKB.Stage.penClear();
        if (ZKB.toast) ZKB.toast('已擦除舞台笔迹');
        refreshPenCard();
      });
    }
    if (base === 'weather') bindWeather(card);
    /* ---------- 第二十九轮：八年级新增硬件的交互 ---------- */
    if (base === 'magnetic') {
      var slMag = card.querySelector('#sl-mag');
      var vMag = card.querySelector('#v-mag');
      if (slMag) {
        slMag.addEventListener('input', function () {
          var deg = parseInt(slMag.value, 10);
          vMag.textContent = deg;
          simSet('magnetic.heading', deg);
        });
      }
      card.querySelectorAll('[data-magdir]').forEach(function (b) {
        b.addEventListener('click', function () {
          var deg = parseInt(b.getAttribute('data-magdir'), 10);
          if (slMag) slMag.value = deg;
          vMag.textContent = deg;
          simSet('magnetic.heading', deg);
        });
      });
      var magCal = card.querySelector('#mag-cal');
      if (magCal) magCal.addEventListener('click', function () {
        simSensorCalibrate('magnetic');
        if (slMag) { slMag.value = 0; }
        vMag.textContent = 0;
      });
      var magPeel = card.querySelector('#mag-peel');
      if (magPeel) magPeel.addEventListener('click', function () { simSensorPeel('magnetic'); });
    }
    if (base === 'gps') {
      var gpsSearch = card.querySelector('#gps-search');
      if (gpsSearch) gpsSearch.addEventListener('click', function () {
        /* 仿真里点一下就当作搜到 8 颗星 */
        simSet('gps.ready', 1);
        simSet('gps.num', 8);
        var n = card.querySelector('#v-gps-n');
        if (n) n.textContent = '8';
        var s = card.querySelector('#v-gps');
        if (s) { s.textContent = '已定位'; s.style.color = '#3ddc84'; }
        refreshGps(card);
      });
      var gpsLost = card.querySelector('#gps-lost');
      if (gpsLost) gpsEventLost(card);
      /* 第三十三轮：用电脑的真实定位 */
      var gpsReal = card.querySelector('#gps-real');
      if (gpsReal) gpsReal.addEventListener('click', function () {
        var info = card.querySelector('#gps-real-info');
        gpsReal.textContent = '正在获取…';
        gpsReal.style.opacity = '.6';
        gpsRealUseReal(card, info, function () {
          gpsReal.textContent = '📍 用电脑定位（真实数据）';
          gpsReal.style.opacity = '';
        });
      });
    }
    if (base === 'rfid') {
      card.querySelectorAll('[data-rfid]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-rfid');
          simRfidScan(id);
          var v = card.querySelector('#v-rfid');
          if (v) v.textContent = id;
        });
      });
    }
    if (base === 'speech2') {
      card.querySelectorAll('[data-asr2]').forEach(function (b) {
        b.addEventListener('click', function () {
          var t = b.getAttribute('data-asr2');
          simAsr2(t);
          var v = card.querySelector('#v-asr2');
          if (v) v.textContent = t;
        });
      });
    }
  }

  /* ---------- 仿真运行时桥接小工具 ----------
     这几个新设备的状态存在 sim-engine 的 S 对象里（S.sensor / S.rfid / S.asr2），
     但 sim-board拿不到 S 引用，所以走 ZKB.Sim 的事件总线通知引擎。 */
  function simSet(key, val) {
    ZKB.bus && ZKB.bus.emit('sim-set', { key: key, val: val });
  }
  function simSensorCalibrate(which) {
    ZKB.bus && ZKB.bus.emit('sim-sensor', { act: 'calibrate', which: which });
  }
  function simSensorPeel(which) {
    ZKB.bus && ZKB.bus.emit('sim-sensor', { act: 'peel', which: which });
  }
  function simRfidScan(id) {
    ZKB.bus && ZKB.bus.emit('sim-rfid', { id: id });
  }
  function simAsr2(text) {
    ZKB.bus && ZKB.bus.emit('sim-asr2', { text: text });
  }
  function gpsEventLost(card) {
    simSet('gps.ready', 0);
    simSet('gps.num', 0);
    simSet('gps.utc', '');
    /* 第三十三轮：「丢失信号」同时清掉真实定位缓存，
       否则点过「用电脑定位」后再点这个，真实数据还会继续被gpsParse 采用。 */
    ZKB.bus && ZKB.bus.emit('sim-gps-clear', null);
    var n = card.querySelector('#v-gps-n');
    if (n) n.textContent = '0';
    var s = card.querySelector('#v-gps');
    if (s) { s.textContent = '未定位'; s.style.color = ''; }
    var info = card.querySelector('#gps-real-info');
    if (info) { info.textContent = ''; info.style.color = ''; }
    refreshGps(card);
  }
  /* GPS 面板的经纬度 / UTC 文本（由引擎在每次 tick 后回填） */
  function refreshGps(card) {
    var d = ZKB.state && ZKB.state.gpsView;
    if (!d) return;
    var loc = card.querySelector('#v-gps-loc');
    if (loc) {
      loc.textContent = (d.ready ? '经度 ' + d.lon + '　纬度 ' + d.lat +
        '　海拔 ' + d.alt + ' ' + (d.altUnit || '') : '经度 —　纬度 —　海拔 —');
    }
    var tm = card.querySelector('#v-gps-time');
    if (tm) tm.textContent = 'UTC ' + (d.utc || '—');
    /* 第三十三轮：显示数据来源（真实定位 / 模拟）*/
    var s = card.querySelector('#v-gps');
    if (s && d.ready) {
      s.textContent = d.real ? '已定位（真实）' : '已定位（模拟）';
      s.style.color = d.real ? '#3ddc84' : '#ffb020';
    }
    var info = card.querySelector('#gps-real-info');
    if (info && d.real) {
      info.innerHTML = '✓ 正在使用电脑真实定位' +
        (d.acc ? '（精度 ±' + d.acc + ' m）' : '');
      info.style.color = '#3ddc84';
    }
  }

  /* ============================================================
   * 第三十三轮：调用电脑真实定位
   *
   * sim-board 拿不到 sim-engine 的 S 引用，走事件总线请引擎执行；
   * navigator.geolocation 只在安全上下文（https / localhost）可用，
   * file:// 直接打开会被浏览器拒绝 —— 这里提前判断并给出可操作的提示。
   * ============================================================ */
  function gpsRealUseReal(card, info, done) {
    if (!global.navigator || !navigator.geolocation) {
      if (info) {
        info.innerHTML = '✗ 当前浏览器不支持定位，请用 Chrome / Edge';
        info.style.color = '#f87171';
      }
      if (done) done();
      return;
    }
    if (location.protocol === 'file:') {
      if (info) {
        info.innerHTML = '✗ 定位需要安全上下文。请用<b>本地服务器</b>打开本页面' +
          '（如 <code>http://localhost</code>），直接双击 HTML 文件无法定位。';
        info.style.color = '#f87171';
      }
      if (done) done();
      return;
    }
    if (info) { info.textContent = '正在向浏览器申请定位权限…'; info.style.color = '#9aa3af'; }
    ZKB.bus && ZKB.bus.emit('sim-gps-real', {
      cb: function (ok, msg) {
        if (ok) {
          simSet('gps.ready', 1);   /* 让 gpsParse 能出数 */
          var n = card.querySelector('#v-gps-n');
          var d = ZKB.state && ZKB.state.gpsView;
          if (n && d) n.textContent = d.num;
          refreshGps(card);
          if (info) {
            info.innerHTML = '✓ ' + msg + (d && d.acc ? '，精度 ±' + d.acc + ' m' : '');
            info.style.color = '#3ddc84';
          }
        } else {
          if (info) {
            info.innerHTML = '✗ ' + msg + '。请点「模拟搜星」继续演示。';
            info.style.color = '#f87171';
          }
        }
        if (done) done();
      }
    });
    /* 引擎未启动时 bus 可能没监听，给个兜底提示 */
    setTimeout(function () {
      if (info && /正在向浏览器申请/.test(info.textContent)) {
        info.innerHTML = '✗ 仿真引擎未启动，请先点「运行」。';
        info.style.color = '#f87171';
        if (done) done();
      }
    }, 1200);
  }

  /* ============================================================
   * 天气卡片（第二十二轮）
   *   · 城市库：内置 6 城 + 手动添加任意城市（Open-Meteo 地理编码）
   *   · 六项数据：天气现象 / 最高温 / 最低温 / 湿度 / 风向 / 风力(级)
   *   · 查询结果写入 state.net.weatherResult，供天气积木与舞台共享
   * ============================================================ */
  function renderCityList(card) {
    var box = card.querySelector('#wx-cities');
    if (!box || !ZKB.Weather) return;
    var names = ZKB.Weather.cities();
    var user = ZKB.Weather.userCities().map(function (c) { return c.name; });
    var cur = state.net.weatherCity;
    box.innerHTML = names.map(function (n) {
      var mine = user.indexOf(n) >= 0;
      return '<span class="wx-city' + (n === cur ? ' on' : '') + (mine ? ' mine' : '') +
        '" data-city="' + n + '" title="' + (mine ? '手动添加的城市（可移除）' : '内置城市') + '">' +
        n + (mine ? '<i class="wx-x" data-rm="' + n + '" title="移除">×</i>' : '') + '</span>';
    }).join('');
  }
  /* 把六项数据写进卡片 + 全局（供积木 / 舞台使用） */
  function applyWeather(card, d) {
    if (!d) return;
    var map = {
      text: d.text,
      high: (d.high != null ? d.high : '—') + '℃',
      low: (d.low != null ? d.low : '—') + '℃',
      humidity: (d.humidity != null ? d.humidity : '—') + '%',
      wind: d.wind || '—',
      windLevel: (d.windLevel != null ? d.windLevel : '—') + ' 级'
    };
    Object.keys(map).forEach(function (k) {
      var el = card.querySelector('#wx-' + k);
      if (el) el.textContent = map[k];
    });
    var cityEl = card.querySelector('#v-weather-city');
    if (cityEl && d.city) cityEl.textContent = d.city;
    var srcEl = card.querySelector('#v-weather-src');
    if (srcEl) {
      srcEl.textContent = d.source === 'net' ? '联网数据' :
        (d.source === 'sim' ? '离线模拟' : '未查询');
      srcEl.className = 'wx-src ' + (d.source === 'net' ? 'net' : 'sim');
    }
    var out = card.querySelector('#v-weather-now');
    if (out) {
      /* 摘要：城市 + 天气现象 + 温度区间 + 数据来源 + 同步提示 */
      var srcTxt = d.source === 'net' ? '联网数据' : (d.source === 'sim' ? '离线模拟' : '未查询');
      var detail = d.source === 'net'
        ? (d.windKmh != null ? '　风速 ' + d.windKmh + 'km/h' : '')
        : (d.month ? '　按 ' + d.month + ' 月气候模拟' : '　无网络，按月份气候模拟');
      out.textContent = (d.city || '') + '　' + (d.text || '') + '　' +
        (d.low != null ? d.low : '—') + '~' + (d.high != null ? d.high : '—') + '℃　' +
        srcTxt + detail + '　已同步到积木「城市 □ 的天气 □」';
    }
    /* 同步全局：天气积木、舞台情境、监视器共用 */
    state.net.weatherCity = d.city || state.net.weatherCity;
    state.net.weatherResult = {
      city: d.city, text: d.text,
      high: String(d.high), low: String(d.low),
      humidity: String(d.humidity), wind: d.wind,
      windLevel: String(d.windLevel), windKmh: d.windKmh,
      source: d.source
    };
    renderCityList(card);
  }
  function queryCity(card, city) {
    state.net.weatherCity = city;
    renderCityList(card);
    var srcEl = card.querySelector('#v-weather-src');
    if (srcEl) { srcEl.textContent = '查询中…'; srcEl.className = 'wx-src'; }
    if (!ZKB.Weather) return;
    ZKB.Weather.query(city, true).then(function (d) { applyWeather(card, d); });
  }
  function bindWeather(card) {
    var msgEl = card.querySelector('#wx-msg');
    var say = function (t, bad) {
      if (!msgEl) return;
      msgEl.textContent = t;
      msgEl.className = 'wx-hint' + (bad ? ' bad' : '');
    };
    renderCityList(card);
    /* 城市库：点击查询（× 优先为移除） */
    card.querySelector('#wx-cities').addEventListener('click', function (e) {
      var rm = e.target.closest ? e.target.closest('[data-rm]') : null;
      if (rm) {
        e.stopPropagation();
        var rn = rm.getAttribute('data-rm');
        var r = ZKB.Weather.removeCity(rn);
        say(r.msg, !r.ok);
        renderCityList(card);
        return;
      }
      var btn = e.target.closest ? e.target.closest('[data-city]') : null;
      if (btn) queryCity(card, btn.getAttribute('data-city'));
    });
    /* 手动添加城市 */
    var input = card.querySelector('#wx-new');
    var doAdd = function () {
      var v = (input.value || '').trim();
      if (!v) { say('请先输入城市名', true); return; }
      say('正在查询「' + v + '」坐标…');
      ZKB.Weather.addCity(v).then(function (r) {
        say(r.msg, !r.ok);
        if (!r.ok) return;
        if (input) input.value = '';
        renderCityList(card);
        queryCity(card, r.city.name);
      });
    };
    var addBtn = card.querySelector('#wx-add-btn');
    if (addBtn) addBtn.addEventListener('click', doAdd);
    if (input) {
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') doAdd(); });
    }
    /* 刷新当前城市 */
    var rf = card.querySelector('#wx-refresh');
    if (rf) rf.addEventListener('click', function () {
      queryCity(card, state.net.weatherCity || '北京');
    });
    /* 若程序已跑过天气积木，把结果回填到卡片 */
    var wr = state.net.weatherResult;
    if (wr && wr.city) {
      applyWeather(card, Object.assign({}, wr, {
        high: parseFloat(wr.high), low: parseFloat(wr.low),
        humidity: parseFloat(wr.humidity), windLevel: parseFloat(wr.windLevel)
      }));
    } else {
      /* 首次打开卡片即自动查询当前城市，避免六项数据空着「—」 */
      queryCity(card, state.net.weatherCity || '北京');
    }
  }

  /* ============================================================
   * 视觉循环（板载传感自发变化 + 执行器动画 + 小车运动学）
   * ============================================================ */
  var lastT = 0, netUITick = 0, liveTick = 0;

  /* 第五十轮：调一遍所有已登记的卡片绘制函数 */
  function syncLiveCards() {
    var ids = Object.keys(painters);
    for (var i = 0; i < ids.length; i++) {
      try { painters[ids[i]](); } catch (e) { /* 单张卡片出错不影响其它 */ }
    }
  }
  function visualLoop(ts) {
    var dt = Math.min(0.05, (ts - lastT) / 1000 || 0);
    lastT = ts;
    // 板载声音冲击衰减
    if (state.soundBurst > 0) state.soundBurst = Math.max(0, state.soundBurst - dt * 2.2);
    var mic = state.devices.mic;
    if (mic.burst > 0) mic.burst = Math.max(0, mic.burst - dt * 2.2);

    /* 🎲 随机仿真模式：仅被点击 🎲 的传感器自动波动，其余保持静止 */
    var panel = document.getElementById('sensor-panel');
    var panelOpen = panel && !panel.classList.contains('hidden');
    if (state.randomMode.sound) {
      state.sound += (Math.random() - 0.5) * 1400 * dt * 3;
      state.sound = Math.max(0, Math.min(4095, state.sound));
    }
    if (state.randomMode.light) {
      state.light += (Math.random() - 0.5) * 1200 * dt * 3;
      state.light = Math.max(0, Math.min(4095, state.light));
    }
    // 面板打开时同步滑块数值（仅随机模式下需要刷新）
    if (panelOpen && (state.randomMode.sound || state.randomMode.light)) {
      syncPanelUI();
    }

    if (state.added.indexOf('car') >= 0) tickCar(dt);
    drawCar();

    /* 网络卡片状态刷新（约 5 次/秒） */
    netUITick += dt;
    if (netUITick > 0.2) {
      netUITick = 0;
      refreshNetUI();
      /* 巡线小车卡片：电机 / 循线 / 测距 状态 */
      if (state.added.indexOf('traceCar') >= 0) refreshTraceCard();
    }

    /* 第五十轮：执行器类卡片的实时绘制（约 7 次/秒）
       程序里改了 LED 亮度 / 继电器 / 风扇 / 舵机…，卡片画面立刻跟着变 */
    liveTick += dt;
    if (liveTick > 0.15) {
      liveTick = 0;
      syncLiveCards();
    }

    /* 拓展「麦克风」：模拟（制造声音/滑杆）或真实音量
       → 同步到卡片显示、板载麦克风读数（掌控板）与传感器面板 */
    if (state.added.indexOf('mic') >= 0) {
      var m2 = state.devices.mic;
      var shown = extMic.on
        ? Math.round(m2.v)
        : Math.max(0, Math.min(4095, Math.round(m2.v * 0.6 + m2.burst * 3300)));
      var mv = document.getElementById('v-mic');
      if (mv) mv.textContent = shown;
      if (!state.micRealOn && !state.randomMode.sound) {
        state.sound = shown;
        bus.emit('sensor_sound', shown);
        if (panelOpen) syncPanelUI();
      }
    }

    requestAnimationFrame(visualLoop);
  }

  /* 第六十一轮：把画笔的实时状态刷到卡片上
     （颜色色块 + hex、粗细、落笔/抬笔、跟随的元素名） */
  function refreshPenCard() {
    var card = document.getElementById('card-pen');
    if (!card || !ZKB.Stage || !ZKB.Stage.penInfo) return;
    var info;
    try { info = ZKB.Stage.penInfo(); } catch (e) { return; }
    var set = function (id, txt) {
      var el = card.querySelector('#' + id);
      if (el) el.textContent = txt;
    };
    var sw = card.querySelector('#v-pen-swatch');
    if (sw) sw.style.background = info.hex;
    set('v-pen-hex', info.hex);
    set('v-pen-size', info.size);
    set('v-pen-down', info.down ? '落笔中' : '抬笔');
    var downEl = card.querySelector('#v-pen-down');
    if (downEl) downEl.style.color = info.down ? '#e0483e' : '';
    set('v-pen-holder', '跟随：' + (info.holder || '—（运行时会自动放置画笔）'));
  }

  function refreshNetUI() {
    var n = state.net;
    var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
    set('v-wifi', n.wifi.connected ? '已连接 ' + n.wifi.ssid : '未连接');
    set('v-radio-g', n.radio.group);
    set('v-radio-msg', n.radio.lastMsg || '—');
    set('v-ntp', n.ntp.synced ? '已同步（东八区）' : '未同步');
    if (n.ntp.synced) {
      var d = new Date();
      var pad = function (x) { return (x < 10 ? '0' : '') + x; };
      set('v-ntp-time', d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()));
    }
    /* 第八十六轮：舵机引脚 / RFID SDA·SCL 随官方积木初始化同步 */
    var rt86 = (ZKB.SimEngine && ZKB.SimEngine.runtime) ? ZKB.SimEngine.runtime() : null;
    if (rt86 && rt86.rfid) set('v-rfid-pins', 'SDA=P' + rt86.rfid.sda + '　SCL=P' + rt86.rfid.scl);
    var sd86 = (ZKB.state && ZKB.state.devices && ZKB.state.devices.servo)
      ? (ZKB.state.devices.servo[1] || {}) : null;
    if (sd86) set('v-servo-pin', '引脚：P' + (sd86.pinLabel || sd86.pin || '1') +
      '（servo(' + (sd86.pin || '1') + ')）');
    set('v-mqtt', n.mqtt.connected
      ? '已连接 ' + (ZKB.MqttBus && ZKB.MqttBus.isReal() ? '真实服务器 ' : '') + (n.mqtt.host || '')
      : '未连接');
    set('v-mqtt-cid', '客户端：' + (n.mqtt.clientId || '—') +
      (ZKB.MqttBus && ZKB.MqttBus.isReal() ? '（真实通道）' : '（虚拟通道）'));
    /* 第八十五轮：在线通道状态（同一 WiFi 多设备互通），MQTT 与掌控IOT 两张卡片共享 */
    var lan = (ZKB.MqttBus && ZKB.MqttBus.lanStatus) ? ZKB.MqttBus.lanStatus() : null;
    var lanTxt = !lan ? '本地模式' :
      (lan.state === 'online' ? '已连接 · 多设备互通' :
        lan.state === 'connecting' ? '连接中…' :
          lan.state === 'offline' ? '离线 · 本地可用' : '本地模式');
    set('v-mqtt-lan', lanTxt);
    set('v-iot-lan', lanTxt);
    ['v-mqtt-lan', 'v-iot-lan'].forEach(function (id) {
      var e = document.getElementById(id);
      if (e) e.className = 'lan-' + (lan ? lan.state : 'local');
    });
    /* 第七十六轮：订阅主题 + 最近收发记录 */
    var mSubs = n.mqtt.subs || [];
    set('v-mqtt-subs', mSubs.length ? mSubs.join(' · ') : '—');
    var logBox = document.getElementById('v-mqtt-log');
    if (logBox) {
      logBox.textContent = '';
      /* 第八十轮：同一时间发送的同一条消息（本地回环 + 服务器回显）
         在卡片上折叠成一行显示 ↕，数据层历史仍完整保留。 */
      var rawHist = (n.mqtt.history || []).slice(-10).reverse();
      var hist = [];
      rawHist.forEach(function (h) {
        var cp = { dir: h.dir, topic: h.topic, msg: h.msg, at: h.at };
        var prev = hist[hist.length - 1];
        if (prev && prev.topic === cp.topic && prev.msg === cp.msg &&
            Math.abs((prev.at || 0) - (cp.at || 0)) < 1200 && prev.dir !== cp.dir) {
          prev.both = true;
          return;
        }
        hist.push(cp);
      });
      hist = hist.slice(0, 5);
      if (!hist.length) {
        var empty = document.createElement('div');
        empty.className = 'mqtt-log-empty';
        empty.textContent = '暂无收发记录：点「模拟服务器下发」或运行订阅积木';
        logBox.appendChild(empty);
      } else {
        hist.forEach(function (h) {
          var row = document.createElement('div');
          row.className = 'mqtt-log-row ' + (h.dir === 'out' ? 'out' : 'in');
          var dir = document.createElement('span');
          dir.className = 'mqtt-dir';
          dir.textContent = h.both ? '↕' : (h.dir === 'out' ? '↑' : '↓');
          var tp = document.createElement('span');
          tp.className = 'mqtt-topic';
          tp.textContent = h.topic || '—';
          var tx = document.createElement('span');
          tx.className = 'mqtt-msgtext';
          tx.textContent = h.msg;
          var d = new Date(h.at || Date.now());
          var pad = function (x) { return (x < 10 ? '0' : '') + x; };
          var tm = document.createElement('time');
          tm.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
          row.appendChild(dir); row.appendChild(tp); row.appendChild(tx); row.appendChild(tm);
          logBox.appendChild(row);
        });
      }
    }
    /* 第八十轮：掌控IOT 大卡 —— 在线设备 + 局域网收发记录 */
    var iotPeersBox = document.getElementById('v-iot-peers');
    if (iotPeersBox) {
      var is = iotState();
      var pl = (is.peers && is.peers.length) ? is.peers :
        (ZKB.MqttBus && ZKB.MqttBus.peers ? ZKB.MqttBus.peers() :
          [{ id: 'self', name: is.name, self: true }]);
      is.peers = pl;
      iotPeersBox.textContent = '';
      pl.forEach(function (p) {
        var sp = document.createElement('span');
        sp.className = 'iot-peer' + (p.self ? ' self' : '');
        sp.textContent = (p.self ? '● 本机 · ' : '● ') + (p.name || p.id);
        iotPeersBox.appendChild(sp);
      });
      set('v-iot-count', '设备 ' + pl.length + ' 台');
    }
    var iotLog = document.getElementById('v-iot-log');
    if (iotLog) {
      iotLog.textContent = '';
      var ih = (iotState().history || []).slice(-6).reverse();
      if (!ih.length) {
        var iempty = document.createElement('div');
        iempty.className = 'mqtt-log-empty';
        iempty.textContent = '暂无数据：填好主题和消息后点「发送给局域网设备」';
        iotLog.appendChild(iempty);
      } else {
        ih.forEach(function (h) {
          var row = document.createElement('div');
          row.className = 'mqtt-log-row ' + (h.dir === 'out' ? 'out' : 'in');
          var dir = document.createElement('span');
          dir.className = 'mqtt-dir';
          dir.textContent = h.both ? '↕' : (h.dir === 'out' ? '↑' : '↓');
          var tp = document.createElement('span');
          tp.className = 'mqtt-topic';
          tp.textContent = h.topic || '—';
          var tx = document.createElement('span');
          tx.className = 'mqtt-msgtext';
          tx.textContent = h.msg;
          var who = document.createElement('time');
          who.textContent = h.who || '';
          row.appendChild(dir); row.appendChild(tp); row.appendChild(tx); row.appendChild(who);
          iotLog.appendChild(row);
        });
      }
    }
    /* 第六十一轮：画笔状态（颜色 / 粗细 / 落笔） */
    refreshPenCard();
    /* 第六十轮：蓝牙状态 */
    set('v-ble', n.ble.on ? (n.ble.connected ? '已连接' : '已开启 · 等待连接') : '未开启');
    set('v-ble-name', n.ble.name ? ('蓝牙名称：' + n.ble.name) : '运行「开启蓝牙键盘」积木后出现');
    set('v-ble-keys', '最近按键：' + (n.ble.keys && n.ble.keys.length ? n.ble.keys.join(' ') : '—'));
    /* 天气：程序运行「天气」积木后同步回填六项数据（含数据来源） */
    var wr = state.net.weatherResult;
    var wcard = document.getElementById('card-weather');
    if (wr && wcard) {
      applyWeather(wcard, {
        city: wr.city, text: wr.text,
        high: parseFloat(wr.high), low: parseFloat(wr.low),
        humidity: parseFloat(wr.humidity),
        wind: wr.wind, windLevel: parseFloat(wr.windLevel),
        windKmh: wr.windKmh, source: wr.source
      });
    }
  }

  /* ---------------- 小车障碍物互动 ---------------- */
  var OBS_R = 8;   // 障碍物碰撞/拾取半径（地图像素）

  function bindCarMap(card, carState) {
    var cv = card.querySelector('#car-map');
    var c = carState || state.devices.car;
    if (!cv) return;

    function pt(e) {
      var r = cv.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (cv.width / r.width),
        y: (e.clientY - r.top) * (cv.height / r.height)
      };
    }
    function nearObs(p) {
      for (var i = 0; i < c.obstacles.length; i++) {
        var dx = c.obstacles[i].x - p.x, dy = c.obstacles[i].y - p.y;
        if (dx * dx + dy * dy < (OBS_R + 3) * (OBS_R + 3)) return i;
      }
      return -1;
    }
    cv.addEventListener('click', function (e) {
      var p = pt(e), idx = nearObs(p);
      if (idx >= 0) {
        c.obstacles.splice(idx, 1);               // 点中已有障碍物 → 移除
      } else {
        var dxc = p.x - c.x, dyc = p.y - c.y;
        if (dxc * dxc + dyc * dyc < 14 * 14) return;  // 离车太近不放置
        if (c.obstacles.length >= 14) c.obstacles.shift();
        c.obstacles.push({ x: Math.round(p.x), y: Math.round(p.y) });
      }
    });
    cv.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      var idx = nearObs(pt(e));
      if (idx >= 0) c.obstacles.splice(idx, 1);
    });
    /* 第九十轮：卡片直接控制小车方向 / 车速，和「小车 前进/后退…」积木等效 */
    function applyDir(dir) {
      var sl = card.querySelector('#sl-car');
      var spd = Math.max(0, Math.min(100, Number(sl && sl.value) || 60));
      var m = {
        f: [spd, spd], b: [-spd, -spd], l: [-spd, spd], r: [spd, -spd], s: [0, 0]
      };
      var pair = m[dir] || m.s;
      c.l = pair[0]; c.r = pair[1]; c._dir = dir;
      card.querySelectorAll('[data-car-dir]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-car-dir') === dir);
      });
      if (ZKB.SimEngine && ZKB.SimEngine.runtime) {
        /* 让仿真引擎的卡片数字与日志同步（不重复写状态） */
        try { ZKB.SimEngine.runtime().car('car', dir, spd); } catch (e) { }
      }
      bus.emit('sensor-change', { dev: 'car' });
    }
    card.querySelectorAll('[data-car-dir]').forEach(function (b) {
      b.addEventListener('click', function () { applyDir(b.getAttribute('data-car-dir')); });
    });
    var carSl = card.querySelector('#sl-car');
    if (carSl) carSl.addEventListener('input', function () {
      applyDir(c._dir || 's');
    });
    card.querySelector('#car-clear-obs').addEventListener('click', function () {
      c.obstacles.length = 0;
      if (painters[id]) painters[id]();
    });
    card.querySelector('#car-reset-pos').addEventListener('click', function () {
      c.x = 40; c.y = 50; c.deg = 90; c._sx = 60; c._sy = 250;
      applyDir('s');
    });
  }

  /* 车头前方最近障碍物距离（像素），无遮挡返回 null */
  function frontObstaclePx(c) {
    var best = null;
    var rad = c.deg * Math.PI / 180;
    var fx = Math.cos(rad), fy = Math.sin(rad);
    c.obstacles.forEach(function (o) {
      var dx = o.x - c.x, dy = o.y - c.y;
      var along = dx * fx + dy * fy;
      if (along < 2) return;                       // 只看车头前方
      var perp = Math.abs(dx * (-fy) + dy * fx);  // 侧向偏移
      if (perp > 9) return;                        // 偏出车身宽度
      var d = along - OBS_R;
      if (d < 0) d = 0;
      if (best === null || d < best) best = d;
    });
    return best;
  }

  function tickCar(dt) {
    var c = state.devices.car;
    var speed = 26; // 像素/秒 @ 100
    var left = c.l / 100, right = c.r / 100;
    if (Math.abs(left - right) < 0.08) {
      var v = (left + right) / 2;
      var nx = c.x + Math.cos(c.deg * Math.PI / 180) * v * speed * dt;
      var ny = c.y + Math.sin(c.deg * Math.PI / 180) * v * speed * dt;
      /* 碰撞检测：下一个位置撞上障碍物则原地停止 */
      var blocked = false;
      for (var i = 0; i < c.obstacles.length; i++) {
        var dx = c.obstacles[i].x - nx, dy = c.obstacles[i].y - ny;
        if (dx * dx + dy * dy < (OBS_R + 5) * (OBS_R + 5)) { blocked = true; break; }
      }
      if (!blocked) { c.x = nx; c.y = ny; }
    } else {
      c.deg += (right - left) * 130 * dt;
    }
    c.deg = (c.deg + 360) % 360;
    if (c.x < 4) c.x = 4; if (c.x > 146) c.x = 146;
    if (c.y < 4) c.y = 4; if (c.y > 88) c.y = 88;

    /* 前方障碍距离同步到超声波读数（地图 1 像素 ≈ 1 cm）与卡片显示；
       仅在虚拟仿真视图激活时写入，避免与舞台模式的路障测距争抢 */
    var distEl = document.getElementById('v-car-dist');
    var fp = frontObstaclePx(c);
    var simView = document.getElementById('sim-view');
    var simActive = simView && simView.classList.contains('active');
    var stageView = document.getElementById('stage-view');
    var stageActive = stageView && stageView.classList.contains('active');
    /* 小车自带超声波读数（zk_car_dist 积木读取）：
       虚拟仿真用小地图障碍物；舞台模式由stage.js 按舞台元素测距（行人/路树…），
       此处仅在虚拟仿真视图下写值，避免覆盖舞台测出的距离。 */
    if (!stageActive) c._dist = fp === null ? 200 : Math.max(1, Math.round(fp));
    if (simActive && state.added.indexOf('ultrasonic') >= 0) {
      state.devices.ultrasonic.cm = fp === null ? 50 : Math.max(1, Math.round(fp));
      var ul = document.getElementById('v-ultra');
      if (ul) ul.textContent = state.devices.ultrasonic.cm;
      var sl = document.getElementById('sl-ultra');
      if (sl) sl.value = state.devices.ultrasonic.cm;
    }
    if (distEl && simActive) {
      distEl.textContent = c._dist == null ? '--'
        : (c._target ? (c._target + ' ' + c._dist) : c._dist);
    }
  }
  function drawCar() {
    var cv = document.getElementById('car-map');
    if (!cv) return;
    var ctx = cv.getContext('2d'), c = state.devices.car;
    ctx.clearRect(0, 0, 150, 92);
    ctx.fillStyle = '#e9f5ee';
    for (var gx = 15; gx < 150; gx += 15) { ctx.fillRect(gx, 0, 1, 92); }
    for (var gy = 15; gy < 92; gy += 15) { ctx.fillRect(0, gy, 150, 1); }
    /* 障碍物：红色警示方块 */
    c.obstacles.forEach(function (o) {
      ctx.fillStyle = 'rgba(211,59,59,.18)';
      ctx.beginPath(); ctx.arc(o.x, o.y, OBS_R + 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d33b3b';
      roundRectPath(ctx, o.x - 6, o.y - 6, 12, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Microsoft YaHei';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', o.x, o.y + 0.5);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    });
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.deg * Math.PI / 180);
    ctx.fillStyle = '#3d7ea6';
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------- 对外接口 ---------------- */
  ZKB.bus = bus;
  ZKB.state = state;
  ZKB.ui = ui;
  ZKB.SimBoard = {
    init: init,
    /* 第九十四轮：更换主控（默认掌控板，可切掌控板 3.0）与正 / 背面 */
    setMainBoard: setMainBoard,
    getMainBoard: function () { return mainBoard; },
    setBoardSide: setBoardSide,
    getBoardSide: function () { return boardSide; },
    /* 第九十七轮：掌控板 3.0 的 3D 模型 / 官方产品图切换 */
    setBoard3Mode: setBoard3Mode,
    getBoard3Mode: function () { return board3Mode; },
    renderBoard: renderBoard,
    applyMainBoard: applyMainBoard,
    /* 第六十轮：网络卡片（MQTT / 蓝牙）状态刷新，供仿真引擎在状态变化后调用 */
    refreshCards: function (id) {
      refreshNetUI();
      /* 第六十二轮：舞台元素下方的滑杆改了传感器值，卡片数字要跟着变 */
      try {
        var d = state.devices || {};
        document.querySelectorAll('.dev-card').forEach(function (card) {
          var set = function (domId, v) { setTxt(card, domId, v); };
          if (d.dht) { set('v-dht-t', d.dht.t); set('v-dht-h', d.dht.h); }
          if (d.ultrasonic) set('v-ultra', d.ultrasonic.cm);
          if (d.rain) {
            set('v-rain-wet', d.rain.wet);
            set('v-rain-val', Math.round(d.rain.wet / 100 * 4095));
            var sl = card.querySelector('#sl-rain');
            if (sl && sl.value !== String(d.rain.wet)) sl.value = d.rain.wet;
          }
          if (d.tds) {
            set('v-tds-ppm', d.tds.ppm);
            set('v-tds-adc', Math.round(d.tds.ppm * 2.3 / 3.3 * 4095 / 1000));
            var slT = card.querySelector('#sl-tds');
            if (slT && slT.value !== String(d.tds.ppm)) slT.value = d.tds.ppm;
          }
          if (d.oxygen) {
            set('v-oxygen-mg', d.oxygen.mg);
            set('v-oxygen-adc', Math.round(d.oxygen.mg * 1600 / 8.25 * 4095 / 3300));
            var slO = card.querySelector('#sl-oxygen');
            if (slO && slO.value !== String(d.oxygen.mg)) slO.value = d.oxygen.mg;
          }
          /* 第七十轮：舞台元素下方拖滑杆 / 程序打开蜂鸣器后，卡片数字同步 */
          if (d.water) {
            set('v-water-pct', d.water.pct);
            set('v-water-adc', Math.round(d.water.pct / 100 * 4095));
            var slW = card.querySelector('#sl-water');
            if (slW && slW.value !== String(d.water.pct)) slW.value = d.water.pct;
          }
          if (d.knob) {
            set('v-knob-pct', d.knob.pct);
            set('v-knob-adc', Math.round(d.knob.pct / 100 * 4095));
            var slK = card.querySelector('#sl-knob');
            if (slK && slK.value !== String(d.knob.pct)) slK.value = d.knob.pct;
          }
          if (d.activeBuzzer) {
            set('v-abuzzer', d.activeBuzzer.on ? '响（高电平）' : '关闭（低电平）');
          }
          /* 第七十二轮：程序里的 ML5 积木启动识别后，卡片取景框同步刷新 */
          if (card.getAttribute('data-dev') === 'ml5') paintMl5Card(card);
        });
      } catch (e) { }
    },
    /* AI 摄像头卡片的重绘回调表：{设备 id: fn}。
       人脸库变化时由 Vision.notifyFaceChange() 触发。*/
    _camPainters: {},
    /* 供 Vision 调用：人脸库变化后刷新所有摄像头卡片 */
    refreshFaceCards: function () {
      Object.keys(ZKB.SimBoard._camPainters).forEach(function (k) {
        try { ZKB.SimBoard._camPainters[k](); } catch (e) { }
      });
      ZKB.refreshFaceBlocks && ZKB.refreshFaceBlocks();
    },
    addDevice: addDevice,
    removeDevice: removeDevice,
    hasDevice: hasDevice,
    /* 多实例：某基础 id 的全部实例 id（按序号升序） */
    instancesOf: instancesOf,
    /* 显示名（直流电机1 / 直流电机2 …） */
    deviceName: function (id) { return ZKB.deviceName(id); },
    /* 板载交互（2D / 3D 共用） */
    pressBtn: pressBtn,
    pressTouch: pressTouch,
    shake: doShake,
    openSensorPanel: openSensorPanel,
    voicePanelHTML: voicePanelHTML,
    openVoicePanel: openVoicePanel,
    placeVoicePanel: placeVoicePanel,
    closeVoicePanel: closeVoicePanel,
    toggleVoicePanel: toggleVoicePanel,
    getDevices: function () { return state.added.slice(); },
    /* 连接关系：{devId: port}。未连接的硬件不参与仿真工作。 */
    connected: {},
    setConnected: function (map) {
      state.connected = map || {};
      /* 连接变化时刷新设备卡片（显示「未连接」提示） */
      renderDeviceGrid();
      /* 舞台联动元素随之增删（仅已连接的硬件会在舞台出现） */
      if (ZKB.Stage && ZKB.Stage.syncDevices) ZKB.Stage.syncDevices();
    },
    isConnected: function (id) {
      return !!(state.connected && state.connected[id]);
    },
    portOf: function (id) {
      return state.connected && state.connected[id] ? state.connected[id] : null;
    },
    setDevices: function (list) {
      state.added = [];
      (list || []).forEach(function (id) { if (ZKB.deviceMeta(id)) state.added.push(id); });
      renderDeviceGrid();
      /* 同步 3D 视图 */
      if (ZKB.Board3D) ZKB.Board3D.renderDevices();
      /* 第五十轮：同步舞台上的联动元素。
         原来只有「拓展库添加设备」（走 onDevicesChanged）才会同步，
         而「新建工程 / 打开工程 / 切换情景」都只调 setDevices ——
         于是新建工程后舞台上的旧设备元素会赖着不走。 */
      if (ZKB.Stage && ZKB.Stage.syncDevices) ZKB.Stage.syncDevices();
    },
    /* 第一百零五轮：供 sim-engine.stop() / 主控切换统一复位空闲态灯光 */
    resetIdleRGB: resetIdleRGB,
    refreshRGB: function () {
      var bl = Math.max(0, Math.min(1, state.rgb.brightness));
      for (var i = 0; i < 3; i++) {
        var dot = document.getElementById('rgb-' + i);
        if (!dot) continue;
        var c = state.rgb.dots[i];
        /* 灯珠本体 = 颜色 × 亮度（默认亮度 80%） */
        var sum = (c[0] * bl | 0) + (c[1] * bl | 0) + (c[2] * bl | 0);
        if (sum > 12) {
          dot.setAttribute('fill', 'rgb(' + (c[0] * bl | 0) + ',' + (c[1] * bl | 0) + ',' + (c[2] * bl | 0) + ')');
          dot.setAttribute('stroke', 'rgba(255,255,255,.7)');
          dot.setAttribute('stroke-width', (1 + bl * 1.6).toFixed(1));
        } else {
          dot.setAttribute('fill', '#0d1013');
          dot.setAttribute('stroke', '#2c333a');
          dot.setAttribute('stroke-width', '1');
        }
      }
      if (ZKB.Board3D) ZKB.Board3D.syncRGB();
    },
    rerenderCards: function () {
      renderDeviceGrid();
      if (ZKB.Board3D) ZKB.Board3D.renderDevices();
    }
  };

  /* 第八十五轮：在线通道连接 / 断开 / 重连时实时刷新两张卡片的状态徽标 */
  if (ZKB.MqttBus && ZKB.MqttBus.onLanStatus) {
    ZKB.MqttBus.onLanStatus(function () {
      try { refreshNetUI(); } catch (e) { }
    });
  }

})(window);
