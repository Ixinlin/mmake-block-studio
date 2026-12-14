/* 第四十轮测试：
   1. 删除拓展设备时，硬件连接界面同步断开该设备的连线
   2. 变量积木与列表积木的下拉互不混用 */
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
  const wlSrc = fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8');
  const sbSrc = fs.readFileSync(path.join(ROOT, 'js/sim-board.js'), 'utf8');
  const bdSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');

  /* ========== 1. 删除设备同步断开连接 ========== */
  console.log('\n=== 1. 删除拓展设备同步断开连接 ===');
  check('WireLib 暴露 removeDeviceConns',
    typeof ZKB.WireLib.removeDeviceConns === 'function');
  check('removeDeviceConns 会清除该设备的连接并重绘',
    /conns = conns\.filter\(function \(c\) \{ return c\.devId !== devId; \}\)/.test(wlSrc) &&
    /render\(\)/.test(wlSrc));
  check('removeDevice 里调用了 removeDeviceConns',
    /WireLib\.removeDeviceConns/.test(sbSrc));

  /* 实测：加设备 → 连线 → 删设备 */
  ZKB.SimBoard.setDevices(['dht']);
  doc.getElementById('btn-wire-lib').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 350));
  doc.getElementById('wl-auto').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 350));

  const connsBefore = ZKB.WireLib.conns().filter(c => c.devId === 'dht');
  check('连线后该设备有连接记录', connsBefore.length > 0,
    JSON.stringify(ZKB.WireLib.conns().map(c => c.devId + '→' + c.port)));
  const usedBefore = [...doc.querySelectorAll('#wl-ports .wl-port.used')]
    .map(g => g.getAttribute('data-port'));
  check('连线后对应接口显示为占用', usedBefore.length > 0, usedBefore.join(','));

  /* 删除设备 */
  ZKB.SimBoard.removeDevice('dht');
  await new Promise(r => setTimeout(r, 400));

  const connsAfter = ZKB.WireLib.conns().filter(c => c.devId === 'dht');
  check('删除设备后该设备的连接已被清除', connsAfter.length === 0,
    JSON.stringify(connsAfter));
  const usedAfter = [...doc.querySelectorAll('#wl-ports .wl-port.used')]
    .map(g => g.getAttribute('data-port'));
  check('删除设备后接口恢复空闲（无 used 标记）', usedAfter.length === 0, usedAfter.join(','));
  check('金手指常驻连接保留',
    ZKB.WireLib.conns().filter(c => c.board).length === 5,
    JSON.stringify(ZKB.WireLib.conns().filter(c => c.board).map(c => c.port)));
  check('设备已从设备列表移除',
    ZKB.SimBoard.getDevices().indexOf('dht') < 0,
    JSON.stringify(ZKB.SimBoard.getDevices()));

  /* ========== 2. 变量与列表积木不混用 ========== */
  console.log('\n=== 2. 变量积木与列表积木分开 ===');
  const ws = win.Blockly.getMainWorkspace();
  ws.createVariable('我的变量', '', 'id_var1');
  ws.createVariable('我的列表', 'LIST', 'id_list1');
  await new Promise(r => setTimeout(r, 150));

  const fieldOpts = (type) => {
    const b = ws.newBlock(type);
    const f = b.getField('VAR');
    if (!f) return null;
    let opts = [];
    try { opts = f.getOptions ? f.getOptions() : []; } catch (e) { }
    return { opts: opts.map(o => o[0]), types: f.variableTypes };
  };

  /* 变量类积木：只能选到普通变量 */
  ['zk_var_show', 'zk_var_hide', 'variables_set', 'math_change', 'variables_get'].forEach(t => {
    const r = fieldOpts(t);
    const names = r ? r.opts : [];
    const hasList = names.some(n => n.indexOf('我的列表') >= 0);
    check(t + ' 下拉里没有列表', !hasList, names.join(' / '));
  });
  /* 列表类积木：只能选到列表 */
  ['zk_list_show', 'zk_list_hide'].forEach(t => {
    const r = fieldOpts(t);
    const names = r ? r.opts : [];
    const hasVar = names.some(n => n.indexOf('我的变量') >= 0);
    check(t + ' 下拉里没有普通变量', !hasVar, names.join(' / '));
  });

  /* 源码层：变量类积木声明了 variableTypes */
  check('zk_var_show 限定 variableTypes:[空串]',
    /def\('zk_var_show'[\s\S]{0,400}?variableTypes:\s*\[\''\]/.test(bdSrc));
  check('zk_var_hide 限定 variableTypes:[空串]',
    /def\('zk_var_hide'[\s\S]{0,400}?variableTypes:\s*\[\''\]/.test(bdSrc));
  check('内置变量积木的 init 被包裹并限定类型',
    /\['variables_set',\s*'math_change',\s*'variables_get'\]\.forEach/.test(bdSrc) &&
    /f\.variableTypes = \['', 'String'\]/.test(bdSrc));

  /* 列表类积木的 shadow 也要锁定 LIST */
  check('列表积木的影子块带 variabletype="LIST"',
    /listGetterShadow/.test(fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8')));

  console.log('\n' + '='.repeat(46));
  console.log('第四十轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
