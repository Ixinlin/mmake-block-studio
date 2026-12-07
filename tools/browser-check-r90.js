/* ============================================================
 * browser-check-r90.js —— 真浏览器验证第九十轮
 *
 *   node tools/browser-check-r90.js [网址]
 *
 *   1. 直流电机默认静止，正转/反转/停止与舞台快速调参
 *   2. 模拟小车卡片方向、车速、状态与障碍计数
 *   3. 示例④元素默认选择与舞台运行效果
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}
const shot = n => path.join(ROOT, 'docs', 'shot-r90-' + n);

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

  /* ================= 1. 直流电机 ================= */
  console.log('\n【1. 直流电机：默认静止 + 舞台调参】');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['motor']));
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(500);
  const m0 = await page.evaluate(() => {
    const c = document.getElementById('card-motor'), s = c.querySelector('.motor-spin');
    return { vel: ZKB.state.devices.motor.vel, cls: s.getAttribute('class'),
      anim: getComputedStyle(s).animationName,
      state: c.querySelector('#v-motor-state').textContent,
      on: Array.from(c.querySelectorAll('[data-motor].on')).map(b => b.dataset.motor) };
  });
  check('★ 初始 vel=0、无 spin 动画、停止按钮高亮',
    m0.vel === 0 && m0.anim === 'none' && m0.state === '停止' &&
    m0.on.length === 1 && m0.on[0] === '0', JSON.stringify(m0));

  await page.click('#card-motor [data-motor="60"]');
  await page.waitForTimeout(260);
  const mf = await page.evaluate(() => {
    const s = document.querySelector('#card-motor .motor-spin');
    return { vel: ZKB.state.devices.motor.vel, anim: getComputedStyle(s).animationName,
      dir: s.style.animationDirection, state: document.querySelector('#v-motor-state').textContent };
  });
  check('★ 点正转后开始旋转（animation=spin，方向 normal）',
    mf.vel === 60 && mf.anim === 'spin' && mf.dir === 'normal' && mf.state === '正转', JSON.stringify(mf));

  await page.click('#card-motor [data-motor="-60"]');
  await page.waitForTimeout(240);
  check('★ 点反转后方向反向',
    await page.evaluate(() => {
      const s = document.querySelector('#card-motor .motor-spin');
      return ZKB.state.devices.motor.vel === -60 && s.style.animationDirection === 'reverse' &&
        document.querySelector('#v-motor-state').textContent === '反转';
    }));

  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(650);
  const sc = await page.evaluate(() => ({
    n: document.querySelectorAll('[data-motor-choice]').length,
    labels: Array.from(document.querySelectorAll('.stage-motor-choice')).map(b => b.textContent.trim()),
    hasSlider: !!document.querySelector('.stage-param-card input[type="range"]')
  }));
  check('★ 舞台参数卡有正转/反转/停止与转速滑杆',
    sc.n === 3 && sc.labels.join(',') === '正转,反转,停止' && sc.hasSlider, JSON.stringify(sc));

  await page.click('[data-motor-choice="0"]');
  await page.waitForTimeout(260);
  const ms = await page.evaluate(() => ({
    vel: ZKB.state.devices.motor.vel,
    anim: getComputedStyle(document.querySelector('#card-motor .motor-spin')).animationName,
    on: Array.from(document.querySelectorAll('[data-motor-choice].on')).map(b => b.dataset.motorChoice)
  }));
  check('★ 舞台点停止 → 电机停转且舞台按钮高亮',
    ms.vel === 0 && ms.anim === 'none' && ms.on.join(',') === '0', JSON.stringify(ms));
  await page.click('[data-motor-choice="-60"]');
  await page.waitForTimeout(300);
  check('★ 舞台点反转 → 卡片与舞台方向同步',
    await page.evaluate(() => ZKB.state.devices.motor.vel === -60 &&
      document.querySelector('#v-motor-state').textContent === '反转'));
  await page.screenshot({ path: shot('motor-stage.png') });

  /* ================= 2. 模拟小车卡片 ================= */
  console.log('\n【2. 模拟小车卡片】');
  await page.evaluate(() => ZKB.SimBoard.setDevices(['car']));
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(550);
  const c0 = await page.evaluate(() => ({
    dirs: document.querySelectorAll('#card-car [data-car-dir]').length,
    slider: !!document.querySelector('#card-car #sl-car'),
    state: document.querySelector('#v-car-state').textContent,
    obs: document.querySelector('#v-car-obs').textContent
  }));
  check('★ 小车卡片有 5 个方向按钮 / 车速滑杆 / 状态 / 障碍数',
    c0.dirs === 5 && c0.slider && c0.state === '停止' && c0.obs === '0', JSON.stringify(c0));

  await page.click('#card-car [data-car-dir="f"]');
  await page.waitForTimeout(300);
  const cf = await page.evaluate(() => ({
    l: ZKB.state.devices.car.l, r: ZKB.state.devices.car.r,
    dir: ZKB.state.devices.car._dir,
    state: document.querySelector('#v-car-state').textContent,
    on: Array.from(document.querySelectorAll('#card-car [data-car-dir].on')).map(b => b.dataset.carDir)
  }));
  check('★ 点前进 → 左右轮同速 60、状态前进、按钮高亮',
    cf.l === 60 && cf.r === 60 && cf.dir === 'f' && cf.state === '前进' &&
    cf.on.join(',') === 'f', JSON.stringify(cf));

  await page.evaluate(() => {
    const sl = document.querySelector('#card-car #sl-car');
    sl.value = '30';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(260);
  check('★ 拖车速滑杆后左右轮降为 30',
    await page.evaluate(() => ZKB.state.devices.car.l === 30 && ZKB.state.devices.car.r === 30));

  await page.click('#card-car [data-car-dir="r"]');
  await page.waitForTimeout(220);
  check('★ 点右转 → 左右轮差速',
    await page.evaluate(() => ZKB.state.devices.car.l === 30 && ZKB.state.devices.car.r === -30));

  await page.click('#card-car [data-car-dir="s"]');
  await page.waitForTimeout(220);
  check('★ 点停止 → 左右轮归零、状态停止',
    await page.evaluate(() => ZKB.state.devices.car.l === 0 && ZKB.state.devices.car.r === 0 &&
      document.querySelector('#v-car-state').textContent === '停止'));
  await page.screenshot({ path: shot('car.png') });

  /* ================= 3. 示例④ ================= */
  console.log('\n【3. 示例④超声避障小车】');
  await page.click('#btn-examples');
  await page.waitForTimeout(220);
  await page.click('#examples-menu .menu-item[data-i="3"]');
  await page.waitForTimeout(900);
  const ex = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace(), its = ZKB.Stage.getItems();
    const moves = ws.getAllBlocks(false).filter(b => b.type === 'zk_mv_goto').map(b => {
      const v = b.getFieldValue('EL');
      const it = its.filter(i => i.uid === v)[0];
      return it && it.k;
    });
    return { moves: moves, tops: ws.getTopBlocks(false).length,
      mode: document.querySelector('.mode-tab.active').dataset.mode };
  });
  check('★ 载入后运动积木默认元素：行人5块 + 小车1块',
    ex.moves.filter(k => k === 'pedestrian').length === 5 &&
    ex.moves.filter(k => k === 'car').length === 1, JSON.stringify(ex));
  check('★ 示例④仍是双程序并行且自动切舞台',
    ex.tops === 2 && ex.mode === 'stage', JSON.stringify(ex));

  const before = await page.evaluate(() => {
    const its = ZKB.Stage.getItems();
    const p = its.filter(i => i.k === 'pedestrian')[0], c = its.filter(i => i.k === 'car')[0];
    return { py: p.y, cx: c.x };
  });
  await page.evaluate(() => ZKB.SimEngine.run(Blockly.getMainWorkspace()));
  await page.waitForTimeout(6200);
  const after = await page.evaluate(() => {
    const its = ZKB.Stage.getItems();
    const p = its.filter(i => i.k === 'pedestrian')[0], c = its.filter(i => i.k === 'car')[0];
    const g = document.querySelector('.stage-item[data-uid="' + c.uid + '"] .stage-item-label');
    return { py: p.y, cx: c.x, label: g && g.getAttribute('data-txt'),
      dist: ZKB.state.devices.car._dist, l: ZKB.state.devices.car.l };
  });
  check('★ 运行时行人沿斑马线走到对面（y 明显变大）',
    after.py > before.py + 150, JSON.stringify({ before, after }));
  check('★ 运行时小车前进并在障碍物前停车测距',
    after.cx > before.cx + 100 && after.dist != null && after.dist < 200,
    JSON.stringify({ before, after }));
  check('★ 舞台小车标签显示实时测距',
    /距/.test(after.label || '') && /cm/.test(after.label || ''), String(after.label));
  await page.screenshot({ path: shot('stage.png') });

  check('★ 全程无页面脚本错误', errors.length === 0, errors.join(' | '));
  console.log('\n通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('校验异常', e); process.exit(1); });
