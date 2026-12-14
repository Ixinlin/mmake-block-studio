/* ============================================================
 * 第五十四轮测试：打开网站时默认不加载光线传感器
 *   1. 「书房学习桌」情景不再自带设备（原来带 lightExt）
 *   2. 默认启动（无本地缓存）后设备列表为空、设备区是空提示
 *   3. 舞台上的 lightSensor 装饰元素保留（只是装饰，不是设备）
 *   4. 需要光线传感器的示例 / 教材活动仍各自声明 devices，不受影响
 *   5. 其它情景自带的设备保持不变（eyecare 等没被误伤）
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
  const SC = ZKB.SceneLib && ZKB.SceneLib.SCENES;

  console.log('\n=== 0. 环境 ===');
  check('页面加载成功', !!ZKB && !!ZKB.SimBoard && !!SC);

  /* ---------- 1. 情景定义 ---------- */
  console.log('\n=== 1. 「书房学习桌」情景不再自带设备 ===');
  check('SCENES.study 存在', !!SC.study);
  check('study.devices 是空数组', Array.isArray(SC.study.devices) && SC.study.devices.length === 0,
    JSON.stringify(SC.study && SC.study.devices));
  check('study 不再包含 lightExt', !(SC.study.devices || []).includes('lightExt'),
    JSON.stringify(SC.study.devices));

  /* ---------- 2. 舞台装饰元素保留 ---------- */
  console.log('\n=== 2. 舞台装饰元素保留 ===');
  const studyKeys = (SC.study.items || []).map(i => i.k);
  check('书房场景仍有点缀元素（≥5 个）', studyKeys.length >= 5, studyKeys.join(','));
  check('书房场景仍保留 lightSensor 图案（装饰，非设备）',
    studyKeys.indexOf('lightSensor') >= 0, studyKeys.join(','));
  check('书房场景仍保留书桌 desk', studyKeys.indexOf('desk') >= 0);
  check('书房场景仍保留台灯 lamp', studyKeys.indexOf('lamp') >= 0);

  /* ---------- 3. 默认启动后设备为空 ---------- */
  console.log('\n=== 3. 默认启动后设备列表为空 ===');
  const devs = ZKB.SimBoard.getDevices();
  check('启动后没有任何设备', Array.isArray(devs) && devs.length === 0, JSON.stringify(devs));
  check('启动后不含 lightExt', devs.indexOf('lightExt') < 0, devs.join(','));
  const cards = doc.querySelectorAll('#sim-devices .dev-card');
  check('设备区没有渲染任何卡片', cards.length === 0, cards.length + ' 张');
  const hint = doc.querySelector('#sim-devices .empty-hint');
  check('设备区显示「添加设备」空提示', !!hint,
    doc.getElementById('sim-devices') ? doc.getElementById('sim-devices').innerHTML.slice(0, 120) : '缺容器');
  check('空提示文案正确', !!hint && hint.textContent.indexOf('拓展') >= 0,
    hint ? hint.textContent.slice(0, 60) : '');

  /* ---------- 4. 其它情景未被误伤 ---------- */
  console.log('\n=== 4. 其它情景自带设备保持不变 ===');
  const stillHas = k => (SC[k] && Array.isArray(SC[k].devices) && SC[k].devices.length > 0);
  check('护眼灯情景 eyecare 仍带设备', stillHas('eyecare'),
    SC.eyecare && JSON.stringify(SC.eyecare.devices));
  check('eyecare 仍含 lightExt', ((SC.eyecare || {}).devices || []).indexOf('lightExt') >= 0,
    JSON.stringify((SC.eyecare || {}).devices));
  /* 全量扫一遍：除了 study，其它带设备的情景数量不应为 0 */
  const withDev = Object.keys(SC).filter(k => stillHas(k));
  check('仍有多个情景自带联动设备（≥5 个）', withDev.length >= 5, withDev.join(','));

  /* ---------- 5. 示例 / 教材活动仍各自声明设备 ---------- */
  console.log('\n=== 5. 需要光线传感器的示例仍自己声明 ===');
  const exLight = (ZKB.EXAMPLES || []).filter(e => e.name.indexOf('⑤') >= 0)[0];
  check('示例⑤仍声明 lightExt', !!exLight && (exLight.devices || []).indexOf('lightExt') >= 0,
    exLight ? JSON.stringify(exLight.devices) : '未找到');
  check('示例⑤仍绑定书房情景 study', !!exLight && exLight.scene === 'study');

  /* ---------- 6. 手动添加仍然可用 ---------- */
  console.log('\n=== 6. 手动添加光线传感器仍然正常 ===');
  ZKB.SimBoard.addDevice('lightExt');
  await sleep(300);
  check('可以手动加回 lightExt', ZKB.SimBoard.hasDevice('lightExt'),
    JSON.stringify(ZKB.SimBoard.getDevices()));
  check('加回后渲染出卡片', !!doc.getElementById('card-lightExt'));
  const vEl = doc.getElementById('v-light-ext');
  check('卡片带光照读数', !!vEl && /\d/.test(vEl.textContent),
    vEl ? vEl.textContent : '缺少 #v-light-ext');

  console.log('\n第五十四轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  win.close();
  process.exit(fail ? 1 : 0);
})();
