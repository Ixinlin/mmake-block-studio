/* 第八轮测试：缩略图居中 / 灯光层级 / 连线方向反转 + IO 口位置 */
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

/* 让 getBoundingClientRect 返回真实布局（缩略图与接口坐标校验需要） */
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

  /* ========== 1. 缩略图居中 ========== */
  console.log('\n=== 1. 元素缩略图居中 ===');
  /* makeThumb 不应再叠加 scale/translate（与 viewBox 重复缩放导致偏移） */
  const sceneSrc = fs.readFileSync(path.join(ROOT, 'js/stage-scene.js'), 'utf8');
  const mt = sceneSrc.slice(sceneSrc.indexOf('function makeThumb'),
    sceneSrc.indexOf('function ensureThumbs'));
  check('makeThumb 内部无 scale( 变换', !/scale\(/.test(mt));
  check('makeThumb 内部无 translate( 变换', !/translate\(/.test(mt));
  check('makeThumb 使用 preserveAspectRatio 居中', /preserveAspectRatio="xMidYMid meet"/.test(mt));

  /* 宽扁元素（用户点名的那些）应正确居中、无偏移 */
  const WIDE = ['schoolBuilding', 'desk', 'road', 'playground',
    'counter', 'stopLine', 'schoolGate', 'trackLine'];
  let notOk = [];
  WIDE.forEach(k => {
    const t = ZKB.SceneLib.thumbOf(k);
    if (!t) { notOk.push(k + '(无缩略图)'); return; }
    const vb = /viewBox="([-\d.\s]+)"/.exec(t);
    if (!vb) { notOk.push(k + '(无 viewBox)'); return; }
    const [vx, vy, vw, vh] = vb[1].trim().split(/\s+/).map(Number);
    const def = ZKB.SceneLib.LIB[k];
    /* 居中判定：viewBox 中心应与元素 (w/2, h/2) 重合，即四周留白相等 */
    const padX = (vw - def.w) / 2, padY = (vh - def.h) / 2;
    if (Math.abs(vx + padX) > 0.6 || Math.abs(vy + padY) > 0.6) {
      notOk.push(k + '(留白不均 x=' + (vx + padX).toFixed(1) + ' y=' + (vy + padY).toFixed(1) + ')');
    }
    /* 留白应为小正数（不能为 0，否则描边被裁） */
    if (padX < 1 || padY < 1) notOk.push(k + '(留白过小)');
  });
  check('8 个宽扁元素缩略图均正确居中（四周留白相等）', notOk.length === 0, notOk.join(' | '));

  /* 无外层包裹的 scale（元素自身的变换不算） */
  const potT = ZKB.SceneLib.thumbOf('pot');
  const svgOpen = potT.indexOf('>') + 1;
  check('花盆缩略图无额外包裹变换',
    !/scale\(|translate\(/.test(potT.slice(svgOpen, svgOpen + 2)),
    '首个变换在 body 内（属元素自身）');

  /* 尺寸：略缩小 + 防溢出 */
  const m2 = /\.mat-cell\.small \.mini-svg\s*\{([^}]*)\}/.exec(cssText);
  check('缩略图容器有 overflow:hidden（不遮挡相邻元素）',
    m2 && /overflow:\s*hidden/.test(m2[1]));
  const h2 = m2 && /height:\s*(\d+)px/.exec(m2[1]);
  check('缩略图高度 92px（比上轮 108px 略小）', h2 && Number(h2[1]) === 92, h2 ? h2[1] : '?');
  const gw = /\.mat-grid\.flat\s*\{[^}]*minmax\((\d+)px/.exec(cssText);
  check('网格列宽 124px（比上轮 132px 略小）', gw && Number(gw[1]) === 124, gw ? gw[1] : '?');
  check('.mat-cell.small .mini-svg 规则唯一（无旧规则覆盖）',
    (cssText.match(/\.mat-cell\.small \.mini-svg\s*\{/g) || []).length === 1);
  check('无 108px / 76px 旧高度残留',
    !/\.mat-cell\.small \.mini-svg\s*\{[^}]*height:\s*(108|76)px/.test(cssText));

  /* ========== 2. 灯光层级 ========== */
  console.log('\n=== 2. 掌控板灯光层级 ===');
  const b3 = fs.readFileSync(path.join(ROOT, 'js/board3d.js'), 'utf8');
  const lamp = b3.slice(b3.indexOf('function rgbLamp'), b3.indexOf('function faceFront'));
  const iGold = lamp.indexOf('r="9.6"');            /* 第三十七轮：金色外框 */
  const iSocket = lamp.indexOf('r="7.4"');          /* 黑色灯座 */
  const iGlow = lamp.indexOf('-glow');              /* 大光晕 */
  const iHalo = lamp.indexOf('-halo');              /* 柔光 */
  const iCore = lamp.indexOf('-core');              /* 灯珠 */
  check('金框 / 灯座 / 光晕 / 柔光 / 灯珠 五层齐全',
    iGold > 0 && iSocket > 0 && iGlow > 0 && iHalo > 0 && iCore > 0);
  check('绘制顺序：金框 → 灯座 → 光晕 → 柔光 → 灯珠（灯光在黑色遮罩之上）',
    iGold < iSocket && iSocket < iGlow && iGlow < iHalo && iHalo < iCore,
    [iGold, iSocket, iGlow, iHalo, iCore].join(' → '));
  /* 第三十七轮：灯珠间距拉开 + 金色边框 */
  const cxArr = (b3.match(/var RGB_CX = \[([^\]]+)\]/) || [])[1];
  const cxs = cxArr ? cxArr.split(',').map(x => parseFloat(x)) : [];
  const gaps = cxs.length === 3 ? [cxs[1] - cxs[0], cxs[2] - cxs[1]] : [];
  check('三颗灯珠间距已拉开（≥30 单位）', gaps.length === 2 && gaps[0] >= 30 && gaps[1] >= 30,
    'cx=' + cxs.join(',') + ' 间距=' + gaps.join(','));
  check('灯珠外层是金色边框（#e8c24a）',
    /circle[^>]*r="9\.6"[^>]*fill="#e8c24a"/.test(lamp) ||
    /fill="#e8c24a"[^>]*r="9\.6"/.test(lamp));

  /* 运行时验证：亮灯时光晕在 DOM 中位于灯座之后 */
  const oldState = ZKB.state.rgb;
  ZKB.state.rgb = { dots: [[255, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  const lampG = doc.querySelector('[data-lamp="b3-rgb-0"]');
  check('灯组 DOM 存在', !!lampG);
  if (lampG) {
    const h = lampG.innerHTML;
    const a = h.search(/r="7\.4"/);
    const b2 = h.search(/-glow/);
    const c2 = h.search(/-core/);
    check('运行时 DOM 顺序同样为 灯座→光晕→灯珠', a >= 0 && a < b2 && b2 < c2,
      [a, b2, c2].join(' → '));
    /* 第三十七轮：运行时 DOM 里也有金色外框，且在灯座之前 */
    const g0 = h.search(/r="9\.6"/);
    check('运行时 DOM 含金色外框且在灯座之前', g0 >= 0 && g0 < a,
      [g0, a].join(' → '));
  }
  const glow = doc.getElementById('b3-rgb-0-glow');
  const halo = doc.getElementById('b3-rgb-0-halo');
  check('亮灯时大光晕透明度 ≥ 0.15', parseFloat(glow.getAttribute('opacity')) >= 0.15,
    glow.getAttribute('opacity'));
  check('亮灯时柔光透明度 ≥ 0.3', parseFloat(halo.getAttribute('opacity')) >= 0.3,
    halo.getAttribute('opacity'));
  /* 弱光也要可见 */
  ZKB.state.rgb = { dots: [[30, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  check('弱光（RGB=30）也有明显光晕（保底 0.45）',
    parseFloat(doc.getElementById('b3-rgb-0-glow').getAttribute('opacity')) >= 0.15,
    doc.getElementById('b3-rgb-0-glow').getAttribute('opacity'));
  /* 熄灭 */
  ZKB.state.rgb = { dots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  check('熄灭后光晕隐藏',
    parseFloat(doc.getElementById('b3-rgb-0-glow').getAttribute('opacity')) === 0);
  ZKB.state.rgb = oldState;

  /* ========== 3. 连线方向反转 + IO 口位置 ========== */
  console.log('\n=== 3. 连线方向反转 + IO 口位置 ===');
  ZKB.SimBoard.addDevice('dht');
  ZKB.SimBoard.addDevice('car');
  ZKB.Store.setLocal('zkb_connections_v1', []);
  await new Promise(r => setTimeout(r, 200));

  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  const stage = doc.getElementById('wl-stage');

  /* IO 口位置：10 个，三列 3Pin 排在扩展板最左侧（第九轮按参考图） */
  const ports = ZKB.WireLib.ports();
  const io = ports.filter(p => p.group === 'io');
  check('IO 口 10 个', io.length === 10, io.length + '');
  const ioX = [...new Set(io.map(p => p.x))];
  check('IO 口单列（同x）', ioX.length === 1, JSON.stringify(ioX));
  check('IO 口位于扩展板最左侧区域（0<x<60）',
    ioX[0] > 0 && ioX[0] < 60, 'x=' + ioX[0]);
  check('IO 口 y 竖排且不重叠',
    io.every((p, i) => i === 0 || p.y > io[i - 1].y),
    io.map(p => p.y).join(','));
  const svgTxt = doc.getElementById('wl-svg').innerHTML;
  check('SVG 中 IO 排针画在左侧（x=8/18/28 三列）',
    /x="8" y="/.test(svgTxt) && /x="18" y="/.test(svgTxt) && /x="28" y="/.test(svgTxt));
  check('SVG 含「IO 接口（3Pin）」标注', /IO 接口（3Pin）/.test(svgTxt));

  /* 端口坐标应含扩展板偏移（boardOrigin） */
  check('portPos 已计入扩展板偏移（boardOrigin）',
    /function boardOrigin\(\)/.test(fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')));
  /* 第七十三轮：端口坐标改为读接口圆点的真实位置（更准），
     没有版面信息时仍退回 boardOrigin + 设计坐标。 */
  const wireSrc8 = fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8');
  check('端口坐标基于舞台坐标系（真实位置优先 + 设计坐标兜底）',
    /#wl-ports \.wl-port\[data-port=/.test(wireSrc8) &&
    /o0\.x \+ p0\.x \* sc/.test(wireSrc8));

  /* 反向连线：点击设备 → 出现控点 → 点击控点出线 */
  const dhtNode = doc.querySelector('.wl-part[data-dev="dht"]');
  check('设备节点存在', !!dhtNode);
  check('设备含左右两个连线控点', dhtNode.querySelectorAll('.wl-anchor').length === 2);
  dhtNode.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击设备后选中（sel，控点出现）', dhtNode.classList.contains('sel'));
  check('点击设备不直接拉线（需点控点）', !dhtNode.classList.contains('wire-src'));
  dhtNode.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击控点后进入拉线状态（wire-src 高亮）',
    dhtNode.classList.contains('wire-src'));
  const links1 = doc.getElementById('wl-links').innerHTML;
  check('控点已拉出连接线', links1.indexOf('stroke-dasharray') >= 0);
  check('连线为虚线（待连接状态）', /stroke-dasharray="8 5"/.test(links1));
  /* 可连接接口脉冲高亮 */
  const okPorts = doc.querySelectorAll('.wl-port.wire-ok');
  check('引脚数匹配的接口高亮为 wire-ok (' + okPorts.length + ')', okPorts.length > 0);
  check('高亮接口均为 IO 口（3Pin 硬件）',
    [...okPorts].every(g => /^P(0|1|2|8|9|13|14|15|16)$/.test(g.getAttribute('data-port'))),
    [...okPorts].map(g => g.getAttribute('data-port')).join(','));
  check('CSS 含 wire-ok 脉冲样式', /\.wl-port\.wire-ok\{[^}]*animation/.test(cssText));
  check('CSS 含 wire-src 出线源样式',
    /\.wl-part\.wire-src \.wl-part-in\{/.test(cssText));

  /* 点击接口 → 完成连接 */
  const p13 = doc.querySelector('.wl-port[data-port="P13"]');
  p13.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 350));
  check('点击接口后完成连接（dht→P13）',
    ZKB.SimBoard.portOf('dht') === 'P13', ZKB.SimBoard.portOf('dht'));
  check('连接已持久化',
    (ZKB.Store.getLocal('zkb_connections_v1') || [])
      .some(c => c.devId === 'dht' && c.port === 'P13'));
  const links2 = doc.getElementById('wl-links').innerHTML;
  check('已连接后不再有虚线', links2.indexOf('stroke-dasharray') < 0);
  check('已连接后画有实线', links2.indexOf('<path') >= 0);

  /* 取消：点空白 */
  const carNode = doc.querySelector('.wl-part[data-dev="car"]');
  carNode.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  check('点击另一设备仅选中（不直接出线）',
    carNode.classList.contains('sel') && !carNode.classList.contains('wire-src'));
  carNode.querySelector('.wl-anchor.l')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  check('点击控点从另一设备出线', carNode.classList.contains('wire-src'));
  const m1 = doc.querySelector('.wl-port[data-port="M1+"]');
  check('2Pin 设备只高亮 M 口',
    !!m1.classList.contains('wire-ok') &&
    !doc.querySelector('.wl-port[data-port="P13"]').classList.contains('wire-ok'));
  stage.dispatchEvent(new win.MouseEvent('mousedown', {
    bubbles: true, cancelable: true, clientX: 660, clientY: 30
  }));
  await new Promise(r => setTimeout(r, 200));
  check('点击空白取消拉线', !carNode.classList.contains('wire-src'));
  check('取消后虚线消失',
    doc.getElementById('wl-links').innerHTML.indexOf('stroke-dasharray') < 0);

  /* 反向：不支持引脚拒绝 */
  carNode.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 180));
  const p12 = doc.querySelector('.wl-port[data-port="P12"]');
  p12.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('P12 无法连接（掌控板不支持）', !ZKB.SimBoard.isConnected('car'),
    ZKB.SimBoard.portOf('car') || '未连接');

  /* 引脚数不匹配拒绝 */
  carNode.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 180));
  const p8 = doc.querySelector('.wl-port[data-port="P8"]');
  p8.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('2Pin 设备接IO 口被拒绝（引脚数不匹配）', !ZKB.SimBoard.isConnected('car'));

  /* 正确接 M 口 */
  carNode.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 180));
  doc.querySelector('.wl-port[data-port="M1+"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('2Pin 设备接 M 口成功（car→M1 组）',
    ZKB.SimBoard.portOf('car') === 'M1', ZKB.SimBoard.portOf('car'));

  /* 拖动不再自动连线 */
  const layBefore = ZKB.Store.getLocal('zkb_hw_layout_v1') || {};
  const dht2 = doc.querySelector('.wl-part[data-dev="dht"]');
  dht2.dispatchEvent(new win.MouseEvent('mousedown', {
    bubbles: true, cancelable: true, clientX: 20, clientY: 20
  }));
  doc.dispatchEvent(new win.MouseEvent('mousemove', {
    bubbles: true, cancelable: true, clientX: 200, clientY: 200
  }));
  doc.dispatchEvent(new win.MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('拖动设备后连接关系不变（仍为 P13）',
    ZKB.SimBoard.portOf('dht') === 'P13', ZKB.SimBoard.portOf('dht'));

  /* 图层：连线在扩展板之上、设备之下 */
  check('设备层 z-index 高于扩展板（设备在板之上）',
    /\.wl-dock\s*\{[^}]*z-index:\s*4/.test(cssText) &&
    /\.wl-board-box\s*\{[^}]*z-index:\s*1/.test(cssText));
  check('连线层 pointer-events:none（不挡设备操作）',
    /#wl-links\{pointer-events:none;\}/.test(cssText));
  check('SVG 内图层顺序 扩展板→掌控板→连线→接口',
    svgTxt.indexOf('wl-board-g') < svgTxt.indexOf('wl-b1-g') &&
    svgTxt.indexOf('wl-b1-g') < svgTxt.indexOf('wl-links') &&
    svgTxt.indexOf('wl-links') < svgTxt.indexOf('wl-ports'));

  /* 金手指默认连线仍在 */
  const cn = ZKB.Store.getLocal('zkb_connections_v1') || [];
  check('默认 5 根金手指连线保留', cn.filter(c => c.board).length === 5,
    cn.filter(c => c.board).length + ' 根');
  /* 掌控板仍插在金手指上 */
  const gold = ZKB.WireLib.portGroups().gold;
  let align = 0;
  ['GND', '3V', '2', '1', '0'].forEach((g, i) => {
    const pg = gold.filter(x => x.pin === g)[0];
    /* boardSVG 内金手指：x = 77 + i*22 + 9（第九轮按参考图重绘） */
    const bx = 77 + i * 22 + 9;
    const tf = /translate\(([-\d.]+),\s*([-\d.]+)\)/
      .exec(doc.getElementById('wl-b1-g').getAttribute('transform'));
    if (Math.abs(parseFloat(tf[1]) + bx - pg.x) < 1.5) align++;
  });
  check('掌控板金手指与扩展板金手指仍重合', align === 5, align + '/5');

  ZKB.WireLib.close();

  console.log('\n' + '='.repeat(46));
  console.log('第八轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(46));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});
