/* ============================================================
 * browser-check-r88.js —— 真浏览器验证第八十八轮
 *
 *   node tools/browser-check-r88.js [网址]
 *
 *   1. 收起图标 / title / 悬停气泡
 *   2. 连续拖两块积木，分类飞出层保持展开
 *   3. 点编程区空白 / 点图标收起
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT = path.join(ROOT, 'docs', 'shot-r88-flyout.png');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}
const flyState = page => page.evaluate(() => {
  const fly = Array.from(document.querySelectorAll('.blocklyFlyout'))
    .find(e => e.getBoundingClientRect().width > 1);
  const btn = document.querySelector('.zk-flyout-collapse');
  return {
    fly: !!fly,
    btn: !!btn && getComputedStyle(btn).display !== 'none',
    count: window.Blockly.getMainWorkspace().getAllBlocks(false).length
  };
});
async function dragFirstBlock(page, x, y) {
  const r = await page.evaluate(() => {
    const fly = Array.from(document.querySelectorAll('.blocklyFlyout'))
      .find(e => e.getBoundingClientRect().width > 1);
    if (!fly) return null;
    const d = fly.querySelector('.blocklyDraggable');
    return d ? d.getBoundingClientRect().toJSON() : null;
  });
  if (!r) return false;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 14 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  return true;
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
  await page.waitForTimeout(1600);

  /* ================= 1. 图标与提示 ================= */
  console.log('\n【1. 收起图标与悬停提示】');
  await page.locator('.blocklyTreeRow').filter({ hasText: '控制' }).first().click();
  await page.waitForTimeout(500);
  const ui = await page.evaluate(() => {
    const b = document.querySelector('.zk-flyout-collapse');
    if (!b) return { exists: false };
    const tip = b.querySelector('.zk-flyout-tip');
    return {
      exists: true, shown: getComputedStyle(b).display !== 'none',
      svg: !!b.querySelector('svg'), tipText: tip && tip.textContent.trim(),
      title: b.title, aria: b.getAttribute('aria-label')
    };
  });
  check('★ 收起按钮是图标且带 title / aria 中文提示',
    ui.exists && ui.shown && ui.svg && /收起/.test(ui.title || '') &&
    /收起/.test(ui.aria || ''), JSON.stringify(ui));
  check('★ 悬停气泡文案为「收起积木分类」',
    ui.tipText === '收起积木分类', JSON.stringify(ui));
  const tipBefore = await page.evaluate(() => Number(getComputedStyle(
    document.querySelector('.zk-flyout-collapse .zk-flyout-tip')).opacity));
  await page.hover('.zk-flyout-collapse');
  await page.waitForTimeout(260);
  const tipAfter = await page.evaluate(() => Number(getComputedStyle(
    document.querySelector('.zk-flyout-collapse .zk-flyout-tip')).opacity));
  check('★ 悬停前隐藏、悬停后气泡可见',
    tipBefore < 0.5 && tipAfter > 0.5, JSON.stringify({ before: tipBefore, after: tipAfter }));
  await page.screenshot({ path: SHOT, clip: { x: 0, y: 0, width: 760, height: 600 } });

  /* ================= 2. 连续拖拽保持展开 ================= */
  console.log('\n【2. 连续拖两块，分类保持展开】');
  const d1 = await dragFirstBlock(page, 620, 430);
  const s1 = await flyState(page);
  check('★ 拖第 1 块后飞出层仍展开', d1 && s1.fly && s1.btn && s1.count >= 1, JSON.stringify(s1));
  const d2 = await dragFirstBlock(page, 760, 470);
  const s2 = await flyState(page);
  check('★ 拖第 2 块后飞出层仍展开，可继续拖',
    d2 && s2.fly && s2.btn && s2.count >= 2, JSON.stringify(s2));

  /* ================= 3. 收起行为 ================= */
  console.log('\n【3. 点空白 / 点图标收起】');
  await page.mouse.click(1000, 720);
  await page.waitForTimeout(350);
  const blank = await flyState(page);
  check('★ 点编程区空白后飞出层收起', !blank.fly && !blank.btn, JSON.stringify(blank));
  await page.locator('.blocklyTreeRow').filter({ hasText: '控制' }).first().click();
  await page.waitForTimeout(450);
  const reopen = await flyState(page);
  check('★ 再点分类重新展开', reopen.fly && reopen.btn, JSON.stringify(reopen));
  await page.click('.zk-flyout-collapse');
  await page.waitForTimeout(350);
  const closed = await flyState(page);
  check('★ 点图标按钮收起分类', !closed.fly && !closed.btn, JSON.stringify(closed));
  check('★ 页面无 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
