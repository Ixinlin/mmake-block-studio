/* ============================================================
 * browser-check-r66.js —— 真浏览器验证第六十六轮
 *
 *   node tools/browser-check-r66.js [网址]
 *
 *   1. 控制模块点开后，积木上方按类别显示分组文字（8 组）
 *   2. 掌控板点开后只剩 5 组，不再有重复的「事件程序」
 *   3. 「停止全部脚本」：运行后立刻停掉所有并发程序、按钮与状态栏恢复
 *   4. 无线广播积木常驻控制模块，可直接拖出
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT = path.join(ROOT, 'docs', 'shot-r66-control.png');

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
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  const catBox = (name) => page.evaluate((n) => {
    const r = Array.from(document.querySelectorAll('.blocklyToolboxDiv .blocklyTreeRow'))
      .find((x) => {
        const l = x.querySelector('.blocklyTreeLabel');
        return l && l.textContent.trim() === n;
      });
    if (!r) return null;
    const q = r.getBoundingClientRect();
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 };
  }, name);

  const groupInfo = () => page.evaluate(() => {
    const gs = Array.from(document.querySelectorAll('.zk-board-group'));
    const t = gs[0] && gs[0].querySelector('.blocklyFlyoutLabelText');
    const rect = gs[0] && gs[0].querySelector('.blocklyFlyoutLabelBackground');
    return {
      n: gs.length,
      texts: gs.map((g) => g.textContent.trim()),
      font: t && getComputedStyle(t).fontSize,
      weight: t && getComputedStyle(t).fontWeight,
      fill: t && getComputedStyle(t).fill,
      bandW: rect && rect.getBoundingClientRect().width
    };
  });

  /* ---------- 1. 控制模块分组标签 ---------- */
  console.log('\n【1. 控制模块按类别显示分组文字】');
  const ctrlBox = await catBox('控制');
  check('★ 找到「控制」分类行', !!ctrlBox);
  if (ctrlBox) await page.mouse.click(ctrlBox.x, ctrlBox.y);
  await page.waitForTimeout(900);
  const cg = await groupInfo();
  const NEED = ['事件程序', '按键与触摸', '等待', '循环', '循环控制',
    '停止', '无线广播', '输出与计时'];
  check('★ 控制模块显示 ' + NEED.length + ' 个类别标题', cg.n === NEED.length,
    JSON.stringify(cg.texts));
  check('★ 类别顺序与积木分组一致',
    NEED.every((x, i) => cg.texts[i] === x), cg.texts.join(','));
  check('★ 标题是粗体深蓝字 + 横跨面板的浅色带',
    parseInt(cg.font, 10) >= 16 && cg.weight === '700' &&
    cg.fill === 'rgb(43, 58, 103)' && cg.bandW > 150, JSON.stringify(cg));
  await page.screenshot({ path: SHOT });
  check('★ 截图已保存', fs.existsSync(SHOT));
  if (ctrlBox) await page.mouse.click(ctrlBox.x, ctrlBox.y);
  await page.waitForTimeout(300);

  /* ---------- 2. 掌控板去重 ---------- */
  console.log('\n【2. 掌控板不再有重复事件积木】');
  const boardBox = await catBox('掌控板');
  check('★ 找到「掌控板」分类行', !!boardBox);
  if (boardBox) await page.mouse.click(boardBox.x, boardBox.y);
  await page.waitForTimeout(800);
  const bg = await groupInfo();
  check('★ 掌控板只剩 5 组', bg.n === 5, JSON.stringify(bg.texts));
  check('★ 不再有「事件程序 / 按键与触摸」组',
    bg.texts.indexOf('事件程序') < 0 && bg.texts.indexOf('按键与触摸') < 0);
  if (boardBox) await page.mouse.click(boardBox.x, boardBox.y);
  await page.waitForTimeout(300);

  /* ---------- 3. 停止全部脚本真的停掉所有程序 ---------- */
  console.log('\n【3. 停止全部脚本】');
  await page.evaluate(() => {
    const B = window.Blockly, ws = B.getMainWorkspace();
    ws.clear();
    /* 任务 A：1 秒后打印（若没被停止就会执行） */
    const a = ws.newBlock('zk_when_start'); a.initSvg(); a.render();
    a.moveTo(new B.utils.Coordinate(60, 60));
    const wait = ws.newBlock('zk_wait_sec'); wait.initSvg(); wait.render();
    const print = ws.newBlock('zk_print'); print.initSvg(); print.render();
    const text = ws.newBlock('text'); text.initSvg(); text.render();
    text.setFieldValue('并发任务不该执行', 'TEXT');
    a.nextConnection.connect(wait.previousConnection);
    wait.nextConnection.connect(print.previousConnection);
    print.getInput('V').connection.connect(text.outputConnection);
    /* 任务 B：立刻停止全部脚本 */
    const b = ws.newBlock('zk_when_start'); b.initSvg(); b.render();
    b.moveTo(new B.utils.Coordinate(60, 320));
    const stop = ws.newBlock('zk_stop_all'); stop.initSvg(); stop.render();
    b.nextConnection.connect(stop.previousConnection);
    /* 清掉日志，避免旧内容干扰 */
    const box = document.getElementById('console');
    if (box) box.innerHTML = '';
  });
  await page.waitForTimeout(300);
  await page.click('#btn-run');
  await page.waitForTimeout(2200);
  const st = await page.evaluate(() => ({
    running: window.ZKB.SimEngine.isRunning(),
    runDisabled: document.getElementById('btn-run').disabled,
    stopDisabled: document.getElementById('btn-stop').disabled,
    log: (document.getElementById('console') || {}).textContent || ''
  }));
  check('★ 运行「停止全部脚本」后仿真立即结束', st.running === false, JSON.stringify(st).slice(0, 220));
  check('★ 右上角按钮恢复为「可运行」',
    st.runDisabled === false && st.stopDisabled === true, JSON.stringify(st).slice(0, 220));
  check('★ 日志里有「停止全部脚本」提示',
    st.log.indexOf('停止全部脚本') >= 0, st.log.slice(-300));
  check('★ 其它并发任务的后续积木没有执行（等待 1 秒后本应打印）',
    st.log.indexOf('并发任务不该执行') < 0, st.log.slice(-300));

  /* ---------- 4. 无线广播积木常驻控制模块 ---------- */
  console.log('\n【4. 无线广播积木】');
  const radioOk = await page.evaluate(() => {
    const tb = window.ZKB.buildToolboxXml([]);
    const ctrl = (/<category name="控制"[\s\S]*?<\/category>/.exec(tb) || [''])[0];
    return ['zk_radio_on', 'zk_radio_group', 'zk_radio_send', 'zk_when_radio',
      'zk_when_radio_msg', 'zk_radio_msg', 'zk_radio_receive']
      .every((t) => ctrl.indexOf('"' + t + '"') >= 0);
  });
  check('★ 7 块广播积木都在控制模块的 XML 里', radioOk);
  const added = await page.evaluate(() => {
    window.ZKB.SimBoard.setDevices(['radio']);
    return window.ZKB.buildToolboxXml(window.ZKB.SimBoard.getDevices())
      .indexOf('name="无线广播"');
  });
  check('★ 添加无线广播设备后不再重复出现空分类', added < 0, added);

  check('★ 页面没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
