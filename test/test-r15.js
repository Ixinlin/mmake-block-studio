/* 第十五轮测试：
   1. 拓展库弹窗层级高于「拓展库 / 素材」按钮；点击弹窗外空白区域关闭
   2. 硬件连接：4Pin 设备（颜色传感器 / 摄像头 / 功率计 / AS7341 / 气压计）
      可任选 I2C_3V3_A / I2C_3V3_B / I2C_5V 之一，右键设备可选接口连线 */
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
function zi(css, sel) {
  const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*z-index:\\s*(\\d+)').exec(css);
  return m ? Number(m[1]) : 0;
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
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const SB = ZKB.SimBoard, WL = ZKB.WireLib;

  /* ========== 1. 拓展库弹窗层级 + 点击空白关闭 ========== */
  console.log('\n=== 1. 拓展库弹窗（层级 / 点击空白关闭） ===');
  const zMask = zi(cssText, '#ext-lib-mask');
  const zTools = zi(cssText, '#bottom-tools');
  const zHeader = zi(cssText, '#app header') || zi(cssText, 'header');
  check('拓展库弹窗 z-index 高于底部工具条', zMask > zTools, zMask + ' > ' + zTools);
  check('拓展库弹窗 z-index 高于顶栏', zMask > zHeader, zMask + ' > ' + zHeader);
  check('素材库弹窗层级一致（2000）', zi(cssText, '#mat-lib-mask') === 2000,
    zi(cssText, '#mat-lib-mask') + '');

  /* 第三十七轮：代码抽屉出现在左下角（#center-pane 底部），
     必须压在左下角的「拓展库 / 素材」按钮（#bottom-tools）之上，
     否则抽屉标题栏的「复制 / 下载 / 收起」按钮点不到。 */
  const zDrawer = zi(cssText, '#code-drawer');
  check('代码抽屉 z-index 高于左下角工具条（拓展库/素材按钮）',
    zDrawer > zTools, zDrawer + ' > ' + zTools);
  check('代码抽屉设置了 position（非 static，否则 z-index 不生效）',
    /#code-drawer\{[^}]*position:\s*(relative|absolute|fixed)/.test(cssText));

  const mask = doc.getElementById('ext-lib-mask');
  const panel = doc.getElementById('ext-lib');
  check('拓展库弹窗默认隐藏', mask.classList.contains('hidden'));
  doc.getElementById('btn-ext-lib')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 350));
  check('点击「拓展库」按钮打开弹窗', !mask.classList.contains('hidden'));
  check('弹窗内含标题「选择一个拓展设备」',
    /选择一个拓展设备/.test(panel.textContent));

  /* 点弹窗内部不关闭 */
  panel.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击弹窗内部不会关闭', !mask.classList.contains('hidden'));
  /* 点遮罩空白处关闭 */
  mask.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击弹窗外空白区域关闭弹窗', mask.classList.contains('hidden'));
  /* 重新打开后点设备卡片：只添加设备，不关闭弹窗 */
  doc.getElementById('btn-ext-lib')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  const card = doc.querySelector('.ext-card[data-add="color"]');
  check('弹窗内含颜色传感器卡片', !!card);
  if (card) {
    card.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 350));
    check('点击设备卡片添加设备且弹窗保持打开',
      SB.hasDevice('color') && !mask.classList.contains('hidden'),
      SB.hasDevice('color') + '/' + mask.classList.contains('hidden'));
  }
  mask.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  check('再次点击空白可关闭', mask.classList.contains('hidden'));

  /* ========== 2. 4Pin 设备可选三个 I2C 接口 + 右键连线 ========== */
  console.log('\n=== 2. 4Pin 设备与 I2C 三接口 ===');
  const I2C3 = ['I2C_3V3_A', 'I2C_3V3_B', 'I2C_5V'];
  const FOUR_PIN = [['color', '颜色传感器'], ['camera', 'AI 摄像头'], ['powerMeter', '数字功率计'],
  ['gravity', 'AS7341 颜色'], ['baro', '气压传感器']];
  check('扩展板共 3 个 I2C 接口',
    WL.ports().filter(p => p.group === 'i2c').length === 3);
  FOUR_PIN.forEach(([id, name]) => {
    check(name + ' 为 4Pin 设备', WL.devicePins(id) === 4, WL.devicePins(id) + '');
    const ps = WL.portsForDevice(id).map(p => p.pin);
    check(name + ' 候选接口含三个 I2C 口',
      I2C3.every(p => ps.indexOf(p) >= 0), ps.join(','));
    check(name + ' 连线候选与可拖线端口一致（三个 I2C 口）',
      ps.length === 3 && ps.join(',') === I2C3.join(','), ps.join(','));
  });

  /* 右键设备 → 菜单里列出三个 I2C 接口
     注意：每次连线后 wirelib 会 render() 重建 DOM，必须重新查询元素再右键 */
  async function openMenu(devId) {
    const el = doc.querySelector('.wl-part[data-dev="' + devId + '"]');
    if (!el) return null;
    el.dispatchEvent(new win.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: 40, clientY: 90
    }));
    await new Promise(r => setTimeout(r, 320));
    return Array.from(doc.querySelectorAll('#wl-part-menu [data-port]'));
  }
  if (!SB.hasDevice('color')) SB.addDevice('color');
  await new Promise(r => setTimeout(r, 350));
  ZKB.Store.setLocal('zkb_connections_v1', []);
  WL.open();
  WL.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  check('硬件连接视图出现颜色传感器',
    !!doc.querySelector('.wl-part[data-dev="color"]'));
  const btns = await openMenu('color');
  check('右键设备弹出菜单',
    !doc.getElementById('wl-part-menu').classList.contains('hidden'));
  const names = (btns || []).map(b => b.getAttribute('data-port'));
  check('菜单列出 I2C_3V3_A / I2C_3V3_B / I2C_5V 三个接口',
    I2C3.every(p => names.indexOf(p) >= 0) && names.length === 3, names.join(','));
  check('菜单按 3V3A → 3V3B → 5V 顺序排列', names.join(',') === I2C3.join(','), names.join(','));

  /* 点 I2C_5V 连线 */
  const btn5v = (btns || []).find(b => b.getAttribute('data-port') === 'I2C_5V');
  if (btn5v) btn5v.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('颜色传感器已连接到 I2C_5V',
    WL.conns().some(c => c.devId === 'color' && c.port === 'I2C_5V'),
    JSON.stringify(WL.conns()));
  check('连接后画布出现连线', doc.getElementById('wl-links').innerHTML.indexOf('wl-link') >= 0);
  const savedRaw = ZKB.Store.getLocal('zkb_connections_v1');
  const saved = typeof savedRaw === 'string' ? JSON.parse(savedRaw || '[]') : (savedRaw || []);
  check('连线已持久化', saved.some(c => c.devId === 'color' && c.port === 'I2C_5V'),
    JSON.stringify(saved));

  /* 换一个接口：改连 I2C_3V3_A（原来是 I2C_5V） */
  const btns2 = await openMenu('color');
  const cur = (btns2 || []).filter(b => b.classList.contains('cur'))
    .map(b => b.getAttribute('data-port'));
  check('菜单中高亮当前接口 I2C_5V', cur.join(',') === 'I2C_5V', cur.join(','));
  const btnA = (btns2 || []).find(b => b.getAttribute('data-port') === 'I2C_3V3_A');
  if (btnA) btnA.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('可改连到另一个 I2C 接口（I2C_3V3_A）',
    WL.conns().some(c => c.devId === 'color' && c.port === 'I2C_3V3_A') &&
    WL.conns().filter(c => c.devId === 'color').length === 1,
    JSON.stringify(WL.conns()));

  /* 另一个 4Pin 设备占 I2C_3V3_B 后，本设备菜单里该口置灰 */
  if (!SB.hasDevice('gravity')) SB.addDevice('gravity');
  await new Promise(r => setTimeout(r, 400));
  WL.render();
  await new Promise(r => setTimeout(r, 400));
  const gBtns = await openMenu('gravity');
  check('右键 AS7341 弹出菜单并列出三个 I2C 口',
    !!gBtns && gBtns.length === 3, gBtns && gBtns.length + '');
  const gB = (gBtns || []).find(b => b.getAttribute('data-port') === 'I2C_3V3_B');
  if (gB) gB.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('AS7341 已连接到 I2C_3V3_B',
    WL.conns().some(c => c.devId === 'gravity' && c.port === 'I2C_3V3_B'),
    JSON.stringify(WL.conns()));
  check('两个 4Pin 设备分别占用不同 I2C 口',
    WL.conns().filter(c => c.port.indexOf('I2C') === 0).length === 2);

  /* color 菜单中 I2C_3V3_B 已占用 → 置灰；点击提示被占用、不改变连接 */
  const cBtns = await openMenu('color');
  const busyBtn = (cBtns || []).find(b => b.getAttribute('data-port') === 'I2C_3V3_B');
  check('已被占用的接口在菜单中置灰',
    !!busyBtn && busyBtn.classList.contains('busy') && /占用/.test(busyBtn.textContent),
    busyBtn && busyBtn.textContent);
  const freeBtn = (cBtns || []).find(b => b.getAttribute('data-port') === 'I2C_5V');
  check('未占用的接口仍可点击（不高亮 busy）',
    !!freeBtn && !freeBtn.classList.contains('busy'));
  if (busyBtn) busyBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('点击被占用接口不会改写连接',
    WL.conns().some(c => c.devId === 'color' && c.port === 'I2C_3V3_A'),
    JSON.stringify(WL.conns()));

  /* 拖线方式同样可选三个 I2C 口（高亮全部 I2C 口） */
  WL.cancelWiring();
  doc.getElementById('wl-stage')
    .dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  const colorPart2 = doc.querySelector('.wl-part[data-dev="color"]');
  colorPart2.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  colorPart2.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  const hl = I2C3.filter(p => {
    const el = doc.querySelector('.wl-port[data-port="' + p + '"]');
    return el && (el.classList.contains('wire-ok') ||
      !el.classList.contains('wl-port-dim'));
  });
  const dim = I2C3.filter(p => {
    const el = doc.querySelector('.wl-port[data-port="' + p + '"]');
    return el && el.classList.contains('wl-port-dim');
  });
  /*此时 I2C_3V3_B 已被 AS7341 占用 → 置灰；另两个空口应高亮可选 */
  check('拖线时空闲的两个 I2C 口高亮可选', hl.length === 2 && hl.indexOf('I2C_3V3_B') < 0,
    hl.join(','));
  check('拖线时已占用的 I2C_3V3_B 置灰', dim.join(',') === 'I2C_3V3_B', dim.join(','));
  const portEl = doc.querySelector('.wl-port[data-port="I2C_5V"]');
  if (portEl) portEl.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('拖线也能连到 I2C_5V',
    WL.conns().some(c => c.devId === 'color' && c.port === 'I2C_5V'),
    JSON.stringify(WL.conns()));
  WL.close();

  console.log('\n' + '='.repeat(46));
  console.log('第十五轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});