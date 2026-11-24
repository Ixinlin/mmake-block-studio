/* ============================================================
 * browser-check-r78.js —— 真浏览器验证第七十八轮
 *
 *   node tools/browser-check-r78.js [网址]
 *
 *   1. 右下角 MQTT 消息弹窗彻底消失
 *   2. 控制分类出现「等待直到」，可拖入工作区
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_CTRL = path.join(ROOT, 'docs', 'shot-r78-control.png');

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
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.Blockly && window.ZKB.SimBoard,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  /* ================= 1. 弹窗 ================= */
  console.log('\n【1. 右下角 MQTT 消息弹窗已移除】');
  const state = await page.evaluate(() => {
    const Z = window.ZKB;
    Z.clearMqttMessages();
    Z.showMqttMessage('加速度值/状态', '1000');
    const fixedCards = Array.from(document.querySelectorAll('body > div'))
      .filter(x => /MQTT 消息/.test(x.textContent || '') &&
        getComputedStyle(x).position === 'fixed' && !x.classList.contains('hidden'))
      .map(x => x.id || x.className);
    return {
      popup: !!document.getElementById('mqtt-popup'),
      list: !!document.getElementById('mp-list'),
      count: Z.mqttMessageCount(),
      fixedCards
    };
  });
  check('★ 消息弹窗 DOM 已不存在', !state.popup && !state.list, JSON.stringify(state));
  check('★ 模拟收到消息也不会出现弹窗', state.count === 0 && state.fixedCards.length === 0,
    JSON.stringify(state));

  /* ================= 2. 等待直到 ================= */
  console.log('\n【2. 控制分类的「等待直到」】');
  const row = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.trim() === '控制');
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  check('★ 左侧有控制分类', !!row);
  if (row) {
    await page.mouse.click(row.x, row.y);
    await page.waitForTimeout(700);
  }
  const fly = (await page.evaluate(() => Array.from(document.querySelectorAll('.blocklyFlyout text'))
    .map(t => t.textContent).join('|'))).replace(/\u00a0/g, ' ');
  check('★ 飞出区出现「等待直到」', /等待直到/.test(fly), fly.slice(0, 260));
  check('★ 与等待秒 / 毫秒同组', /等待/.test(fly) && /秒/.test(fly), fly.slice(0, 260));
  await page.screenshot({ path: SHOT_CTRL });

  const built = await page.evaluate(() => {
    const ws = window.Blockly.getMainWorkspace();
    ws.clear();
    const wait = ws.newBlock('zk_wait_until');
    wait.initSvg(); wait.render(); wait.moveBy(120, 120);
    const yes = ws.newBlock('logic_boolean'); yes.setFieldValue('TRUE', 'BOOL');
    yes.initSvg(); yes.render();
    wait.getInput('BOOL').connection.connect(yes.outputConnection);
    return {
      n: ws.getAllBlocks(false).length,
      types: ws.getAllBlocks(false).map(b => b.type),
      colour: wait.getColour()
    };
  });
  check('★ 可拖入工作区并接上条件',
    built.n === 2 && built.types.indexOf('zk_wait_until') >= 0, JSON.stringify(built));
  check('★ 积木是控制分类金黄', built.colour === '#f5ad21', built.colour);

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
