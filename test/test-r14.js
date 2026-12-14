/* 第十四轮测试：
   1. 舞台：保留循迹小车场景 + 循迹器；新增「巡线小车」元素（电机 + 循迹器 + 超声波）
      拓展库新增「巡线小车」模块，积木区新增巡线小车积木
   2. 拓展库传感器 / 执行器每类仅 1 个，设备名不带序号
   3. 机器人积木独立成「机器人」分类，添加「机器人模型」设备后才出现
   4. I2C 三个接口 I2C_3V3_A / I2C_3V3_B / I2C_5V，相关设备可选接口并连线
   5. 拓展库麦克风可调用电脑麦克风；不支持时用「制造声音」模拟并同步积木与掌控板
   6. 板载传感器面板底部按钮 / 文字改为上下布局（按钮在上、文字在下） */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

function installRealRect(win) {
  const proto = win.Element.prototype;
  const orig = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function () {
    if (this.id === 'wl-stage') {
      return { x: 0, y: 0, left: 0, top: 0, right: 700, bottom: 440, width: 700, height: 440 };
    }
    if (this.id === 'wl-board-box') {
      return { x: 70, y: 60, left: 70, top: 60, right: 630, bottom: 450, width: 560, height: 390 };
    }
    if (this.classList && this.classList.contains('wl-part')) {
      const x = parseFloat(this.style.left) || 0;
      const y = parseFloat(this.style.top) || 0;
      return { x, y, left: x, top: y, right: x + 78, bottom: y + 90, width: 78, height: 90 };
    }
    return orig.call(this);
  };
}

