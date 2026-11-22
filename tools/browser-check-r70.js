/* ============================================================
 * browser-check-r70.js —— 真浏览器验证第七十轮
 *
 *   node tools/browser-check-r70.js [网址]
 *
 *   1. 逻辑分类：文本判断分组 + 文本积木（R71 起 MQTT 消息块已移出逻辑）
 *   2. 拓展库：水位 / 旋钮 / 有源蜂鸣器三张卡片、滑杆、开关、舞台元素
 *   3. 运行程序：水位超阈值时蜂鸣器真的响
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_LOGIC = path.join(ROOT, 'docs', 'shot-r70-logic.png');
const SHOT_DEVICES = path.join(ROOT, 'docs', 'shot-r70-devices.png');
const SHOT_STAGE = path.join(ROOT, 'docs', 'shot-r70-stage.png');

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
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  /* ================= 1. 逻辑分类文本判断 ================= */
  console.log('\n【1. 逻辑模块文本判断】');
  const logicRow = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.blocklyTreeRow'));
    const r = rows.find(x => x.textContent.trim().indexOf('逻辑') >= 0);
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  check('★ 左侧有「逻辑」分类', !!logicRow, JSON.stringify(logicRow));
  if (logicRow) {
    await page.mouse.click(logicRow.x, logicRow.y);
    await page.waitForTimeout(700);
    const fly = await page.evaluate(() => {
      const f = document.querySelector('.blocklyFlyout');
      if (!f) return null;
      const labels = Array.from(document.querySelectorAll('.zk-board-group'))
        .map(x => x.textContent.trim());
      /* Blockly 的积木文字在 SVG <text> 节点里，flyout 容器自身的
         textContent 取不到，要把所有 text 节点拼起来看。 */
      const txt = Array.from(document.querySelectorAll('.blocklyFlyout text'))
        .map(t => t.textContent || '').join('|');
      return {
        labels: labels,
        /* Blockly 渲染时把空格换成不换行空格（U+00A0），用 \s 兼容 */
        hasMsg: /MQTT\s*收到的消息内容/.test(txt),
        hasOn: /\bon\b/.test(txt),
        blocks: document.querySelectorAll('.blocklyFlyout .blocklyDraggable').length,
        sample: txt.slice(0, 260)
      };
    });
    check('★ 飞出区出现「文本判断」分组标题',
      !!fly && fly.labels.some(t => t.indexOf('文本判断') >= 0), JSON.stringify(fly));
  /* 第七十一轮：按用户要求 MQTT 消息积木已退出逻辑分类，文本积木从高级移入。
     这里改为验证新布局（原「MQTT 消息 = on」组合的断言已过期）。 */
  check('★ 逻辑分类有文本积木、无 MQTT 消息块',
    !!fly && !fly.hasMsg && fly.hasOn && /创建文本/.test(fly.sample), JSON.stringify(fly));
    check('★ 飞出区有多块可拖积木', !!fly && fly.blocks >= 3, JSON.stringify(fly));
    await page.screenshot({ path: SHOT_LOGIC });
    check('★ 逻辑分类截图已保存', fs.existsSync(SHOT_LOGIC));
  }
  /* 把参考组合真的载入工作区，验证能渲染 */
  const cmpLoaded = await page.evaluate(() => {
    const B = window.Blockly, ws = B.getMainWorkspace();
    ws.clear();
    const xml = '<xml><block type="controls_if" x="60" y="60">' +
      '<value name="IF0"><block type="logic_compare"><field name="OP">EQ</field>' +
      '<value name="A"><block type="zk_mqtt_msg"></block></value>' +
      '<value name="B"><shadow type="text"><field name="TEXT">on</field></shadow></value>' +
      '</block></value></block></xml>';
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    return ws.getAllBlocks(false).map(b => b.type);
  });
  check('★ 「MQTT 消息 = "on"」组合能在工作区渲染',
    cmpLoaded.indexOf('logic_compare') >= 0 && cmpLoaded.indexOf('zk_mqtt_msg') >= 0 &&
    cmpLoaded.indexOf('text') >= 0, JSON.stringify(cmpLoaded));

  /* ================= 2. 三个新设备卡片 ================= */
  console.log('\n【2. 拓展库三个新设备】');
  /* setMode 是 app.js 的内部函数，未挂到 ZKB 上；用真实点击页签切换视图 */
  await page.click('.mode-tab[data-mode="sim"]');
  await page.evaluate(() => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices(['water', 'knob', 'activeBuzzer']);
    Z.SimBoard.setConnected({ water: 'P0', knob: 'P1', activeBuzzer: 'P0' });
  });
  await page.waitForTimeout(700);
  const cards = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.dev-card').forEach(c => {
      out.push({
        title: (c.querySelector('.card-title') || c.querySelector('b') || {}).textContent || '',
        text: c.textContent.replace(/\s+/g, ' ').slice(0, 220),
        sliders: Array.from(c.querySelectorAll('input[type=range]')).map(i => i.id),
        btn: !!c.querySelector('[data-abuzzer="1"]')
      });
    });
    return out;
  });
  check('★ 虚拟仿真里出现三张新卡片', cards.length >= 3, JSON.stringify(cards.map(c => c.text.slice(0, 60))));
  check('★ 水位卡片有滑杆与模拟值读数',
    cards.some(c => c.sliders.indexOf('sl-water') >= 0 && /模拟值/.test(c.text)),
    JSON.stringify(cards.map(c => c.sliders)));
  check('★ 旋钮卡片有滑杆与模拟值读数',
    cards.some(c => c.sliders.indexOf('sl-knob') >= 0 && /模拟值/.test(c.text)));
  check('★ 蜂鸣器卡片有「打开 / 关闭」按钮',
    cards.some(c => c.btn && /高电平/.test(c.text)));

  /* 拖水位滑杆 → 读数联动 */
  const slide = await page.evaluate(() => {
    const sl = document.querySelector('#sl-water');
    if (!sl) return null;
    sl.value = '80';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
    return {
      pct: (document.querySelector('#v-water-pct') || {}).textContent,
      adc: (document.querySelector('#v-water-adc') || {}).textContent
    };
  });
  check('★ 拖水位滑杆到 80%，模拟值同步为 3276',
    !!slide && slide.pct === '80' && slide.adc === '3276', JSON.stringify(slide));
  const knobSlide = await page.evaluate(() => {
    const sl = document.querySelector('#sl-knob');
    if (!sl) return null;
    sl.value = '25';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
    return {
      pct: (document.querySelector('#v-knob-pct') || {}).textContent,
      adc: (document.querySelector('#v-knob-adc') || {}).textContent
    };
  });
  check('★ 拖旋钮到 25%，模拟值同步为 1024',
    !!knobSlide && knobSlide.pct === '25' && knobSlide.adc === '1024', JSON.stringify(knobSlide));
  /* 点蜂鸣器卡片按钮 */
  await page.evaluate(() => document.querySelector('[data-abuzzer="1"]').click());
  await page.waitForTimeout(250);
  const buzOn = await page.evaluate(() => (document.querySelector('#v-abuzzer') || {}).textContent);
  check('★ 点卡片「打开」后状态变为响', /响/.test(buzOn || ''), String(buzOn));
  await page.evaluate(() => document.querySelector('[data-abuzzer="0"]').click());
  await page.waitForTimeout(250);
  const buzOff = await page.evaluate(() => (document.querySelector('#v-abuzzer') || {}).textContent);
  check('★ 点「关闭」后状态变为关闭', /关闭/.test(buzOff || ''), String(buzOff));
  await page.screenshot({ path: SHOT_DEVICES });
  check('★ 设备卡片截图已保存', fs.existsSync(SHOT_DEVICES));

  /* ================= 3. 舞台元素 ================= */
  console.log('\n【3. 舞台模式元素】');
  await page.click('.mode-tab[data-mode="stage"]');
  await page.waitForTimeout(600);
  const stage = await page.evaluate(() => {
    const Z = window.ZKB;
    if (!Z.Stage || !Z.Stage.getItems) return null;
    const items = Z.Stage.getItems().map(i => i.k);
    const svg = document.querySelector('#stage-host svg');
    return {
      items: items,
      text: svg ? (svg.textContent || '').slice(0, 500) : ''
    };
  });
  check('★ 舞台出现水位 / 旋钮 / 蜂鸣器三个元素',
    !!stage && ['waterSensor', 'knobPot', 'activeBuzzerBox']
      .every(k => stage.items.indexOf(k) >= 0), JSON.stringify(stage && stage.items));
  check('★ 舞台元素上能读到模拟值文字',
    !!stage && /4095|3276|1024|电平/.test(stage.text), (stage && stage.text || '').slice(0, 160));
  await page.screenshot({ path: SHOT_STAGE });
  check('★ 舞台截图已保存', fs.existsSync(SHOT_STAGE));

  /* ================= 4. 运行程序驱动蜂鸣器 ================= */
  console.log('\n【4. 运行程序联动】');
  const built = await page.evaluate(() => {
    const B = window.Blockly, ws = B.getMainWorkspace(), Z = window.ZKB;
    ws.clear();
    Z.SimBoard.setDevices(['water', 'knob', 'activeBuzzer']);
    /* doRun 的接线校验读的是 WireLib 自己的连接表（不是 SimBoard.state.connected）。
       先写入持久化连接，再用 autoConnectAll → loadConns 让校验通过，
       相当于学生点了「硬件连接 → 自动连线」。 */
    Z.Store.setLocal('zkb_connections_v1', [
      { devId: 'water', port: 'P0' },
      { devId: 'knob', port: 'P1' },
      { devId: 'activeBuzzer', port: 'P2' }
    ]);
    Z.WireLib.autoConnectAll();
    Z.SimBoard.setConnected({ water: 'P0', knob: 'P1', activeBuzzer: 'P2' });
    Z.state.devices.water.pct = 90;
    Z.state.devices.activeBuzzer.on = false;
    const hat = ws.newBlock('zk_when_start'); hat.initSvg(); hat.render();
    hat.moveTo(new B.utils.Coordinate(60, 60));
    const iff = ws.newBlock('controls_if'); iff.initSvg(); iff.render();
    const cmp = ws.newBlock('logic_compare'); cmp.setFieldValue('GTE', 'OP'); cmp.initSvg(); cmp.render();
    const num = ws.newBlock('math_number'); num.setFieldValue('80', 'NUM'); num.initSvg(); num.render();
    const wp = ws.newBlock('zk_water_pct'); wp.initSvg(); wp.render();
    const bon = ws.newBlock('zk_active_buzzer_on'); bon.initSvg(); bon.render();
    hat.nextConnection.connect(iff.previousConnection);
    cmp.getInput('A').connection.connect(wp.outputConnection);
    cmp.getInput('B').connection.connect(num.outputConnection);
    iff.getInput('IF0').connection.connect(cmp.outputConnection);
    iff.getInput('DO0').connection.connect(bon.previousConnection);
    return ws.getAllBlocks(false).length;
  });
  check('★ 搭好「水位 ≥ 80 → 打开蜂鸣器」程序', built >= 6, String(built));
  await page.click('#btn-run');
  await page.waitForTimeout(1100);
  const runState = await page.evaluate(() => ({
    on: !!(window.ZKB.state.devices.activeBuzzer || {}).on,
    card: (document.querySelector('#v-abuzzer') || {}).textContent || ''
  }));
  check('★ 水位 90% 时程序真的打开蜂鸣器', runState.on, JSON.stringify(runState));
  check('★ 卡片状态跟着程序变化', /响/.test(runState.card), JSON.stringify(runState));
  /* 这类一次性程序跑完会自动结束，#btn-stop 会变回 disabled，
     这里直接调引擎 stop() 做清理，避免等按钮超时。 */
  await page.evaluate(() => window.ZKB.SimEngine.stop());
  await page.waitForTimeout(250);
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('校验异常：', e); process.exit(1); });
