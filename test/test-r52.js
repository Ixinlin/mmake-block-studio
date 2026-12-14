/* ============================================================
 * 第五十二轮测试：虚拟仿真拓展设备卡片的尺寸档位与结构
 *   1. 「带仿真画面的执行器」升为宽卡片（跨两列）
 *   2. 简单传感器仍是单列窄卡片
 *   3. 有仿真画面的卡片不再并排静态图标（避免「一张卡里两个灯珠」）
 *   4. 画面 + 读数并排结构（ctrl-row / ctrl-col）到位
 *   5. CSS 让同一行卡片等高（stretch）
 *
 * ⚠ jsdom 不做布局计算，这里只验结构与类名；
 *   实际宽高由 tools/browser-check-r52.js 在真实 Chromium 里量。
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
  check('页面加载成功', !!ZKB && !!ZKB.SimBoard);

  /* ---------- 1. 宽度档位 ---------- */
  console.log('\n=== 1. 卡片宽度档位 ===');
  /* 第五十二轮新增的 8 个宽卡片：控件多、单列会顶到 200px+ 高 */
  const WIDE_NEW = ['ledModule', 'relay', 'pir', 'fan', 'angle', 'tracker', 'powerMeter', 'gravity'];
  /* 原来就是宽卡片的 */
  const WIDE_OLD = ['car', 'rgbStrip', 'traceCar', 'remote', 'weather', 'camera'];
  /* 简单传感器/执行器，保持单列 */
  const NARROW = ['dht', 'ultrasonic', 'lightExt', 'soil', 'pm25', 'baro', 'button', 'irTx', 'irRx', 'mp3', 'motor', 'servo', 'ir', 'heater', 'pump', 'color'];

  ZKB.SimBoard.setDevices(WIDE_NEW.concat(NARROW).filter((v, i, a) => a.indexOf(v) === i));
  await sleep(200);

  const isWide = id => {
    const c = doc.getElementById('card-' + id);
    return !!c && c.classList.contains('wide');
  };
  const badWide = WIDE_NEW.concat(WIDE_OLD).filter(id => doc.getElementById('card-' + id) && !isWide(id));
  check('新增 8 类执行器升为宽卡片', badWide.length === 0, badWide.join(' '));
  const badNarrow = NARROW.filter(id => isWide(id));
  check('简单设备仍是单列窄卡片', badNarrow.length === 0, badNarrow.join(' '));

  /* ---------- 2. 有仿真画面时不并排静态图标 ---------- */
  console.log('\n=== 2. 避免「一张卡里两个灯珠」 ===');
  /* 真正有图形化画面的 8 类（powerMeter / gravity 只有读数和滑杆，
     隐藏图标反而没主视觉，所以它们保留静态图标） */
  const SIM = ['ledModule', 'relay', 'pir', 'fan', 'motor', 'servo', 'angle', 'tracker'];
  const hasIcon = id => {
    const c = doc.getElementById('card-' + id);
    return !!(c && c.querySelector('.card-icon'));
  };
  const wrongSim = SIM.filter(hasIcon);
  check('带仿真画面的卡片不再并排静态图标', wrongSim.length === 0, wrongSim.join(' '));
  const wrongPlain = ['dht', 'ultrasonic', 'lightExt', 'soil',
    'powerMeter', 'gravity'].filter(id => !hasIcon(id));
  check('无画面的卡片仍保留静态图标', wrongPlain.length === 0, wrongPlain.join(' '));

  /* ---------- 3. 画面 + 读数并排结构 ---------- */
  console.log('\n=== 3. 画面与读数并排 ===');
  const led = doc.getElementById('card-ledModule');
  check('LED 卡片有 ctrl-row 两栏', !!led.querySelector('.ctrl-row'));
  check('LED 读数在 ctrl-col 里', !!led.querySelector('.ctrl-row .ctrl-col #v-led'));
  check('LED 灯珠仍在', !!doc.getElementById('led-lens') && !!doc.getElementById('led-glow'));
  check('LED 三个快捷档位仍在', doc.querySelectorAll('#card-ledModule [data-led]').length >= 3);
  check('LED 亮度滑杆仍在', !!doc.getElementById('sl-led'));

  const fan = doc.getElementById('card-fan');
  check('风扇卡片有 ctrl-row 两栏', !!fan.querySelector('.ctrl-row'));
  check('风扇扇叶仍在 ctrl-row 内', !!fan.querySelector('.ctrl-row .fan-spin'));
  check('风扇滑杆仍在', !!doc.getElementById('sl-fan'));

  const ang = doc.getElementById('card-angle');
  check('角度卡片有 ctrl-row 两栏', !!ang.querySelector('.ctrl-row'));
  check('角度表盘在 ctrl-row 内', !!ang.querySelector('.ctrl-row .ang-dial'));
  check('角度四个快捷档位仍在', doc.querySelectorAll('#card-angle [data-ang]').length === 4);

  /* ---------- 4. 人体红外雷达条补文字 ---------- */
  console.log('\n=== 4. 人体红外雷达条 ===');
  const pir = doc.getElementById('card-pir');
  check('雷达条有状态文字', !!doc.getElementById('pir-txt'),
    (doc.getElementById('pir-txt') || {}).textContent);
  check('雷达条有状态圆点', !!pir.querySelector('.pir-dot'));
  /* 点「有人经过」后文字要跟着变 */
  const before = doc.getElementById('pir-txt').textContent;
  pir.querySelector('#pir-toggle').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await sleep(120);
  const after = doc.getElementById('pir-txt').textContent;
  check('点「有人经过」后雷达条文字变化', before !== after, before + ' → ' + after);
  check('雷达条进入 on 状态', doc.getElementById('pir-radar').className.indexOf('on') >= 0);

  /* ---------- 5. CSS：同行等高 ---------- */
  console.log('\n=== 5. 布局规则 ===');
  const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  /* 先剥掉注释再取规则块：注释里出现过花括号，非贪婪匹配会提前截断 */
  const cssNoCmt = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const block = (cssNoCmt.match(/#sim-devices\{[^}]*\}/) || [''])[0];
  check('#sim-devices 使用 align-items:stretch（同行等高）',
    /align-items\s*:\s*stretch/.test(block), block.replace(/\s+/g, ' ').slice(0, 120));
  check('宽卡片有统一最小高度', /\.dev-card\.wide\{[^}]*min-height\s*:\s*\d+px/.test(css));
  check('并排结构有样式（.ctrl-row / .ctrl-col）',
    /\.dev-card\s+\.ctrl-row\{/.test(css) && /\.dev-card\s+\.ctrl-col\{/.test(css));

  /* ---------- 6. 全部卡片都能正常渲染 ---------- */
  console.log('\n=== 6. 全部设备卡片 ===');
  const all = (ZKB.DEVICE_LIST || []).map(d => d.id);
  let renderErr = '';
  try {
    ZKB.SimBoard.setDevices(all);
    await sleep(300);
  } catch (e) { renderErr = e.message; }
  check('42 个设备全部能渲染成卡片', !renderErr, renderErr);
  const rendered = doc.querySelectorAll('#sim-devices .dev-card').length;
  check('卡片数量与设备数一致', rendered === all.length, rendered + '/' + all.length);
  /* 每张卡片都要有姓名和控件区 */
  const broken = [];
  doc.querySelectorAll('#sim-devices .dev-card').forEach(function (c) {
    if (!c.querySelector('.card-head') || !c.querySelector('.ctrl')) broken.push(c.id);
  });
  check('每张卡片头部与控制区都在', broken.length === 0, broken.join(' '));

  ZKB.SimBoard.setDevices([]);

  console.log('\n==============================================');
  console.log('  第五十二轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('==============================================');

  server.close(); win.close();
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('测试异常：', e);
  server.close();
  process.exit(1);
});
