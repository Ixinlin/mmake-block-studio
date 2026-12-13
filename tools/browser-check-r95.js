/* ============================================================
 * browser-check-r95.js —— 真浏览器验证第九十五轮
 *
 *   node tools/browser-check-r95.js [网址]
 *
 *   1. 「清除第几行」积木与屏幕显示同色
 *   2. 硬件连线里心率血氧模块是矢量 SVG（非文字兜底）
 *   3. 板载传感器弹窗贴掌控板左侧、不遮挡（普通板 / 3.0 / 缩放后）
 *   4. 掌控板 3.0：A/B 键、PYTHON 金手指、麦克风 / 光敏传感器可点击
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

/* 面板与板子的几何关系 */
const GEO = () => {
  const pn = document.getElementById('sensor-panel').getBoundingClientRect();
  const bd = (document.querySelector('#sim-board-wrap .zk-board3') ||
    document.getElementById('b3-board') ||
    document.querySelector('#sim-board-wrap .zk-board')).getBoundingClientRect();
  const tb = document.querySelector('.blocklyToolboxDiv').getBoundingClientRect();
  return {
    panel: [pn.left, pn.top, pn.right, pn.bottom].map(Math.round),
    board: [bd.left, bd.top, bd.right, bd.bottom].map(Math.round),
    gap: Math.round(bd.left - pn.right),
    toolboxRight: Math.round(tb.right),
    overlap: !(pn.right <= bd.left || pn.left >= bd.right || pn.bottom <= bd.top || pn.top >= bd.bottom),
    open: !document.getElementById('sensor-panel').classList.contains('hidden')
  };
};

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  /* ================= 1. 积木颜色 ================= */
  console.log('\n【1. 屏幕显示积木颜色统一】');
  const colors = await page.evaluate(() => ({
    clear: new Blockly.Block(new Blockly.Workspace(), 'zk_oled_clear_line').getColour(),
    textLine: new Blockly.Block(new Blockly.Workspace(), 'zk_oled_text_line').getColour(),
    line5: new Blockly.Block(new Blockly.Workspace(), 'zk_oled_line5').getColour()
  }));
  check('★ 「清除第几行」= 屏幕显示文字 = 原有屏幕积木',
    colors.clear === colors.textLine && colors.clear === colors.line5, JSON.stringify(colors));
  check('★ 颜色为屏幕分类青绿 #0f9d8e', colors.clear === '#0f9d8e', colors.clear);

  /* ================= 2. 硬件连线矢量图 ================= */
  console.log('\n【2. 硬件连线：心率血氧模块矢量图】');
  await page.evaluate(() => ZKB.SimBoard.setDevices(['heartRate']));
  await page.waitForTimeout(300);
  await page.click('#btn-wire-lib');
  await page.waitForTimeout(500);
  const wire = await page.evaluate(() => {
    const part = document.querySelector('.wl-part[data-dev="heartRate"]');
    const svg = part && part.querySelector('.wl-part-in svg');
    return {
      part: !!part, svg: !!svg,
      vb: svg ? svg.getAttribute('viewBox') : '',
      ellipses: svg ? svg.querySelectorAll('ellipse').length : 0,
      pins: svg ? svg.querySelectorAll('[fill="#c9a23c"] rect').length : 0,
      fallback: !!(part && part.querySelector('.hw-fallback')),
      box: svg ? [Math.round(svg.getBoundingClientRect().width), Math.round(svg.getBoundingClientRect().height)] : []
    };
  });
  check('★ 显示 SVG 矢量缩略图而非文字兜底', wire.part && wire.svg && !wire.fallback,
    JSON.stringify(wire));
  check('★ 矢量图含感应椭圆与 4Pin 金手指', wire.ellipses >= 2 && wire.pins === 4,
    JSON.stringify(wire));
  check('★ SVG 实际渲染出尺寸', wire.box[0] > 20 && wire.box[1] > 20, JSON.stringify(wire.box));
  await page.locator('.wl-part[data-dev="heartRate"]').screenshot({ path: path.join(DOCS, 'shot-r95-heart-wire.png') });
  await page.evaluate(() => { const d = document.getElementById('wire-lib-mask'); if (d) d.classList.add('hidden'); });
  await page.locator('#wire-lib-dlg').evaluate(e => { if (e && e.classList) e.classList.add('hidden'); }).catch(() => {});
  /* 硬件连接弹窗可能用别的 id，统一用 Escape / 关闭按钮 */
  const closeBtn = page.locator('#wire-lib-close, .wl-close, #wl-close').first();
  if (await closeBtn.count()) await closeBtn.click().catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(250);

  /* ================= 3. 传感器面板贴板左侧 ================= */
  console.log('\n【3. 板载传感器弹窗贴板左侧且不遮挡】');
  await page.evaluate(() => ZKB.SimBoard.openSensorPanel('sound'));
  await page.waitForTimeout(300);
  const g1 = await page.evaluate(GEO);
  check('★ 普通掌控板：面板紧贴板子左缘（间隙 8~14px）',
    g1.open && g1.gap >= 8 && g1.gap <= 14 && !g1.overlap, JSON.stringify(g1));
  check('★ 面板不盖住工具箱', g1.panel[0] >= g1.toolboxRight, JSON.stringify(g1));
  await page.screenshot({ path: path.join(DOCS, 'shot-r95-panel-mpython2.png') });

  await page.click('#btn-board-switch');
  await page.click('#board-switch-menu [data-board="mpython3"]');
  await page.waitForTimeout(450);
  /* 第九十七轮起默认 3D 模型；本节验证产品图热区，显式切回照片模式 */
  await page.click('#b3-photo');
  await page.waitForTimeout(300);
  const g2 = await page.evaluate(GEO);
  check('★ 切到 3.0 后重新贴板（间隙 8~14px、不重叠）',
    g2.open && g2.gap >= 8 && g2.gap <= 14 && !g2.overlap, JSON.stringify(g2));
  await page.screenshot({ path: path.join(DOCS, 'shot-r95-panel-board3.png') });

  /* 缩放窗口后仍贴板 */
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(400);
  const g3 = await page.evaluate(GEO);
  check('★ 窗口缩放后仍贴板且不遮挡',
    g3.gap >= 6 && g3.gap <= 16 && !g3.overlap, JSON.stringify(g3));
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.waitForTimeout(400);

  /* ================= 4. 掌控板 3.0 点击热区 ================= */
  console.log('\n【4. 掌控板 3.0：按键 / 金手指 / 传感器】');
  await page.evaluate(() => {
    document.getElementById('sensor-panel').classList.add('hidden');
    window.__ev = [];
    ['buttonA', 'buttonB', 'touchP', 'touchY', 'touchT', 'touchH', 'touchO', 'touchN']
      .forEach(k => ZKB.bus.on(k, () => window.__ev.push(k)));
  });
  const hotCount = await page.evaluate(() => ({
    a: !!document.querySelector('.b3-a'), b: !!document.querySelector('.b3-b'),
    mic: document.querySelectorAll('.b3-hot[data-k="sound"]').length,
    light: document.querySelectorAll('.b3-hot[data-k="light"]').length,
    pads: document.querySelectorAll('.zk-board3 .b3-touch').length
  }));
  check('★ A/B 按键、4 个麦克风孔、1 个光敏、6 个金手指热区齐备',
    hotCount.a && hotCount.b && hotCount.mic === 4 && hotCount.light === 1 &&
    hotCount.pads === 6, JSON.stringify(hotCount));

  await page.locator('.b3-a').click();
  await page.locator('.b3-b').click();
  const pads = page.locator('.zk-board3 .b3-touch');
  for (let i = 0; i < 6; i++) await pads.nth(i).click();
  const ev = await page.evaluate(() => window.__ev);
  check('★ 点 A / B 按键触发 buttonA / buttonB', ev.indexOf('buttonA') >= 0 && ev.indexOf('buttonB') >= 0,
    JSON.stringify(ev));
  check('★ 点 PYTHON 六个金手指分别触发 touchP…touchN',
    ['touchP', 'touchY', 'touchT', 'touchH', 'touchO', 'touchN'].every(k => ev.indexOf(k) >= 0),
    JSON.stringify(ev));

  /* 按下高亮 */
  await page.locator('.b3-a').dispatchEvent('mousedown');
  const pressed = await page.evaluate(() => document.querySelector('.b3-a').classList.contains('pressed'));
  await page.evaluate(() => document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })));
  check('★ 按下时有高亮反馈，松手清除',
    pressed && !(await page.evaluate(() => document.querySelector('.b3-a').classList.contains('pressed'))));

  /* 麦克风 / 光敏点击弹窗 */
  await page.locator('.zk-board3 .b3-mic').click();
  await page.waitForTimeout(220);
  const micOpen = await page.evaluate(() => ({
    open: !document.getElementById('sensor-panel').classList.contains('hidden'),
    focus: document.activeElement && document.activeElement.id
  }));
  check('★ 点麦克风圆孔弹出板载传感器弹窗并聚焦麦克风滑杆',
    micOpen.open && micOpen.focus === 'sp-sound', JSON.stringify(micOpen));
  const g4 = await page.evaluate(GEO);
  check('★ 从 3.0 热区唤起时弹窗仍贴板左侧', g4.gap >= 8 && g4.gap <= 14 && !g4.overlap,
    JSON.stringify(g4));

  await page.evaluate(() => document.getElementById('sensor-panel').classList.add('hidden'));
  await page.locator('.zk-board3 .b3-light').click();
  await page.waitForTimeout(220);
  const lightOpen = await page.evaluate(() => ({
    open: !document.getElementById('sensor-panel').classList.contains('hidden'),
    focus: document.activeElement && document.activeElement.id
  }));
  check('★ 点光敏传感器弹出弹窗并聚焦光线滑杆',
    lightOpen.open && lightOpen.focus === 'sp-light', JSON.stringify(lightOpen));
  await page.locator('#sim-board-wrap .zk-board3').screenshot({ path: path.join(DOCS, 'shot-r95-board3-hot.png') });
  await page.screenshot({ path: path.join(DOCS, 'shot-r95-final.png') });

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
