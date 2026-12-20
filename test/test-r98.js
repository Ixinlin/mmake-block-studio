/* ============================================================
 * 第九十八轮测试：3.0 2D 功能标注 / 彩色屏幕 / 2.0 正面细节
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
  console.log('第九十八轮：3.0 2D 标注 / 彩色屏 / 2.0 正面');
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
  const S = { b3: src('js/board3d.js'), board: src('js/sim-board.js'),
    html: src('index.html'), exe: src('tools/build-exe.js') };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 2.0 正面细节 ============ */
  section('A. 掌控板正面：充电口与传感器感应区');
  check('★ 充电口两侧多余的竖向虚线柱已移除',
    !has(S.b3, '<rect x="176" y="6" width="4" height="10"') &&
    !has(S.b3, '<rect x="228" y="22" width="4" height="10"') &&
    has(S.b3, '删掉充电口两侧多余的竖向虚线柱'));
  const front = doc.getElementById('b3-front');
  const areas = Array.from(front.querySelectorAll('.b3-pressable[data-act="sensor"]'))
    .map(g => ({ k: g.getAttribute('data-k'), r: g.querySelector('rect[fill="transparent"]') }))
    .map(x => ({ k: x.k, x: +x.r.getAttribute('x'), y: +x.r.getAttribute('y'),
      w: +x.r.getAttribute('width'), h: +x.r.getAttribute('height') }));
  const mic = areas.filter(a => a.k === 'sound')[0];
  const light = areas.filter(a => a.k === 'light')[0];
  check('★ 麦克风与光线感应区都是 48×64 且水平对齐',
    !!mic && !!light && mic.w === 48 && mic.h === 64 && light.w === 48 && light.h === 64 &&
    mic.y === light.y && mic.x === 10 && light.x === 362, JSON.stringify(areas));
  check('★ 两块感应区左右对称、点击都走 data-act="sensor"',
    !!mic && !!light && mic.x + mic.w + light.x === 420,
    JSON.stringify([mic, light]));
  Z.SimBoard.openSensorPanel('sound');
  check('★ 点击麦克风感应区唤起板载传感器弹窗',
    !doc.getElementById('sensor-panel').classList.contains('hidden'));
  check('★ 默认主控是掌控板且处于正面',
    Z.SimBoard.getMainBoard() === 'mpython2' &&
    !doc.getElementById('b3-board').classList.contains('flipped'));

  /* ============ B. 3.0 的 2D 功能标注 ============ */
  section('B. 掌控板 3.0 的 2D 模型与功能标注');
  check('★ 新增 3.0 专用标注层', has(S.b3, 'function pinLabelsHTML3()') &&
    has(S.b3, "mainModel === 'mpython3' ? pinLabelsHTML3() : pinLabelsHTML()"));
  Z.SimBoard.setMainBoard('mpython3');
  await new Promise(r => setTimeout(r, 120));
  const labels = Array.from(doc.querySelectorAll('#b3-pins .b3-pin-label'))
    .map(e => e.textContent.replace(/[ \n]/g, ''));
  check('★ 2D 视图标注了 9 处按钮 / 传感器功能', labels.length === 9, labels.join('|'));
  ['TYPE-C充电口', '按键A', '按键B', 'RGBLED', '麦克风1', '麦克风2',
    '全彩TFT320x172', '光敏传感器', 'PYTHON触摸键'].forEach(t =>
    check('★ 标注存在：' + t, labels.indexOf(t) >= 0, labels.join('|')));
  Z.SimBoard.setMainBoard('mpython2');
  await new Promise(r => setTimeout(r, 100));
  const labels2 = Array.from(doc.querySelectorAll('#b3-pins .b3-pin-label'))
    .map(e => e.textContent.replace(/[ \n]/g, ''));
  check('★ 切回 2.0 后标注恢复为 2.0 的六项', labels2.length === 6, labels2.join('|'));

  /* ============ C. 3.0 彩色屏幕 ============ */
  section('C. 掌控板 3.0 彩色 TFT 屏');
  check('★ 新增彩色映射函数并在 syncOLED 中调用',
    has(S.b3, 'function colorize3Screen(cv)') &&
    has(S.b3, "if (mainModel === 'mpython3') colorize3Screen(dst);"));
  check('★ 用 5 段彩色调色板（红橙绿蓝紫）',
    has(S.b3, '[255, 105, 120]') && has(S.b3, '[255, 190, 90]') &&
    has(S.b3, '[130, 235, 150]') && has(S.b3, '[95, 195, 255]') &&
    has(S.b3, '[175, 135, 255]'));
  check('★ 黑白画面映射后底色为深蓝（不再是纯黑）',
    has(S.b3, 'd[i] = 8; d[i + 1] = 14; d[i + 2] = 26;'));
  check('★ 已是彩色的像素不再重复映射',
    has(S.b3, 'r > 60 && Math.abs(r - g) < 14 && Math.abs(g - b) < 14'));

  /* ============ D. 版本 ============ */
  section('D. 版本与打包');
  check('★ 缓存版本升到 20261220b',
    !has(S.html, '?v=20261220a') && (S.html.match(/\?v=20261220b/g) || []).length >= 30);
  check('★ EXE 版本仍与 4.11.36 对齐', has(S.exe, "const APP_VERSION = '1.1.36.0';"));

  console.log('\n第九十八轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  dom.window.close();
  await new Promise(r => server.close(r));
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
