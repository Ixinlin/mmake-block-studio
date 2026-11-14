/* ============================================================
 * browser-check-r69.js —— 真浏览器验证第六十九轮
 *
 *   node tools/browser-check-r69.js [网址]
 *
 *   1. 缩放：按钮实点生效、#app 始终铺满屏幕、缩放后积木仍拖得准
 *   2. 竖屏：无横屏弹窗、面板默认收起、隐藏后能展开、控件不重叠
 *   3. 横屏：旋转后自动重算倍率、布局自适应
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_PORTRAIT = path.join(ROOT, 'docs', 'shot-r69-mobile-portrait.png');
const SHOT_PORTRAIT_EXPAND = path.join(ROOT, 'docs', 'shot-r69-mobile-expand.png');
const SHOT_LANDSCAPE = path.join(ROOT, 'docs', 'shot-r69-mobile-landscape.png');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);

  /* ================= 1. 桌面：缩放条 / 铺满 / 拖拽 ================= */
  console.log('\n【1. 界面缩放与 Blockly 拖拽】');
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  const d0 = await page.evaluate(() => ({
    bar: getComputedStyle(document.getElementById('mobile-bar')).display,
    handle: getComputedStyle(document.getElementById('btn-expand-pane')).display,
    label: document.getElementById('btn-zoom-label').textContent,
    tip: !!document.getElementById('rotate-tip'),
    app: (() => { const r = document.getElementById('app').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()
  }));
  check('★ 桌面也显示缩放条', d0.bar !== 'none', JSON.stringify(d0));
  check('★ 桌面不显示手机专属展开把手', d0.handle === 'none', JSON.stringify(d0));
  check('★ 已无横屏引导弹窗', d0.tip === false, JSON.stringify(d0));
  check('★ 初始 #app 铺满视口', d0.app[0] === 1280 && d0.app[1] === 800, JSON.stringify(d0.app));

  await page.click('#btn-zoom-in');
  await page.waitForTimeout(200);
  const z1 = await page.evaluate(() => ({
    s: window.ZKB.getUiScale(), label: document.getElementById('btn-zoom-label').textContent,
    app: (() => { const r = document.getElementById('app').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    bar: (() => { const r = document.getElementById('mobile-bar').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()
  }));
  check('★ 实点「＋」放大到 110% 且标签同步', z1.s === 1.1 && z1.label === '110%', JSON.stringify(z1));
  check('★ 放大后 #app 依旧铺满视口', z1.app[0] === 1280 && z1.app[1] === 800, JSON.stringify(z1.app));
  check('★ 缩放条本身保持原尺寸（触摸目标不缩水）', z1.bar[1] >= 30, JSON.stringify(z1.bar));

  await page.click('#btn-zoom-out');
  await page.click('#btn-zoom-out');
  await page.click('#btn-zoom-out');
  await page.waitForTimeout(220);
  const z2 = await page.evaluate(() => window.ZKB.getUiScale());
  check('★ 实点「－」缩小到 80%', z2 === 0.8, String(z2));

  /* 80% 缩放下从工具箱拖积木，验证 Blockly 坐标换算 */
  const row = await page.evaluate(() => {
    const r = document.querySelector('.blocklyTreeRow');
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  check('★ 能取到积木分类行', !!row, JSON.stringify(row));
  if (row) {
    await page.mouse.click(row.x, row.y);
    await page.waitForTimeout(500);
    const fly = await page.evaluate(() => {
      const list = Array.from(document.querySelectorAll('.blocklyFlyout .blocklyBlockCanvas > g'))
        .map(g => g.getBoundingClientRect()).filter(r => r.width > 20 && r.height > 10);
      if (!list.length) return null;
      const r = list[0];
      return { x: r.x + Math.min(24, r.width / 2), y: r.y + Math.min(12, r.height / 2) };
    });
    check('★ 工具箱弹出积木', !!fly, JSON.stringify(fly));
    if (fly) {
      const before = await page.evaluate(() => window.Blockly.getMainWorkspace().getAllBlocks(false).length);
      await page.mouse.move(fly.x, fly.y);
      await page.mouse.down();
      await page.mouse.move(700, 330, { steps: 16 });
      await page.mouse.up();
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => ({
        n: window.Blockly.getMainWorkspace().getAllBlocks(false).length,
        pos: window.Blockly.getMainWorkspace().getAllBlocks(false).map(b => {
          const p = b.getRelativeToSurfaceXY(); return [b.type, Math.round(p.x), Math.round(p.y)];
        })[0]
      }));
      check('★ 80% 缩放下拖拽仍能成功落块', after.n === before + 1, JSON.stringify({ before, after }));
    }
  }
  await page.click('#btn-zoom-label');
  await page.waitForTimeout(200);
  check('★ 点百分比恢复 100%', await page.evaluate(() => window.ZKB.getUiScale() === 1));
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));
  await page.close();

  /* ================= 2. 手机竖屏 ================= */
  console.log('\n【2. 手机竖屏：无弹窗 / 默认收起 / 展开】');
  const mob = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: MOBILE_UA
  });
  const mp = await mob.newPage();
  const mobErrors = [];
  mp.on('pageerror', e => mobErrors.push(String(e).slice(0, 220)));
  await mp.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await mp.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await mp.waitForTimeout(1600);

  const m0 = await mp.evaluate(() => {
    const rect = id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    return {
      isMobile: window.ZKB.isMobileView(),
      noTip: !document.getElementById('rotate-tip'),
      portrait: document.body.classList.contains('zkb-portrait'),
      auto: window.ZKB.isUiAuto(),
      scale: window.ZKB.getUiScale(),
      hidden: document.body.classList.contains('zkb-hide-pane'),
      btn: getComputedStyle(document.getElementById('btn-toggle-pane')).display,
      handle: getComputedStyle(document.getElementById('btn-expand-pane')).display,
      app: (() => { const r = document.getElementById('app').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
      tools: rect('bottom-tools'), bar: rect('mobile-bar'),
      scrollW: document.documentElement.scrollWidth
    };
  });
  check('★ 识别为手机竖屏', m0.isMobile && m0.portrait, JSON.stringify(m0));
  check('★ 不再弹「切换为横屏」', m0.noTip, JSON.stringify(m0));
  check('★ 自动适应且倍率小于 100%', m0.auto && m0.scale < 1, JSON.stringify(m0));
  check('★ #app 仍铺满手机屏幕', m0.app[0] === 390 && m0.app[1] === 844, JSON.stringify(m0.app));
  check('★ 竖屏首次进入默认收起面板', m0.hidden, JSON.stringify(m0));
  check('★ 常驻「展开面板」按钮可见', m0.btn !== 'none', JSON.stringify(m0));
  check('★ 隐藏状态下右侧把手出现', m0.handle !== 'none', JSON.stringify(m0));
  check('★ 底部两组控件上下错开不重叠',
    m0.tools.y + m0.tools.h <= m0.bar.y + 2 || m0.bar.y + m0.bar.h <= m0.tools.y + 2,
    JSON.stringify({ tools: m0.tools, bar: m0.bar }));
  check('★ 页面没有横向溢出', m0.scrollW <= 392, String(m0.scrollW));
  await mp.screenshot({ path: SHOT_PORTRAIT });
  check('★ 竖屏截图已保存', fs.existsSync(SHOT_PORTRAIT));

  /* 真实点击（不是 evaluate 触发）验证控制条可触达 */
  await mp.click('#btn-toggle-pane');
  await mp.waitForTimeout(280);
  const shown = await mp.evaluate(() => ({
    hidden: document.body.classList.contains('zkb-hide-pane'),
    pane: getComputedStyle(document.getElementById('right-pane')).display,
    txt: document.getElementById('pane-toggle-text').textContent
  }));
  check('★ 点按钮展开舞台 / 虚拟仿真', !shown.hidden && shown.pane !== 'none', JSON.stringify(shown));
  check('★ 文案变为「隐藏面板」', shown.txt === '隐藏面板', shown.txt);
  await mp.screenshot({ path: SHOT_PORTRAIT_EXPAND });
  check('★ 竖屏展开态截图已保存', fs.existsSync(SHOT_PORTRAIT_EXPAND));
  await mp.click('#btn-toggle-pane');
  await mp.waitForTimeout(280);
  check('★ 再点一次重新隐藏', await mp.evaluate(() =>
    document.body.classList.contains('zkb-hide-pane')));
  await mp.click('#btn-expand-pane');
  await mp.waitForTimeout(280);
  check('★ 点右侧把手也能展开', await mp.evaluate(() =>
    !document.body.classList.contains('zkb-hide-pane')));

  const sBefore = await mp.evaluate(() => window.ZKB.getUiScale());
  await mp.click('#btn-zoom-in');
  await mp.waitForTimeout(220);
  const sAfter = await mp.evaluate(() => ({
    s: window.ZKB.getUiScale(), label: document.getElementById('btn-zoom-label').textContent,
    auto: window.ZKB.isUiAuto(),
    app: (() => { const r = document.getElementById('app').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()
  }));
  check('★ 手机上「＋」可放大并退出自动模式',
    sAfter.s > sBefore && !sAfter.auto && sAfter.label === Math.round(sAfter.s * 100) + '%',
    JSON.stringify({ sBefore, ...sAfter }));
  check('★ 放大后仍铺满屏幕', sAfter.app[0] === 390 && sAfter.app[1] === 844, JSON.stringify(sAfter.app));
  await mp.click('#btn-zoom-fit');
  await mp.waitForTimeout(220);
  check('★ 点「适应」回到自动倍率', await mp.evaluate(() => window.ZKB.isUiAuto()));

  /* ================= 3. 手机横屏 ================= */
  console.log('\n【3. 手机横屏：旋转自适应】');
  await mp.setViewportSize({ width: 844, height: 390 });
  await mp.waitForTimeout(600);
  const land = await mp.evaluate(() => ({
    portrait: document.body.classList.contains('zkb-portrait'),
    scale: window.ZKB.getUiScale(),
    app: (() => { const r = document.getElementById('app').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    btn: getComputedStyle(document.getElementById('btn-toggle-pane')).display,
    scrollW: document.documentElement.scrollWidth
  }));
  check('★ 旋转后退出竖屏布局', !land.portrait, JSON.stringify(land));
  check('★ 横屏自动放大倍率', land.scale > m0.scale, JSON.stringify({ p: m0.scale, l: land.scale }));
  check('★ 横屏 #app 铺满屏幕', land.app[0] === 844 && land.app[1] === 390, JSON.stringify(land.app));
  check('★ 横屏仍可隐藏 / 展开面板', land.btn !== 'none', JSON.stringify(land));
  check('★ 横屏无横向溢出', land.scrollW <= 846, String(land.scrollW));
  await mp.screenshot({ path: SHOT_LANDSCAPE });
  check('★ 横屏截图已保存', fs.existsSync(SHOT_LANDSCAPE));
  check('★ 手机页没有 JS 运行时错误', mobErrors.length === 0, mobErrors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('校验异常：', e); process.exit(1); });