server.listen(0, async () => {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const win = dom.window, doc = win.document;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop, drawImage: noop, save: noop, restore: noop, scale: noop, translate: noop,
      rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, setTransform: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  installRealRect(win);

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const st = ZKB.state;
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const htmlText = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const LIB = ZKB.SceneLib.LIB;
  const SB = ZKB.SimBoard;
  const WL = ZKB.WireLib;

  /* ========== 1. 舞台：巡线小车元素 + 拓展库模块 + 积木 ========== */
  console.log('\n=== 1. 巡线小车（舞台元素 / 拓展库 / 积木） ===');
  /* 循迹小车场景与循迹器保留 */
  check('循迹器元素保留', !!LIB.trackerPad && LIB.trackerPad.name === '循迹器',
    LIB.trackerPad && LIB.trackerPad.name);
  check('循迹小车情景保留', !!(ZKB.SceneLib.SCENES.tracing &&
    ZKB.SceneLib.SCENES.tracing.name === '循迹小车'),
    ZKB.SceneLib.SCENES.tracing && ZKB.SceneLib.SCENES.tracing.name);
  check('循迹小车情景仍含循迹器与赛道',
    ZKB.SceneLib.SCENES.tracing.items.some(i => i.k === 'trackerPad') &&
    ZKB.SceneLib.SCENES.tracing.items.some(i => i.k === 'trackLine'));

  /* 新增巡线小车元素 */
  check('新增「巡线小车」元素', !!LIB.traceCar && LIB.traceCar.name === '巡线小车',
    LIB.traceCar && LIB.traceCar.name);
  check('巡线小车元素为动态元素（随设备数据刷新）', !!(LIB.traceCar && LIB.traceCar.dynamic));
  const tcSvg = LIB.traceCar.build({ devices: { traceCar: { line: '居中', dist: 40, l: 50, r: 50, auto: true } } });
  check('巡线小车元素含电机 / 循迹器 / 超声波图形',
    tcSvg.indexOf('#cf7a16') >= 0 && tcSvg.indexOf('4ade80') >= 0 && tcSvg.indexOf('7ec8e3') >= 0);
  check('循线状态为「偏左」时左侧探针点亮',
    (function () {
      const s = LIB.traceCar.build({ devices: { traceCar: { line: '偏左', dist: 200, l: 0, r: 0, auto: true } } });
      const m = s.match(/4ade80/g);
      return m && m.length === 2;
    })());
  check('巡线小车元素出现在素材库分类中',
    ZKB.SceneLib.byCat('交通').indexOf('traceCar') >= 0,
    ZKB.SceneLib.byCat('交通').join(','));
  check('巡线小车情景已注册',
    !!(ZKB.SceneLib.SCENES.tracecar && ZKB.SceneLib.SCENES.tracecar.name === '巡线小车'));

  /* 拓展库模块 */
  const tcMeta = ZKB.deviceMeta('traceCar');
  check('拓展库新增「巡线小车」模块', !!tcMeta && tcMeta.name === '巡线小车',
    tcMeta && tcMeta.name);
  check('巡线小车模块标注电机 + 循迹器 + 超声波',
    !!tcMeta && /电机/.test(tcMeta.desc) && /循迹器/.test(tcMeta.desc) && /超声波/.test(tcMeta.desc),
    tcMeta && tcMeta.desc);
  check('巡线小车有独立图标', ZKB.deviceIcon('traceCar', 40).indexOf('<svg') === 0);

  /* 积木 */
  ['zk_trace_motor', 'zk_trace_auto', 'zk_trace_line', 'zk_trace_dist'].forEach(t => {
    check('积木已注册：' + t, !!win.Blockly.Blocks[t]);
  });
  const tbNone = ZKB.buildToolboxXml([]);
  check('未添加设备时无「巡线小车」分类', tbNone.indexOf('name="巡线小车"') < 0);
  const tbTc = ZKB.buildToolboxXml(['traceCar']);
  check('添加巡线小车后出现「巡线小车」分类',
    tbTc.indexOf('name="巡线小车"') >= 0 && tbTc.indexOf('zk_trace_motor') >= 0 &&
    tbTc.indexOf('zk_trace_dist') >= 0);
  const tbTcCat = tbTc.slice(tbTc.indexOf('name="巡线小车"'));
  check('巡线小车分类含电机 / 自动巡线 / 循线 / 测距四块积木',
    tbTcCat.indexOf('zk_trace_motor') >= 0 && tbTcCat.indexOf('zk_trace_auto') >= 0 &&
    tbTcCat.indexOf('zk_trace_line') >= 0 && tbTcCat.indexOf('zk_trace_dist') >= 0);

  /* 代码生成 */
  const hws = new win.Blockly.Workspace();
  hws.newBlock('zk_trace_motor').setFieldValue('f', 'DIR');
  hws.newBlock('zk_trace_auto').setFieldValue('on', 'ACT');
  const tcCode = ZKB.genSim(hws);
  check('zk_trace_motor 生成 S.trace.motor',
    /S\.trace\.motor\('f'/.test(tcCode), tcCode.split('\n').filter(l => /trace/.test(l))[0]);
  check('zk_trace_auto 生成 S.trace.auto(true)', /S\.trace\.auto\(true\)/.test(tcCode));

  /* 虚拟仿真卡片 */
  SB.addDevice('traceCar');
  await new Promise(r => setTimeout(r, 300));
  const tcCard = doc.getElementById('card-traceCar');
  check('虚拟仿真出现巡线小车卡片', !!tcCard);
  check('卡片含电机按钮 / 自动巡线开关 / 循线与测距读数',
    !!tcCard && tcCard.querySelectorAll('[data-tc]').length === 5 &&
    !!tcCard.querySelector('#tc-auto') && !!tcCard.querySelector('#v-tc-line') &&
    !!tcCard.querySelector('#v-tc-dist'));
  tcCard.querySelector('[data-tc="f"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点击「前进」写入电机速度', st.devices.traceCar.l === 60 && st.devices.traceCar.r === 60,
    st.devices.traceCar.l + '/' + st.devices.traceCar.r);
  check('使用电机后自动巡线关闭', st.devices.traceCar.auto === false);
  tcCard.querySelector('[data-tc="s"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点击「停止」电机归零', st.devices.traceCar.l === 0 && st.devices.traceCar.r === 0);
  tcCard.querySelector('#tc-auto')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点击开关恢复自动巡线', st.devices.traceCar.auto === true);

  /* 舞台联动 + 运动 */
  await new Promise(r => setTimeout(r, 400));
  let tcItem = ZKB.Stage.getItems().filter(i => i.k === 'traceCar')[0];
  check('添加设备后舞台联动出现巡线小车元素', !!tcItem);
  /* 布置赛道并把车放到赛道上 */
  const track = ZKB.Stage.getItems().filter(i => i.k === 'trackLine')[0] ||
    ZKB.Stage.add('trackLine', 100, 300);
  await new Promise(r => setTimeout(r, 200));
  tcItem = ZKB.Stage.getItems().filter(i => i.k === 'traceCar')[0];
  const trk = ZKB.Stage.getItems().filter(i => i.k === 'trackLine')[0];
  const midY = trk.y + trk.h / 2;
  ZKB.Stage.moveItem(tcItem.uid, trk.x + 20, midY - tcItem.h / 2);
  ZKB.Stage.traceState().auto = true;
  const x0 = ZKB.Stage.getItems().filter(i => i.k === 'traceCar')[0].x;
  for (let i = 0; i < 30; i++) ZKB.Stage.tickTraceCar(0.05);
  const tcAfter = ZKB.Stage.getItems().filter(i => i.k === 'traceCar')[0];
  check('自动巡线时小车沿赛道前进', tcAfter.x > x0 + 5, (tcAfter.x - x0).toFixed(1));
  check('循迹器读数为「居中」', ZKB.Stage.traceState().line === '居中',
    ZKB.Stage.traceState().line);
  check('车头朝向赛道方向', Math.abs(tcAfter.rot) < 25, tcAfter.rot.toFixed(1));

  /* 偏离赛道 → 偏左 / 偏右 / 离线（车头朝 +x：黑线在车左侧→偏左，在右侧→偏右） */
  ZKB.Stage.moveItem(tcItem.uid, tcItem.x, midY + 16 - tcItem.h / 2);
  ZKB.Stage.tickTraceCar(0.016);
  check('黑线在车下方 → 判定为偏左', ZKB.Stage.traceState().line === '偏左',
    ZKB.Stage.traceState().line);
  ZKB.Stage.moveItem(tcItem.uid, tcItem.x, midY - 16 - tcItem.h / 2);
  ZKB.Stage.tickTraceCar(0.016);
  check('黑线在车上方 → 判定为偏右', ZKB.Stage.traceState().line === '偏右',
    ZKB.Stage.traceState().line);
  ZKB.Stage.moveItem(tcItem.uid, tcItem.x + 300, midY + 60 - tcItem.h / 2);
  ZKB.Stage.tickTraceCar(0.016);
  check('远离赛道判定为离线', ZKB.Stage.traceState().line === '离线',
    ZKB.Stage.traceState().line);

  /* 超声波测距 */
  const ped = ZKB.Stage.add('pedestrian', tcItem.x + 90, midY - 20);
  ZKB.Stage.moveItem(tcItem.uid, tcItem.x, midY - tcItem.h / 2);
  tcItem = ZKB.Stage.getItems().filter(i => i.k === 'traceCar')[0];
  tcItem.rot = 0;
  ZKB.Stage.tickTraceCar(0.016);
  const tcs = ZKB.Stage.traceState();
  check('巡线小车超声波读数在 2~200cm', tcs.dist >= 2 && tcs.dist <= 200, tcs.dist + '');
  check('识别到前方障碍物名称', !!tcs.target, tcs.target);

  /* 程序运行 API（S.trace.*） */
  const hws2 = new win.Blockly.Workspace();
  const start2 = hws2.newBlock('zk_when_start');
  const mv = hws2.newBlock('zk_trace_motor');
  mv.setFieldValue('b', 'DIR');
  start2.nextConnection.connect(mv.previousConnection);
  ZKB.SimEngine.run(hws2);
  await new Promise(r => setTimeout(r, 300));
  const rt = ZKB.SimEngine.runtime();
  check('运行时提供 S.trace 接口', !!(rt && rt.trace && typeof rt.trace.motor === 'function'));
  if (rt && rt.trace) {
    rt.trace.motor('r', 40);
    const d = ZKB.Stage.traceState();
    check('S.trace.motor 右转：左正右负', d.l === 40 && d.r === -40, d.l + '/' + d.r);
    rt.trace.auto(true);
    check('S.trace.auto(true) 开启自动巡线', ZKB.Stage.traceState().auto === true);
    check('S.trace.line() 返回循线状态',
      ['居中', '偏左', '偏右', '离线'].indexOf(rt.trace.line()) >= 0, rt.trace.line());
    check('S.trace.dist() 返回超声波距离', rt.trace.dist() >= 2 && rt.trace.dist() <= 200,
      String(rt.trace.dist()));
  }
  ZKB.SimEngine.stop();

  /* ========== 2. 传感器 / 执行器每类 1 个，名称不带序号 ========== */
  console.log('\n=== 2. 单实例与设备名 ===');
  check('multipliable 恒为 false', ZKB.multipliable('motor') === false);
  check('deviceName 不带序号', ZKB.deviceName('motor') === '直流电机',
    ZKB.deviceName('motor'));
  check('旧实例 id 也归并到基础名', ZKB.deviceName('motor__2') === '直流电机',
    ZKB.deviceName('motor__2'));
  check('实例 id 读取仍归并（baseOf）', ZKB.baseOf('servo__3') === 'servo');
  check('instNo 兼容旧数据', ZKB.instNo('servo__3') === 3);
  SB.addDevice('motor');
  SB.addDevice('motor');
  SB.addDevice('motor');
  check('直流电机重复添加后仅 1 个',
    SB.instancesOf('motor').length === 1, SB.instancesOf('motor').join(','));
  SB.addDevice('ultrasonic');
  SB.addDevice('ultrasonic');
  check('超声波重复添加后仅 1 个', SB.instancesOf('ultrasonic').length === 1);
  /* 积木不再有「几号设备」下拉 */
  const hws3 = new win.Blockly.Workspace();
  check('zk_motor 无 INST 实例下拉', !hws3.newBlock('zk_motor').getField('INST'));
  check('zk_mic 无 INST 实例下拉', !hws3.newBlock('zk_mic').getField('INST'));
  check('工具箱中不含 INST 字段', ZKB.buildToolboxXml(['motor']).indexOf('name="INST"') < 0);
  /* 虚拟仿真卡片标题不带序号 */
  const mCard = doc.getElementById('card-motor');
  check('虚拟仿真设备卡片名不带序号',
    !!mCard && mCard.querySelector('.card-head span').textContent.indexOf('直流电机1') < 0,
    mCard && mCard.querySelector('.card-head span').textContent);

  /* ========== 3. 机器人积木独立分类 + 机器人模型设备 ========== */
  console.log('\n=== 3. 机器人积木独立分类 ===');
  const robotMeta = ZKB.deviceMeta('robot');
  check('拓展库新增「机器人模型」', !!robotMeta, robotMeta && robotMeta.name);
  check('设备清单中 robot 仅一条',
    ZKB.DEVICE_LIST.filter(d => d.id === 'robot').length === 1);
  check('未添加机器人时无「机器人」分类',
    ZKB.buildToolboxXml(['motor']).indexOf('name="机器人"') < 0);
  const tbRobot = ZKB.buildToolboxXml(['robot']);
  check('添加机器人模型后出现「机器人」分类', tbRobot.indexOf('name="机器人"') >= 0);
  check('「控制」分类不再含机器人积木',
    (function () {
      const ctl = tbRobot.slice(tbRobot.indexOf('name="控制"'), tbRobot.indexOf('name="逻辑"'));
      return ctl.indexOf('zk_robot_go') < 0 && ctl.indexOf('zk_robot_dist') < 0;
    })());
  check('机器人积木全部位于「机器人」分类',
    (function () {
      const r = tbRobot.slice(tbRobot.indexOf('name="机器人"'));
      return ['zk_robot_go', 'zk_robot_speed', 'zk_robot_ground',
        'zk_robot_dist', 'zk_robot_cam', 'zk_robot_asr'].every(t => r.indexOf(t) >= 0);
    })());
  const robotCatXml = /<category name="机器人" colour="([^"]+)"/.exec(tbRobot);
  check('机器人积木使用独立分类色（robot）',
    !!robotCatXml && robotCatXml[1].toLowerCase() === String(ZKB.COLORS.robot).toLowerCase(),
    robotCatXml && robotCatXml[1]);
  SB.addDevice('robot');
  await new Promise(r => setTimeout(r, 300));
  check('虚拟仿真出现机器人卡片', !!doc.getElementById('card-robot'));
  check('机器人卡片含「舞台出发 / 停止」按钮',
    !!doc.querySelector('#card-robot #robot-go-stage'));

  /* ========== 4. I2C 三接口 ========== */
  console.log('\n=== 4. I2C 三接口 ===');
  if (WL) {
    const i2c = WL.ports().filter(p => p.group === 'i2c').map(p => p.pin);
    check('I2C 接口共 3 个', i2c.length === 3, i2c.join(','));
    check('接口名为 I2C_3V3_A / I2C_3V3_B / I2C_5V',
      i2c.join(',') === 'I2C_3V3_A,I2C_3V3_B,I2C_5V', i2c.join(','));
    ['color', 'camera', 'powerMeter', 'gravity', 'baro'].forEach(d => {
      const ps = WL.portsForDevice(d).map(p => p.pin);
      check('设备「' + ZKB.deviceMeta(d).name + '」可连接 3 个 I2C 接口',
        ps.length === 3 && ps.every(p => p.indexOf('I2C') === 0), ps.join(','));
    });
    check('I2C 接口为 4Pin', WL.portNeed('I2C_3V3_A') === 4 && WL.portNeed('I2C_5V') === 4);
    check('4Pin 设备与 I2C 接口匹配（无报错）',
      WL.checkMatch('color', 'I2C_3V3_B') === null &&
      WL.checkMatch('gravity', 'I2C_5V') === null);
    check('3Pin 设备接 I2C 会提示不匹配',
      /不匹配/.test(WL.checkMatch('dht', 'I2C_3V3_A') || ''));
    check('设备引脚标签含具体 I2C 接口名',
      /I2C_3V3_A/.test(ZKB.deviceMeta('color').pins.join('/')) &&
      /I2C_5V/.test(ZKB.deviceMeta('color').pins.join('/')),
      ZKB.deviceMeta('color').pins.join('/'));

    /* 真实连线：AS7341（gravity，4Pin）→ I2C_3V3_B */
    if (!SB.hasDevice('gravity')) SB.addDevice('gravity');
    await new Promise(r => setTimeout(r, 300));
    ZKB.Store.setLocal('zkb_connections_v1', []);
    WL.open();
    WL.bindDrag();
    await new Promise(r => setTimeout(r, 500));
    const gPart = doc.querySelector('.wl-part[data-dev="gravity"]');
    check('硬件连接视图出现 AS7341 模块', !!gPart);
    const part = gPart || doc.querySelector('.wl-part[data-dev="gravity"]');
    check('AS7341 设备两侧各有 1 个控点',
      !!part && part.querySelectorAll('.wl-anchor').length === 2);
    if (part) {
      part.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 200));
      part.querySelector('.wl-anchor.r')
        .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 200));
      const portEl = doc.querySelector('.wl-port[data-port="I2C_3V3_B"]');
      check('硬件连接视图列出 I2C_3V3_B 接口', !!portEl);
      if (portEl) {
        portEl.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
        await new Promise(r => setTimeout(r, 400));
      }
      check('AS7341 已连接到 I2C_3V3_B',
        WL.conns().some(c => c.devId === 'gravity' && c.port === 'I2C_3V3_B'),
        JSON.stringify(WL.conns()));
      const savedRaw = ZKB.Store.getLocal('zkb_connections_v1');
      const saved = typeof savedRaw === 'string' ? JSON.parse(savedRaw || '[]') : (savedRaw || []);
      check('连线已写入本地存储',
        saved.some(c => c.devId === 'gravity' && c.port === 'I2C_3V3_B'),
        JSON.stringify(saved));
      const links = doc.getElementById('wl-links').innerHTML;
      check('画布上出现该设备的连接线', links.indexOf('wl-link') >= 0);
      const p13 = doc.querySelector('.wl-port[data-port="I2C_3V3_B"]');
      const p13cls = p13 ? (p13.getAttribute('class') || '') : '';
      check('已占用接口标记为不可用（occ）', /occ|used|busy/.test(p13cls), p13cls);
    }
    WL.close();
  } else {
    check('WireLib 已加载', false);
  }

  /* ========== 5. 麦克风：真实调用 + 制造声音回退 + 同步 ========== */
  console.log('\n=== 5. 麦克风设备（电脑麦克风 / 制造声音） ===');
  SB.addDevice('mic');
  await new Promise(r => setTimeout(r, 300));
  const micCard = doc.getElementById('card-mic');
  check('虚拟仿真出现麦克风卡片', !!micCard);
  check('卡片含「制造声音」按钮', !!micCard && !!micCard.querySelector('#mic-burst'));
  check('卡片含「调用电脑麦克风」按钮', !!micCard && !!micCard.querySelector('#mic-real'));
  check('卡片含电脑麦克风状态文字',
    !!micCard && /模拟|电脑麦克风/.test(micCard.querySelector('#mic-real-st').textContent),
    micCard && micCard.querySelector('#mic-real-st').textContent);
  /* 不支持麦克风 → 点击后回退提示 */
  micCard.querySelector('#mic-real')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  const mSt = micCard.querySelector('#mic-real-st');
  check('不支持时回退「制造声音」模拟（有提示）',
    mSt && /不支持|不可用|模拟/.test(mSt.textContent), mSt && mSt.textContent);

  /* 「制造声音」→ 音量变化 → 积木读数 + 卡片 + 掌控板同步 */
  st.sound = 0;
  micCard.querySelector('#mic-burst')
    .dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  check('点击「制造声音」产生声音冲击', st.devices.mic.burst > 0, String(st.devices.mic.burst));
  await new Promise(r => setTimeout(r, 260));
  /* 积木读数：S.mic() = v*0.6 + burst*3300 */
  const hws4 = new win.Blockly.Workspace();
  const micBlk = hws4.newBlock('zk_mic');
  check('zk_mic 积木无实例下拉且已注册', !!micBlk && !micBlk.getField('INST'));
  /* 直接验证数据链路：设备读数 → 板载麦克风 state.sound → 卡片显示 */
  st.devices.mic.burst = 1;
  st.devices.mic.v = 2000;
  await new Promise(r => setTimeout(r, 400));
  const shownCard = doc.getElementById('v-mic');
  const shownBoard = Math.round(st.sound);
  check('模拟音量同步到掌控板板载麦克风', shownBoard > 1000, shownBoard + '');
  check('模拟音量同步到麦克风卡片显示',
    shownCard && Number(shownCard.textContent) > 1000, shownCard && shownCard.textContent);
  st.devices.mic.burst = 0;
  st.devices.mic.v = 100;

  /* ========== 6. 传感器面板上下布局 ========== */
  console.log('\n=== 6. 板载传感器面板布局 ===');
  const spFoot = doc.querySelector('#sensor-panel .sp-foot');
  check('面板底部容器存在', !!spFoot);
  const btnEl = spFoot && spFoot.querySelector('#sp-mic-real');
  const stEl2 = spFoot && spFoot.querySelector('#sp-mic-real-st');
  check('按钮在文字之前（上下布局）',
    !!btnEl && !!stEl2 &&
    Array.prototype.indexOf.call(spFoot.children, btnEl) <
    Array.prototype.indexOf.call(spFoot.children, stEl2));
  check('按钮文案为使用 / 停用电脑麦克风',
    !!btnEl && /电脑麦克风/.test(btnEl.textContent), btnEl && btnEl.textContent);
  check('状态文字为「当前：模拟数据」',
    !!stEl2 && /当前：模拟数据/.test(stEl2.textContent), stEl2 && stEl2.textContent);
  check('CSS：.sp-foot 纵向排列',
    /\.sp-foot\{[^}]*flex-direction:column/.test(cssText));
  check('CSS：.sp-real-st 居中显示',
    /\.sp-real-st\{[^}]*text-align:center/.test(cssText));

  /* ========== 收尾 ========== */
  console.log('\n' + '='.repeat(46));
  console.log('第十四轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});