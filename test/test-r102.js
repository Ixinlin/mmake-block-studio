/* ============================================================
 * 第一百零二轮测试：掌控板 3.0 彩屏「颜色=白」被自动调色板染色
 *
 * 根因：R98 的 board3d.colorize3Screen 把灰白像素按 5 个行带
 *       映射成红/橙/绿/蓝/紫；R99 的颜色下拉画 #ffffff 也是灰白像素，
 *       于是积木选白色，屏幕显示成彩色。
 * 修复：积木显式指定文字颜色时进入「显式颜色模式」（所见即所得），
 *       调色板整屏让位；清屏 / 清行 / 新一轮运行 / 换主控时复位。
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
  console.log('第一百零二轮：3.0 彩屏白色文字颜色修复');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2200));

  const Z = dom.window.ZKB;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    engine: src('js/sim-engine.js'), b3: src('js/board3d.js'),
    sim: src('js/gen-sim.js'), py: src('js/gen-python.js'),
    defs: src('js/blocks-defs.js'), box: src('js/toolbox.js'),
    html: src('index.html'), repo: src('tools/build-repo.js'),
    check: src('tools/browser-check-r102.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 根因与显式颜色模式 ============ */
  section('A. 根因与显式颜色模式');
  check('★ 调色板仍在 black→深蓝 / 灰白→彩色 两条分支',
    has(S.b3, 'function colorize3Screen') && has(S.b3, 'var palette = [') &&
    has(S.b3, "d[i] = 8; d[i + 1] = 14; d[i + 2] = 26;"));
  check('★ 调色板先读显式颜色模式标记',
    has(S.b3, 'var explicit = !!(ZKB.state && ZKB.state.tftColorMode);'));
  check('★ 显式颜色模式时灰白像素保持原色',
    /if \(explicit\) continue;/.test(S.b3) &&
    S.b3.indexOf('if (explicit) continue;') < S.b3.indexOf('var col = palette[band];'));
  check('★ 素材库真彩直通的优先级仍在最前',
    has(S.b3, "if (ZKB.state && ZKB.state.colorImageMode) return;") &&
    S.b3.indexOf('colorImageMode) return;') < S.b3.indexOf('var explicit'));
  check('★ board3d 注释写明了白字被染色的根因',
    has(S.b3, '第一百零二轮') && has(S.b3, '红/橙/绿/蓝/紫'));

  /* ============ B. sim-engine 标记与复位 ============ */
  section('B. 显式颜色标记与复位点');
  ['function tftColorReset()', 'function tftColorMark(line, color)',
    'function tftColorClearLine(line)', 'function tftColorName(c)'].forEach(k =>
    check('★ ' + k + ' 已实现', has(S.engine, k)));
  check('★ 复位写 tftColorMode=false 与 5 行颜色记录',
    has(S.engine, 'ZKB.state.tftColorMode = false;') &&
    has(S.engine, 'ZKB.state.tftLineColors = [null, null, null, null, null];'));
  check('★ tftColorName 只放行调色板里登记的颜色名，未知色回退白色',
    has(S.engine, 'return oled.COLORS[k] ? k : \'white\';'));
  check('★ line5color 先归一化颜色再登记标记',
    /line5color: function \(s, line, chinese, color\) \{\s*var col = tftColorName\(color\);\s*this\.line5\(s, line, chinese, col\);\s*tftColorMark\(line, col\);/.test(S.engine));
  check('★ text / setTextColor 也登记显式颜色',
    has(S.engine, 'if (color) tftColorMark(null, color);') &&
    has(S.engine, 'tftColorMark(null, this.textColor);'));
  check('★ 清屏 / 全屏填充 / 位图 / 彩图 / 新一轮运行都会复位',
    ['clear: function ()', 'fill: function (v)', 'bitmap: function (bits, ox, oy)',
      'colorImage: function (url)', 'function run(workspace)'].every(k =>
      S.engine.slice(S.engine.indexOf(k), S.engine.indexOf(k) + 900).includes('tftColorReset()')),
    '检查各复位点附近 900 字符');
  check('★ 旧式 5 行绘制与清除单行会清掉对应行的颜色记录',
    has(S.engine, 'tftColorClearLine(n);') &&
    (S.engine.match(/tftColorClearLine\(n\);/g) || []).length === 2);
  check('★ 运行时仍导出 line5color / clearLine5 / colorImage',
    ['line5color', 'clearLine5', 'colorImage'].every(k =>
      typeof Z.SimEngine.oled[k] === 'function'));

  /* ============ C. 积木与代码生成不变 ============ */
  section('C. 积木下拉与代码生成保持兼容');
  check('★ 3.0 彩屏积木仍是 8 色下拉、白色排第一',
    has(S.defs, "var TFT_COLORS = [['白', 'white']") &&
    ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'].every(c =>
      has(S.defs, "'" + c + "'")));
  check('★ 仿真生成器仍输出 line5color 与颜色名',
    has(S.sim, "F['zk_tft_text_line']") && has(S.sim, "'S.oled.line5color('") &&
    has(S.sim, "b.getFieldValue('COLOR') || 'white'"));
  check('★ Python 侧颜色仍以注释标出（固件无 oled 颜色 API）',
    has(S.py, "var col = b.getFieldValue('COLOR') || 'white';") &&
    has(S.py, "'# 3.0 全彩 TFT ' + TFT_W + '×' + TFT_H") &&
    has(S.py, 'TFT_W = 320, TFT_H = 172'));
  check('★ 3.0 工具箱仍用 1~5 行彩屏积木',
    has(S.box, "is3 ? b('zk_tft_text_line') + b('zk_tft_clear_line')"));

  /* ============ D. 真浏览器校验与构建登记 ============ */
  section('D. 浏览器校验、版本与构建登记');
  check('★ R102 浏览器校验用真实积木搭 5 行白色',
    has(S.check, "ws.newBlock('zk_tft_text_line')") &&
    has(S.check, "b.setFieldValue('white', 'COLOR')"));
  check('★ R102 浏览器校验逐色核对 8 色并断言无调色板色',
    has(S.check, 'magenta: [255, 85, 255]') && has(S.check, 'b.palette === 0'));
  check('★ R102 浏览器校验覆盖复位与旧式自动调色兼容',
    has(S.check, 'R98 自动调色板仍能出彩色画面') && has(S.check, '清屏复位显式颜色模式'));
  check('★ 缓存版本升到 20270101a',
    has(S.html, '?v=20270101a') && !has(S.html, '?v=20261224a') &&
    (S.html.match(/\?v=20270101a/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R102 浏览器校验', has(S.repo, 'browser-check-r102.js'));
  check('★ 仓库同步脚本登记 R102 三张截图',
    ['shot-r102-white-5lines.png', 'shot-r102-colors.png', 'shot-r102-board.png']
      .every(f => has(S.repo, f)));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
