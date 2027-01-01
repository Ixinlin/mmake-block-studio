/* ============================================================
 * browser-check-r102.js —— 真浏览器验证第一百零二轮
 *
 *   node tools/browser-check-r102.js [网址]
 *
 *   问题：主控切到掌控板 3.0 后，积木「屏幕显示 … 颜色 白」在主控板
 *         彩屏上显示成红/橙/绿/蓝/紫（第五行还是紫色）。
 *   根因：R98 的 colorize3Screen 自动调色板把灰白像素按 5 个行带染色，
 *         白色文字 #ffffff 也是灰白像素，被强行覆盖。
 *   本轮：积木显式选过文字颜色后进入「所见即所得」模式，调色板让位。
 *
 *   1. 用真实积木搭 5 行白色，检查 5 行都是白字、无调色板色
 *   2. 8 种颜色下拉逐色上屏，颜色与积木一致
 *   3. 「设置文字颜色 白」+ 普通文字也不被染色
 *   4. 清屏 / 清行 / 新一轮运行能复位模式，旧式自动调色板仍可用
 *   5. 素材库彩图直通不受影响；输出本轮截图到 docs/
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const DOCS = path.join(ROOT, 'docs');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}

/* 页面内通用像素统计：按 5 行带（画布 256×128，1 行 = 24 物理像素） */
const SCREEN_PROBE = `
  (function () {
    var cv = document.getElementById('b3-oled');
    var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    var w = cv.width, h = cv.height;
    var palette = [[255,105,120],[255,190,90],[130,235,150],[95,195,255],[175,135,255]];
    var bands = [];
    for (var n = 0; n < 5; n++) bands.push({ bright: 0, gray: 0, palette: 0, white: 0 });
    var hits = {};
    for (var i = 0; i < d.length; i += 4) {
      var R = d[i], G = d[i + 1], B = d[i + 2];
      if (R + G + B < 300) continue;
      var y = Math.floor((i / 4) / w);
      /* 与 colorize3Screen 一致：按逻辑 12px 行高划分，避免相邻行抗锯齿串带 */
      var band = Math.min(4, Math.floor(y * 64 / (h * 12)));
      var b = bands[band];
      b.bright++;
      if (Math.abs(R - G) < 14 && Math.abs(G - B) < 14) b.gray++;
      if (R > 235 && G > 235 && B > 235) b.white++;
      if (palette.some(function (p) { return R === p[0] && G === p[1] && B === p[2]; })) b.palette++;
      var key = R + ',' + G + ',' + B;
      hits[key] = (hits[key] || 0) + 1;
    }
    var top = Object.keys(hits).sort(function (a, c) { return hits[c] - hits[a]; }).slice(0, 3);
    return { bands: bands, top: top, mode: !!(ZKB.state && ZKB.state.tftColorMode),
      lines: (ZKB.state && ZKB.state.tftLineColors || []).slice(),
      image: !!(ZKB.state && ZKB.state.colorImageMode) };
  })()
`;

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.Board3D && window.ZKB.SimBoard &&
    window.Blockly && window.Blockly.getMainWorkspace, null, { timeout: 60000 });
  await page.waitForTimeout(1400);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);
  const probe = () => page.evaluate(SCREEN_PROBE);

  /* ================= 1. 用真实积木复现用户场景 ================= */
  console.log('\n【1. 掌控板 3.0：5 行积木都选「白」】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython3'));
  await page.waitForTimeout(500);
  check('★ 当前主控为掌控板 3.0',
    await page.evaluate(() => ZKB.SimBoard.getMainBoard()) === 'mpython3');
  const xml3 = await page.evaluate(() => ZKB.buildToolboxXml([], 'mpython3'));
  check('★ 屏幕分类确实是 1~5 行彩屏积木',
    xml3.includes('zk_tft_text_line') && !xml3.includes('zk_oled_text_line'));

  const built = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    ws.clear();
    for (let i = 1; i <= 5; i++) {
      const b = ws.newBlock('zk_tft_text_line');
      const t = ws.newBlock('text');
      t.setFieldValue('你好', 'TEXT');
      b.getInput('T').connection.connect(t.outputConnection);
      b.setFieldValue(String(i), 'LINE');
      b.setFieldValue('white', 'COLOR');
      b.initSvg(); b.render();
      b.moveBy(30, i * 70);
    }
    return { count: ws.getAllBlocks(false).filter(b => b.type === 'zk_tft_text_line').length,
      code: ZKB.genSim(ws) };
  });
  check('★ 搭出 5 块「屏幕显示 你好 在第 N 行 颜色 白」', built.count === 5, built.count);
  check('★ 生成代码里 5 次 line5color 均为 white',
    (built.code.match(/S\.oled\.line5color\(/g) || []).length === 5 &&
    (built.code.match(/"white"\)/g) || []).length === 5, built.code.slice(0, 300));

  await page.evaluate(() => ZKB.SimEngine.run(Blockly.getMainWorkspace()));
  await page.waitForTimeout(500);
  const white = await probe();
  check('★ 5 行都真的画出了亮色文字', white.bands.every(b => b.bright > 100),
    JSON.stringify(white.bands));
  check('★ ★ 5 行文字全部保持灰白（白色），不再被染成红橙绿蓝紫',
    white.bands.every(b => b.gray === b.bright && b.palette === 0), JSON.stringify(white.bands));
  check('★ 画面里存在纯白 #ffffff 像素', white.bands.some(b => b.white > 100),
    JSON.stringify(white.bands));
  check('★ 已进入显式颜色模式，5 行颜色记录都是 white',
    white.mode === true && white.lines.join(',') === 'white,white,white,white,white',
    JSON.stringify(white.lines));
  await page.locator('#b3-oled').screenshot({ path: path.join(DOCS, 'shot-r102-white-5lines.png') });
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r102-board.png') });

  /* ================= 2. 8 种颜色逐一核对 ================= */
  console.log('\n【2. 颜色下拉 8 色与屏幕逐色一致】');
  const COLORS = {
    white: [255, 255, 255], red: [255, 85, 85], orange: [255, 154, 60],
    yellow: [255, 255, 85], green: [85, 255, 85], cyan: [85, 255, 255],
    blue: [85, 85, 255], magenta: [255, 85, 255]
  };
  const colorResults = await page.evaluate((C) => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    const out = {};
    Object.keys(C).forEach(col => {
      o.clear();
      o.line5color('你好', 3, true, col);
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      const t = C[col];
      let bright = 0, near = 0, gray = 0, exact = 0, pal = 0;
      for (let i = 0; i < d.length; i += 4) {
        const R = d[i], G = d[i + 1], B = d[i + 2];
        if (R + G + B < 300) continue;
        bright++;
        const dist = Math.max(Math.abs(R - t[0]), Math.abs(G - t[1]), Math.abs(B - t[2]));
        if (dist <= 45) near++;
        if (dist === 0) exact++;
        if (Math.abs(R - G) < 14 && Math.abs(G - B) < 14) gray++;
        if (R === 255 && G === 105 && B === 120 || R === 130 && G === 235 && B === 150 ||
            R === 95 && G === 195 && B === 255 || R === 175 && G === 135 && B === 255 ||
            R === 255 && G === 190 && B === 90) pal++;
      }
      out[col] = { bright, near, exact, gray, pal };
    });
    /* 留一张 5 行 5 色的直观截图 */
    const five = ['white', 'red', 'orange', 'cyan', 'magenta'];
    o.clear();
    five.forEach((c, i) => o.line5color('你好', i + 1, true, c));
    return out;
  }, COLORS);
  Object.keys(COLORS).forEach(col => {
    const r = colorResults[col];
    check('★ 颜色「' + col + '」上屏像素与积木一致（含纯色像素、无调色板色）',
      r.exact > 20 && r.near > 80 && r.pal === 0, JSON.stringify(r));
  });
  const mixed = await probe();
  /* 3.0 文字有一圈同色描边（保横笔画），相邻行首会有少量抗锯齿像素串带，
     故按 95% 判定，同时严格要求 0 个自动调色板像素。 */
  check('★ 混合 5 色时白色行仍为灰白、其余行不出现自动调色',
    mixed.bands[0].gray / mixed.bands[0].bright > 0.95 &&
    mixed.bands.every(b => b.palette === 0), JSON.stringify(mixed.bands));
  await page.locator('#b3-oled').screenshot({ path: path.join(DOCS, 'shot-r102-colors.png') });

  /* ================= 3. 旧「设置文字颜色」积木也修好 ================= */
  console.log('\n【3. 设置文字颜色 / 带颜色文字积木】');
  const legacyColor = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled;
    o.clear();
    o.setTextColor('white');
    o.text('白色文字', 0, 0, true);
    o.show();
    const cv = document.getElementById('b3-oled');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let gray = 0, pal = 0, bright = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i], G = d[i + 1], B = d[i + 2];
      if (R + G + B < 300) continue;
      bright++;
      if (Math.abs(R - G) < 14 && Math.abs(G - B) < 14) gray++;
      if (R === 255 && G === 105 && B === 120 || R === 255 && G === 190 && B === 90) pal++;
    }
    return { bright, gray, pal, mode: ZKB.state.tftColorMode };
  });
  check('★ 「设置文字颜色 白」后文字仍是白色',
    legacyColor.bright > 100 && legacyColor.gray === legacyColor.bright && legacyColor.pal === 0,
    JSON.stringify(legacyColor));
  check('★ 文字颜色积木同样登记显式颜色模式', legacyColor.mode === true);

  /* ================= 4. 复位与旧行为兼容 ================= */
  console.log('\n【4. 清屏 / 清行 / 重新运行后的模式复位】');
  const reset = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled;
    o.clear();
    const afterClear = { mode: ZKB.state.tftColorMode, lines: ZKB.state.tftLineColors.slice() };
    o.line5color('A', 1, false, 'white');
    o.line5color('B', 2, false, 'red');
    o.clearLine5(1);
    const afterLine = ZKB.state.tftLineColors.slice();
    o.clear();
    /* 旧式黑白绘制：R98 的自动调色板应重新生效 */
    const cv = document.getElementById('b3-oled');
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#fff'; c.fillRect(20, 10, 60, 10); c.fillRect(20, 100, 60, 10);
    ZKB.Board3D.syncOLED();
    const px = (x, y) => Array.from(c.getImageData(x, y, 1, 1).data).slice(0, 3);
    return { afterClear, afterLine, mode: ZKB.state.tftColorMode,
      top: px(30, 15), bottom: px(30, 105), bg: px(5, 60) };
  });
  check('★ 清屏复位显式颜色模式与 5 行记录',
    reset.afterClear.mode === false && reset.afterClear.lines.every(x => x === null),
    JSON.stringify(reset.afterClear));
  check('★ 清除第 1 行只清掉该行颜色记录',
    reset.afterLine.join(',') === ',red,,,' , JSON.stringify(reset.afterLine));
  check('★ 没有颜色积木时，R98 自动调色板仍能出彩色画面',
    reset.top.join(',') !== reset.bottom.join(',') && reset.top[0] !== reset.top[1] &&
    reset.bg.join(',') === '8,14,26', JSON.stringify(reset));
  check('★ 自动调色板生效时显式颜色模式为关', reset.mode === false);

  /* ================= 5. 素材库彩图直通 ================= */
  console.log('\n【5. 素材库彩色图片不受影响】');
  const img = await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 32; cv.height = 16;
    const c = cv.getContext('2d');
    c.fillStyle = '#ff3333'; c.fillRect(0, 0, 32, 16);
    const url = cv.toDataURL('image/png');
    ZKB.SimEngine.oled.clear();
    ZKB.SimEngine.oled.colorImage(url);
    await new Promise(r => setTimeout(r, 350));
    const b = document.getElementById('b3-oled');
    const d = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
    let red = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i] > 200 && d[i + 1] < 100 && d[i + 2] < 100) red++;
    return { red, image: ZKB.state.colorImageMode, mode: ZKB.state.tftColorMode };
  });
  check('★ 真彩图片仍整屏直通、未被调色板改写', img.red > 1000 && img.image === true,
    JSON.stringify(img));
  check('★ 彩图模式不误开显式文字颜色模式', img.mode === false);

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('截图：docs/shot-r102-white-5lines.png / shot-r102-colors.png / shot-r102-board.png');
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
