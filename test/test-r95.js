/* ============================================================
 * 第九十五轮测试：积木颜色统一 / 心率血氧模块矢量图 /
 *                 传感器弹窗贴板左侧 / 掌控板 3.0 可点击热区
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
  console.log('第九十五轮：积木颜色 / 心率矢量图 / 贴板弹窗 / 3.0 点击热区');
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

  const Z = dom.window.ZKB, B = dom.window.Blockly, doc = dom.window.document;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    defs: src('js/blocks-defs.js'), toolbox: src('js/toolbox.js'),
    board: src('js/sim-board.js'), board3d: src('js/board3d.js'),
    wire: src('js/wirelib.js'), css: src('css/style.css'),
    html: src('index.html'), exe: src('tools/build-exe.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 「清除第几行」积木颜色 ============ */
  section('A. 屏幕显示模块积木颜色统一');
  const clr = t => new B.Block(new B.Workspace(), t).getColour();
  check('★ 「清除第几行」与「屏幕显示文字…在第几行」同色',
    clr('zk_oled_clear_line') === clr('zk_oled_text_line'),
    clr('zk_oled_clear_line') + ' / ' + clr('zk_oled_text_line'));
  check('★ 与屏幕分类原有积木同色（C.oled = #0f9d8e）',
    clr('zk_oled_clear_line') === clr('zk_oled_line5') &&
    clr('zk_oled_clear_line') === clr('zk_oled_text') &&
    clr('zk_oled_clear_line') === '#0f9d8e', clr('zk_oled_clear_line'));
  check('★ 不再使用控制类的 C.event 黄色',
    /def\('zk_oled_clear_line'[\s\S]{0,320}colour: C\.oled/.test(S.defs) &&
    !/def\('zk_oled_clear_line'[\s\S]{0,320}colour: C\.event/.test(S.defs));
  const tb0 = Z.buildToolboxXml([]);
  const seg = tb0.slice(tb0.indexOf('<category name="屏幕显示"'),
    tb0.indexOf('</category>', tb0.indexOf('<category name="屏幕显示"')));
  check('★ 两块行积木仍在同一个「屏幕显示」分类',
    has(seg, 'type="zk_oled_text_line"') && has(seg, 'type="zk_oled_clear_line"'));

  /* ============ B. 心率血氧模块矢量图 ============ */
  section('B. 硬件连线：心率血氧模块矢量图');
  const M = Z.devMeta3D && Z.devMeta3D.heartRate;
  check('★ 3D 模型表新增 heartRate', !!M && M.label === '心率血氧模块');
  check('★ 缩略图是纯 SVG 矢量（不是文字兜底）',
    !!M && has(M.thumb(), '<svg viewBox="0 0 64 58"') && has(M.thumb(), 'm3d-vec'));
  check('★ 按产品图绘制黑色外壳 / 红色底边 / 灰色椭圆感应区',
    !!M && has(M.thumb(), '#2b2f36') && has(M.thumb(), '#e8402f') &&
    has(M.thumb(), '<ellipse') && has(M.thumb(), 'MAX'));
  check('★ 带 I2C 4Pin 金手指与两颗红色定位孔',
    !!M && (M.thumb().match(/fill="#c9a23c"/g) || []).length === 1 &&
    (M.thumb().match(/<rect x="14" y="46"/g) || []).length === 1 &&
    (M.thumb().match(/fill="#7a1e18"/g) || []).length === 2);
  check('★ 模型走 i2c 类型，与接线库判定一致',
    !!M && M.kind === 'i2c' && has(S.wire, "heartRate: 'i2c'") && has(S.wire, 'heartRate: 4'));
  check('★ hwThumb 通过 devMeta3D.thumb() 取图', has(S.wire, 'M.thumb()'));
  check('★ 拓展库仍用真实产品图，不受矢量图影响',
    has(src('js/devices.js'), "photo: 'assets/heart-rate-module.png'"));

  /* ============ C. 传感器弹窗贴板左侧 ============ */
  section('C. 板载传感器调节弹窗：贴板左侧且不遮挡');
  check('★ 按掌控板实测矩形计算位置', has(S.board, 'function boardRect()') &&
    has(S.board, 'board.left - GAP - pw'));
  check('★ 面板右缘距板左缘固定 10px 间隙', has(S.board, 'var GAP = 10;'));
  check('★ 允许溢出到左侧积木区但不盖工具箱',
    has(S.board, 'blocklyToolboxDiv') && has(S.board, 'var minLeft =') &&
    has(S.board, 'panel.style.left = Math.round(left - vr.left)'));
  check('★ 左侧空间不足时把仿真内容右移让位',
    has(S.board, "scroll.style.paddingLeft = (14 + need)") && has(S.board, 'board = boardRect() || board'));
  check('★ 不再写死 padding-left:186px', !has(S.css, 'padding-left:186px'));
  check('★ 窗口缩放 / 换主控 / 翻面后重新贴板',
    has(S.board, "window.addEventListener('resize'") &&
    has(S.board, '第九十五轮：板子换了尺寸/位置') &&
    (S.board.match(/applySensorDock\(\)/g) || []).length >= 6);
  check('★ 手动拖动优先，重新打开时回到自动贴板位置',
    has(S.board, "panel.dataset.manual = '1'") && has(S.board, 'delete panel.dataset.manual'));
  check('★ 关闭时清除让位内边距',
    has(S.board, "scroll.style.paddingLeft = ''") && has(S.board, "view.classList.remove('sensor-open')"));

  /* ============ D. 掌控板 3.0 可点击热区 ============ */
  section('D. 掌控板 3.0：A/B 键 / PYTHON 金手指 / 麦克风 / 光敏');
  check('★ 热区配置表按功能介绍图校准',
    has(S.board, 'var B3_HOTS = [') && has(S.board, 'var B3_PADS =') &&
    has(S.board, 'function b3HotHTML()'));
  check('★ A / B 金色圆环都有 btn 热区',
    has(S.board, "'b3-hot b3-a', 'btn', 'A'") && has(S.board, "'b3-hot b3-b', 'btn', 'B'"));
  check('★ 左右两对麦克风孔共 4 个 sound 热区',
    (S.board.match(/'sensor', 'sound'/g) || []).length >= 4 &&
    has(S.board, 'b3-mic'));
  check('★ 屏幕下方光敏传感器有 light 热区',
    has(S.board, "'sensor', 'light'") && has(S.board, 'b3-light') &&
    has(S.board, '光敏传感器 · 点击调节板载传感器'));
  check('★ 底部 PYTHON 六个金手指各一个 touch 热区',
    /B3_PADS = \[\['P', 7\.5\], \['Y', 20\], \['T', 33\], \['H', 48\], \['O', 68\], \['N', 87\]\]/.test(S.board) &&
    has(S.board, 'PYTHON 金手指，可点击'));
  check('★ 点击热区走原有 data-act 协议（按键 / 触摸 / 弹窗）',
    has(S.board, "else if (act === 'sensor') openSensorPanel(el.getAttribute('data-k'))") &&
    has(S.board, "if (act === 'btn') pressBtn"));
  check('★ 按下有高亮反馈且松手清除',
    has(S.board, "el.classList.add('pressed')") &&
    has(S.board, "el.classList.remove('pressed')") &&
    has(S.css, '.b3-hot.pressed') && has(S.css, '.zk-board3 .b3-touch.pressed'));
  check('★ 悬停提示可点击', has(S.css, '.b3-hot:hover') && has(S.css, '.zk-board3 .b3-touch:hover'));
  check('★ 金手指热区与底部摇晃 / 翻面按钮不打架',
    has(S.css, '.zk-board3 .b3-touch{position:absolute; top:80%; height:11%;'));

  /* 运行时：切到 3.0 检查 DOM 热区 */
  Z.SimBoard.setMainBoard('mpython3');
  /* 第九十七轮起默认 3D 模型；本节验证产品图热区，显式切回照片模式 */
  Z.SimBoard.setBoard3Mode('photo');
  const wrap = doc.getElementById('sim-board-wrap');
  const hots = wrap ? wrap.querySelectorAll('.b3-hot') : [];
  const pads = wrap ? wrap.querySelectorAll('.b3-touch') : [];
  check('★ 运行时 3.0 正面生成 7 个传感器/按键热区', hots.length === 7, hots.length);
  check('★ 运行时生成 6 个金手指热区', pads.length === 6, pads.length);
  check('★ 传感器热区 data-k 只有 sound / light',
    Array.from(hots).filter(h => h.getAttribute('data-act') === 'sensor')
      .every(h => ['sound', 'light'].indexOf(h.getAttribute('data-k')) >= 0));
  check('★ 3.0 仍保留 OLED 画布与翻面按钮',
    !!doc.getElementById('oled-canvas') && !!doc.getElementById('btn-board-flip'));
  Z.SimBoard.setBoardSide('back');
  check('★ 背面不生成正面热区',
    (wrap.querySelectorAll('.b3-hot').length === 0) && (wrap.querySelectorAll('.b3-touch').length === 0));

  /* ============ E. 版本与打包 ============ */
  section('E. 版本与打包');
  check('★ 缓存版本升到 20261213y',
    !has(S.html, '?v=20261213x') && (S.html.match(/\?v=20261213y/g) || []).length >= 30);
  check('★ EXE 版本仍与 4.11.36 对齐', has(S.exe, "const APP_VERSION = '1.1.36.0';"));
  check('★ assets 随 publish 一起打包', has(src('tools/build-publish.js'), "copyDir('assets')"));

  console.log('\n第九十五轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  dom.window.close();
  await new Promise(r => server.close(r));
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
