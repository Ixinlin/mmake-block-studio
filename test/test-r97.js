/* ============================================================
 * 第九十七轮测试：掌控板 3.0 的 3D 立体模型与灯光模拟
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 380) : '')); }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第九十七轮：掌控板 3.0 3D 模型 / RGB 灯光 / 产品图切换');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const Z = dom.window.ZKB, doc = dom.window.document;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    b3: src('js/board3d.js'), board: src('js/sim-board.js'),
    css: src('css/style.css'), html: src('index.html'), exe: src('tools/build-exe.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 3D 模型实现 ============ */
  section('A. 掌控板 3.0 的 3D 模型');
  check('★ 新增 3.0 正 / 反面 SVG', has(S.b3, 'function faceFront3()') && has(S.b3, 'function faceBack3()'));
  check('★ build() 可按主控选择模型', has(S.b3, 'function build(model)') &&
    has(S.b3, "mainModel === 'mpython3') ? faceFront3() : faceFront()"));
  check('★ 正面画出 A/B 金色圆环、RGB 灯、麦克风与光敏',
    has(S.b3, 'data-act="btn" data-key="A"') && has(S.b3, 'data-act="btn" data-key="B"') &&
    has(S.b3, "rgbLamp('b3-rgb-0', 190)") && has(S.b3, 'data-k="sound"') &&
    has(S.b3, 'data-k="light"'));
  check('★ 正面有 PYTHON 六块金色触摸焊盘',
    has(S.b3, "var padNames = ['P', 'Y', 'T', 'H', 'O', 'N']") &&
    has(S.b3, "data-act=\"touch\" data-key=\"' + padNames[p]"));
  check('★ 背面画出 ESP32-S3 / 六轴 / 磁场 / RESET',
    has(S.b3, 'ESP32-S3') && has(S.b3, '六轴') && has(S.b3, '磁场') && has(S.b3, 'RESET'));
  check('★ 与 2.0 共用 OLED 画布和 RGB 灯 id',
    has(S.b3, "id=\"b3-oled\"") && has(S.b3, "'b3-rgb-' + i"));
  check('★ 3.0 的 3D 场景隐藏了会被误认成板边的侧边条',
    has(S.css, '.b3-scene.flat .b3-edge{ display:none; }'));

  /* ============ B. 主控切换与显示模式 ============ */
  section('B. 默认 3D 模型，可切回官方产品图');
  check('★ 3.0 默认显示模式是 3d', Z.SimBoard.getBoard3Mode() === '3d');
  check('★ 提供 setBoard3Mode / getBoard3Mode 接口',
    typeof Z.SimBoard.setBoard3Mode === 'function' && typeof Z.SimBoard.getBoard3Mode === 'function');
  check('★ 产品图里有「3D 模型」按钮、3D 工具栏里有「产品图」按钮',
    has(S.board, 'id="btn-board-model"') && has(S.b3, 'id="b3-photo"'));
  check('★ Board3D 记录当前主控型号',
    typeof Z.Board3D.setMainBoard === 'function' && typeof Z.Board3D.getMainBoard === 'function');

  Z.SimBoard.setMainBoard('mpython3');
  await new Promise(r => setTimeout(r, 120));
  check('★ 切到 3.0 后渲染 3D 模型（不再是产品图）',
    !!doc.getElementById('b3-board') && !doc.querySelector('.zk-board3') &&
    Z.Board3D.getMainBoard() === 'mpython3');
  check('★ 3D 模型含三颗 RGB 灯、OLED 画布、6 个金手指热区',
    [0, 1, 2].every(i => !!doc.getElementById('b3-rgb-' + i)) &&
    !!doc.getElementById('b3-oled') &&
    doc.querySelectorAll('#b3-board .b3-pressable[data-act="touch"]').length === 6);
  check('★ 3D 模型左右麦克风 + 屏幕下方光敏都有热区',
    doc.querySelectorAll('#b3-board .b3-pressable[data-k="sound"]').length === 2 &&
    doc.querySelectorAll('#b3-board .b3-pressable[data-k="light"]').length === 1);
  check('★ 正面标注「掌控板 3.0」与底层丝印',
    doc.getElementById('b3-front').textContent.indexOf('掌控板 3.0') >= 0 &&
    doc.getElementById('b3-front').textContent.indexOf('1.47" TFT · 320x172') >= 0);

  /* ============ C. 灯光模拟 ============ */
  section('C. RGB 灯光与屏幕发光');
  Z.state.rgb.dots = [[255, 0, 0], [0, 255, 0], [0, 0, 255]];
  Z.state.rgb.brightness = 1;
  Z.SimBoard.refreshRGB();
  const fills = [0, 1, 2].map(i => doc.getElementById('b3-rgb-' + i).getAttribute('fill'));
  check('★ 三颗灯珠按状态显示红 / 绿 / 蓝',
    fills[0] === 'rgb(255,0,0)' && fills[1] === 'rgb(0,255,0)' &&
    fills[2] === 'rgb(0,0,255)', fills.join(' | '));
  const halos = [0, 1, 2].map(i => +doc.getElementById('b3-rgb-' + i + '-halo').getAttribute('opacity'));
  check('★ 亮灯时光晕生效（opacity > 0）', halos.every(v => v > 0.5), halos.join(' | '));
  Z.state.rgb.brightness = 0;
  Z.SimBoard.refreshRGB();
  const dark = [0, 1, 2].map(i => doc.getElementById('b3-rgb-' + i + '-halo').getAttribute('opacity'));
  check('★ 亮度为 0 时光晕熄灭', dark.every(v => +v === 0), dark.join(' | '));
  check('★ 3.0 模型沿用 Board3D.oledCanvas() 供程序绘制屏幕',
    typeof Z.Board3D.oledCanvas === 'function' && Z.Board3D.oledCanvas() === doc.getElementById('b3-oled'));

  /* ============ D. 产品图切换回归 ============ */
  section('D. 与官方产品图互相切换');
  Z.SimBoard.setBoard3Mode('photo');
  await new Promise(r => setTimeout(r, 100));
  check('★ 可切回官方产品图并保留「3D 模型」入口',
    Z.SimBoard.getBoard3Mode() === 'photo' && !!doc.querySelector('.zk-board3') &&
    !!doc.getElementById('btn-board-model'));
  Z.SimBoard.setBoard3Mode('3d');
  await new Promise(r => setTimeout(r, 100));
  check('★ 从产品图可再切回 3D 模型',
    Z.SimBoard.getBoard3Mode() === '3d' && !!doc.getElementById('b3-board'));
  Z.SimBoard.setMainBoard('mpython2');
  await new Promise(r => setTimeout(r, 100));
  check('★ 切回掌控板后仍是 2.0 的 3D 模型',
    Z.SimBoard.getMainBoard() === 'mpython2' && !!doc.getElementById('b3-board') &&
    Z.Board3D.getMainBoard() === 'mpython2');

  /* ============ E. 版本与打包 ============ */
  section('E. 版本与打包');
  check('★ 缓存版本升到 20261220b',
    !has(S.html, '?v=20261220a') && (S.html.match(/\?v=20261220b/g) || []).length >= 30);
  check('★ EXE 版本仍与 4.11.36 对齐', has(S.exe, "const APP_VERSION = '1.1.36.0';"));

  console.log('\n第九十七轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  dom.window.close();
  await new Promise(r => server.close(r));
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
