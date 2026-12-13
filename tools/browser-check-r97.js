/* ============================================================
 * browser-check-r97.js —— 真浏览器验证第九十七轮
 *
 *   node tools/browser-check-r97.js [网址]
 *
 *   1. 掌控板 3.0 默认显示 3D 立体模型（正 / 反面）
 *   2. RGB 灯光效果（红绿蓝 + 亮度 0 熄灭）+ OLED 屏幕发光
 *   3. A/B、PYTHON 金手指、麦克风 / 光敏热区仍可点击
 *   4. 立体模型 ↔ 官方产品图 双向切换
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

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.ZKB.Board3D,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  /* ================= 1. 3D 模型 ================= */
  console.log('\n【1. 掌控板 3.0 的 3D 立体模型】');
  await page.click('#btn-board-switch');
  await page.click('#board-switch-menu [data-board="mpython3"]');
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => ({
    main: ZKB.SimBoard.getMainBoard(), mode: ZKB.SimBoard.getBoard3Mode(),
    model: ZKB.Board3D.getMainBoard(),
    b3: !!document.getElementById('b3-board'),
    photo: !!document.querySelector('.zk-board3'),
    scene3: !!document.querySelector('#b3-scene.model3'),
    edgeHidden: (() => { const e = document.querySelector('#b3-scene .b3-edge');
      return e ? getComputedStyle(e).display === 'none' : null; })(),
    rgb: [0, 1, 2].map(i => !!document.getElementById('b3-rgb-' + i)),
    oled: !!document.getElementById('b3-oled'),
    touch: document.querySelectorAll('#b3-board [data-act="touch"]').length,
    mic: document.querySelectorAll('#b3-board [data-k="sound"]').length,
    light: document.querySelectorAll('#b3-board [data-k="light"]').length,
    photoBtn: !!document.getElementById('b3-photo')
  }));
  check('★ 切到 3.0 后默认显示立体模型（不是产品图）',
    m.main === 'mpython3' && m.mode === '3d' && m.model === 'mpython3' && m.b3 && !m.photo,
    JSON.stringify(m));
  check('★ 3.0 场景标记生效、厚度边不横穿元件', m.scene3 && m.edgeHidden, JSON.stringify(m));
  check('★ 三颗 RGB 灯 + OLED 画布齐备', m.rgb.every(Boolean) && m.oled, JSON.stringify(m));
  check('★ A/B、6 个金手指、左右麦克风、光敏都有热区',
    m.touch === 6 && m.mic === 2 && m.light === 1 && m.photoBtn, JSON.stringify(m));

  /* ================= 2. 灯光效果 ================= */
  console.log('\n【2. RGB 灯光与屏幕发光】');
  await page.evaluate(() => {
    document.getElementById('sensor-panel').classList.add('hidden');
    ZKB.state.rgb.dots = [[255, 60, 40], [40, 255, 90], [60, 120, 255]];
    ZKB.state.rgb.brightness = 0.9;
    ZKB.SimBoard.refreshRGB();
  });
  await page.waitForTimeout(200);
  const lit = await page.evaluate(() => [0, 1, 2].map(i => ({
    fill: document.getElementById('b3-rgb-' + i).getAttribute('fill'),
    halo: +document.getElementById('b3-rgb-' + i + '-halo').getAttribute('opacity')
  })));
  check('★ 三颗灯珠按状态发不同颜色的光',
    lit.every(x => x.fill.indexOf('rgb(') === 0 && x.halo > 0.5), JSON.stringify(lit));
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r97-board3-3d.png') });

  await page.evaluate(() => {
    ZKB.state.rgb.brightness = 0;
    ZKB.SimBoard.refreshRGB();
  });
  const dark = await page.evaluate(() => [0, 1, 2].map(i =>
    +document.getElementById('b3-rgb-' + i + '-halo').getAttribute('opacity')));
  check('★ 亮度 0 时灯珠熄灭', dark.every(v => v === 0), JSON.stringify(dark));

  const glow = await page.evaluate(() => {
    const cv = document.getElementById('b3-oled');
    ZKB.state.oledLive = true;
    ZKB.Board3D.syncOLED();
    const on = cv.classList.contains('glowing');
    ZKB.state.oledLive = false;
    ZKB.Board3D.syncOLED();
    return { on, off: cv.classList.contains('glowing') };
  });
  check('★ 屏幕显示内容时有柔光、清空后熄灭', glow.on && !glow.off, JSON.stringify(glow));

  /* ================= 3. 点击交互 ================= */
  console.log('\n【3. 3D 模型的点击热区】');
  await page.evaluate(() => {
    window.__ev = [];
    ['buttonA', 'buttonB', 'touchP', 'touchN'].forEach(k => ZKB.bus.on(k, () => window.__ev.push(k)));
  });
  await page.click('#b3-board [data-act="btn"][data-key="A"]');
  await page.click('#b3-board [data-act="btn"][data-key="B"]');
  const pads = page.locator('#b3-board [data-act="touch"]');
  await pads.first().click();
  await pads.last().click();
  const ev = await page.evaluate(() => window.__ev);
  check('★ 3D 板上 A/B 与金手指点击有效',
    ['buttonA', 'buttonB', 'touchP', 'touchN'].every(k => ev.indexOf(k) >= 0), JSON.stringify(ev));

  await page.click('#b3-board [data-k="sound"]');
  await page.waitForTimeout(200);
  check('★ 点 3D 板麦克风弹出传感器面板', await page.evaluate(() =>
    !document.getElementById('sensor-panel').classList.contains('hidden')));
  await page.evaluate(() => document.getElementById('sensor-panel').classList.add('hidden'));

  /* ================= 4. 翻面与产品图切换 ================= */
  console.log('\n【4. 翻面与产品图切换】');
  await page.click('#b3-flip');
  await page.waitForTimeout(600);
  check('★ 可翻到 3.0 背面并显示 ESP32-S3 丝印', await page.evaluate(() =>
    document.getElementById('b3-back').textContent.indexOf('ESP32-S3') >= 0 &&
    document.getElementById('b3-board').classList.contains('flipped')));
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r97-board3-back.png') });
  await page.click('#b3-flip');
  await page.waitForTimeout(600);

  await page.click('#b3-photo');
  await page.waitForTimeout(350);
  check('★ 可从 3D 模型切回官方产品图', await page.evaluate(() =>
    ZKB.SimBoard.getBoard3Mode() === 'photo' && !!document.querySelector('.zk-board3') &&
    !!document.getElementById('btn-board-model')));
  await page.click('#btn-board-model');
  await page.waitForTimeout(350);
  check('★ 可从产品图再切回 3D 模型', await page.evaluate(() =>
    ZKB.SimBoard.getBoard3Mode() === '3d' && !!document.getElementById('b3-board')));

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
