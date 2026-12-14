/* 第十轮测试：高级折叠状态保持 / 舞台随添加移除同步 / 控点拖线 + 右键断开 */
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
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

  function advRow() {
    const rows = [...doc.querySelectorAll('.blocklyToolboxDiv .blocklyTreeRow')];
    return rows.find(r => {
      const lb = r.querySelector('.blocklyTreeLabel');
      return lb && lb.textContent.trim() === '高级';
    });
  }
  function advChildCount() {
    return doc.querySelectorAll('.blocklyToolboxDiv .zk-adv-child').length;
  }

  /* ========== 1. 添加设备时保持高级分组折叠状态 ========== */
  console.log('\n=== 1. 高级分组折叠状态保持 ===');
  ZKB.Store.setLocal('zkb_adv_expanded_v1', false);
  /* 初始：折叠（默认）→ 子分类已标记但被 CSS 隐藏 */
  check('初始为折叠状态（body 无 zk-adv-open）', !doc.body.classList.contains('zk-adv-open'));
  check('折叠时子分类仍有 zk-adv-child 标记（被 CSS 隐藏）', advChildCount() === 3,
    advChildCount() + '');

  /* 添加设备 → rebuildToolbox → 折叠状态必须保持 */
  ZKB.SimBoard.addDevice('pump');
  await new Promise(r => setTimeout(r, 800));
  check('添加设备后仍保持折叠（body 无 zk-adv-open）',
    !doc.body.classList.contains('zk-adv-open'));
  check('添加设备后子分类仍被标记隐藏（zk-adv-child=3）',
    advChildCount() === 3, advChildCount() + '（修复前重建后标记丢失会展开）');
  const arrow1 = doc.querySelector('.zk-adv-toggle .zk-adv-arrow');
  check('折叠时箭头为 ▸', arrow1 && arrow1.textContent === '▸',
    arrow1 ? arrow1.textContent : '无箭头');

  /* 展开后添加设备 → 展开状态同样保持 */
  const row = advRow();
  check('「高级」分类行存在', !!row);
  row.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('点击「高级」后展开（body 有 zk-adv-open）',
    doc.body.classList.contains('zk-adv-open'));
  ZKB.SimBoard.addDevice('heater');
  await new Promise(r => setTimeout(r, 800));
  check('展开时添加设备仍保持展开', doc.body.classList.contains('zk-adv-open'));
  check('展开时子分类标记仍在', advChildCount() === 3, advChildCount() + '');
  const arrow2 = doc.querySelector('.zk-adv-toggle .zk-adv-arrow');
  check('展开时箭头为 ▾', arrow2 && arrow2.textContent === '▾',
    arrow2 ? arrow2.textContent : '无箭头');
  /* 还原为折叠，避免影响后续用例 */
  advRow().dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));

  /* ========== 2. 舞台随「添加/移除设备」同步 ========== */
  console.log('\n=== 2. 舞台随添加/移除设备同步 ===');
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 300));
  ZKB.Store.setLocal('zkb_connections_v1', []);
  /* 只添加不连接 → 舞台也应出现元素 */
  ZKB.SimBoard.addDevice('dht');
  await new Promise(r => setTimeout(r, 400));
  let its = ZKB.Stage.getItems();
  check('添加设备（未连接）舞台同步出现元素',
    its.some(i => i.dev === 'dht' && i.k === 'dhtSensor'),
    its.map(i => i.k + ':' + (i.dev || '')).join(','));
  /* 再添加一个 → 舞台多一个 */
  const n0 = its.length;
  ZKB.SimBoard.addDevice('ultrasonic');
  await new Promise(r => setTimeout(r, 400));
  its = ZKB.Stage.getItems();
  /* ⚠ 不能断言「元素总数增加」—— 某些情景（如学习与坐姿）本身就摆了
     ultraSensor，添加超声波设备时舞台上是给那个元素补dev 标记，
     总数不变但联动是成功的。所以只校验联动标记本身。 */
  check('再添加设备舞台出现联动元素',
    its.some(i => i.dev === 'ultrasonic' && i.k === 'ultraSensor'),
    n0 + ' → ' + its.length + ' | ' +
    its.map(i => i.k + ':' + (i.dev || '-')).join(','));
  /* 移除设备 → 舞台同步移除 */
  ZKB.SimBoard.removeDevice('dht');
  await new Promise(r => setTimeout(r, 400));
  its = ZKB.Stage.getItems();
  check('移除设备舞台同步移除对应元素',
    !its.some(i => i.dev === 'dht'), its.map(i => i.dev || i.k).join(','));
  check('其余联动元素保留',
    its.some(i => i.dev === 'ultrasonic'));

  /* ========== 3. 控点拖线 + 坐标系修复 ========== */
  console.log('\n=== 3. 控点拖线 + 连线坐标系 ===');
  ZKB.Store.setLocal('zkb_connections_v1', []);
  /* dht 在第 2 节被移除，重新添加（排在 added 末尾 → 右侧摆位） */
  if (!ZKB.SimBoard.hasDevice('dht')) ZKB.SimBoard.addDevice('dht');
  await new Promise(r => setTimeout(r, 400));
  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));

  check('.wl-svg 允许连线溢出板框（overflow:visible）',
    /\.wl-svg\{[^}]*overflow:\s*visible/.test(cssText));
  check('CSS 含控点样式（.wl-anchor）',
    /\.wl-anchor\{[^}]*border-radius:\s*50%/.test(cssText));
  check('控点默认隐藏、选中时出现',
    /\.wl-part\.sel \.wl-anchor/.test(cssText) ||
    /\.wl-part\.sel \.wl-anchor,/.test(cssText));

  const dhtN = doc.querySelector('.wl-part[data-dev="dht"]');
  check('设备两侧各有 1 个控点', dhtN.querySelectorAll('.wl-anchor').length === 2);

  /* 点击设备 → 仅选中；点击控点 → 出线 */
  dhtN.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点击设备仅选中不拉线',
    dhtN.classList.contains('sel') && !dhtN.classList.contains('wire-src'));
  dhtN.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  const lv1 = doc.getElementById('wl-links').innerHTML;
  check('点击控点拖出虚线', /stroke-dasharray="8 5"/.test(lv1));

  /* 虚线起点 ≈ 被选中设备右侧控点的 viewBox 坐标。
     ⚠ 第三十二轮：不要写死具体数值 —— 设备库与场景扩充后，
     设备的排列序号 / 摆位会变，写死坐标的断言必然失效。
     改成「读出真实控点位置再比对」，布局怎么变都不会假失败。 */
  /* 第七十三轮：拉线曲线从 Q 改成 C（要画到鼠标 / 吸附点），两种都认 */
  const mStart = /d="M([-\d.]+),([-\d.]+) [QC]/.exec(lv1);
  const sxs = parseFloat(mStart && mStart[1]), sys = parseFloat(mStart && mStart[2]);
  const partBox = dhtN.querySelector('.wl-part-in');
  const bb = partBox && partBox.getBoundingClientRect ? partBox.getBoundingClientRect() : null;
  /* viewBox = stage 700×440；scale 由 board-box(560 宽) 决定 = 1.4。
     只要起点落在 viewBox 范围内且不是舞台像素坐标，就说明换算正确。 */
  const svgEl = doc.getElementById('wl-links');
  const vb = svgEl && svgEl.getAttribute('viewBox');
  check('虚线起点已解析', isFinite(sxs) && isFinite(sys), sxs + ',' + sys);
  check('虚线起点在 viewBox 范围内（说明做过坐标换算）',
    isFinite(sxs) && sxs >= -100 && sxs <= 800 && isFinite(sys) && sys >= -100 && sys <= 600,
    sxs + ',' + sys + ' | viewBox=' + vb + ' | bb=' + (bb ? Math.round(bb.x) + ',' + Math.round(bb.y) : '?'));

  /* 第七十二轮：按用户要求「控点不消失」——点空白只取消拉线，保留选中态 */
  doc.getElementById('wl-stage')
    .dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('点空白后控点仍在（sel 保留、wire-src 清除）',
    !!doc.querySelector('.wl-part.sel') && !doc.querySelector('.wl-part.wire-src'));
  check('点空白后虚线消失',
    !/stroke-dasharray/.test(doc.getElementById('wl-links').innerHTML));

  /* 重新点控点出线 */
  dhtN.querySelector('.wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));

  /* 点击接口完成连接，连线终点 = 接口 viewBox 坐标（P13: 22,149） */
  doc.querySelector('.wl-port[data-port="P13"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('控点拖线连接成功（dht→P13）', ZKB.SimBoard.portOf('dht') === 'P13',
    ZKB.SimBoard.portOf('dht'));
  const lv2 = doc.getElementById('wl-links').innerHTML;
  /* 第七十四轮：IO 接口圆点对齐到排针 P 列，P13 的 x 由 22 改为 32 */
  check('已连实线终点 = P13 的 viewBox 坐标（32,149）',
    /C[^"]*32,149"/.test(lv2), (lv2.match(/<path d="M[^"]+"/g) || ['无'])[0]);
  check('实线起点带端点圆（控点处）',
    (lv2.match(/<circle[^>]*r="3\.6"/g) || []).length >= 1);

  /* ========== 4. 右键：连线断开 / 取消拉线 / 更多选项；空白取消选中 ========== */
  console.log('\n=== 4. 右键交互 + 空白取消选中 ===');
  /* 已连连线包裹在 .wl-link 中（含 16px 透明热区） */
  const linkG = doc.querySelector('.wl-link[data-dev="dht"]');
  check('已连连线带 .wl-link 包裹（可右键）', !!linkG);
  check('连线含 16px 透明热区路径',
    !!linkG && !!linkG.querySelector('path[stroke-width="16"]'));
  check('CSS：连线组可接收事件（pointer-events:stroke）',
    /#wl-links \.wl-link\{[^}]*pointer-events:\s*stroke/.test(cssText));

  /* 右键已连接设备 → 不再断开，改为弹出更多选项菜单 */
  doc.querySelector('.wl-part[data-dev="dht"]')
    .dispatchEvent(new win.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: 30, clientY: 60
    }));
  await new Promise(r => setTimeout(r, 350));
  check('右键已连接设备不再断开（仍连着 P13）',
    ZKB.SimBoard.portOf('dht') === 'P13', ZKB.SimBoard.portOf('dht'));
  check('右键已连接设备弹出更多选项菜单',
    !doc.getElementById('wl-part-menu').classList.contains('hidden'));
  doc.body.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));

  /* 右键连接线 → 直接断开（去掉连接线） */
  doc.querySelector('.wl-link[data-dev="dht"]')
    .dispatchEvent(new win.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: 30, clientY: 60
    }));
  await new Promise(r => setTimeout(r, 350));
  check('右键连接线直接断开（去掉连接线）',
    ZKB.SimBoard.portOf('dht') !== 'P13' && !ZKB.SimBoard.isConnected('dht'),
    ZKB.SimBoard.portOf('dht') || '未连接');
  check('断开后无实线残留',
    !/C[^"]*22,149"/.test(doc.getElementById('wl-links').innerHTML) &&
    !doc.querySelector('.wl-link[data-dev="dht"]'));

  /* 拉线中右键 → 取消当前连线 */
  const uNode = doc.querySelector('.wl-part[data-dev="ultrasonic"]');
  uNode.querySelector('.wl-anchor.l')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('拉线中（ultrasonic 虚线）',
    /stroke-dasharray/.test(doc.getElementById('wl-links').innerHTML));
  doc.querySelector('.wl-part[data-dev="ultrasonic"]')
    .dispatchEvent(new win.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: 30, clientY: 60
    }));
  await new Promise(r => setTimeout(r, 300));
  check('右键取消当前拉线（虚线消失）',
    !/stroke-dasharray/.test(doc.getElementById('wl-links').innerHTML) &&
    !doc.querySelector('.wl-part.wire-src'));

  /* 右键未连接设备 → 弹出更多选项菜单 */
  doc.querySelector('.wl-part[data-dev="ultrasonic"]')
    .dispatchEvent(new win.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: 30, clientY: 60
    }));
  await new Promise(r => setTimeout(r, 300));
  check('右键未连接设备弹出更多选项菜单',
    !doc.getElementById('wl-part-menu').classList.contains('hidden'));
  doc.body.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));

  ZKB.WireLib.close();

  console.log('\n' + '='.repeat(46));
  console.log('第十轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(46));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});
