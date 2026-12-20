/* ============================================================
 * browser-check-r100.js —— 真浏览器验证第一百轮
 *
 *   node tools/browser-check-r100.js [网址]
 *
 *   1. 素材库「元素素材」里出现「路灯」，点击可摆到舞台
 *   2. LED 模块开 / 关真的改变路灯的光晕、光锥与地面光斑
 *   3. 点击路灯可手动开关，并写回 LED 模块亮度
 *   4. RGB 灯带颜色 / 继电器 / 情景开关也能联动
 *   5. 输出本轮截图到 docs/
 * ============================================================ */
const path = require('path');
const fs = require('fs');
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
  await page.waitForFunction(() => window.ZKB && window.ZKB.Stage && window.ZKB.SceneLib,
    null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(300);

  const lampState = () => page.evaluate(() => {
    const it = ZKB.Stage.getItems().filter(i => i.k === 'roadLamp')[0];
    if (!it) return { added: false };
    const g = document.querySelector('[data-uid="' + it.uid + '"]');
    const body = g && g.querySelector('.stage-item-body');
    const glow = body && body.querySelector('.lamp-glow');
    const label = (g && g.querySelector('.stage-item-label')) || null;
    return {
      added: true, uid: it.uid,
      glow: !!glow,
      glowFill: glow ? (glow.querySelector('circle') || {}).getAttribute('fill') : '',
      label: label ? label.textContent : '',
      led: JSON.parse(JSON.stringify(ZKB.state.devices.ledModule || {})),
      on: ZKB.SceneLib.roadLampOn(ZKB.state),
      src: ZKB.SceneLib.roadLampSource(ZKB.state)
    };
  });

  /* ================= 1. 素材库里有路灯 ================= */
  console.log('\n【1. 素材库元素库出现「路灯」】');
  await page.click('#btn-mat-lib');
  await page.waitForTimeout(250);
  await page.click('.mat-tab[data-mt="element"]');
  await page.waitForTimeout(250);
  const cell = page.locator('#mat-ele-builtin [data-kind="roadLamp"]');
  check('★ 元素素材页有路灯卡片', await cell.count() === 1);
  check('★ 卡片文字是「路灯」', (await cell.textContent()).trim() === '路灯');
  const inCat = await page.evaluate(() => {
    const groups = Array.from(document.querySelectorAll('#mat-ele-builtin .mat-ele-gt'));
    const g = groups.filter(x => x.textContent.trim() === '校园')[0];
    return !!(g && g.parentElement.querySelector('[data-kind="roadLamp"]'));
  });
  check('★ 路灯归在「校园」分组', inCat);
  const sceneTab = await page.evaluate(() => {
    const set = ZKB.SceneLib.SCENES;
    return !!(set.nightRoad && set.nightRoad.name === '节能路灯');
  });
  check('★ 预置情景「节能路灯」可用', sceneTab);
  await page.screenshot({ path: path.join(DOCS, 'shot-r100-library.png'), type: 'png' });

  /* ================= 2. 从素材库点击添加 ================= */
  console.log('\n【2. 点击卡片把路灯摆到舞台】');
  await cell.click();
  await page.waitForTimeout(350);
  await page.click('#mat-close');
  await page.waitForTimeout(250);
  let s = await lampState();
  check('★ 舞台里确实多了一盏路灯', s.added, JSON.stringify(s));
  check('★ LED 模块默认亮度 60% → 路灯亮', s.on && s.glow, JSON.stringify(s));
  check('★ 标签显示联动来源', s.label.indexOf('LED 60%') >= 0, s.label);
  await page.screenshot({ path: path.join(DOCS, 'shot-r100-roadlamp-on.png'), type: 'png' });

  /* ================= 3. LED 关灯 ================= */
  console.log('\n【3. LED 模块关灯 → 路灯熄灭】');
  await page.evaluate(() => {
    ZKB.state.devices.ledModule = { bright: 0, on: false };
  });
  await page.waitForTimeout(350);
  s = await lampState();
  check('★ 关灯后光晕 / 光锥消失', !s.on && !s.glow, JSON.stringify(s));
  check('★ 标签变成「路灯·灭」', s.label.indexOf('路灯·灭') >= 0, s.label);
  await page.screenshot({ path: path.join(DOCS, 'shot-r100-roadlamp-off.png'), type: 'png' });

  /* ================= 4. 点击路灯手动开灯 ================= */
  console.log('\n【4. 点击路灯手动开关并写回 LED】');
  await page.evaluate(() => {
    const it = ZKB.Stage.getItems().filter(i => i.k === 'roadLamp')[0];
    ZKB.Stage.clickItem(it);
  });
  await page.waitForTimeout(350);
  s = await lampState();
  check('★ 点击后路灯重新点亮', s.on && s.glow, JSON.stringify(s));
  check('★ LED 模块亮度写回 80%', s.led.bright === 80 && s.led.on === true, JSON.stringify(s.led));
  await page.evaluate(() => {
    const it = ZKB.Stage.getItems().filter(i => i.k === 'roadLamp')[0];
    ZKB.Stage.clickItem(it);
  });
  await page.waitForTimeout(300);
  s = await lampState();
  const remembered = await page.evaluate(() => ZKB.state.sceneFlags.roadLampBright);
  check('★ 再点一次又熄灭，并记住 80% 亮度',
    !s.on && s.led.bright === 0 && s.led.on === false && remembered === 80,
    JSON.stringify(s.led) + ' remembered=' + remembered);

  /* ================= 5. 其他灯源联动 ================= */
  console.log('\n【5. RGB 灯带 / 继电器 / 场景开关联动】');
  await page.evaluate(() => {
    ZKB.state.devices.rgbStrip = { r: 0, g: 200, b: 40, leds: null };
  });
  await page.waitForTimeout(350);
  s = await lampState();
  check('★ RGB 灯带点亮路灯', s.on && s.glow, JSON.stringify(s));
  check('★ 路灯取灯带颜色', s.glowFill === 'rgb(0,200,40)', s.glowFill);
  await page.evaluate(() => {
    ZKB.state.devices.rgbStrip = { r: 0, g: 0, b: 0, leds: null };
    ZKB.state.devices.relay = { on: true };
  });
  await page.waitForTimeout(300);
  s = await lampState();
  check('★ 继电器通路也能点亮路灯', s.on && s.src === '继电器', s.src);
  await page.evaluate(() => {
    ZKB.state.devices.relay = { on: false };
    ZKB.state.sceneFlags.lamp = true;
  });
  await page.waitForTimeout(300);
  s = await lampState();
  check('★ 场景开关同样联动', s.on && s.src === '场景开关', s.src);

  /* ================= 6. 节能路灯情景截图 ================= */
  console.log('\n【6. 节能路灯情景】');
  await page.evaluate(() => ZKB.Stage.applyScene('nightRoad', true));
  await page.waitForTimeout(450);
  const sceneInfo = await page.evaluate(() => ({
    key: document.querySelector('#stg-scene') ? document.querySelector('#stg-scene').value : '',
    lamps: ZKB.Stage.getItems().filter(i => i.k === 'roadLamp').length,
    hasRoad: ZKB.Stage.getItems().some(i => i.k === 'road')
  }));
  check('★ 一键布置节能路灯情景', sceneInfo.lamps === 2 && sceneInfo.hasRoad, JSON.stringify(sceneInfo));
  await page.evaluate(() => {
    ZKB.state.devices.ledModule = { bright: 85, on: true };
    ZKB.state.devices.lightExt = { v: 80 };
  });
  await page.waitForTimeout(400);
  s = await lampState();
  check('★ 情景里路灯随 LED 亮起', s.on && s.glow, JSON.stringify(s));
  await page.screenshot({ path: path.join(DOCS, 'shot-r100-roadlamp-on.png'), type: 'png' });
  await page.evaluate(() => {
    ZKB.state.devices.ledModule = { bright: 0, on: false };
    ZKB.state.devices.lightExt = { v: 3000 };
    ZKB.state.sceneFlags.lamp = false;
  });
  await page.waitForTimeout(400);
  s = await lampState();
  check('★ 情景里路灯随 LED 熄灭', !s.on && !s.glow, JSON.stringify(s));
  await page.screenshot({ path: path.join(DOCS, 'shot-r100-roadlamp-off.png'), type: 'png' });

  /* ================= 7. 收尾 ================= */
  console.log('\n【7. 页面错误】');
  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
