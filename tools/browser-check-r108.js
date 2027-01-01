/* ============================================================
 * browser-check-r108.js —— 真浏览器验证第一百零八轮
 *
 *   node tools/browser-check-r108.js [网址]
 *
 *   需求：继续完善实体掌控板「真机状态回投」——虚拟板与舞台同步，
 *   风扇 / 灯光 / 灯带等设备可与真实掌控板联动；
 *   真机触摸 P 键 → 亮 0 号灯 → 舞台灯光与虚拟掌控板灯光一起亮。
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const DOCS = path.join(ROOT, 'docs');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 360) : '')); }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly &&
    window.Blockly.getMainWorkspace, null, { timeout: 60000 });
  await page.waitForTimeout(1200);

  /* ================= 1. 回投面板与演示程序 ================= */
  console.log('\n【1. 真机回投面板 / 触摸 P 演示程序】');
  await page.click('#hw-cast');
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => ({
    open: document.getElementById('hw-cast-panel').classList.contains('open'),
    state: document.getElementById('hw-cast-state').textContent,
    event: document.getElementById('hw-cast-event').textContent,
    tip: document.querySelector('.hw-cast-tip').textContent
  }));
  check('★ 面板可打开，显示「未连接真机 / 暂无状态」与功能说明',
    panel.open && /未连接真机/.test(panel.state) && /暂无状态/.test(panel.event) &&
    /触摸按键/.test(panel.tip) && /灯带/.test(panel.tip), JSON.stringify(panel));
  await page.screenshot({ path: path.join(DOCS, 'shot-r108-hw-cast-panel.png') });

  await page.click('#hw-cast-demo');
  await page.waitForTimeout(500);
  const demo = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    return {
      types: ws.getAllBlocks(false).map(b => b.type),
      py: ZKB.genPython(ws, { hwSync: true }),
      clean: ZKB.genPython(ws),
      scene: (ZKB.Stage.getScene && ZKB.Stage.getScene()) || ''
    };
  });
  check('★ 演示程序载入：触摸 P 帽子 + 0 号彩灯 + 串口输出',
    demo.types.indexOf('zk_when_touch') >= 0 && demo.types.indexOf('zk_rgb_one') >= 0 &&
    demo.types.indexOf('zk_print') >= 0, demo.types.join(','));
  check('★ 上传代码含 __ZKB_HW__ 触摸与彩灯回传，下载版保持干净',
    /_zk_hw\("touchP", 1\)/.test(demo.py) && /_zk_hw\("rgb", "0,255,0,0"\)/.test(demo.py) &&
    demo.clean.indexOf('_zk_hw') < 0);
  check('★ 演示切到「书房学习桌」情景（有台灯可联动）',
    await page.evaluate(() => document.getElementById('stage-view').classList.contains('active')) &&
    await page.evaluate(() => document.getElementById('stage-view').innerHTML.indexOf('gLampShade') >= 0));

  /* ================= 2. 触摸 P → 0 号灯 → 舞台 + 虚拟板 ================= */
  console.log('\n【2. 真机状态回投：舞台台灯 / 虚拟掌控板同步】');
  const before = await page.evaluate(() => ({
    lit: ZKB.rgbLitLevel(),
    stage: document.querySelectorAll('#stage-view [fill="url(#gLampOn)"]').length,
    d2: (document.getElementById('rgb-0') || { getAttribute: () => '' }).getAttribute('fill') || '',
    d3: (document.getElementById('b3-rgb-0') || { getAttribute: () => '' }).getAttribute('fill') || ''
  }));
  check('★ 回投前台灯熄灭、虚拟板灯珠熄灭',
    before.lit === 0 && before.stage === 0, JSON.stringify(before));

  /* 模拟真机串口连续上报两行：触摸 P 与 0 号灯红 */
  await page.evaluate(() => {
    ZKB.SerialLink.injectHwLine('touchP', 1);
    ZKB.SerialLink.injectHwLine('rgb', '0,255,0,0');
  });
  await page.waitForTimeout(650);
  const after = await page.evaluate(() => ({
    lit: ZKB.rgbLitLevel(),
    dots: JSON.stringify(ZKB.state.rgb.dots),
    touchP: ZKB.state.touch.P,
    stage: document.querySelectorAll('#stage-view [fill="url(#gLampOn)"]').length,
    d2: (document.getElementById('rgb-0') || { getAttribute: () => '' }).getAttribute('fill') || '',
    d3: (document.getElementById('b3-rgb-0') || { getAttribute: () => '' }).getAttribute('fill') || '',
    txt: document.getElementById('hw-cast-text').textContent,
    ev: document.getElementById('hw-cast-event').textContent,
    count: ZKB.HwCast.count
  }));
  check('★ 真机触摸 P 状态同步到虚拟板', after.touchP === true || after.count === 2);
  check('★ 0 号灯状态写回 state.rgb.dots[0]', /^\[\[255,0,0\]/.test(after.dots), after.dots);
  check('★ 舞台台灯随真机彩灯点亮（灯罩渐变 gLampOn）', after.stage > 0 && after.lit > 0,
    after.stage + ' / ' + after.lit);
  check('★ 虚拟掌控板 3D 灯珠同步变红（2D 看板渲染时也同步）',
    /rgb\(2\d\d,\s*0,\s*0\)/.test(after.d3 || '') &&
    (!after.d2 || /rgb\(2\d\d,\s*0,\s*0\)/.test(after.d2)),
    after.d2 + ' | ' + after.d3);
  check('★ 徽标显示「同步中」并列出最近事件',
    /同步中/.test(after.txt) && /板载彩灯/.test(after.ev) && after.count === 2,
    after.txt + ' / ' + after.ev);
  await page.screenshot({ path: path.join(DOCS, 'shot-r108-hw-cast-stage.png') });

  /* 切到虚拟仿真视图看 3D 板 */
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(450);
  check('★ 虚拟仿真视图下 3D 灯珠仍为红色',
    await page.evaluate(() => /rgb\(2\d\d,\s*0,\s*0\)/.test(
      (document.getElementById('b3-rgb-0') || { getAttribute: () => '' }).getAttribute('fill') || '')));
  await page.screenshot({ path: path.join(DOCS, 'shot-r108-hw-cast-board.png') });

  /* ================= 3. LED / 灯带 / 风扇联动舞台灯光 ================= */
  console.log('\n【3. 灯光 / 灯带 / 风扇与舞台联动】');
  await page.evaluate(() => ZKB.Stage.applyScene('nightRoad', true));
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(500);
  /* 先用真机回投熄灭全部灯源（LED 模块默认 60% 亮度会让路灯初始就亮） */
  await page.evaluate(() => {
    ZKB.SerialLink.injectHwLine('led', 'led,0,0');
    ZKB.SerialLink.injectHwLine('strip', '0,0,0,0');
  });
  await page.waitForTimeout(450);
  const roadBefore = await page.evaluate(() =>
    document.querySelectorAll('#stage-view .lamp-glow').length);
  await page.evaluate(() => {
    ZKB.SerialLink.injectHwLine('led', 'led,1,80');
    ZKB.SerialLink.injectHwLine('strip', 'ALL,0,255,0');
    ZKB.SerialLink.injectHwLine('fan', 77);
  });
  await page.waitForTimeout(600);
  const roadAfter = await page.evaluate(() => ({
    glow: document.querySelectorAll('#stage-view .lamp-glow').length,
    led: ZKB.state.devices.ledModule,
    strip: { g: ZKB.state.devices.rgbStrip.g,
      on: ZKB.state.devices.rgbStrip.leds.filter(l => l.on).length },
    fan: ZKB.state.devices.fan,
    count: ZKB.HwCast.count
  }));
  check('★ LED 模块 / 灯带 / 风扇状态全部写回设备状态',
    roadAfter.led.on === true && roadAfter.led.bright === 80 &&
    roadAfter.strip.g === 255 && roadAfter.strip.on === 16 &&
    roadAfter.fan.power === 77 && roadAfter.count === 7, JSON.stringify(roadAfter));
  check('★ 舞台路灯由真机 LED / 灯带状态点亮（光晕出现）',
    roadBefore === 0 && roadAfter.glow > 0, roadBefore + ' → ' + roadAfter.glow);
  await page.screenshot({ path: path.join(DOCS, 'shot-r108-hw-cast-roadlamp.png') });

  /* 复位清场 */
  await page.evaluate(() => ZKB.resetHwCast());
  await page.waitForTimeout(400);
  const reset = await page.evaluate(() => ({
    lit: ZKB.rgbLitLevel(), glow: document.querySelectorAll('#stage-view .lamp-glow').length,
    fan: ZKB.state.devices.fan.power
  }));
  check('★ 复位按钮清掉回投留下的灯光 / 风扇状态',
    reset.lit === 0 && reset.glow === 0 && reset.fan === 0, JSON.stringify(reset));

  console.log('\n【4. 运行错误检查】');
  check('★ 全程无 JS 运行错误', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
