/* ============================================================
 * browser-check-r71.js —— 真浏览器验证第七十一轮
 *
 *   node tools/browser-check-r71.js [网址]
 *
 *   1. 左侧分类：文本→逻辑、MQTT 退出逻辑、如果→控制、事件→掌控板
 *   2. 「当点击运行按钮时」在控制分类，点 ▶ 真的执行
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_CTRL = path.join(ROOT, 'docs', 'shot-r71-control.png');
const SHOT_LOGIC = path.join(ROOT, 'docs', 'shot-r71-logic.png');
const SHOT_BOARD = path.join(ROOT, 'docs', 'shot-r71-board.png');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 320) : ''));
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

  async function openCategory(name) {
    const pos = await page.evaluate((n) => {
      const rows = Array.from(document.querySelectorAll('.blocklyTreeRow'));
      const r = rows.find(x => x.textContent.trim() === n);
      if (!r) return null;
      const b = r.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }, name);
    if (!pos) return null;
    await page.mouse.click(pos.x, pos.y);
    await page.waitForTimeout(550);
    return page.evaluate(() => {
      const txt = Array.from(document.querySelectorAll('.blocklyFlyout text'))
        .map(t => t.textContent || '').join('|');
      const labels = Array.from(document.querySelectorAll('.zk-board-group'))
        .map(x => x.textContent.trim());
      return { txt, labels };
    });
  }

  /* ================= 1. 分类树 ================= */
  console.log('\n【1. 左侧积木分类】');
  const ctrl = await openCategory('控制');
  check('★ 能打开控制分类', !!ctrl);
  check('★ 控制里有「事件程序 / 条件判断」组',
    !!ctrl && ctrl.labels.some(x => x === '事件程序') &&
    ctrl.labels.some(x => x === '条件判断'), JSON.stringify(ctrl && ctrl.labels));
  check('★ 控制里有「当点击运行按钮时」与如果积木',
    !!ctrl && /当点击运行按钮时/.test(ctrl.txt) && /如果/.test(ctrl.txt),
    (ctrl && ctrl.txt || '').slice(0, 220));
  check('★ 控制里没有掌控板事件帽子',
    !!ctrl && !/当掌控板启动时/.test(ctrl.txt) && !/当摇晃掌控板时/.test(ctrl.txt));
  await page.screenshot({ path: SHOT_CTRL });
  check('★ 控制分类截图已保存', fs.existsSync(SHOT_CTRL));

  const logic = await openCategory('逻辑');
  check('★ 逻辑里有「文本」分组',
    !!logic && logic.labels.some(x => x === '文本'), JSON.stringify(logic && logic.labels));
  check('★ 文本积木（拼接 / 取字符 / 查找）已出现在逻辑',
    !!logic && /拼接|连接|查找|第/.test(logic.txt), (logic && logic.txt || '').slice(0, 260));
  check('★ 逻辑里没有 MQTT 消息积木',
    !!logic && !/MQTT\s*收到的消息内容/.test(logic.txt));
  /* 下拉里的 ≠ ≥ 不会渲染成 <text>，这里只核对比较积木的默认「=」；
     六个运算符由 test-r71.js 直接读 Blockly 字段选项验证。 */
  check('★ 逻辑里仍有比较积木', !!logic && /=/.test(logic.txt));
  await page.screenshot({ path: SHOT_LOGIC });
  check('★ 逻辑分类截图已保存', fs.existsSync(SHOT_LOGIC));

  const board = await openCategory('掌控板');
  check('★ 掌控板里有「事件程序」组',
    !!board && board.labels.some(x => x === '事件程序'), JSON.stringify(board && board.labels));
  check('★ 掌控板含四块事件帽子与按键 / 触摸判断',
    !!board && /当\s*掌控板\s*启动时/.test(board.txt) && /当按键/.test(board.txt) &&
    /当触摸引脚/.test(board.txt) && /当摇晃掌控板时/.test(board.txt) &&
    /被按下/.test(board.txt) && /被触摸/.test(board.txt),
    (board && board.txt || '').slice(0, 300));
  await page.screenshot({ path: SHOT_BOARD });
  check('★ 掌控板分类截图已保存', fs.existsSync(SHOT_BOARD));

  /* 高级分类：展开后子分类不应再有「文本」 */
  const adv = await page.evaluate(() => {
    const row = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.indexOf('高级') >= 0);
    const subs = Array.from(document.querySelectorAll('.zk-adv-child'))
      .map(x => x.textContent.trim());
    return { has: !!row, subs };
  });
  check('★ 高级子分类只剩 3 个且没有文本',
    adv.has && adv.subs.length === 3 && adv.subs.indexOf('文本') < 0, JSON.stringify(adv));

  /* ================= 2. 运行按钮入口真实执行 ================= */
  console.log('\n【2. 点击 ▶ 运行触发脚本】');
  const built = await page.evaluate(() => {
    const B = window.Blockly, ws = B.getMainWorkspace();
    ws.clear();
    const hat = ws.newBlock('zk_when_run'); hat.initSvg(); hat.render();
    hat.moveTo(new B.utils.Coordinate(60, 60));
    const pr = ws.newBlock('zk_print'); pr.initSvg(); pr.render();
    const tx = ws.newBlock('text'); tx.setFieldValue('R71_BROWSER_OK', 'TEXT');
    tx.initSvg(); tx.render();
    pr.getInput('V').connection.connect(tx.outputConnection);
    hat.nextConnection.connect(pr.previousConnection);
    return { types: ws.getAllBlocks(false).map(b => b.type), code: window.ZKB.genSim(ws) };
  });
  check('★ 工作区搭好「当点击运行按钮时 → 输出」',
    built.types.indexOf('zk_when_run') >= 0 && built.types.indexOf('zk_print') >= 0,
    JSON.stringify(built.types));
  check('★ 仿真代码是立即启动的任务', /S\.task\(async function \(\)/.test(built.code));
  await page.click('#btn-run');
  await page.waitForTimeout(900);
  const ran = await page.evaluate(() => ({
    txt: (document.querySelector('#console') || {}).textContent || '',
    running: window.ZKB.SimEngine.isRunning()
  }));
  check('★ 点右上角 ▶ 后入口积木真的执行',
    ran.txt.indexOf('R71_BROWSER_OK') >= 0, ran.txt.slice(-280));
  await page.evaluate(() => window.ZKB.SimEngine.stop());
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('校验异常：', e); process.exit(1); });
