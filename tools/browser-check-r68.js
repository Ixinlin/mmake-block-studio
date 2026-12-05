/* ============================================================
 * browser-check-r68.js —— 真浏览器验证第六十八轮
 *
 *   node tools/browser-check-r68.js [网址]
 *
 *   1. MQTT：运行「弹窗输出 MQTT 消息」后右下角弹窗出现（主题/内容/时间）
 *   2. 手机端：竖屏自适应、隐藏/显示舞台与虚拟仿真面板（已无横屏引导）
 *   3. 拓展库：TDS 水质 / 溶解氧传感器卡片滑杆、舞台元素参数卡
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_SENSORS = path.join(ROOT, 'docs', 'shot-r68-sensors.png');
const SHOT_MOBILE = path.join(ROOT, 'docs', 'shot-r68-mobile.png');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);

  /* ================= 桌面：MQTT 弹窗 + 传感器 ================= */
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ---------- 1. MQTT 弹窗已移除 ---------- */
  console.log('\n【1. 右下角 MQTT 消息弹窗已移除】');
  const mqttState = await page.evaluate(() => {
    const Z = window.ZKB;
    Z.clearMqttMessages();
    Z.showMqttMessage('my_topic', 'on');
    return {
      popup: !!document.getElementById('mqtt-popup'),
      list: !!document.getElementById('mp-list'),
      count: Z.mqttMessageCount(),
      visibleCards: Array.from(document.querySelectorAll('body > div'))
        .filter(x => /MQTT 消息/.test(x.textContent || '') &&
          getComputedStyle(x).position === 'fixed' && !x.classList.contains('hidden')).length
    };
  });
  check('★ 页面不再有弹窗 DOM', !mqttState.popup && !mqttState.list, JSON.stringify(mqttState));
  check('★ 调用旧接口不会弹出消息卡片',
    mqttState.count === 0 && mqttState.visibleCards === 0, JSON.stringify(mqttState));

  /* ---------- 2. 传感器设备 ---------- */
  console.log('\n【2. 水质 TDS / 溶解氧传感器】');
  const devState = await page.evaluate(async () => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices([]);
    Z.onDevicesChanged([]);
    Z.SimBoard.addDevice('tds');
    Z.SimBoard.addDevice('oxygen');
    await new Promise(r => setTimeout(r, 600));
    return {
      cats: Array.from(document.querySelectorAll('.blocklyTreeLabel')).map(n => n.textContent.trim()),
      tdsCard: !!document.getElementById('card-tds'),
      oxyCard: !!document.getElementById('card-oxygen'),
      tdsSlider: !!document.getElementById('sl-tds'),
      oxySlider: !!document.getElementById('sl-oxygen')
    };
  });
  check('★ 左侧出现「TDS 水质传感器」分类', devState.cats.indexOf('TDS 水质传感器') >= 0,
    devState.cats.join(','));
  check('★ 左侧出现「溶解氧传感器」分类', devState.cats.indexOf('溶解氧传感器') >= 0,
    devState.cats.join(','));
  check('★ 两张设备卡片与滑杆都渲染出来',
    devState.tdsCard && devState.oxyCard && devState.tdsSlider && devState.oxySlider,
    JSON.stringify(devState));
  /* 拖滑杆 → 卡片数字与仿真状态同步 */
  const slider = await page.evaluate(() => {
    const sl = document.getElementById('sl-tds');
    sl.value = '600';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
    const so = document.getElementById('sl-oxygen');
    so.value = '3.5';
    so.dispatchEvent(new Event('input', { bubbles: true }));
    return {
      tdsPpm: window.ZKB.state.devices.tds.ppm,
      tdsText: (document.getElementById('v-tds-ppm') || {}).textContent,
      oxyMg: window.ZKB.state.devices.oxygen.mg,
      oxyText: (document.getElementById('v-oxygen-mg') || {}).textContent
    };
  });
  check('★ 拖滑杆后仿真状态与卡片数字同步',
    Number(slider.tdsPpm) === 600 && String(slider.tdsText) === '600' &&
    Number(slider.oxyMg) === 3.5 && String(slider.oxyText) === '3.5',
    JSON.stringify(slider));
  /* 舞台元素参数卡 */
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(900);
  const stage = await page.evaluate(() => ({
    cards: Array.from(document.querySelectorAll('.stage-param-title')).map(n => n.textContent.trim()),
    fo: document.querySelectorAll('.stage-param-fo').length
  }));
  check('★ 舞台上出现 TDS / 溶解氧参数卡',
    stage.cards.some(t => t.indexOf('TDS') >= 0) && stage.cards.some(t => t.indexOf('溶解氧') >= 0),
    JSON.stringify(stage));
  await page.screenshot({ path: SHOT_SENSORS });
  check('★ 传感器截图已保存', fs.existsSync(SHOT_SENSORS));
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));
  await page.close();

  /* ================= 手机：竖屏自适应 + 面板显隐 =================
     第六十九轮起不再弹横屏引导；竖屏默认收起面板，靠常驻按钮 / 把手展开。 */
  console.log('\n【3. 手机端竖屏布局与面板显隐】');
  /* 不用 Playwright 的 isMobile:true —— 它在无 deviceScaleFactor 时会把
     layout viewport 撑到 857px（截图只剩左上角）。小视口 + touch + 手机 UA
     已足够触发页面自身的手机判定，也更贴近真实 CSS 布局。 */
  const mob = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
  });
  const mp = await mob.newPage();
  const mobErrors = [];
  mp.on('pageerror', (e) => mobErrors.push(String(e).slice(0, 200)));
  await mp.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await mp.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await mp.waitForTimeout(1800);
  const m0 = await mp.evaluate(() => ({
    isMobile: window.ZKB.isMobileView(),
    noTip: !document.getElementById('rotate-tip'),
    portrait: document.body.classList.contains('zkb-portrait'),
    btnVisible: getComputedStyle(document.getElementById('btn-toggle-pane')).display !== 'none',
    scale: window.ZKB.getUiScale()
  }));
  check('★ 识别为手机视图', m0.isMobile, JSON.stringify(m0));
  check('★ 竖屏不再弹出横屏引导', m0.noTip && m0.portrait, JSON.stringify(m0));
  check('★ 手机端显示「展开面板」按钮', m0.btnVisible, JSON.stringify(m0));
  check('★ 竖屏自动适应了缩放倍率', m0.scale > 0 && m0.scale < 1, JSON.stringify(m0));
  await mp.screenshot({ path: SHOT_MOBILE });
  check('★ 手机端截图已保存', fs.existsSync(SHOT_MOBILE));
  /* 竖屏默认收起，点常驻按钮展开 */
  const first = await mp.evaluate(() => document.body.classList.contains('zkb-hide-pane'));
  check('★ 竖屏首次进入自动收起面板，编程区占满宽度', first, String(first));
  await mp.evaluate(() => document.getElementById('btn-toggle-pane').click());
  await mp.waitForTimeout(300);
  const shown = await mp.evaluate(() => ({
    hidden: document.body.classList.contains('zkb-hide-pane'),
    pane: getComputedStyle(document.getElementById('right-pane')).display,
    txt: document.getElementById('pane-toggle-text').textContent
  }));
  check('★ 点按钮后舞台 / 虚拟仿真展开', !shown.hidden && shown.pane !== 'none',
    JSON.stringify(shown));
  check('★ 按钮文案变为「隐藏面板」', shown.txt === '隐藏面板', shown.txt);
  await mp.evaluate(() => document.getElementById('btn-toggle-pane').click());
  await mp.waitForTimeout(300);
  const hidden = await mp.evaluate(() => ({
    hidden: document.body.classList.contains('zkb-hide-pane'),
    pane: getComputedStyle(document.getElementById('right-pane')).display,
    txt: document.getElementById('pane-toggle-text').textContent,
    handle: getComputedStyle(document.getElementById('btn-expand-pane')).display
  }));
  check('★ 隐藏后舞台 / 虚拟仿真面板不显示', hidden.hidden && hidden.pane === 'none',
    JSON.stringify(hidden));
  check('★ 按钮文案变为「展开面板」', hidden.txt === '展开面板', hidden.txt);
  check('★ 隐藏后右侧展开把手自动出现', hidden.handle !== 'none', JSON.stringify(hidden));
  await mp.evaluate(() => document.getElementById('btn-expand-pane').click());
  await mp.waitForTimeout(300);
  check('★ 点把手后面板重新展开',
    await mp.evaluate(() => !document.body.classList.contains('zkb-hide-pane')));
  check('★ 手机页没有 JS 运行时错误', mobErrors.length === 0, mobErrors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
