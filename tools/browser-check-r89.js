/* ============================================================
 * browser-check-r89.js —— 真浏览器验证第八十九轮
 *
 *   node tools/browser-check-r89.js [网址]
 *
 *   1. 舞台颜色传感器七色按钮
 *   2. 舞台选色 → 状态 / 仿真卡片 / 舞台元素同步
 *   3. 仿真卡片选色 → 舞台按钮高亮同步
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT = path.join(ROOT, 'docs', 'shot-r89-color.png');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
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

  /* ================= 1. 七色按钮 ================= */
  console.log('\n【1. 舞台颜色参数卡】');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['color']));
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(700);
  const ui = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('[data-color-choice]'));
    return { n: btns.length, values: btns.map(b => b.getAttribute('data-color-choice')),
      texts: btns.map(b => b.textContent.trim()) };
  });
  check('★ 舞台参数卡出现红/绿/蓝/黄/紫/白/黑七色按钮',
    ui.n === 7 && ['red', 'green', 'blue', 'yellow', 'purple', 'white', 'black']
      .every(k => ui.values.indexOf(k) >= 0), JSON.stringify(ui));

  /* ================= 2. 舞台选色同步 ================= */
  console.log('\n【2. 舞台选色 → 状态 / 仿真 / 舞台元素】');
  await page.click('[data-color-choice="green"]');
  await page.waitForTimeout(420);
  const green = await page.evaluate(() => {
    const dv = window.ZKB.state.devices.color;
    const btn = document.querySelector('[data-color-choice="green"]');
    const circles = Array.from(document.querySelectorAll('.stage-item[data-kind="colorSensor"] circle'));
    return {
      name: dv.name, rgb: [dv.r, dv.g, dv.b], c: dv.c,
      btnOn: !!btn && btn.classList.contains('on'),
      fills: circles.map(c => c.getAttribute('fill')),
      simText: (document.getElementById('v-color') || {}).textContent
    };
  });
  check('★ 点击绿色写入预设 r/g/b/c 与 name',
    green.name === 'green' && green.rgb.join(',') === '30,230,60', JSON.stringify(green));
  check('★ 舞台按钮高亮当前颜色', green.btnOn, String(green.btnOn));
  check('★ 仿真卡片显示「绿色」',
    green.simText === '绿色', String(green.simText));
  check('★ 舞台元素圆圈改用绿色渲染',
    green.fills.some(f => /rgb\(30,\s*230,\s*60\)/.test(f || '')), JSON.stringify(green.fills));

  await page.click('[data-color-choice="white"]');
  await page.waitForTimeout(320);
  const white = await page.evaluate(() => ({
    name: window.ZKB.state.devices.color.name,
    cls: (document.querySelector('[data-color-choice="white"]') || {}).className,
    sim: (document.getElementById('v-color') || {}).textContent
  }));
  check('★ 白色预设可选且按钮用深色文字样式',
    white.name === 'white' && /dark/.test(white.cls || '') && white.sim === '白色',
    JSON.stringify(white));
  await page.click('[data-color-choice="black"]');
  await page.waitForTimeout(300);
  check('★ 黑色预设可选',
    await page.evaluate(() => window.ZKB.state.devices.color.name === 'black'));

  /* ================= 3. 仿真卡片反向同步 ================= */
  console.log('\n【3. 仿真卡片选色 → 舞台按钮同步】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    var b = document.querySelector('[data-color="blue"]');
    if (b) b.click();
  });
  await page.waitForTimeout(450);
  const blue = await page.evaluate(() => ({
    name: window.ZKB.state.devices.color.name,
    simText: (document.getElementById('v-color') || {}).textContent,
    simOn: (document.querySelector('[data-color="blue"]') || {}).classList.contains('on')
  }));
  check('★ 仿真卡片点蓝色写入状态',
    blue.name === 'blue' && blue.simText === '蓝色' && blue.simOn, JSON.stringify(blue));
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(500);
  check('★ 回到舞台后七色按钮高亮蓝色',
    await page.evaluate(() => {
      var b = document.querySelector('[data-color-choice="blue"]');
      return !!b && b.classList.contains('on');
    }));
  await page.screenshot({ path: SHOT });
  check('★ 页面无 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
