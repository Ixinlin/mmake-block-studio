/* ============================================================
 * browser-check-r87.js —— 真浏览器验证第八十七轮
 *
 *   node tools/browser-check-r87.js [网址]
 *
 *   1. 循环块默认「重复直到条件满足」
 *   2. 工具箱分类展开后「收起」按钮与保持逻辑
 *   3. 风扇功率 0 停转 / 舞台参数卡 / 拓展库开关式添加
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT = {
  toolbox: path.join(ROOT, 'docs', 'shot-r87-toolbox.png'),
  fan: path.join(ROOT, 'docs', 'shot-r87-fan.png'),
  stage: path.join(ROOT, 'docs', 'shot-r87-stage.png')
};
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

  /* ================= 1. 循环块默认值 ================= */
  console.log('\n【1. 循环积木默认值】');
  const mode = await page.evaluate(() => {
    const b = window.Blockly.getMainWorkspace().newBlock('controls_whileUntil');
    const v = b.getFieldValue('MODE');
    b.dispose();
    return v;
  });
  check('★ 新建条件循环默认是 UNTIL（重复直到条件满足）', mode === 'UNTIL', mode);
  const tb = await page.evaluate(() => window.ZKB.buildToolboxXml(['control']));
  check('★ 工具箱预置为 UNTIL', /<field name="MODE">UNTIL<\/field>/.test(tb));

  /* ================= 2. 收起按钮 ================= */
  console.log('\n【2. 工具箱飞出层收起按钮】');
  /* 必须用真实鼠标事件：Blockly 靠 mousedown/mouseup 显示飞出层，
     纯 DOM click() 只改选中态、不会把 flyout 展开 */
  await page.locator('.blocklyTreeRow').filter({ hasText: '控制' }).first().click();
  await page.waitForTimeout(450);
  const btnOn = await page.evaluate(() => {
    const b = document.querySelector('.zk-flyout-collapse');
    const fly = Array.from(document.querySelectorAll('.blocklyFlyout'))
      .find(e => e.getBoundingClientRect().width > 1);
    return { exists: !!b, shown: !!b && getComputedStyle(b).display !== 'none',
      labelled: !!b && /收起/.test(b.title || b.getAttribute('aria-label') || ''),
      nearFlyout: !!b && !!fly &&
        b.getBoundingClientRect().right > fly.getBoundingClientRect().left };
  });
  check('★ 展开分类后右上角出现「收起」按钮',
    btnOn.exists && btnOn.shown && btnOn.labelled && btnOn.nearFlyout, JSON.stringify(btnOn));
  await page.screenshot({ path: SHOT.toolbox, clip: { x: 0, y: 0, width: 760, height: 600 } });
  await page.click('.zk-flyout-collapse');
  await page.waitForTimeout(250);
  const btnOff = await page.evaluate(() => {
    const b = document.querySelector('.zk-flyout-collapse');
    return !b || getComputedStyle(b).display === 'none';
  });
  check('★ 点「收起」后按钮与飞出层收起', btnOff);

  /* ================= 3. 风扇功率 0 停转 ================= */
  console.log('\n【3. 风扇仿真卡片】');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['fan']));
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(400);
  const fan0 = await page.evaluate(() => {
    const blade = document.querySelector('.fan-spin');
    return { has: !!blade, spinning: !!blade && blade.classList.contains('spin') };
  });
  check('★ 功率 0 时扇叶没有 spin 动画类', fan0.has && !fan0.spinning, JSON.stringify(fan0));
  await page.evaluate(() => {
    window.ZKB.state.devices.fan.power = 60;
    window.ZKB.SimBoard.refreshCards('fan');
  });
  await page.waitForTimeout(260);
  const fan60 = await page.evaluate(() => {
    const b = document.querySelector('.fan-spin');
    return { spinning: !!b && b.classList.contains('spin'), v: document.getElementById('v-fan').textContent };
  });
  check('★ 功率 60 时扇叶转动', fan60.spinning && fan60.v === '60', JSON.stringify(fan60));
  await page.evaluate(() => {
    window.ZKB.state.devices.fan.power = 0;
    window.ZKB.SimBoard.refreshCards('fan');
  });
  await page.waitForTimeout(260);
  const fanStop = await page.evaluate(() => {
    const b = document.querySelector('.fan-spin');
    return !b || !b.classList.contains('spin');
  });
  check('★ 功率再降到 0 时扇叶停止', fanStop);
  await page.screenshot({ path: SHOT.fan });

  /* ================= 4. 舞台模式参数卡 ================= */
  console.log('\n【4. 舞台模式直接调参】');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['soil', 'pm25', 'mic', 'baro', 'button', 'color', 'angle']));
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(700);
  const stage = await page.evaluate(() => {
    const labels = Array.from(document.querySelectorAll('.sp-label')).map(e => e.textContent);
    const layer = document.querySelector('.stage-layer-param') ||
      document.querySelector('[class*="stage-layer-param"]');
    return { labels: labels, text: layer ? layer.textContent : '' };
  });
  check('★ 舞台出现土壤湿度 / PM2.5 / 麦克风 / 气压等参数卡',
    /土壤湿度/.test(stage.text) && /PM2\.5/.test(stage.text) &&
    /麦克风/.test(stage.text) && /气压/.test(stage.text),
    JSON.stringify(stage));
  check('★ 按键 / 颜色 / 角度参数卡也出现（颜色改为七色按钮）',
    /按下/.test(stage.labels.join('|')) && /角度/.test(stage.labels.join('|')) &&
    /红/.test(stage.text) && /紫/.test(stage.text),
    JSON.stringify(stage.text.slice(0, 180)));
  await page.screenshot({ path: SHOT.stage });

  /* ================= 5. 拓展库开关式添加 ================= */
  console.log('\n【5. 拓展库开关式添加】');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices([]));
  await page.click('#btn-ext-lib');
  await page.waitForTimeout(300);
  const states = [];
  for (let i = 0; i < 3; i++) {
    await page.click('.ext-card[data-add="dht"]');
    await page.waitForTimeout(240);
    states.push(await page.evaluate(() => ({
      has: window.ZKB.SimBoard.hasDevice('dht'),
      tag: (document.querySelector('.ext-card[data-add="dht"] .add-tag') || {}).textContent,
      cats: (window.ZKB.buildToolboxXml(window.ZKB.SimBoard.getDevices()).match(/category name="温湿度"/g) || []).length
    })));
  }
  check('★ 第一次添加、第二次取消、第三次再添加',
    states[0].has === true && states[1].has === false && states[2].has === true,
    JSON.stringify(states));
  check('★ 取消后工具箱分类同步移除、再添加后恢复',
    states[0].cats === 1 && states[1].cats === 0 && states[2].cats === 1,
    JSON.stringify(states));
  check('★ 页面无 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
