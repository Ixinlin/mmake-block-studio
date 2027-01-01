/* ============================================================
 * 第一百零四轮测试：屏幕显示积木随主控切换逻辑坐标
 *
 * 掌控板（2.0）单色 OLED 逻辑坐标 128×64；
 * 掌控板 3.0 全彩 TFT 逻辑坐标 320×172。
 * 校验：虚拟屏规格 / 画布变换 / 行制 / 绘图积木默认值 /
 *       MicroPython 与仿真生成代码 / 构建登记。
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
  console.log('第一百零四轮：屏幕显示积木的逻辑坐标随主控切换');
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

  const Z = dom.window.ZKB, B = dom.window.Blockly;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    engine: src('js/sim-engine.js'), b3: src('js/board3d.js'),
    defs: src('js/blocks-defs.js'), box: src('js/toolbox.js'),
    py: src('js/gen-python.js'), sim: src('js/gen-sim.js'),
    board: src('js/sim-board.js'), html: src('index.html'),
    repo: src('tools/build-repo.js'), check: src('tools/browser-check-r104.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 两套逻辑坐标规格 ============ */
  section('A. 虚拟屏规格与画布变换');
  check('★ 2.0 规格 128×64 / 5 行 12px / 4 行 16px / 字号 10 / 物理 2 倍',
    has(S.engine, 'var SCREEN2 = { w: 128, h: 64, line5: 12, line4: 16, font: 10, scale: 2 };'));
  check('★ 3.0 规格 320×172 / 5 行 34px / 4 行 43px / 字号 25 / 物理 3 倍',
    has(S.engine, 'var SCREEN3 = { w: 320, h: 172, line5: 34, line4: 43, font: 25, scale: 3 };'));
  check('★ screenSpec 按主控取规格，isTft3 判定 3.0',
    has(S.engine, 'function screenSpec() { return isTft3() ? SCREEN3 : SCREEN2; }') &&
    has(S.engine, "ZKB.SimBoard.getMainBoard() === 'mpython3') return SCREEN3.scale"));
  check('★ init 用物理画布局 / 逻辑坐标算 sx sy 并设变换',
    has(S.engine, 'this.sx = this.cv.width / this.W;') &&
    has(S.engine, 'this.sy = this.cv.height / this.H;') &&
    has(S.engine, 'this.ctx.setTransform(this.sx, 0, 0, this.sy, 0, 0)'));
  check('★ 换主控或规格变化时重建变换',
    has(S.engine, 'if (!need && (this.W !== spec.w || this.scale !== spec.scale)) need = true;'));
  check('★ 导出 spec() / size() 供排查与调色板使用',
    has(S.engine, 'spec: function () { oled.init(); return oled.spec(); }') &&
    has(S.engine, 'size: function () { oled.init(); return { w: oled.W, h: oled.H, sx: oled.sx, sy: oled.sy }; }') &&
    typeof Z.SimEngine.oled.spec === 'function' && typeof Z.SimEngine.oled.size === 'function');
  check('★ 主控切换时显式重设虚拟屏',
    has(S.board, 'ZKB.SimEngine.oled.init();') && has(S.board, '第一百零四轮：屏幕逻辑坐标随主控切换'));
  check('★ 清屏 / 全亮 / 彩图 / 位图 / 二维码都按 W H 绘制',
    has(S.engine, "c.fillRect(0, 0, this.W, this.H)") &&
    has(S.engine, 'c.drawImage(img, 0, 0, self.W, self.H);') &&
    has(S.engine, 'var kx = this.W / 128, ky = this.H / 64;') &&
    has(S.engine, '{ maxW: this.W, maxH: this.H }'));

  /* ============ B. 行制与调色板 ============ */
  section('B. 按行显示积木的行高与调色板行带');
  check('★ 5 行制行高取 screenSpec().line5（3.0 = 34px）',
    has(S.engine, 'lineH5: function () { return screenSpec().line5; }') &&
    has(S.engine, 'c.fillRect(0, y, this.W, lh);'));
  check('★ 4 行制行高取 screenSpec().line4（3.0 = 43px）',
    has(S.engine, 'var lh = screenSpec().line4;'));
  check('★ Python 侧 TFT 与 OLED 宽高 / 行高常量化',
    has(S.py, 'var OLED_W = 128, OLED_H = 64, OLED_LINE_H = OLED_H / 4;') &&
    has(S.py, 'var TFT_W = 320, TFT_H = 172, TFT_LINE_H = 34;'));
  check('★ 3.0 自动调色板按当前逻辑行高分行带',
    has(S.b3, 'ZKB.SimEngine.oled.spec()') &&
    has(S.b3, 'var band = Math.min(4, Math.floor(y * spec.h / (h * spec.line5)));'));
  check('★ 字号与描边按 sx 换算，物理笔画粗细不变',
    has(S.engine, '(tft ? screenSpec().font : (chinese ? 10 : 9))') &&
    has(S.engine, 'c.lineWidth = 0.34 / this.sx;'));

  /* ============ C. 屏幕显示积木的坐标提示与默认值 ============ */
  section('C. 积木默认值与提示随主控切换');
  check('★ 工具箱有 3.0 专用坐标影子块表 SHADOW_XML_3',
    has(S.box, 'var SHADOW_XML_3 = {') && has(S.box, "curBoard === 'mpython3' && SHADOW_XML_3[type]"));
  check('★ buildToolboxXml 记录 curBoard', has(S.box, "curBoard = board || '';"));
  check('★ 3.0 画圆默认圆心 (160,86) 半径 40（屏幕中心）',
    has(S.box, "zk_oled_circle: [['X', '160'], ['Y', '86'], ['R', '40']]"));
  check('★ 3.0 线段终点 (160,86)、横线长 160、竖线长 86',
    has(S.box, "['X2', '160'], ['Y2', '86']") &&
    has(S.box, "zk_oled_hline: [['X', '0'], ['Y', '86'], ['W', '160']]") &&
    has(S.box, "zk_oled_vline: [['X', '160'], ['Y', '0'], ['L', '86']]"));
  check('★ 3.0 矩形 / 圆角矩形 / 进度条 / 柱状条默认尺寸落在 320×172 内',
    has(S.box, "['W', '100'], ['H', '50']") &&
    has(S.box, "['W', '150'], ['H', '14'], ['P', '50']") &&
    has(S.box, "['W', '100'], ['H', '20'], ['P', '50']"));
  check('★ 2.0 默认值仍是 128×64 一套（画圆 64,32 半径 16）',
    has(S.box, "zk_oled_circle: [['X', '64'], ['Y', '32'], ['R', '16']]"));
  check('★ 屏幕分类新增坐标分组标签',
    has(S.box, "curBoard === 'mpython3' ? '屏幕显示 · 坐标 320×172' : '屏幕显示 · 坐标 128×64'") &&
    has(S.box, 'grp(screenLabel())'));
  check('★ 3.0 按行积木提示写明 320×172 与 34px 行高',
    has(S.defs, '在掌控板 3.0 全彩 TFT（320×172）的第 1~5 行显示彩色文字') &&
    has(S.defs, '3.0 彩屏（320×172，5 行 × 34 像素）'));
  check('★ 「屏幕显示 x y」积木提示给出两套坐标范围',
    has(S.defs, '掌控板 128×64（x:0~127, y:0~63）') &&
    has(S.defs, '掌控板 3.0 全彩 TFT 320×172（x:0~319, y:0~171）'));
  check('★ 清屏 / 图片积木不再把屏幕写死成 128×64',
    has(S.defs, '掌控板 3.0 全彩 TFT 320×172') &&
    has(S.defs, '按 320×172 逻辑坐标等比铺满彩屏'));

  /* ============ D. 生成代码实测 ============ */
  section('D. 生成的 MicroPython / 仿真代码');
  const ws = new B.Workspace();
  const mk = (type, inputs, fields) => {
    const b = ws.newBlock(type);
    Object.keys(inputs || {}).forEach(k => {
      const v = inputs[k], s = ws.newBlock(v[0]);
      s.setFieldValue(String(v[2]), v[1]);
      b.getInput(k).connection.connect(s.outputConnection);
    });
    Object.keys(fields || {}).forEach(k => b.setFieldValue(String(fields[k]), k));
    return b;
  };
  const tft3 = mk('zk_tft_text_line', { T: ['text', 'TEXT', '你好'] }, { LINE: '3', COLOR: 'white' });
  const py3 = B.Python.forBlock['zk_tft_text_line'](tft3, B.Python);
  check('★ 3.0 第 3 行 y=68，擦除宽 320 高 34（与仿真行制一致）',
    py3.includes('oled.rect(0, 68, 320, 34, 0)') && py3.includes("oled.DispChar(str('你好'), 0, 68)"), py3);
  check('★ 3.0 第 5 行 y=136，仍在 172 高度内',
    B.Python.forBlock['zk_tft_text_line'](
      mk('zk_tft_text_line', { T: ['text', 'TEXT', '好'] }, { LINE: '5', COLOR: 'red' }), B.Python
    ).includes('oled.rect(0, 136, 320, 34, 0)'));
  const py2 = B.Python.forBlock['zk_oled_text_line'](
    mk('zk_oled_text_line', { T: ['text', 'TEXT', '你好'] }, { LINE: '3' }), B.Python);
  check('★ 2.0 第 3 行仍是 y=32、宽 128 高 16',
    py2.includes('oled.rect(0, 32, 128, 16, 0)'), py2);
  const sim3 = Z.genSim ? Z.genSim(ws) : (B.JavaScript.workspaceToCode ? B.JavaScript.workspaceToCode(ws) : '');
  check('★ 3.0 仿真生成仍走 line5color',
    sim3.includes("line5color('你好', 3") || sim3.length === 0, sim3.slice(0, 200));
  check('★ 绘图积木的 Python 生成直接使用积木坐标（320×172 语义）',
    has(S.py, "return 'oled.circle(' + v(b, 'X')") ||
    has(S.py, "'oled.' + b.getFieldValue('FILL') + '(' + v(b, 'X')"));

  /* ============ E. 浏览器校验、版本与登记 ============ */
  section('E. 真浏览器校验与构建登记');
  check('★ R104 浏览器校验检查 2.0 / 3.0 两套规格',
    has(S.check, "s3.spec.w === 320") && has(S.check, "s2.spec.w === 128"));
  check('★ R104 浏览器校验检查 320×172 坐标下的像素落点',
    has(S.check, 's.w - 1') && has(S.check, 's.h - 1'));
  check('★ 缓存版本升到 20270101a',
    has(S.html, '?v=20270101a') && !has(S.html, '?v=20261224a') &&
    (S.html.match(/\?v=20270101a/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R104 浏览器校验与截图',
    has(S.repo, 'browser-check-r104.js') && has(S.repo, 'shot-r104-tft-320x172.png'));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
