/* 第三十九轮测试：
   1. 设备断开连接后拓展板接口恢复初始状态（空闲灰点）
      金手指改为金色（常驻连接），与「被硬件占用」的绿色区分开
   2. 前后摇晃：3D 板有 Z 轴推拉动画 + 加速度一致
   3. 随机摇晃：每次方向不同，动画结束精确复位
   4. 「屏幕显示图片」积木的提示文案指向左下角素材库 */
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
  const b3Src = fs.readFileSync(path.join(ROOT, 'js/board3d.js'), 'utf8');
  const sbSrc = fs.readFileSync(path.join(ROOT, 'js/sim-board.js'), 'utf8');
  const bdSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');

  /* ========== 1. 断开连接后接口恢复初始状态 ========== */
  console.log('\n=== 1. 断开连接后接口恢复初始状态 ===');
  /* 打开硬件连接弹窗 */
  doc.getElementById('btn-wire-lib').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 350));
  check('硬件连接弹窗已打开',
    !doc.getElementById('wire-lib-mask').classList.contains('hidden'));

  /* 接口绘制要区分「设备占用（绿）」与「金手指常驻（金）」 */
  check('drawPorts 分别统计设备占用与金手指常驻连接',
    /var used = \{\}, goldUsed = \{\}/.test(
      fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')));
  check('金手指接口用金色 #e8c24a 渲染',
    /gold \? '#e8c24a'/.test(fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')) ||
    /#e8c24a/.test(fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')));
  check('金手指接口带 gold-used 类（可点击断开）',
    /gold-used/.test(fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')));
  check('点击断开时同时认 used 与 gold-used',
    /\.wl-port\.used, \.wl-port\.gold-used/.test(
      fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')));
  check('图例说明区分了绿点 / 金点 / 灰点',
    /绿点 = 被硬件占用/.test(
      fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')) &&
    /金点 = 掌控板金手指常驻连接/.test(
      fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

  /* ========== 2 & 3. 摇晃 ========== */
  console.log('\n=== 2 & 3. 摇晃：前后推拉 / 随机方向 / 复位 ===');
  const B3 = ZKB.Board3D;
  const b3board = doc.getElementById('b3-board');
  check('存在 3D 板元素', !!b3board);

  /* 前后摇晃：dz 必须有值（原来 dx/dy/rz 全为 0 → 动画不动） */
  const modes = B3.shakeModes;
  const fwbw = modes.filter(m => m.id === 'fwbw')[0];
  check('前后摇晃定义了 dz 参数', !!fwbw && !!fwbw.dz && fwbw.dz > 0,
    fwbw ? JSON.stringify(fwbw) : '无');
  check('前后摇晃的 dx/dy 为 0（纯 Z 轴推拉）',
    fwbw && !fwbw.dx && !fwbw.dy, fwbw ? JSON.stringify(fwbw) : '无');
  /* CSS 动画要支持 Z 轴位移 */
  check('摇晃动画支持 --shake-dz（Z 轴推拉）',
    /--shake-dz/.test(cssText));
  check('摇晃动画 0%/100% 完全归零（结束后回到初始位置）',
    /0%,100%\{transform:translate3d\(0,0,0\)/.test(cssText));
  /* 随机摇晃的方向在每次调用时重新生成 */
  check('随机摇晃每次重新生成参数',
    /function shakeParams/.test(b3Src) && /Math\.random\(\) \* SHAKE_DIRS\.length/.test(b3Src));
  check('随机摇晃会随机化各轴正负与幅度',
    /p\.dx \*= Math\.random\(\) > 0\.5 \? 1 : -1/.test(b3Src));
  /* 视觉参数与加速度参数同源 */
  check('加速度按同一份视觉参数换算',
    /accelFromParams/.test(sbSrc) && /SimBoard\.shake\(m\.id, p\)/.test(b3Src));
  check('2D 看板的摇晃也按方向变量化',
    /--shake-dx/.test(cssText) && /--shake-dz/.test(cssText));

  /* 实测：调用 shakeParams 看各方向参数 */
  const pUp = B3.shakeParams('updown');
  const pLr = B3.shakeParams('leftright');
  const pFw = B3.shakeParams('fwbw');
  check('上下摇晃：dy 有效、dx 为 0', pUp.dy !== 0 && !pUp.dx, JSON.stringify(pUp));
  check('左右摇晃：dx 有效、dy 为 0', pLr.dx !== 0 && !pLr.dy, JSON.stringify(pLr));
  check('前后摇晃：dz 有效、dx/dy 为 0',
    pFw.dz !== 0 && !pFw.dx && !pFw.dy, JSON.stringify(pFw));
  /* 随机：连调 8 次应出现不同参数 */
  const rnd = [];
  for (let i = 0; i < 8; i++) {
    const r = B3.shakeParams('random');
    rnd.push([r.dx, r.dy, r.dz, r.rz].map(v => v.toFixed(2)).join(','));
  }
  check('随机摇晃 8 次产生多个不同方向', new Set(rnd).size >= 3,
    new Set(rnd).size + ' 种');
  check('随机摇晃的参数都落在有效范围内',
    rnd.every(s => s.split(',').every(v => Math.abs(parseFloat(v)) <= 2)));

  /* ========== 4. 屏幕显示图片的提示文案 ========== */
  console.log('\n=== 4. 屏幕显示图片的提示文案 ===');
  check('图片下拉占位提示指向「左侧素材」',
    /请先在左侧素材中上传图片/.test(bdSrc),
    (bdSrc.match(/opts\.push|opts = \[\[.{0,60}/) || [''])[0]);
  check('不再出现「右侧面板」字样',
    !/请先在右侧面板上传图片/.test(bdSrc));
  check('积木 tooltip 也指向左下角素材',
    /图片在左下角「素材」里上传/.test(bdSrc));
  check('tooltip 不再提「右侧「屏幕图片」面板」',
    !/右侧「屏幕图片」面板/.test(bdSrc));

  console.log('\n' + '='.repeat(46));
  console.log('第三十九轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
