/* ============================================================
 * browser-check-r62.js —— 真浏览器验证第六十二轮
 *
 *   node tools/browser-check-r62.js [网址]
 *
 * 只验「看起来对不对」的事：
 *   1. 外观积木把舞台背景真的刷成纯白
 *   2. 掌控板 6 个子分类默认折叠、点击后展开
 *   3. 舞台元素下方的参数卡可见、可拖动、改值同步
 *   4. C 形积木嵌套后高度真的会自适应（量 getHeightWidth）
 *   5. 雨滴传感器卡片 / 舞台元素 / 雨量滑杆
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT = path.join(ROOT, 'docs', 'shot-r62-stage.png');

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
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

  console.log('打开 ' + URL_);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.ZKB.Stage,
    null, { timeout: 60000 });
  await page.waitForTimeout(1800);

  /* ---------- 1. 掌控板分类：默认折叠 / 点击展开 ---------- */
  console.log('\n【1. 掌控板分类折叠】');
  const fold0 = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.blocklyToolboxCategory.zk-board-child'));
    return {
      n: rows.length,
      visible: rows.filter((r) => r.getBoundingClientRect().height > 0).length,
      open: document.body.classList.contains('zk-board-open'),
      order: Array.from(document.querySelectorAll('.blocklyTreeLabel'))
        .map((n) => n.textContent.trim())
    };
  });
  check('★ 6 个子分类都在工具箱里', fold0.n === 6, fold0.n);
  check('★ 默认自动折叠（子分类不可见）', fold0.visible === 0 && !fold0.open,
    JSON.stringify(fold0));
  check('★ 左侧主模块顺序 = 控制→逻辑→屏幕显示→运动→外观→变量→掌控板→高级',
    fold0.order.slice(0, 7).join(',') === '控制,逻辑,屏幕显示,运动,外观,变量,掌控板' &&
    fold0.order.indexOf('高级') > fold0.order.indexOf('掌控板'),
    fold0.order.slice(0, 10).join(','));

  await page.click('.blocklyToolboxCategory.zk-board-toggle > .blocklyTreeRow');
  await page.waitForTimeout(400);
  const fold1 = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.blocklyToolboxCategory.zk-board-child'));
    return { visible: rows.filter((r) => r.getBoundingClientRect().height > 0).length,
      open: document.body.classList.contains('zk-board-open') };
  });
  check('★ 点「掌控板」后 6 个子分类展开', fold1.open && fold1.visible === 6,
    JSON.stringify(fold1));
  await page.click('.blocklyToolboxCategory.zk-board-toggle > .blocklyTreeRow');
  await page.waitForTimeout(300);

  /* ---------- 2. 舞台背景刷白 ---------- */
  console.log('\n【2. 外观积木：舞台背景设为纯白】');
  const bg0 = await page.evaluate(() => {
    const t = document.getElementById('zk-bg-tint');
    return { exists: !!t, fill: t && t.getAttribute('fill'),
      opacity: t && t.getAttribute('opacity') };
  });
  check('★ 舞台有背景覆层，初始不生效', bg0.exists && bg0.opacity === '0',
    JSON.stringify(bg0));
  await page.evaluate(() => window.ZKB.Stage.setBgPreset('white'));
  await page.waitForTimeout(300);
  const bg1 = await page.evaluate(() => {
    const t = document.getElementById('zk-bg-tint');
    const r = t.getBoundingClientRect();
    return { fill: t.getAttribute('fill'), opacity: t.getAttribute('opacity'),
      w: Math.round(r.width), h: Math.round(r.height),
      state: window.ZKB.Stage.bgState() };
  });
  check('★ 背景真的变成纯白且铺满舞台',
    bg1.fill === '#ffffff' && bg1.opacity === '1' && bg1.w > 300 && bg1.h > 200,
    JSON.stringify(bg1));
  check('★ 背景状态可随工程保存', bg1.state && bg1.state.value === '#ffffff');

  /* ---------- 3. 雨滴传感器 + 舞台参数卡 ---------- */
  console.log('\n【3. 雨滴传感器与舞台元素参数卡】');
  await page.evaluate(() => {
    const ZKB = window.ZKB;
    ZKB.SimBoard.setDevices(['rain', 'dht', 'ultrasonic', 'lightExt']);
    if (ZKB.WireLib.autoConnectAll) ZKB.WireLib.autoConnectAll();
    ZKB.Stage.syncDevices();
  });
  await page.waitForTimeout(1200);
  const cards = await page.evaluate(() => {
    const fos = Array.from(document.querySelectorAll('foreignObject.stage-param-fo'));
    const visible = fos.filter((f) => {
      const r = f.getBoundingClientRect();
      return r.width > 20 && r.height > 10;
    });
    const inputs = document.querySelectorAll('foreignObject.stage-param-fo input[type=range]');
    const texts = Array.from(document.querySelectorAll('.stage-param-card'))
      .map((c) => c.textContent).join(' | ');
    const rainEl = document.querySelector('[data-uid] .stage-item-label[data-txt*="雨量"]');
    return { total: fos.length, visible: visible.length, inputs: inputs.length,
      texts, rainLabel: rainEl ? rainEl.getAttribute('data-txt') : '' };
  });
  check('★ 舞台元素下方出现参数卡（foreignObject 可见）',
    cards.visible >= 3, JSON.stringify(cards).slice(0, 260));
  check('★ 参数卡里有可拖动的滑杆', cards.inputs >= 4, cards.inputs);
  check('★ 温湿度卡同时显示温度 / 湿度',
    /温度/.test(cards.texts) && /湿度/.test(cards.texts), cards.texts.slice(0, 200));
  check('★ 雨滴卡显示雨量', /雨量/.test(cards.texts), cards.texts.slice(0, 200));

  /* 拖温度滑杆 */
  const drag = await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('foreignObject.stage-param-fo input[type=range]'));
    const t = inputs.find((el) => /温度/.test(el.parentElement.textContent));
    if (!t) return { found: false };
    t.value = '38';
    t.dispatchEvent(new Event('input', { bubbles: true }));
    return { found: true, state: window.ZKB.state.devices.dht.t,
      card: (document.getElementById('v-dht-t') || {}).textContent };
  });
  check('★ 拖舞台上的温度滑杆，仿真状态同步变成 38',
    drag.found && drag.state === 38, JSON.stringify(drag));
  check('★ 虚拟仿真卡片读数也同步（切页签后仍是 38）', drag.card === '38', drag.card);

  /* 雨量滑杆 → 模拟值 */
  const rainSlide = await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('foreignObject.stage-param-fo input[type=range]'));
    const r = inputs.find((el) => /雨量/.test(el.parentElement.textContent));
    if (!r) return { found: false };
    r.value = '75';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    return { found: true, wet: window.ZKB.state.devices.rain.wet,
      val: (document.getElementById('v-rain-val') || {}).textContent };
  });
  check('★ 舞台上拖雨量，虚拟仿真卡片模拟值同步',
    rainSlide.found && rainSlide.wet === 75 && rainSlide.val === '3071',
    JSON.stringify(rainSlide));

  /* ---------- 4. C 形积木自适应高度 ---------- */
  console.log('\n【4. C 形积木拼接与自适应高度】');
  const cShape = await page.evaluate(() => {
    const B = window.Blockly, ws = B.getMainWorkspace();
    ws.clear();
    const f = ws.newBlock('controls_forever'); f.initSvg(); f.render();
    const h0 = f.getHeightWidth().height;
    const iff = ws.newBlock('controls_if'); iff.initSvg(); iff.render();
    f.getInput('SUBSTACK').connection.connect(iff.previousConnection);
    f.render();
    const h1 = f.getHeightWidth().height;
    let last = iff;
    for (let i = 0; i < 3; i++) {
      const w = ws.newBlock('zk_wait_sec'); w.initSvg(); w.render();
      last.nextConnection.connect(w.previousConnection); last = w;
    }
    f.render();
    const h2 = f.getHeightWidth().height;
    return { empty: h0, withIf: h1, withChain: h2,
      snap: B.config.snapRadius,
      slot: ws.getRenderer().getConstants().EMPTY_STATEMENT_INPUT_HEIGHT };
  });
  check('★ 空 C 形块高度 > 0 且空槽已加高', cShape.empty > 0 && cShape.slot >= 40,
    JSON.stringify(cShape));
  check('★ 塞进「如果」后外层 C 形块自动变高', cShape.withIf > cShape.empty,
    cShape.empty + ' → ' + cShape.withIf);
  check('★ 槽内再接 3 块积木后继续变高', cShape.withChain > cShape.withIf + 80,
    cShape.withIf + ' → ' + cShape.withChain);
  check('★ 吸附半径加大', cShape.snap >= 40, cShape.snap);

  /* 自动包裹：把 C 形块拖到一串积木上方 */
  const autoWrap = await page.evaluate(() => {
    const B = window.Blockly, ws = B.getMainWorkspace();
    ws.clear();
    const f = ws.newBlock('controls_forever'); f.initSvg(); f.render();
    /* 单独一个空 C 形块作参照：包裹前 f 后面外挂着链，
       getHeightWidth() 会把外挂链也算进去，不能拿它当基线。 */
    const empty = ws.newBlock('controls_forever'); empty.initSvg(); empty.render();
    const hEmpty = empty.getHeightWidth().height;
    const a = ws.newBlock('zk_rgb_one'); a.initSvg(); a.render();
    const b = ws.newBlock('zk_wait_sec'); b.initSvg(); b.render();
    f.nextConnection.connect(a.previousConnection);
    a.nextConnection.connect(b.previousConnection);
    const ok = window.ZKB.wrapStatementBlock(f.id);
    f.render();
    return { ok, hEmpty, hAfter: f.getHeightWidth().height,
      slotFirst: f.getInput('SUBSTACK').connection.targetBlock() === a,
      nextGone: !f.nextConnection.isConnected() };
  });
  check('★ C 形块拖到积木链上会自动把下方积木包进执行槽',
    autoWrap.ok && autoWrap.slotFirst && autoWrap.nextGone, JSON.stringify(autoWrap));
  check('★ 包裹后 C 形块按槽内内容自适应变高', autoWrap.hAfter > autoWrap.hEmpty + 20,
    '空 ' + autoWrap.hEmpty + ' → 包了 2 块 ' + autoWrap.hAfter);

  /* ---------- 5. 截图 ---------- */
  console.log('\n【5. 舞台截图】');
  await page.evaluate(() => {
    const ZKB = window.ZKB;
    window.Blockly.getMainWorkspace().clear();
    ZKB.Stage.setBgPreset('white');
    ZKB.Stage.clear();
    ZKB.SimBoard.setDevices(['rain', 'dht']);
    if (ZKB.WireLib.autoConnectAll) ZKB.WireLib.autoConnectAll();
    ZKB.Stage.syncDevices();
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: SHOT });
  check('截图已保存', require('fs').existsSync(SHOT), SHOT);

  const realErrs = errors.filter((e) => !/favicon|ResizeObserver|Autoplay|getContext/i.test(e));
  check('页面无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十二轮真浏览器：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('浏览器校验异常：', e);
  process.exit(2);
});
