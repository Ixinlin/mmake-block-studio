/* ============================================================
 * browser-check-r98.js —— 真浏览器验证第九十八轮
 *
 *   node tools/browser-check-r98.js [网址]
 *
 *   1. 默认掌控板正面、充电口无多余竖线
 *   2. 麦克风 / 光线感应区同尺寸水平对齐，点击弹传感器面板
 *   3. 掌控板 3.0 的 2D 功能标注
 *   4. 3.0 屏幕显示彩色画面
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
  await page.waitForFunction(() => window.ZKB && window.ZKB.Board3D && window.ZKB.SimBoard,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  /* ================= 1. 默认正面 / 充电口 ================= */
  console.log('\n【1. 默认掌控板正面与充电接口】');
  const def = await page.evaluate(() => ({
    main: ZKB.SimBoard.getMainBoard(),
    flipped: document.getElementById('b3-board').classList.contains('flipped'),
    lines: document.querySelectorAll('#b3-front svg rect[x="176"][y="6"],' +
      '#b3-front svg rect[x="176"][y="22"],' +
      '#b3-front svg rect[x="228"][y="6"],' +
      '#b3-front svg rect[x="228"][y="22"]').length,
    typec: document.querySelectorAll('#b3-front rect[x="168"][y="0"]').length
  }));
  check('★ 默认显示掌控板正面、未翻面', def.main === 'mpython2' && !def.flipped, JSON.stringify(def));
  check('★ 充电接口保留，但两侧多余竖向虚线已移除',
    def.typec === 1 && def.lines === 0, JSON.stringify(def));

  /* ================= 2. 传感器感应区 ================= */
  console.log('\n【2. 麦克风与光线传感器感应区】');
  await page.click('#b3-v-2d');
  await page.waitForTimeout(300);
  const areas = await page.evaluate(() => Array.from(
    document.querySelectorAll('#b3-front .b3-pressable[data-act="sensor"]')).map(g => {
      const r = g.querySelector('rect[fill="transparent"]');
      const b = r.getBoundingClientRect();
      return { k: g.getAttribute('data-k'), x: +r.getAttribute('x'), y: +r.getAttribute('y'),
        w: +r.getAttribute('width'), h: +r.getAttribute('height'),
        screenY: Math.round(b.top + b.height / 2) };
    }));
  const mic = areas.filter(a => a.k === 'sound')[0];
  const light = areas.filter(a => a.k === 'light')[0];
  check('★ 两块感应区均为 48×64、同一 y 坐标',
    !!mic && !!light && mic.w === 48 && mic.h === 64 && light.w === 48 && light.h === 64 &&
    mic.y === light.y && mic.x === 10 && light.x === 362, JSON.stringify(areas));
  check('★ 屏幕上水平对齐（中心 y 相差不超过 2px）',
    !!mic && !!light && Math.abs(mic.screenY - light.screenY) <= 2, JSON.stringify(areas));
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r98-board2-front.png') });

  await page.evaluate(() => document.getElementById('sensor-panel').classList.add('hidden'));
  await page.click('#b3-front .b3-pressable[data-k="sound"]');
  await page.waitForTimeout(220);
  check('★ 点麦克风弹出板载传感器面板', await page.evaluate(() =>
    !document.getElementById('sensor-panel').classList.contains('hidden')));
  await page.evaluate(() => document.getElementById('sensor-panel').classList.add('hidden'));
  await page.click('#b3-front .b3-pressable[data-k="light"]');
  await page.waitForTimeout(220);
  check('★ 点光线传感器也弹出同一面板', await page.evaluate(() =>
    !document.getElementById('sensor-panel').classList.contains('hidden')));
  await page.evaluate(() => document.getElementById('sensor-panel').classList.add('hidden'));

  /* ================= 3. 3.0 的 2D 功能标注 ================= */
  console.log('\n【3. 掌控板 3.0 的 2D 功能标注】');
  await page.click('#btn-board-switch');
  await page.click('#board-switch-menu [data-board="mpython3"]');
  await page.waitForTimeout(500);
  const labels = await page.evaluate(() => Array.from(
    document.querySelectorAll('#b3-pins .b3-pin-label')).map(e => e.textContent.trim()));
  check('★ 2D 视图有 9 处功能标注', labels.length === 9, labels.join('|'));
  ['TYPE-C 充电口', '按键 A', '按键 B', 'RGB LED', '麦克风 1', '麦克风 2',
    '光敏传感器', 'PYTHON 触摸键'].forEach(t =>
    check('★ 标注：' + t, labels.indexOf(t) >= 0, labels.join('|')));
  /* 第九十九轮把「TFT 彩屏」细化成「全彩 TFT 320x172」，两种写法都兼容 */
  check('★ 标注：TFT 彩屏 / 全彩 TFT 320x172',
    labels.some(t => t === 'TFT 彩屏' || t === '全彩 TFT 320x172'), labels.join('|'));
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r98-board3-2d.png') });

  /* ================= 4. 3.0 彩色屏幕 ================= */
  console.log('\n【4. 掌控板 3.0 彩色画面】');
  const colors = await page.evaluate(() => {
    const cv = document.getElementById('b3-oled');
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    /* 上下各画一条白条，覆盖不同彩色带 */
    c.fillStyle = '#fff';
    c.fillRect(20, 10, 60, 10);
    c.fillRect(20, 100, 60, 10);
    ZKB.Board3D.syncOLED();
    const px = (x, y) => Array.from(c.getImageData(x, y, 1, 1).data).slice(0, 3);
    return { top: px(30, 15), bottom: px(30, 105), bg: px(5, 60) };
  });
  check('★ 屏幕底色变成深蓝（不再是纯黑）',
    colors.bg[0] === 8 && colors.bg[1] === 14 && colors.bg[2] === 26, JSON.stringify(colors));
  check('★ 上下白条映射成不同颜色（彩色画面）',
    colors.top.join(',') !== colors.bottom.join(',') &&
    colors.top.some((v, i) => v !== colors.top[(i + 1) % 3]), JSON.stringify(colors));
  await page.locator('#b3-oled').screenshot({ path: path.join(DOCS, 'shot-r98-color-screen.png') });

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
