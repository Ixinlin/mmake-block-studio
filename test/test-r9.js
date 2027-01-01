/* 第九轮测试：RGB 灯光更亮 / 扩展板+掌控板按参考图重绘（IO 左侧、I2C 中间靠左、M 右下角） */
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

  /* ========== 1. RGB 灯光更亮 ========== */
  console.log('\n=== 1. RGB 灯光更亮 ===');
  const b3 = fs.readFileSync(path.join(ROOT, 'js/board3d.js'), 'utf8');
  const lamp = b3.slice(b3.indexOf('function rgbLamp'), b3.indexOf('function faceFront'));
  check('灯组含白炽灯芯（-hot）', lamp.indexOf('-hot') > 0);
  check('五层顺序：灯座→光晕→柔光→灯珠→灯芯',
    lamp.indexOf('r="7.6"') < lamp.indexOf('-glow') &&
    lamp.indexOf('-glow') < lamp.indexOf('-halo') &&
    lamp.indexOf('-halo') < lamp.indexOf('-core') &&
    lamp.indexOf('-core') < lamp.indexOf('-hot'));
  const fSvg = doc.getElementById('b3-front').innerHTML;
  const glowR = parseFloat(/id="b3-rgb-0-glow"[^>]*r="([\d.]+)"/.exec(fSvg)[1]);
  const haloR = parseFloat(/id="b3-rgb-0-halo"[^>]*r="([\d.]+)"/.exec(fSvg)[1]);
  /* 第二十轮：光晕再次缩小（glow ≤ 16、halo ≤ 12），避免三颗灯连成一片 */
  check('光晕半径缩小到 ≤ 16', glowR > 0 && glowR <= 16, glowR);
  check('柔光半径缩小到 ≤ 12', haloR > 0 && haloR <= 12, haloR);
  for (let i = 0; i < 3; i++) {
    check('灯 ' + i + ' 四层节点齐全（core/glow/halo/hot）',
      !!doc.getElementById('b3-rgb-' + i) &&
      !!doc.getElementById('b3-rgb-' + i + '-glow') &&
      !!doc.getElementById('b3-rgb-' + i + '-halo') &&
      !!doc.getElementById('b3-rgb-' + i + '-hot'));
  }

  /* 全亮红色：光晕/柔光/灯芯都应明显更亮 */
  const oldState = ZKB.state.rgb;
  ZKB.state.rgb = { dots: [[255, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  const glow0 = doc.getElementById('b3-rgb-0-glow');
  const halo0 = doc.getElementById('b3-rgb-0-halo');
  const hot0 = doc.getElementById('b3-rgb-0-hot');
  const core0 = doc.getElementById('b3-rgb-0');
  check('亮灯大光晕透明度 ≥ 0.36（原 ~0.25）',
    parseFloat(glow0.getAttribute('opacity')) >= 0.36, glow0.getAttribute('opacity'));
  check('亮灯柔光透明度 ≥ 0.55（原 ~0.48）',
    parseFloat(halo0.getAttribute('opacity')) >= 0.55, halo0.getAttribute('opacity'));
  check('亮灯白炽灯芯透明度 ≥ 0.55（新增）',
    parseFloat(hot0.getAttribute('opacity')) >= 0.55, hot0.getAttribute('opacity'));
  check('灯珠颜色不变（仍为 rgb(255,0,0)）',
    /rgb\(255,\s*0,\s*0\)/.test(core0.getAttribute('fill')), core0.getAttribute('fill'));
  check('亮灯灯珠描边更亮（≥.7）',
    (parseFloat((/rgba\(255,255,255,([\d.]+)\)/.exec(core0.getAttribute('stroke')) || [])[1]) || 0) >= 0.7,
    core0.getAttribute('stroke'));

  /* 弱光保底更亮 */
  ZKB.state.rgb = { dots: [[30, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  check('弱光（RGB=30）光晕保底 ≥ 0.3（原 0.17）',
    parseFloat(glow0.getAttribute('opacity')) >= 0.3, glow0.getAttribute('opacity'));
  check('弱光白炽灯芯也可见（≥ 0.5）',
    parseFloat(hot0.getAttribute('opacity')) >= 0.5, hot0.getAttribute('opacity'));

  /* 熄灭：光晕/柔光/白炽灯芯全部关闭。
     第一百零五轮：掌控板 3.0 空闲态板载灯默认关闭，中心白点不能再常亮。 */
  ZKB.state.rgb = { dots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  check('熄灭后光晕/柔光隐藏',
    parseFloat(doc.getElementById('b3-rgb-0-glow').getAttribute('opacity')) === 0 &&
    parseFloat(doc.getElementById('b3-rgb-0-halo').getAttribute('opacity')) === 0);
  check('熄灭后白炽灯芯也熄灭（=0）',
    parseFloat(doc.getElementById('b3-rgb-0-hot').getAttribute('opacity')) === 0,
    doc.getElementById('b3-rgb-0-hot').getAttribute('opacity'));
  ZKB.state.rgb = oldState;

  /* ========== 2. 扩展板按参考图重绘 ========== */
  console.log('\n=== 2. 扩展板布局（IO 左 / I2C 中间靠左 / M 右下） ===');
  const wlSrc = fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8');
  const ports = ZKB.WireLib.ports();
  const io = ports.filter(p => p.group === 'io');
  const i2c = ports.filter(p => p.group === 'i2c');
  const motor = ports.filter(p => p.group === 'motor');
  const gold = ports.filter(p => p.group === 'gold');

  check('IO 口 10 个，全部在最左侧（x<60）',
    io.length === 10 && io.every(p => p.x < 60), io.map(p => p.x).join(','));
  check('IO 口竖排跨越板面（首行 <40，末行 >190）',
    io[0].y < 40 && io[9].y > 190, io[0].y + '~' + io[9].y);
  check('I2C 口 3 个，在中间靠左（100≤x≤160）',
    i2c.length === 3 && i2c.every(p => p.x >= 100 && p.x <= 160),
    i2c.map(p => p.x).join(','));
  check('I2C 竖排在板面中部（90<y<170）',
    i2c.every(p => p.y > 90 && p.y < 170), i2c.map(p => p.y).join(','));
  check('M 口 4 个，全部在右下角（x≥360 且 y≥140）',
    motor.length === 4 && motor.every(p => p.x >= 360 && p.y >= 140),
    motor.map(p => p.x + ',' + p.y).join(' '));
  check('金手指 5 个在中间插槽（y=30，150<x<250）',
    gold.length === 5 && gold.every(p => p.y === 30 && p.x > 150 && p.x < 250),
    gold.map(p => p.x + ',' + p.y).join(' '));

  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  const svgTxt = doc.getElementById('wl-svg').innerHTML;

  /* 左侧三列排针颜色：GND 灰 / 3V3 红 / P 绿 */
  check('SVG 含 GND 灰列（#43484f）', svgTxt.indexOf('#43484f') >= 0);
  check('SVG 含 3V3 红列（#c62828）', svgTxt.indexOf('#c62828') >= 0);
  check('SVG 含 P 绿列（#2e7d32）', svgTxt.indexOf('#2e7d32') >= 0);
  check('SVG 含列标题 GND / 3V3 / P', />GND</.test(svgTxt) && />3V3</.test(svgTxt));
  check('SVG 含「IO 接口（3Pin）」标注', /IO 接口（3Pin）/.test(svgTxt));
  check('SVG 含「I2C 接口（4Pin）」标注', /I2C 接口（4Pin）/.test(svgTxt));
  check('SVG 含 SDA SCL GND 丝印', /SDA SCL GND/.test(svgTxt));
  check('SVG 含蜂鸣器 P0 标注', /蜂鸣器 P0/.test(svgTxt));
  check('SVG 含 M 接口绿色端子台（x=340）', /x="340" y="122" width="56" height="108"/.test(svgTxt));
  check('SVG 含 M1+/M1-/M2+/M2- 丝印',
    ['M1+', 'M1-', 'M2+', 'M2-'].every(n => svgTxt.indexOf('>' + n + '<') >= 0));
  check('SVG 含品牌 DFROBOT 掌控扩展板', /DFROBOT 掌控扩展板/.test(svgTxt));
  check('SVG 含金手指插槽说明', /掌控板金手指（G \/ V \/ 2 \/ 1 \/ 0）/.test(svgTxt));
  check('接口圆点层不重复标注 M 口（showLabel 逻辑）',
    /showLabel = p\.group !== 'motor'/.test(wlSrc));

  /* ========== 3. 掌控板模型按参考图重绘 ========== */
  console.log('\n=== 3. 掌控板模型（260×130，插在 GND/3V/2/1/0 上） ===');
  const b1 = doc.getElementById('wl-b1-g');
  const b1h = b1.innerHTML;
  check('掌控板尺寸 260×130', /width="260" height="130"/.test(b1h));
  check('含 A / B 按键（字母 + 金环白芯）',
    />A</.test(b1h) && />B</.test(b1h) && (b1h.match(/r="13" fill="#c9a23c"/g) || []).length === 2);
  check('含 RGB 三灯灯座', (b1h.match(/fill="#e8c24a"/g) || []).length >= 3);
  check('含 OLED 大屏与「掌控板」丝印', /掌控板/.test(b1h) && /width="170" height="52"/.test(b1h));
  check('含屏幕下方圆形白键', /r="5\.5" fill="#f5f7f9"/.test(b1h));
  check('含底部金手指 G/V/2/1/0',
    ['G', 'V', '2', '1', '0'].every(t => new RegExp('>' + t + '</text>').test(b1h)));
  check('掌控板渲染在扩展板之上',
    svgTxt.indexOf('wl-board-g') < svgTxt.indexOf('wl-b1-g'));

  /* 金手指对齐：板内 (77+i*22+9, 126) + translate 应等于扩展板金手指 */
  const tf = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(b1.getAttribute('transform'));
  check('掌控板偏移 translate(70,-96)', tf && tf[1] === '70' && tf[2] === '-96',
    tf ? tf[0] : '无');
  let align = 0;
  ['GND', '3V', '2', '1', '0'].forEach((g, i) => {
    const pg = gold.filter(x => x.pin === g)[0];
    if (Math.abs(parseFloat(tf[1]) + 77 + i * 22 + 9 - pg.x) < 1.5 &&
      Math.abs(parseFloat(tf[2]) + 126 - pg.y) < 1.5) align++;
  });
  check('掌控板 5 个金手指与扩展板金手指完全重合', align === 5, align + '/5');
  const cn = ZKB.Store.getLocal('zkb_connections_v1') || [];
  check('默认 5 根金手指连线保留', cn.filter(c => c.board).length === 5,
    cn.filter(c => c.board).length + ' 根');

  /* ========== 4. 连线流程回归（点设备→出线→点接口） ========== */
  console.log('\n=== 4. 连线流程回归 ===');
  ZKB.SimBoard.addDevice('dht');
  ZKB.Store.setLocal('zkb_connections_v1', []);
  await new Promise(r => setTimeout(r, 200));
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 300));
  const dhtNode = doc.querySelector('.wl-part[data-dev="dht"]');
  dhtNode.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  dhtNode.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击控点后出线（虚线跟随）',
    doc.getElementById('wl-links').innerHTML.indexOf('stroke-dasharray') >= 0);
  /* 第二十六轮：portsForDevice 改为优先按 DEVICE_PORT 指定接口返回，
     不再高亮全部 IO 口，只高亮该设备真正可用的接口 */
  const okPorts = Array.from(doc.querySelectorAll('.wl-port.wire-ok'))
    .map(p2 => p2.getAttribute('data-port'));
  check('匹配接口高亮：只高亮该设备可用接口（≤3 个，不再全亮 10 个 IO）',
    okPorts.length > 0 && okPorts.length <= 3, okPorts.join(',') || '无');
  doc.querySelector('.wl-port[data-port="P14"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 350));
  check('点击接口完成连接（dht→P14）',
    ZKB.SimBoard.portOf('dht') === 'P14', ZKB.SimBoard.portOf('dht'));

  /* I2C / M 口连接回归 */
  ZKB.SimBoard.addDevice('color');
  ZKB.SimBoard.addDevice('car');
  await new Promise(r => setTimeout(r, 200));
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 300));
  doc.querySelector('.wl-part[data-dev="color"] .wl-anchor.l')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  doc.querySelector('.wl-port[data-port="I2C_3V3_A"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('4Pin 设备接 I2C 成功（color→I2C_3V3_A）',
    ZKB.SimBoard.portOf('color') === 'I2C_3V3_A', ZKB.SimBoard.portOf('color'));
  doc.querySelector('.wl-part[data-dev="car"] .wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  doc.querySelector('.wl-port[data-port="M2+"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('2Pin 设备接右下角 M 口成功（car→M2 组）',
    ZKB.SimBoard.portOf('car') === 'M2', ZKB.SimBoard.portOf('car'));

  ZKB.WireLib.close();

  console.log('\n' + '='.repeat(46));
  console.log('第九轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(46));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});
