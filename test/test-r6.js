'use strict';
/* ============================================================
 * test-r6.js —— 第六轮需求测试
 * 1 版权 / 2 提示语位置 / 3 屏幕坐标与颜色 / 4 传感器热区
 * 5 素材预览 / 6 舞台屏幕同步 / 7 单元素锁 / 8 扩展板连线 / 9 接口校验
 * ============================================================ */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = path.resolve(__dirname, '..');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => errors.push(e.message));
vc.on('error', (...a) => errors.push('console.error: ' + a.map(String).join(' ')));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  rs.end(fs.readFileSync(fp));
});
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d ? ' → ' + d : '')); } };

server.listen(0, async () => {
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const win = dom.window, doc = win.document;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const drawLog = [];
  win.Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, left: 0, top: 0, right: 720, bottom: 460, width: 720, height: 460 };
  };
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = function () {
    const self = this;
    return {
      canvas: self, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      setTransform: (a, b, c, d, e, f) => {
        self._t = [a, b, c, d, e, f];
        drawLog.push(['setTransform', a, b, c, d, e, f]);
      },
      putImageData: noop, save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, stroke: noop, setLineDash: noop, fill: noop,
      drawImage: () => drawLog.push(['drawImage']),
      fillRect: (a, b, c, d) => drawLog.push(['fillRect', a, b, c, d]),
      strokeRect: (a, b, c, d) => drawLog.push(['strokeRect', a, b, c, d]),
      clearRect: (a, b, c, d) => drawLog.push(['clearRect', a, b, c, d]),
      fillText: (t, a, b) => drawLog.push(['fillText', String(t), a, b,
        self._ta, self._tb, self._fillStyle, self._font]),
      strokeText: (t, a, b) => drawLog.push(['strokeText', String(t), a, b]),
      __log: drawLog, __style: () => self._fillStyle, __textAlign: () => self._ta,
      __textBaseline: () => self._tb, __font: () => self._font
    };
  };
  /* 记录文字绘制时的样式属性 */
  const rawCtx = win.HTMLCanvasElement.prototype.getContext;
  win.HTMLCanvasElement.prototype.getContext = function () {
    const ctx = rawCtx.call(this);
    const self = this;
    return new Proxy(ctx, {
      set(t, k, v) {
        if (k === 'fillStyle') self._fillStyle = v;
        if (k === 'textAlign') self._ta = v;
        if (k === 'textBaseline') self._tb = v;
        if (k === 'font') self._font = v;
        t[k] = v; return true;
      },
      get(t, k) { return t[k]; }
    });
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  win.prompt = () => 'x';
  await new Promise(r => setTimeout(r, 2600));
  const ZKB = win.ZKB, ws = win.Blockly.getMainWorkspace();
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const htmlRaw = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  /* ========== 1. 版权 ========== */
  console.log('\n=== 1. 版权文字 ===');
  const sr = doc.getElementById('status-right');
  check('版权节点存在', !!sr);
  if (sr) {
    const t = sr.textContent;
    check('含「版权©心灵同学」', t.indexOf('版权©心灵同学') >= 0, t);
    check('含「微信公众号:i心灵空间」', t.indexOf('微信公众号:i心灵空间') >= 0, t);
    check('含「邮箱：2477938069@qq.com」', t.indexOf('邮箱：2477938069@qq.com') >= 0, t);
    check('含「赞赏」', t.indexOf('赞赏') >= 0, t);
    check('已移除 QQ群 文案', t.indexOf('QQ群') < 0, t);
  }

  /* ========== 2. 提示语位置 ========== */
  console.log('\n=== 2. 舞台提示语移到右侧 ===');
  const it1 = ZKB.Stage.add('pot', 220, 300);
  await new Promise(r => setTimeout(r, 250));
  const bubble = doc.getElementById('stage-bubble');
  check('舞台气泡存在', !!bubble);
  ZKB.Stage.add('lamp', 300, 320);
  await new Promise(r => setTimeout(r, 200));
  check('提示语加 toast-right 类', bubble && bubble.classList.contains('toast-right'));
  check('CSS 含靠右样式（right + bottom）',
    /#stage-bubble\.toast-right\s*\{[^}]*right:\s*16px[^}]*bottom:\s*16px/.test(cssText));
  check('CSS 覆盖了内联 left/top', /#stage-bubble\.toast-right\{[^}]*top:\s*auto\s*!important/.test(cssText));
  /* 锁定文案 */
  const lockBtn = doc.getElementById('stg-lock');
  check('锁定按钮存在', !!lockBtn);
  const L0 = ZKB.Stage.isLocked();
  ZKB.Stage.toggleLock();
  await new Promise(r => setTimeout(r, 200));
  check('锁定后提示语为新文案',
    /点击"锁定"按钮可解除/.test(bubble.textContent), bubble.textContent);
  check('锁定提示含「硬件元素可移动」', /硬件元素可移动/.test(bubble.textContent), bubble.textContent);
  ZKB.Stage.toggleLock();

  /* ========== 7. 单元素锁定 ========== */
  console.log('\n=== 7. 右键单独锁定 / 解锁元素 ===');
  const node1 = doc.querySelector('[data-uid="' + it1.uid + '"]');
  node1.dispatchEvent(new win.MouseEvent('pointerdown', {
    bubbles: true, cancelable: true, clientX: 200, clientY: 200, button: 2
  }));
  await new Promise(r => setTimeout(r, 200));
  const ctx = doc.getElementById('stage-ctx');
  const li = ctx && ctx.querySelector('[data-act="lock-item"]');
  check('右键菜单含「单独锁定此元素」', !!li, ctx ? ctx.textContent.slice(0, 80) : '无菜单');
  if (li) {
    li.click();
    await new Promise(r => setTimeout(r, 250));
    check('元素已被锁定', it1.locked === true, String(it1.locked));
    check('锁定后 DOM 标记 locked',
      doc.querySelector('[data-uid="' + it1.uid + '"]').classList.contains('locked'));
    const saved = ZKB.Store.getLocal('zkb_stage_scene_v1');
    check('锁定状态已持久化', saved && saved.items.some(i => i.locked === 1));
    /* 再次右键解锁 */
    node1.dispatchEvent(new win.MouseEvent('pointerdown', {
      bubbles: true, cancelable: true, clientX: 200, clientY: 200, button: 2
    }));
    await new Promise(r => setTimeout(r, 200));
    const li2 = doc.getElementById('stage-ctx').querySelector('[data-act="lock-item"]');
    check('菜单变为「解锁此元素」', !!li2 && /解锁此元素/.test(li2.textContent), li2 ? li2.textContent : '-');
    if (li2) {
      li2.click();
      await new Promise(r => setTimeout(r, 250));
      check('元素已解锁', it1.locked === false, String(it1.locked));
    }
  }

  /* ========== 6. 舞台屏幕同步 ========== */
  console.log('\n=== 6. 舞台屏幕同步（去掉左上角固定屏幕）===');
  check('舞台提供 refreshAssistant', typeof ZKB.Stage.refreshAssistant === 'function');
  /* 显示一张图片 → 小助手屏幕同步；不应再出现左上角独立屏幕 */
  if (ZKB.OledImage) {
    ZKB.OledImage.restore();
    await new Promise(r => setTimeout(r, 200));
    ZKB.OledImage.show('face_happy');
    await new Promise(r => setTimeout(r, 400));
    check('未生成左上角固定屏幕（zk-bitmap-preview）',
      !doc.getElementById('zk-bitmap-preview'));
    const ag = doc.getElementById('zk-assistant');
    check('小助手屏幕上显示了内容', !!ag && ag.innerHTML.indexOf('<image') >= 0);
    check('小助手屏幕下方显示内容名称',
      !!ag && /表情|掌控板屏幕/.test(ag.textContent), ag ? ag.textContent.slice(-40) : '');
  }

  /* ========== 3. 屏幕文字坐标与颜色 ========== */
  console.log('\n=== 3. 屏幕文字坐标 + 颜色积木 ===');
  ['zk_oled_text_color', 'zk_oled_text_color_do'].forEach(t =>
    check('积木已注册 ' + t, !!win.Blockly.Blocks[t]));
  const tbx = ZKB.buildToolboxXml([]);
  check('工具箱含文字颜色积木', /zk_oled_text_color/.test(tbx));
  /* 坐标以左上角为起点 */
  ws.clear();
  drawLog.length = 0;
  const cv = ZKB.Board3D.oledCanvas();
  const ctx2 = cv.getContext('2d');
  const h = ws.newBlock('zk_when_start');
  const tc = ws.newBlock('zk_oled_text_color'); tc.setFieldValue('red', 'C');
  const tt = ws.newBlock('zk_oled_text');
  const ttv = ws.newBlock('text'); ttv.setFieldValue('HI', 'TEXT');
  tt.getInput('T').connection.connect(ttv.outputConnection);
  h.nextConnection.connect(tc.previousConnection);
  tc.nextConnection.connect(tt.previousConnection);
  ZKB.SimEngine.run(ws);
  await new Promise(r => setTimeout(r, 500));
  const tf = drawLog.filter(d => d[0] === 'fillText');
  check('程序绘制了文字', tf.length > 0, JSON.stringify(tf.slice(0, 2)));
  /* fillText 记录格式：[kind, text, x, y, textAlign, textBaseline, fillStyle, font] */
  check('文字坐标为整数（以左上角为起点，未再 -1）',
    tf.length > 0 && Number.isInteger(tf[0][2]) && Number.isInteger(tf[0][3]),
    tf.length ? tf[0].slice(1, 4).join(',') : '-');
  check('textAlign = left（左上角为基准）', tf.length > 0 && tf[0][4] === 'left',
    tf.length ? String(tf[0][4]) : '-');
  check('textBaseline = top（上边缘为基准）', tf.length > 0 && tf[0][5] === 'top',
    tf.length ? String(tf[0][5]) : '-');
  ZKB.SimEngine.stop();
  /* 颜色设置生效 */
  drawLog.length = 0;
  ws.clear();
  const h3 = ws.newBlock('zk_when_start');
  const tc3 = ws.newBlock('zk_oled_text_color'); tc3.setFieldValue('green', 'C');
  const tdo = ws.newBlock('zk_oled_text_color_do'); tdo.setFieldValue('green', 'C');
  h3.nextConnection.connect(tc3.previousConnection);
  tc3.nextConnection.connect(tdo.previousConnection);
  ZKB.SimEngine.run(ws);
  await new Promise(r => setTimeout(r, 500));
  check('颜色设置被调用', /setTextColor/.test(ZKB.genSim(ws)), '仿真代码应含 setTextColor');
  const simGen = ZKB.genSim(ws);
  check('仿真 JS 含绿色设置', /"green"/.test(simGen), simGen.slice(0, 120));
  const pyGen = ZKB.genPython(ws);
  check('Python 含颜色辅助函数', /_zk_text_color/.test(pyGen) || /_zk_text\(/.test(pyGen));
  ZKB.SimEngine.stop();

  /* ========== 4. 传感器热区 ========== */
  console.log('\n=== 4. 麦克风 / 光线传感器热区 ===');
  ZKB.Board3D.build();
  await new Promise(r => setTimeout(r, 300));
  const front = doc.querySelector('#b3-front').innerHTML;
  const micHit = /data-k="sound"[\s\S]{0,120}?<rect[^>]*fill="transparent"/.test(front);
  check('麦克风有透明热区', micHit);
  const micRect = /data-k="sound"[\s\S]{0,120}?<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/.exec(front);
  check('麦克风热区 ≥ 40×40', micRect && +micRect[3] >= 40 && +micRect[4] >= 40,
    micRect ? micRect[3] + '×' + micRect[4] : '-');
  const lightHit = /data-k="light"[\s\S]{0,120}?<rect[^>]*fill="transparent"/.test(front);
  check('光线传感器有透明热区', lightHit);
  const lightRect = /data-k="light"[\s\S]{0,120}?<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/.exec(front);
  check('光线热区 ≥ 48×48', lightRect && +lightRect[3] >= 48 && +lightRect[4] >= 48,
    lightRect ? lightRect[3] + '×' + lightRect[4] : '-');
  check('A/B 按键也加了热区', (front.match(/fill="transparent"/g) || []).length >= 4,
    (front.match(/fill="transparent"/g) || []).length + ' 处');
  check('CSS 含热区悬停提示',
    /b3-pressable:hover>rect\[fill="transparent"\]/.test(cssText));

  /* ========== 5. 素材预览放大 ========== */
  console.log('\n=== 5. 元素素材预览图放大 ===');
  /* 第八轮：缩略图略缩小到 92px，并加 overflow 防遮挡相邻元素 */
  check('元素缩略图高度 92px',
    /\.mat-cell\.small \.mini-svg\s*\{[^}]*height:\s*92px/.test(cssText));
  check('缩略图容器有 overflow:hidden（不遮挡相邻元素）',
    /\.mat-cell\.small \.mini-svg\s*\{[^}]*overflow:\s*hidden/.test(cssText));
  check('无旧的 40px / 76px / 108px 规则覆盖',
    (cssText.match(/\.mat-cell\.small \.mini-svg\s*\{[^}]*height:\s*(40|76|108)px/g) || []).length === 0);
  /* 缩略图随容器自适应，不再固定 40×40 */
  const potThumb = ZKB.SceneLib.thumbOf('pot');
  check('缩略图自适应容器（width=100%）', !!potThumb && /width="100%"/.test(potThumb));

  /* ========== 8. 扩展板连线 ========== */
  console.log('\n=== 8. 扩展板默认连线与拉线交互 ===');
  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 600));
  check('弹窗已打开', !doc.getElementById('wire-lib-mask').classList.contains('hidden'));
  /* 金手指默认连线 */
  const cn = ZKB.Store.getLocal('zkb_connections_v1') || [];
  const goldConns = cn.filter(c => c.board);
  check('金手指默认 5 根连线', goldConns.length === 5, goldConns.length + ' 根');
  check('金手指连线覆盖 GND/3V/2/1/0',
    ['GND', '3V', '2', '1', '0'].every(g => goldConns.some(c => c.port === g)),
    goldConns.map(c => c.port).join(','));
  /* 金手指连线已绘制 */
  const linksSvg = doc.getElementById('wl-links').innerHTML;
  check('金手指连线已绘制到画布', linksSvg.indexOf('<path') >= 0, linksSvg.length + ' 字符');
  /* IO：第七轮按参考图精简为 10 个，单列排在左侧 */
  const ports = ZKB.WireLib.ports();
  const ioList = ports.filter(p => p.group === 'io');
  const colX = [...new Set(ioList.map(p => p.x))];
  check('IO 接口单列展示（同一 x）', colX.length === 1, JSON.stringify(colX));
  check('IO 接口共 10 个',
    ioList.length === 10, ioList.length + ' 个：' + ioList.map(p => p.pin).join(','));
  check('IO 接口清单 = P0 P1 P2 P8 P9 P12 P13 P14 P15 P16',
    ioList.map(p => p.pin).join(',') === 'P0,P1,P2,P8,P9,P12,P13,P14,P15,P16',
    ioList.map(p => p.pin).join(','));
  check('P12 标记为不可用（掌控板不支持）',
    ZKB.WireLib.unusablePins().indexOf('P12') >= 0,
    JSON.stringify(ZKB.WireLib.unusablePins()));
  check('P12 不出现在可连接接口中',
    ZKB.WireLib.portsForDevice('dht').every(p => p.pin !== 'P12'));
  /* I2C 三个，2 个 3.3V + 1 个 5V */
  const i2c = ports.filter(p => p.group === 'i2c');
  check('I2C 接口 3 个', i2c.length === 3, i2c.map(p => p.pin).join(','));
  check('I2C 中 3.3V 两个 / 5V 一个',
    i2c.filter(p => p.volt === '3V3').length === 2 && i2c.filter(p => p.volt === '5V').length === 1);
  /* M 口 */
  const mList = ports.filter(p => p.group === 'motor');
  check('M 口 4 个（M1±/M2±）', mList.length === 4, mList.map(p => p.pin).join(','));
  check('M1+ 与 M1- 同组', mList.filter(p => p.pair === 'M1').length === 2);
  check('M2+ 与 M2- 同组', mList.filter(p => p.pair === 'M2').length === 2);

  /* 引脚数校验 */
  check('IO 口需要 3Pin', ZKB.WireLib.portNeed('P13') === 3);
  check('I2C 口需要 4Pin', ZKB.WireLib.portNeed('I2C_5V') === 4);
  check('M 口需要 2Pin', ZKB.WireLib.portNeed('M1+') === 2);
  check('dht(3Pin) 与 P1 匹配', ZKB.WireLib.checkMatch('dht', 'P1') === null);
  check('dht(3Pin) 与 M1+(2Pin) 不匹配 → 有提示',
    /接口不匹配/.test(ZKB.WireLib.checkMatch('dht', 'M1+') || ''),
    String(ZKB.WireLib.checkMatch('dht', 'M1+')));
  check('color(4Pin) 与 I2C 匹配', ZKB.WireLib.checkMatch('color', 'I2C_5V') === null);

  /* 拉线交互 */
  ZKB.SimBoard.addDevice('dht');
  ZKB.SimBoard.addDevice('car');
  await new Promise(r => setTimeout(r, 300));
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 400));
  const stage = doc.getElementById('wl-stage');
  const p13 = doc.querySelector('.wl-port[data-port="P13"]');
  check('P13 接口点存在', !!p13);
  const p12 = doc.querySelector('.wl-port[data-port="P12"]');
  check('P12 接口点存在但灰显（wl-port-dim）',
    !!p12 && p12.classList.contains('wl-port-dim'));
  /* 第十轮：连线为「点击设备 → 两侧出现控点 → 点击控点出线 → 点击扩展板接口」 */
  const dhtNode = doc.querySelector('.wl-part[data-dev="dht"]');
  check('设备含左右两个连线控点', dhtNode.querySelectorAll('.wl-anchor').length === 2);
  dhtNode.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击设备后选中（控点出现）', dhtNode.classList.contains('sel'));
  dhtNode.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击控点后进入拉线状态（wire-src）', dhtNode.classList.contains('wire-src'));
  const lv = doc.getElementById('wl-links').innerHTML;
  check('控点拉出虚线', /stroke-dasharray/.test(lv));
  /* 移动鼠标 → 高亮可连接的接口 */
  stage.dispatchEvent(new win.MouseEvent('mousemove', { bubbles: true, clientX: 400, clientY: 300 }));
  await new Promise(r => setTimeout(r, 200));
  check('移动后高亮可连接接口（wire-ok）',
    doc.querySelectorAll('.wl-port.wire-ok').length >= 1,
    doc.querySelectorAll('.wl-port.wire-ok').length + ' 个');
  /* 点击接口完成连接 */
  if (p13) {
    p13.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 400));
    check('点击接口后完成连接', ZKB.SimBoard.portOf('dht') === 'P13', ZKB.SimBoard.portOf('dht'));
    const cn2 = ZKB.Store.getLocal('zkb_connections_v1');
    check('连接已持久化', cn2.some(c => c.devId === 'dht' && c.port === 'P13'));
    check('拉线状态已清理', !doc.querySelector('.wl-part.wire-src'));
  }
  /* 2Pin 硬件接 M 口 */
  const m1 = doc.querySelector('.wl-port[data-port="M1+"]');
  const carNode = doc.querySelector('.wl-part[data-dev="car"]');
  if (m1 && carNode) {
    carNode.querySelector('.wl-anchor.l')
      .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 250));
    m1.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 400));
    check('2Pin 硬件可接 M 口（成对：M1 组）', ZKB.SimBoard.portOf('car') === 'M1', ZKB.SimBoard.portOf('car'));
  }

  /* ========== 9. 全链路同步 ========== */
  console.log('\n=== 9. 全链路数据同步 ===');
  check('连接已同步到 SimBoard（dht→P13）', ZKB.SimBoard.portOf('dht') === 'P13',
    ZKB.SimBoard.portOf('dht'));
  check('dht 判定为已连接', ZKB.SimBoard.isConnected('dht') === true);
  check('car 已连到 M 口（M1 组）', ZKB.SimBoard.portOf('car') === 'M1', ZKB.SimBoard.portOf('car'));
  const cnAll = ZKB.Store.getLocal('zkb_connections_v1') || [];
  check('金手指连线以 board_ 前缀区分，不当作硬件',
    cnAll.filter(c => c.board).every(c => /^board_/.test(c.devId)) &&
    cnAll.filter(c => !c.board).every(c => !/^board_/.test(c.devId)),
    JSON.stringify(cnAll.slice(0, 3)));
  check('连接变更会同步舞台联动元素', typeof ZKB.Stage.syncDevices === 'function');
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.syncDevices();
  await new Promise(r => setTimeout(r, 400));
  const stg = ZKB.Stage.getItems();
  check('已添加硬件出现在舞台上（dht → 温湿度传感器）',
    stg.some(i => i.k === 'dhtSensor' && i.dev === 'dht'),
    stg.map(i => i.k).join(','));
  check('未连接的硬件不出现在舞台（car 未连 M 口前不出现）',
    !stg.some(i => i.dev === 'car') || ZKB.SimBoard.isConnected('car'));
  check('端口号可被积木区读取（portOf）', ZKB.SimBoard.portOf('dht') === 'P13');
  const tbx2 = ZKB.buildToolboxXml(ZKB.SimBoard.getDevices());
  check('已连接硬件的积木分类已加入工具箱', /name="温湿度"/.test(tbx2));

  console.log('\n=== 10. 无 JS 错误 ===');
  const real = errors.filter(e => !/Not implemented|Could not parse CSS/i.test(e));
  check('无运行错误', real.length === 0, real.slice(0, 3).join(' | '));

  console.log('\n' + '='.repeat(52));
  console.log('第六轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(52));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});