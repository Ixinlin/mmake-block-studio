/* ============================================================
 * browser-check-r94.js —— 真浏览器验证第九十四轮
 *
 *   node tools/browser-check-r94.js [网址]
 *
 *   1. 拓展库心率血氧模块（产品图 / 添加 / 工具箱分类 / 仿真卡片）
 *   2. 屏幕显示模块的两块新积木
 *   3. 更换主控：掌控板 3.0 正面 / 背面 / 切回掌控板
 *   4. 板载传感器调节面板不再挡住掌控板
 *   5. 风扇卡片：小图标静止、仿真风扇按功率变速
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
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ================= 1. 心率血氧模块 ================= */
  console.log('\n【1. 拓展库：心率血氧模块】');
  await page.click('#btn-ext-lib');
  await page.waitForTimeout(250);
  await page.fill('#ext-search', '心率');
  await page.waitForTimeout(250);
  const card = page.locator('.ext-card[data-add="heartRate"]');
  check('★ 搜索能找到心率血氧模块卡片', await card.count() === 1);
  const art = await card.locator('svg.ext-art').evaluate(svg => ({
    vb: svg.getAttribute('viewBox'),
    box: [Math.round(svg.getBoundingClientRect().width), Math.round(svg.getBoundingClientRect().height)],
    paths: svg.querySelectorAll('path').length,
    pins: svg.querySelectorAll('[fill="#c9a23c"] rect').length,
    photo: !!document.querySelector('.ext-card[data-add="heartRate"] img.ext-photo')
  }));
  check('★ 卡片显示重绘大矢量图（含心率波形与 4Pin 金手指）',
    art.vb === '0 0 160 96' && art.box[0] > 60 && art.box[1] > 40 &&
    art.paths >= 4 && art.pins === 4 && !art.photo, JSON.stringify(art));
  await card.screenshot({ path: path.join(DOCS, 'shot-r94-heart-card.png') });
  await card.click();
  await page.waitForTimeout(450);
  /* 关掉拓展库，并切到虚拟仿真视图（默认是舞台模式） */
  await page.evaluate(() => document.getElementById('ext-lib-mask').classList.add('hidden'));
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(350);
  const added = await page.evaluate(() => ({
    devices: ZKB.SimBoard.getDevices(),
    tb: ZKB.buildToolboxXml(ZKB.SimBoard.getDevices()),
    card: !!document.getElementById('card-heartRate')
  }));
  check('★ 已添加设备并生成仿真卡片', added.devices.indexOf('heartRate') >= 0 && added.card,
    JSON.stringify(added.devices));
  check('★ 工具箱出现「心率血氧模块」分类与三块积木',
    /<category name="心率血氧模块"/.test(added.tb) &&
    ['zk_hr_init', 'zk_hr_measure', 'zk_hr_result'].every(t => added.tb.indexOf('type="' + t + '"') >= 0));
  await page.locator('#card-heartRate').screenshot({ path: path.join(DOCS, 'shot-r94-heart-sim.png') });
  await page.click('#card-heartRate #hr-measure');
  await page.waitForTimeout(350);
  const hrVal = await page.evaluate(() => ({
    bpm: +(document.getElementById('v-hr-bpm').textContent || 0),
    spo: +(document.getElementById('v-hr-spo2').textContent || 0)
  }));
  check('★ 模拟测量给出合理心率 / 血氧读数',
    hrVal.bpm >= 60 && hrVal.bpm <= 100 && hrVal.spo >= 95 && hrVal.spo <= 99, JSON.stringify(hrVal));

  /* ================= 2. 屏幕行积木 ================= */
  console.log('\n【2. 屏幕显示模块：按行显示 / 清除】');
  const tb0 = await page.evaluate(() => ZKB.buildToolboxXml([]));
  const seg = tb0.slice(tb0.indexOf('<category name="屏幕显示"'), tb0.indexOf('</category>', tb0.indexOf('<category name="屏幕显示"')));
  check('★ 两块新积木都在屏幕显示分类',
    seg.indexOf('type="zk_oled_text_line"') >= 0 && seg.indexOf('type="zk_oled_clear_line"') >= 0);
  check('★ 「屏幕显示文字」带「你好」影子块', /zk_oled_text_line[\s\S]{0,180}你好/.test(seg));

  /* ================= 3. 更换主控 ================= */
  console.log('\n【3. 更换主控（掌控板 3.0）】');
  check('★ 默认主控为掌控板', await page.evaluate(() => ZKB.SimBoard.getMainBoard()) === 'mpython2');
  await page.click('#btn-board-switch');
  await page.waitForTimeout(160);
  check('★ 弹出选择菜单', await page.locator('#board-switch-menu:not(.hidden)').count() === 1);
  await page.click('#board-switch-menu [data-board="mpython3"]');
  await page.waitForTimeout(420);
  /* 第九十七轮起 3.0 默认显示 3D 立体模型，这里按产品图入口切回照片模式 */
  check('★ 3.0 默认显示 3D 立体模型', await page.evaluate(() =>
    ZKB.SimBoard.getBoard3Mode() === '3d' && !!document.getElementById('b3-board')));
  await page.click('#b3-photo');
  await page.waitForTimeout(300);
  const front = await page.evaluate(() => {
    const img = document.querySelector('#sim-board-wrap .zk-board3 .b3-photo');
    return {
      main: ZKB.SimBoard.getMainBoard(), side: ZKB.SimBoard.getBoardSide(),
      src: img ? img.getAttribute('src') : '', ok: img ? img.complete && img.naturalWidth > 0 : false,
      canvas: !!document.querySelector('#sim-board-wrap #oled-canvas'),
      hotA: !!document.querySelector('#sim-board-wrap [data-act="btn"][data-key="A"]'),
      btnText: document.getElementById('btn-board-switch').textContent
    };
  });
  check('★ 切到 3.0 后显示正面产品图', front.main === 'mpython3' &&
    /board3-front\.png/.test(front.src) && front.ok, JSON.stringify(front));
  check('★ 3.0 板保留 OLED 画布与 A 键热区', front.canvas && front.hotA);
  check('★ 按钮显示当前主控', /3\.0/.test(front.btnText), front.btnText);
  await page.locator('#sim-board-wrap .zk-board3').screenshot({ path: path.join(DOCS, 'shot-r94-board3-front.png') });
  await page.click('#btn-board-flip');
  await page.waitForTimeout(300);
  const back = await page.evaluate(() => {
    const img = document.querySelector('#sim-board-wrap .zk-board3 .b3-photo');
    return { side: ZKB.SimBoard.getBoardSide(), src: img ? img.getAttribute('src') : '',
      ok: img ? img.complete && img.naturalWidth > 0 : false };
  });
  check('★ 可翻到背面并显示背面产品图',
    back.side === 'back' && /board3-back\.png/.test(back.src) && back.ok, JSON.stringify(back));
  await page.locator('#sim-board-wrap .zk-board3').screenshot({ path: path.join(DOCS, 'shot-r94-board3-back.png') });
  await page.click('#btn-board-flip');
  await page.waitForTimeout(200);
  await page.click('#btn-board-switch');
  await page.click('#board-switch-menu [data-board="mpython2"]');
  await page.waitForTimeout(400);
  check('★ 切回掌控板后 3D 板恢复', await page.evaluate(() =>
    ZKB.SimBoard.getMainBoard() === 'mpython2' && !!document.getElementById('b3-board')));

  /* ================= 4. 传感器调节面板 ================= */
  console.log('\n【4. 板载传感器调节面板不挡板子】');
  await page.evaluate(() => ZKB.SimBoard.openSensorPanel('sound'));
  await page.waitForTimeout(300);
  const geo = await page.evaluate(() => {
    const p = document.getElementById('sensor-panel').getBoundingClientRect();
    const b = (document.getElementById('b3-board') || document.querySelector('#sim-board-wrap .zk-board')).getBoundingClientRect();
    const v = document.getElementById('sim-view');
    return {
      dock: v.classList.contains('sensor-open'), vw: v.clientWidth,
      panel: [p.left, p.top, p.right, p.bottom], board: [b.left, b.top, b.right, b.bottom],
      overlap: !(p.right <= b.left || p.left >= b.right || p.bottom <= b.top || p.top >= b.bottom)
    };
  });
  check('★ 窄栏时面板挪到左侧工作区（位于掌控板左边）',
    geo.panel[2] <= geo.board[0] + 2, JSON.stringify(geo));
  check('★ 面板与掌控板不再重叠', !geo.overlap, JSON.stringify(geo));
  await page.screenshot({ path: path.join(DOCS, 'shot-r94-sensor-panel.png') });

  /* ================= 5. 风扇卡片 ================= */
  console.log('\n【5. 风扇卡片：静态图标 + 按功率变速】');
  await page.evaluate(() => ZKB.SimBoard.setDevices(['fan']));
  await page.waitForTimeout(400);
  const fan0 = await page.evaluate(() => ({
    card: !!document.getElementById('card-fan'),
    staticIcon: !!document.querySelector('#card-fan .card-head .fan-static'),
    headSpin: !!document.querySelector('#card-fan .card-head .spin'),
    blade: !!document.querySelector('#card-fan .fan-wrap .fan-spin')
  }));
  check('★ 卡片头是静态风扇图标、左侧有仿真风扇',
    fan0.card && fan0.staticIcon && !fan0.headSpin && fan0.blade, JSON.stringify(fan0));
  await page.evaluate(() => {
    const sl = document.getElementById('sl-fan');
    sl.value = '80'; sl.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  const spin80 = await page.evaluate(() => {
    const b = document.querySelector('#card-fan .fan-wrap .fan-spin');
    return { on: b.classList.contains('spin'), dur: b.style.getPropertyValue('--spin-dur'),
      headSpin: !!document.querySelector('#card-fan .card-head .spin') };
  });
  check('★ 功率 80 时只有仿真风扇在转，且转速随功率', spin80.on && !!spin80.dur && !spin80.headSpin,
    JSON.stringify(spin80));
  await page.evaluate(() => {
    const sl = document.getElementById('sl-fan');
    sl.value = '0'; sl.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(250);
  check('★ 功率 0 时仿真风扇停转', await page.evaluate(() =>
    !document.querySelector('#card-fan .fan-wrap .fan-spin').classList.contains('spin')));
  await page.locator('#card-fan').screenshot({ path: path.join(DOCS, 'shot-r94-fan.png') });

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
