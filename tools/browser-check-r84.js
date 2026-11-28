/* ============================================================
 * browser-check-r84.js —— 真浏览器验证第八十四轮（圆角矩形 logo）
 *
 *   node tools/browser-check-r84.js [网址]
 *
 *   1. 桌面：卡片计算样式、圆角、渐变、投影、图片加载、顶栏不溢出
 *   2. hover 反馈与截图
 *   3. 手机竖屏：卡片收敛到 32px、不遮挡右侧按钮
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_LOGO = path.join(ROOT, 'docs', 'shot-r84-logo.png');
const SHOT_MOBILE = path.join(ROOT, 'docs', 'shot-r84-logo-mobile.png');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 320) : '')); }
}

async function readBrand(page) {
  return page.evaluate(() => {
    const box = document.querySelector('.brand-logo-box');
    const img = document.querySelector('.brand img');
    const bar = document.getElementById('topbar');
    if (!box || !img || !bar) return null;
    const cs = getComputedStyle(box), ci = getComputedStyle(img);
    const r = box.getBoundingClientRect(), br = bar.getBoundingClientRect();
    const next = document.querySelector('#topbar .tb-group');
    const nr = next ? next.getBoundingClientRect() : null;
    return {
      radius: cs.borderRadius, bg: cs.backgroundImage, shadow: cs.boxShadow,
      display: cs.display, padding: cs.padding, overflow: cs.overflow,
      cssW: cs.width, cssH: cs.height,
      w: Math.round(r.width), h: Math.round(r.height),
      imgRadius: ci.borderRadius, imgBg: ci.backgroundColor, imgFit: ci.objectFit,
      loaded: !!(img.complete && img.naturalWidth > 0),
      src: img.getAttribute('src'),
      inBar: r.top >= br.top - 0.5 && r.bottom <= br.bottom + 0.5,
      noOverlap: !nr || r.right <= nr.left + 0.5,
      text: document.querySelector('.brand-text strong').textContent.trim()
    };
  });
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  /* ================= 1. 桌面计算样式 ================= */
  console.log('\n【1. 桌面：圆角矩形卡片】');
  const b = await readBrand(page);
  check('★ 卡片存在且为 40×40 圆角矩形', !!b && b.cssW === '40px' && b.cssH === '40px' &&
    b.radius === '12px', JSON.stringify(b && { w: b.cssW, h: b.cssH, radius: b.radius }));
  check('★ 背景为青绿渐变', !!b && /linear-gradient/.test(b.bg) && /43, 208, 182|rgb\(42, 208, 182\)/.test(b.bg),
    b && b.bg);
  /* flex 子项的 inline-flex 会被浏览器规范化为 flex（CSS blockify），两者都接受 */
  check('★ 有投影、2px 内边距、flex 居中、圆角裁切',
    !!b && b.shadow !== 'none' && b.padding === '2px' &&
    (b.display === 'inline-flex' || b.display === 'flex') && b.overflow === 'hidden',
    b && JSON.stringify({ shadow: b.shadow, padding: b.padding, display: b.display, overflow: b.overflow }));
  check('★ 内芯图片为白色 9px 圆角、等比缩放',
    !!b && b.imgRadius === '9px' && /255, 255, 255/.test(b.imgBg) && b.imgFit === 'contain',
    b && JSON.stringify({ r: b.imgRadius, bg: b.imgBg, fit: b.imgFit }));
  check('★ logo 图片加载成功且仍是 assets/Mmake.png',
    !!b && b.loaded && /assets\/Mmake\.png/.test(b.src), b && JSON.stringify({ loaded: b.loaded, src: b.src }));
  check('★ 品牌文字保持 Mmake图形化编程', !!b && b.text === 'Mmake图形化编程', b && b.text);
  check('★ 卡片完整落在顶栏内，不遮挡右侧按钮', !!b && b.inBar && b.noOverlap,
    b && JSON.stringify({ inBar: b.inBar, noOverlap: b.noOverlap }));

  /* ================= 2. hover 与截图 ================= */
  console.log('\n【2. hover 反馈与截图】');
  const before = await page.evaluate(() => getComputedStyle(document.querySelector('.brand-logo-box')).transform);
  await page.hover('.brand-logo-box');
  await page.waitForTimeout(320);
  const after = await page.evaluate(() => getComputedStyle(document.querySelector('.brand-logo-box')).transform);
  check('★ 鼠标悬停时卡片有抬起位移', before !== after && after !== 'none',
    JSON.stringify({ before, after }));
  await page.mouse.move(700, 500);
  await page.waitForTimeout(260);
  await page.screenshot({ path: SHOT_LOGO, clip: { x: 0, y: 0, width: 460, height: 58 } });
  check('★ 桌面 logo 特写截图已生成', require('fs').existsSync(SHOT_LOGO));

  /* ================= 3. 手机竖屏 ================= */
  console.log('\n【3. 手机竖屏适配】');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(420);
  const m = await readBrand(page);
  /* 手机端 #app 有整体 zoom，getBoundingClientRect 会带上缩放，
     尺寸以 computed style 为准，另确认实际占位不超过顶栏 */
  /* Chromium 在 zoom 下会把 computed width 算成 31.9922px 这类近似值，用容差判断 */
  check('★ 窄屏卡片收敛为 32×32 / radius 10px',
    !!m && Math.abs(parseFloat(m.cssW) - 32) < 0.2 &&
    Math.abs(parseFloat(m.cssH) - 32) < 0.2 &&
    m.radius === '10px' && m.w <= 32,
    m && JSON.stringify({ cssW: m.cssW, cssH: m.cssH, radius: m.radius, real: [m.w, m.h] }));
  check('★ 窄屏图片圆角为 8px 且仍落在顶栏内',
    !!m && m.imgRadius === '8px' && m.inBar, m && JSON.stringify({ r: m.imgRadius, inBar: m.inBar }));
  await page.screenshot({ path: SHOT_MOBILE, clip: { x: 0, y: 0, width: 390, height: 92 } });
  check('★ 手机端 logo 截图已生成', require('fs').existsSync(SHOT_MOBILE));
  check('★ 页面无 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
