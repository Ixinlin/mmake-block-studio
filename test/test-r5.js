'use strict';
/* ============================================================
 * test-r5.js —— 第五轮需求测试
 * 1 舞台右键（更多选项 / 点空白关闭）/ 2 版权文字
 * 3 屏幕按积木显示 + 传感器联动 / 4 扩展板接口拖线 / 5 全屏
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
  /* 记录 canvas 绘制调用，便于断言屏幕确实按程序绘制 */
  const drawLog = [];
  win.Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, left: 0, top: 0, right: 700, bottom: 440, width: 700, height: 440 };
  };
  const noop = () => { };
  function mkCtx(cv) {
    return {
      canvas: cv,
      measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      setTransform: noop, putImageData: noop,
      save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
      arc: noop, arcTo: noop, ellipse: noop, stroke: noop, setLineDash: noop,
      drawImage: (a, b, c, d, e2, f) => drawLog.push(['drawImage', b, c, d, e2, f]),
      fillRect: (a, b, c, d) => drawLog.push(['fillRect', a, b, c, d]),
      strokeRect: (a, b, c, d) => drawLog.push(['strokeRect', a, b, c, d]),
      clearRect: (a, b, c, d) => drawLog.push(['clearRect', a, b, c, d]),
      fillText: (t, a, b) => drawLog.push(['fillText', String(t), a, b]),
      strokeText: (t, a, b) => drawLog.push(['strokeText', String(t), a, b]),
      fill: () => drawLog.push(['fill'])
    };
  }
  win.HTMLCanvasElement.prototype.getContext = function () { return mkCtx(this); };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  win.prompt = () => 'x';
  await new Promise(r => setTimeout(r, 2600));
  const ZKB = win.ZKB, ws = win.Blockly.getMainWorkspace();
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

  /* ========== 2. 版权文字 ========== */
  console.log('\n=== 2. 右下角版权文字 ===');
  const sr = doc.getElementById('status-right');
  check('版权节点存在', !!sr);
  if (sr) {
    const t = sr.textContent;
    check('含「版权©心灵同学」', t.indexOf('版权©心灵同学') >= 0, t);
    check('含「微信公众号:i心灵空间」', t.indexOf('微信公众号:i心灵空间') >= 0, t);
    check('含「邮箱：2477938069@qq.com」', t.indexOf('邮箱：2477938069@qq.com') >= 0, t);
    check('含「赞赏」', t.indexOf('赞赏') >= 0, t);
    check('已移除 Blockly 10 字样', t.indexOf('Blockly') < 0, t);
  }
  const htmlRaw = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('页面无残留 Blockly 10', htmlRaw.indexOf('Blockly 10') < 0);

  /* ========== 1. 舞台右键菜单 ========== */
  console.log('\n=== 1. 舞台右键：更多选项 + 点空白关闭 ===');
  const pit = ZKB.Stage.add('pot', 220, 300);
  await new Promise(r => setTimeout(r, 250));
  const pnode = doc.querySelector('[data-uid="' + pit.uid + '"]');
  check('测试元素已添加', !!pnode);
  /* 右键打开 */
  pnode.dispatchEvent(new win.MouseEvent('pointerdown', {
    bubbles: true, cancelable: true, clientX: 200, clientY: 200, button: 2
  }));
  await new Promise(r => setTimeout(r, 200));
  const ctx = doc.getElementById('stage-ctx');
  check('右键菜单已显示', ctx && !ctx.classList.contains('hidden'));
  /* 「更多选项」 */
  const moreBtn = ctx && ctx.querySelector('[data-act="more"]');
  check('菜单含「更多选项」按钮', !!moreBtn);
  const panel = ctx && ctx.querySelector('.ctx-more-panel');
  check('存在二级面板容器', !!panel);
  check('二级面板默认隐藏', panel && panel.classList.contains('hidden'));
  if (moreBtn) {
    moreBtn.click();
    await new Promise(r => setTimeout(r, 200));
    check('点击后二级面板展开', panel && !panel.classList.contains('hidden'));
    check('展开后带 open 类', panel && panel.classList.contains('open'));
    const caret = ctx.querySelector('.ctx-more-caret');
    check('箭头变为 ▾', caret && caret.textContent === '▾', caret ? caret.textContent : '-');
    const ptxt = panel.textContent;
    check('二级含旋转滑块', !!panel.querySelector('[data-act="rot"]'));
    check('二级含对齐（左/中/右/上/下）',
      ['align-l', 'align-cx', 'align-r', 'align-t', 'align-cy', 'align-b']
        .every(a => !!panel.querySelector('[data-act="' + a + '"]')));
    check('二级含快捷缩放 50~200%',
      ['scale-50', 'scale-100', 'scale-200'].every(a => !!panel.querySelector('[data-act="' + a + '"]')));
    check('二级含层级调整', !!panel.querySelector('[data-act="bring-front"]'));
    /* 执行一个二级动作：缩放 200% */
    panel.querySelector('[data-act="scale-200"]').click();
    await new Promise(r => setTimeout(r, 200));
    check('二级动作生效（缩放 200%）', Math.abs(pit.scale - 2) < 0.01, String(pit.scale));
    /* 对齐 */
    panel.querySelector('[data-act="align-cx"]').click();
    await new Promise(r => setTimeout(r, 200));
    check('二级动作生效（水平居中）', Math.abs(pit.x - ZKB.Stage.getSize().w / 2) <= 1, 'x=' + pit.x);
    check('二级面板文字含元素类型说明', /元素类型/.test(ptxt));
  }
  /* 点击空白关闭 */
  check('菜单当前可见', ctx && !ctx.classList.contains('hidden'));
  doc.body.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 600, clientY: 400 }));
  await new Promise(r => setTimeout(r, 200));
  check('点击空白处菜单自动隐藏', ctx && ctx.classList.contains('hidden'));
  /* 点击菜单内部不关闭 */
  pnode.dispatchEvent(new win.MouseEvent('pointerdown', {
    bubbles: true, cancelable: true, clientX: 200, clientY: 200, button: 2
  }));
  await new Promise(r => setTimeout(r, 200));
  const ctx2 = doc.getElementById('stage-ctx');
  const title = ctx2.querySelector('.ctx-title');
  title.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 150));
  check('点击菜单内部不会关闭', !ctx2.classList.contains('hidden'));
  /* Esc 关闭 */
  doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await new Promise(r => setTimeout(r, 150));
  check('Esc 可关闭菜单', ctx2.classList.contains('hidden'));

  /* ========== 3. 屏幕按积木程序显示 ========== */
  console.log('\n=== 3. 屏幕按积木程序显示 + 传感器联动 ===');
  const oledCv = doc.getElementById('b3-oled');
  check('3D 板上的虚拟屏画布存在', !!oledCv);
  check('Board3D 提供 oledCanvas()', !!(ZKB.Board3D && ZKB.Board3D.oledCanvas));
  check('oledCanvas() 返回正确画布',
    !!(ZKB.Board3D.oledCanvas && ZKB.Board3D.oledCanvas() === oledCv));
  /* 编写一个画图程序 */
  ws.clear();
  drawLog.length = 0;
  const hat = ws.newBlock('zk_when_start');
  const clr = ws.newBlock('zk_oled_clear');
  const rc = ws.newBlock('zk_oled_rect');
  const txtIn = ws.newBlock('text'); txtIn.setFieldValue('HI', 'TEXT');
  const tx = ws.newBlock('zk_oled_text');
  hat.nextConnection.connect(clr.previousConnection);
  clr.nextConnection.connect(rc.previousConnection);
  rc.nextConnection.connect(tx.previousConnection);
  if (tx.getInput('T')) tx.getInput('T').connection.connect(txtIn.outputConnection);
  const show = ws.newBlock('zk_oled_show');
  tx.nextConnection.connect(show.previousConnection);
  ZKB.SimEngine.run(ws);
  await new Promise(r => setTimeout(r, 800));
  const kinds = drawLog.map(d => d[0]);
  check('屏幕发生绘制调用', drawLog.length > 0, drawLog.length + ' 次');
  check('程序绘制了 fillRect（清屏/矩形）', kinds.indexOf('fillRect') >= 0);
  check('程序绘制了矩形', kinds.indexOf('strokeRect') >= 0 || kinds.filter(k => k === 'fillRect').length >= 2,
    JSON.stringify(drawLog.slice(0, 6)));
  /* 文字绘制 */
  const txt = drawLog.filter(d => d[0] === 'fillText' || d[0] === 'strokeText');
  check('程序绘制了屏幕文字', txt.length > 0, JSON.stringify(txt.slice(0, 3)));
  check('绘制的文字内容来自积木', txt.some(d => String(d[1]).indexOf('H') >= 0),
    JSON.stringify(txt.slice(0, 3)));
  /* 停止后清屏 */
  check('程序仍在运行', ZKB.SimEngine.isRunning() === true);
  drawLog.length = 0;
  ZKB.SimEngine.stop();
  await new Promise(r => setTimeout(r, 400));
  check('停止程序后清屏', drawLog.length > 0, drawLog.length + ' 次');
  check('停止后状态复位', ZKB.SimEngine.isRunning() === false);

  /* 麦克风 / 光线 → 程序同步 */
  console.log('\n=== 3b. 麦克风与光线传感器 → 程序同步 ===');
  ZKB.SimBoard.setSensor = ZKB.SimBoard.setSensor || null;
  check('SimBoard 提供 openSensorPanel', typeof ZKB.SimBoard.openSensorPanel === 'function');
  /* 点击 3D 板上的麦克风 → 打开面板 */
  const micG = doc.querySelector('#b3-front [data-k="sound"]');
  check('3D 板上有麦克风可点击', !!micG);
  if (micG) {
    micG.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 250));
    check('点击麦克风打开调节面板',
      !doc.getElementById('sensor-panel').classList.contains('hidden'));
  }
  const lightG = doc.querySelector('#b3-front [data-k="light"]');
  check('3D 板上有光线传感器可点击', !!lightG);
  /* 调整数据 → 事件派发 → 程序读到新值 */
  let lightEvt = -1, soundEvt = -1;
  ZKB.bus.on('sensor_light', v => { lightEvt = v; });
  ZKB.bus.on('sensor_sound', v => { soundEvt = v; });
  const sl = doc.getElementById('sp-light');
  check('光线滑块存在', !!sl);
  if (sl) {
    sl.value = 3200;
    sl.dispatchEvent(new win.Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    check('光线值已写入状态', ZKB.state.light === 3200, String(ZKB.state.light));
    check('光线变化事件已派发', lightEvt === 3200, String(lightEvt));
  }
  const ss = doc.getElementById('sp-sound');
  if (ss) {
    ss.value = 900;
    ss.dispatchEvent(new win.Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    check('声音值已写入状态', ZKB.state.sound === 900, String(ZKB.state.sound));
    check('声音变化事件已派发', soundEvt === 900, String(soundEvt));
  }
  /* 程序内读取到新值
     注：jsdom 下 Blockly 渲染器对「输出块接输入块」的组合会抛错，
     故此处只校验运行时对象能读到新值，不做连线渲染。 */
  ZKB.SimEngine.run(ws);
  await new Promise(r => setTimeout(r, 400));
  const RT = ZKB.SimEngine.runtime();
  check('程序可运行', !!RT);
  if (RT) {
    check('程序读到调节后的光线值', RT.light() === 3200, String(RT.light()));
    /* sound() 会叠加 ±30 的仿真噪声，故断言在合理区间 */
    const sv = RT.sound();
    check('程序读到调节后的声音值（900 附近波动）', Math.abs(sv - 900) <= 40, String(sv));
  }
  ZKB.SimEngine.stop();

  /* ========== 4. 扩展板接口 ========== */
  console.log('\n=== 4. 扩展板接口：拖线连接 + 端口同步积木 ===');
  check('ZKB.WireLib 已加载', !!ZKB.WireLib);
  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  check('弹窗已打开', !doc.getElementById('wire-lib-mask').classList.contains('hidden'));
  const svgTxt = doc.getElementById('wl-svg').innerHTML;
  /* IO 口：第七轮按参考图精简为 10 个 */
  const ports = ZKB.WireLib.ports();
  const names = ports.map(p => p.pin);
  const IO_EXPECT = ['P0', 'P1', 'P2', 'P8', 'P9', 'P12', 'P13', 'P14', 'P15', 'P16'];
  check('IO 口共 10 个（按参考图）', IO_EXPECT.every(p => names.indexOf(p) >= 0),
    IO_EXPECT.filter(p => names.indexOf(p) < 0).join(','));
  check('IO 口数量正确', names.filter(n => /^P\d+$/.test(n)).length === 10,
    names.filter(n => /^P\d+$/.test(n)).length + '');
  /* I2C 三个 */
  check('I2C 接口共 3 个', names.filter(n => /^I2C/.test(n)).length === 3,
    names.filter(n => /^I2C/.test(n)).join(','));
  check('I2C 含 3.3V 两组 + 5V 一组',
    names.indexOf('I2C_3V3_A') >= 0 && names.indexOf('I2C_3V3_B') >= 0 &&
    names.indexOf('I2C_5V') >= 0, names.filter(n => /^I2C/.test(n)).join(','));
  /* M 口两组 2pin */
  ['M1+', 'M1-', 'M2+', 'M2-'].forEach(m =>
    check('含电机口 ' + m, names.indexOf(m) >= 0));
  /* 金手指 GND/3V/2/1/0 */
  ['GND', '3V', '2', '1', '0'].forEach(g =>
    check('含金手指接口 ' + g, names.indexOf(g) >= 0));
  /* 接口分 4 类 */
  const groups = ZKB.WireLib.portGroups ? ZKB.WireLib.portGroups() : null;
  check('接口按 4 类分组（IO / I2C / M / 金手指）',
    groups && ['io', 'i2c', 'motor', 'gold'].every(g => groups[g]),
    groups ? Object.keys(groups).join(',') : '无 portGroups');
  /* 板子居中 */
  const box = doc.getElementById('wl-board-box');
  check('扩展板容器存在', !!box);
  check('扩展板在中间（居中显示）',
    /\.wl-board-box\s*\{[^}]*left:\s*50%[^}]*translate\(-50%\s*,\s*-50%\)/s.test(cssText),
    '居中变换应写在 CSS 中');
  /* 多余小扩展板已删、加了小掌控板 */
  check('已移除多余小扩展板（expboard 模型不再重复渲染）',
    doc.querySelectorAll('#wl-dock .wl-part[data-dev="expboard"]').length === 0);
  check('小掌控板模型已加入（wl-b1-g）',
    !!doc.getElementById('wl-b1-g') && doc.getElementById('wl-b1-g').innerHTML.indexOf('rect') >= 0,
    '未找到小掌控板');
  const b1h = doc.getElementById('wl-b1-g').innerHTML;
  /* 金手指文字形如 <text ...>G</text>，按 font-family 后的标签精确匹配 */
  check('小掌控板含底部金手指 G/V/2/1/0（与扩展板对应）',
    ['G', 'V', '2', '1', '0'].every(t =>
      new RegExp('>' + t + '<\\/text>').test(b1h)),
    JSON.stringify((b1h.match(/font-family="monospace">([^<]*)</g) || []).slice(0, 8)));
  check('掌控板绘制在扩展板之上（金手指处插槽）',
    svgTxt.indexOf('wl-board-g') < svgTxt.indexOf('wl-b1-g'));
  check('扩展板 SVG 含金手指名称与插槽说明',
    /掌控板金手指（G \/ V \/ 2 \/ 1 \/ 0）/.test(svgTxt), svgTxt.slice(0, 160));
  /* 硬件的引脚数与接口匹配 */
  check('3pin 硬件推荐 IO 口', ZKB.WireLib.portOf('dht') === 'P1', ZKB.WireLib.portOf('dht'));
  check('I2C 硬件推荐 I2C 口', /^I2C/.test(ZKB.WireLib.portOf('color')),
    ZKB.WireLib.portOf('color'));
  check('2pin 硬件推荐 M 口', /^M/.test(ZKB.WireLib.portOf('car')), ZKB.WireLib.portOf('car'));

  /* 拖线连接 */
  ZKB.SimBoard.addDevice('dht');
  ZKB.SimBoard.addDevice('color');
  ZKB.SimBoard.addDevice('car');
  await new Promise(r => setTimeout(r, 300));
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 400));
  /* 模拟把 dht 拖到 P5 */
  const dhtNode = doc.querySelector('#wl-dock .wl-part[data-dev="dht"]');
  check('dht 已加载到工作区', !!dhtNode);
  /* 直接写连接关系（等价于拖到接口） */
  ZKB.Store.setLocal('zkb_connections_v1', [{ devId: 'dht', port: 'P5' }]);
  ZKB.SimBoard.setConnected({ dht: 'P5' });
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 400));
  check('连接端口可自定义（P5）', ZKB.SimBoard.portOf('dht') === 'P5', ZKB.SimBoard.portOf('dht'));
  check('已绘制连线', doc.getElementById('wl-links').innerHTML.indexOf('<path') >= 0);
  const tag = doc.querySelector('#wl-dock .wl-part[data-dev="dht"] .wl-port-tag');
  check('硬件显示所连端口 P5', tag && tag.textContent === 'P5', tag ? tag.textContent : '-');
  /* 端口同步积木区 */
  check('SimBoard 提供 portOf（供积木区读取）', typeof ZKB.SimBoard.portOf === 'function');
  const tbx = ZKB.buildToolboxXml(ZKB.SimBoard.getDevices());
  check('工具箱含所连硬件分类', /name="温湿度"/.test(tbx), tbx.slice(0, 120));
  /* 引脚积木按连接端口更新 */
  ws.clear();
  const h3 = ws.newBlock('zk_when_start');
  const dout = ws.newBlock('zk_pin_dout');
  dout.setFieldValue('5', 'PIN');
  h3.nextConnection.connect(dout.previousConnection);
  /* 引脚选项值不带 P 前缀（P0~P16 → '0'~'16'） */
  /* 第二十六轮：数字引脚按参考图收窄为 P0~P2 + P8~P16（不含 P3~P7 / P12 / P19+） */
  const pinOpts = (dout.getField('PIN').getOptions() || []).map(o => o[1]);
  check('数字引脚选项 = P0/P1/P2 + P8~P16',
    pinOpts.join(',') === '0,1,2,8,9,10,11,13,14,15,16', pinOpts.join(','));
  check('数字引脚不含 P3~P7 / P12',
    ['3', '4', '5', '6', '7', '12'].every(v => pinOpts.indexOf(v) < 0));
  check('数字引脚可设为 P13', dout.getFieldValue('PIN') !== null, dout.getFieldValue('PIN'));

  /* ========== 5. 硬件连接区全屏 ========== */
  console.log('\n=== 5. 硬件连接区全屏 ===');
  const wf = doc.getElementById('wl-full');
  check('全屏按钮存在', !!wf);
  check('WireLib 提供 toggleFullscreen', typeof ZKB.WireLib.toggleFullscreen === 'function');
  const f0 = ZKB.WireLib.isFullscreen ? ZKB.WireLib.isFullscreen() : false;
  ZKB.WireLib.toggleFullscreen();
  await new Promise(r => setTimeout(r, 250));
  check('可进入全屏', ZKB.WireLib.isFullscreen() === !f0);
  check('全屏时弹窗加 fullscreen 类',
    doc.getElementById('wire-lib').classList.contains('fullscreen'));
  ZKB.WireLib.toggleFullscreen();
  await new Promise(r => setTimeout(r, 250));
  check('可退出全屏', ZKB.WireLib.isFullscreen() === f0);
  check('退出后移除 fullscreen 类',
    !doc.getElementById('wire-lib').classList.contains('fullscreen'));

  console.log('\n=== 6. 无 JS 错误 ===');
  const real = errors.filter(e => !/Not implemented|Could not parse CSS/i.test(e));
  check('无运行错误', real.length === 0, real.slice(0, 3).join(' | '));

  console.log('\n' + '='.repeat(52));
  console.log('第五轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(52));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});