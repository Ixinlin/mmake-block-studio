/* ============================================================
 * 第五十轮测试：拓展库介绍/视频 + 拓展设备仿真 + 舞台小助手按键
 *   1. 42 个拓展设备都有详细介绍文案
 *   2. 拓展库卡片带「▶ 视频介绍」与悬停详情浮层
 *   3. 「视频介绍」4 幕分镜能正常生成/切换
 *   4. LED 等执行器卡片有可视化，且程序改状态后实时反映
 *   5. 舞台「掌控小助手」有 A/B 键与 PYTHON 六个触摸焊盘，可点击
 *   6. 舞台联动元素补齐 fan / pir / mp3
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : '')); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable',
    pretendToBeVisual: true, virtualConsole: vc
  });
  const win = dom.window;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = () => ({
    canvas: {}, measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    setTransform: noop, save: noop, restore: noop, scale: noop, translate: noop,
    rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
    arc: noop, arcTo: noop, ellipse: noop, fill: noop, stroke: noop,
    fillRect: noop, clearRect: noop, fillText: noop, strokeText: noop,
    setLineDash: noop, drawImage: noop,
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: noop
  });
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  await sleep(2600);

  const ZKB = win.ZKB, doc = win.document;
  console.log('\n=== 0. 环境 ===');
  check('页面加载成功', !!ZKB);
  check('设备介绍模块已注册', !!(ZKB.DeviceIntro && ZKB.DeviceIntro.of));
  check('拓展库渲染入口存在', typeof ZKB.buildToolboxXml === 'function');

  /* ---------- 1. 文案完整性 ---------- */
  console.log('\n=== 1. 42 个设备的详细介绍 ===');
  const list = ZKB.DEVICE_LIST || [];
  check('设备数量 ≥ 40', list.length >= 40, list.length);
  const missing = [], short = [];
  list.forEach(function (d) {
    const it = ZKB.DeviceIntro.of(d.id);
    if (!it) { missing.push(d.id); return; }
    ['what', 'how', 'use', 'tip'].forEach(function (k) {
      if (!it[k] || String(it[k]).length < 10) short.push(d.id + '.' + k);
    });
    if (!it.demo) short.push(d.id + '.demo');
  });
  check('每个设备都有介绍文案', missing.length === 0, missing.join(' '));
  check('每段文案都够具体（≥10 字）', short.length === 0, short.join(' '));

  /* ---------- 2. 拓展库卡片 + 悬停浮层 ---------- */
  console.log('\n=== 2. 拓展库卡片与悬停详情 ===');
  const btnExt = doc.getElementById('btn-ext-lib');
  check('有拓展库入口按钮', !!btnExt);
  btnExt.click();
  await sleep(200);
  const grid = doc.getElementById('ext-grid');
  const cards = grid.querySelectorAll('.ext-card');
  check('卡片已渲染', cards.length === list.length, cards.length + '/' + list.length);
  check('卡片带 ▶ 视频介绍 徽标', grid.querySelectorAll('[data-video]').length === list.length,
    grid.querySelectorAll('[data-video]').length);
  check('卡片带 data-dev 便于悬停识别', grid.querySelectorAll('.ext-card[data-dev]').length === list.length);

  /* 悬停 LED 模块 → 浮层出现且四段齐全 */
  const ledCard = grid.querySelector('[data-dev="ledModule"]');
  ZKB.DeviceIntro.show('ledModule', ledCard);
  const tip = doc.getElementById('ext-tip');
  check('悬停后浮层可见', !!tip && !tip.classList.contains('hidden'));
  const tipTxt = tip ? tip.textContent : '';
  check('浮层含「这是什么」', tipTxt.indexOf('这是什么') >= 0);
  check('浮层含「怎么接线」', tipTxt.indexOf('怎么接线') >= 0);
  check('浮层含「课堂上能做什么」', tipTxt.indexOf('课堂上能做什么') >= 0);
  check('浮层含「容易踩的坑」', tipTxt.indexOf('容易踩的坑') >= 0);
  /* 全部设备都能弹，不许抛错 */
  let showErr = '';
  list.forEach(function (d) {
    try { ZKB.DeviceIntro.show(d.id, grid.querySelector('[data-dev="' + d.id + '"]') || ledCard); }
    catch (e) { showErr = d.id + ':' + e.message; }
  });
  check('所有设备都能弹出详情不报错', !showErr, showErr);
  ZKB.DeviceIntro.hide();
  check('隐藏后浮层收起', tip.classList.contains('hidden'));

  /* 点 ▶ 只开视频、不加设备 */
  const before = ZKB.SimBoard.getDevices().length;
  const vbtn = grid.querySelector('[data-video="dht"]');
  const ev = new win.MouseEvent('click', { bubbles: true, cancelable: true });
  vbtn.dispatchEvent(ev);
  await sleep(120);
  check('点 ▶ 打开了视频弹窗', !doc.getElementById('dv-mask').classList.contains('hidden'));
  check('点 ▶ 不会顺带添加设备', ZKB.SimBoard.getDevices().length === before,
    ZKB.SimBoard.getDevices().length + ' / ' + before);

  /* ---------- 3. 视频 4 幕 ---------- */
  console.log('\n=== 3. 视频介绍的 4 幕分镜 ===');
  const cap1 = doc.getElementById('dv-cap').textContent;
  check('第 1 幕字幕以 ① 开头', /^①/.test(cap1), cap1.slice(0, 30));
  check('进度点 4 个', doc.querySelectorAll('#dv-dots i').length === 4);
  check('第 1 幕显示设备名', doc.getElementById('dv-stage').textContent.indexOf('温湿度传感器') >= 0);
  ZKB.DeviceIntro.closeVideo();
  ZKB.DeviceIntro.openVideo('ledModule');
  await sleep(60);
  check('重开后回到第 1 幕', /^①/.test(doc.getElementById('dv-cap').textContent));
  check('第 1 幕含设备图标 svg', /<svg/.test(doc.getElementById('dv-stage').innerHTML));
  ZKB.DeviceIntro.closeVideo();

  /* 每种 demo 动画都能出合法 svg */
  const kinds = {};
  Object.keys(ZKB.DeviceIntro._intro).forEach(function (k) {
    kinds[ZKB.DeviceIntro._intro[k].demo] = 1;
  });
  const badDemo = [];
  Object.keys(kinds).forEach(function (k) {
    const s = ZKB.DeviceIntro._demoSvg(k);
    if (!/^<svg/.test(s) || s.indexOf('</svg>') < 0) badDemo.push(k);
  });
  check('所有原理动画都生成合法 SVG', badDemo.length === 0, badDemo.join(' '));
  console.log('  动画类型：' + Object.keys(kinds).join(' '));

  /* ---------- 4. LED 等执行器卡片可视化 ---------- */
  console.log('\n=== 4. 拓展设备仿真可视化 ===');
  ZKB.SimBoard.setDevices(['ledModule', 'relay', 'pir', 'fan', 'motor']);
  await sleep(120);
  const ledEl = doc.getElementById('card-ledModule');
  check('LED 卡片有灯珠元素', !!doc.getElementById('led-lens'));
  check('LED 卡片有光晕元素', !!doc.getElementById('led-glow'));
  check('LED 卡片有亮度滑杆', !!doc.getElementById('sl-led'));
  check('LED 卡片有快捷档位按钮', doc.querySelectorAll('[data-led]').length >= 3);
  check('继电器卡片有指示灯', !!doc.getElementById('relay-led'));
  check('人体红外卡片有雷达圈', !!doc.getElementById('pir-radar'));
  check('风扇卡片有扇叶', !!doc.querySelector('.fan-spin'));
  check('直流电机卡片有转子', !!doc.querySelector('.motor-spin'));

  /* 程序改状态 → 卡片实时反映（visualLoop 里 syncLiveCards） */
  const vLed0 = doc.getElementById('v-led').textContent;
  const glow0 = doc.getElementById('led-glow').getAttribute('opacity');
  ZKB.state.devices.ledModule.bright = 100;
  ZKB.state.devices.relay.on = true;
  ZKB.state.devices.fan.power = 80;
  await sleep(420);
  check('LED 亮度读数随程序变化', doc.getElementById('v-led').textContent === '100', vLed0);
  check('LED 光晕随亮度变强',
    parseFloat(doc.getElementById('led-glow').getAttribute('opacity')) > parseFloat(glow0),
    glow0 + ' → ' + doc.getElementById('led-glow').getAttribute('opacity'));
  check('继电器指示灯点亮', (doc.getElementById('relay-led').getAttribute('class') || '').indexOf('on') >= 0);
  check('风扇扇叶转起来', (doc.querySelector('.fan-spin').getAttribute('class') || '').indexOf('spin') >= 0);
  check('LED 卡片标记运行中', ledEl.classList.contains('running'));

  /* 关灯后回到熄灭 */
  ZKB.state.devices.ledModule.bright = 0;
  await sleep(420);
  check('关灯后状态显示「熄灭」', doc.getElementById('v-led-on').textContent === '熄灭');
  check('关灯后灯珠变暗', doc.getElementById('led-lens').getAttribute('fill') === '#3a3126',
    doc.getElementById('led-lens').getAttribute('fill'));

  /* ---------- 5. 舞台小助手按键 ---------- */
  console.log('\n=== 5. 舞台「掌控小助手」按键与触控 ===');
  ZKB.Stage.setAssistantPos(400, 320);
  await sleep(400);
  const asst = doc.getElementById('zk-assistant');
  check('小助手已渲染', !!asst);
  const keyA = asst.querySelector('[data-key="A"]');
  const keyB = asst.querySelector('[data-key="B"]');
  check('小助手有 A 键', !!keyA);
  check('小助手有 B 键', !!keyB);
  const pads = Array.from(asst.querySelectorAll('[data-touch]')).map(x => x.getAttribute('data-touch'));
  check('小助手有 PYTHON 六个焊盘', pads.join('') === 'PYTHON', pads.join(''));

  function press(el, type) {
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    const e = new win.MouseEvent(type, {
      bubbles: true, cancelable: true, button: 0,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
    });
    el.dispatchEvent(e);
  }
  const svgRoot = doc.getElementById('stage-svg');
  /* 先按下 A */
  press(keyA, 'pointerdown');
  check('点 A 键 → state.btn.A 为真', ZKB.state.btn.A === true);
  await sleep(120);
  check('按下的 A 键有视觉反馈（键帽变暗）',
    /c6ced6/.test(doc.getElementById('zk-assistant').innerHTML));
  /* ⚠ 小助手每帧重建 innerHTML，松手时要重新取「当前那一个」节点
     （真实浏览器里 root 有 pointer capture，事件照样能到，这里手动模拟） */
  press(doc.querySelector('#zk-assistant [data-key="A"]'), 'pointerup');
  check('松开 A 键 → state.btn.A 为假', ZKB.state.btn.A === false);

  press(doc.querySelector('#zk-assistant [data-touch="P"]'), 'pointerdown');
  check('点 P 焊盘 → state.touch.P 为真', ZKB.state.touch.P === true);
  press(doc.querySelector('#zk-assistant [data-touch="P"]'), 'pointerup');
  check('松开 P 焊盘 → state.touch.P 为假', ZKB.state.touch.P === false);

  /* 点按键不能把小助手拖走 */
  const posBefore = ZKB.Stage.assistantPos();
  press(doc.querySelector('#zk-assistant [data-key="B"]'), 'pointerdown');
  const mv = new win.MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 });
  svgRoot.dispatchEvent(mv);
  press(doc.querySelector('#zk-assistant [data-key="B"]'), 'pointerup');
  const posAfter = ZKB.Stage.assistantPos();
  check('按按键不会拖动小助手', posBefore.x === posAfter.x && posBefore.y === posAfter.y,
    JSON.stringify(posBefore) + ' → ' + JSON.stringify(posAfter));

  /* ---------- 6. 舞台联动元素 ---------- */
  console.log('\n=== 6. 舞台联动元素补齐 ===');
  const LIB = (ZKB.SceneLib && ZKB.SceneLib.LIB) || {};
  ['energyFan', 'pirSensor', 'mp3Box', 'deskLamp'].forEach(function (k) {
    check('元素库含 ' + k, !!LIB[k]);
  });
  ZKB.SimBoard.setDevices(['fan', 'pir', 'mp3', 'ledModule']);
  await sleep(200);
  const html = doc.getElementById('stage-svg').innerHTML;
  check('风扇设备在舞台出现元素', html.indexOf('fan-blades') >= 0);
  check('人体红外设备在舞台出现元素', html.indexOf('pirSensor') >= 0 || html.indexOf('人体红外') >= 0);
  check('MP3 模块在舞台出现元素', html.indexOf('MP3') >= 0);
  /* 风扇转动随功率 */
  ZKB.state.devices.fan.power = 90;
  await sleep(260);
  check('风扇扇叶随功率旋转', /rotate\([^)]*52 46\)/.test(doc.getElementById('stage-svg').innerHTML));

  console.log('\n==============================================');
  console.log('  第五十轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('==============================================');

  server.close(); win.close();
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('测试异常：', e);
  server.close();
  process.exit(1);
});
