/* ============================================================
 * browser-check-r66.js —— 真浏览器验证第六十六轮
 *
 *   node tools/browser-check-r66.js [网址]
 *
 *   1. 控制模块点开后，积木上方按类别显示分组文字（7 组）
 *   2. 掌控板点开后只剩 5 组，不再有重复的「事件程序」
 *   3. 「停止全部脚本」：运行后立刻停掉所有并发程序、按钮与状态栏恢复
 *   4. 无线广播积木不再常驻控制模块：添加「无线广播」设备后才出现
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
  /* 线上首次加载比本地慢，固定 900ms 偶尔读不到 flyout（线上复验踩过）；
     这里等到标签数量到位再读，最多等 8 秒。 */
  await page.waitForFunction(
    () => document.querySelectorAll('.zk-board-group').length === 7,
    null, { timeout: 8000 }).catch(() => { });
  await page.waitForTimeout(300);
  const cg = await groupInfo();
  /* 第六十七轮：广播已移回设备分类，控制模块不再有「无线广播」组 */
  const NEED = ['事件程序', '按键与触摸', '等待', '循环', '循环控制',
    '停止', '输出与计时'];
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
  await page.waitForFunction(
    () => document.querySelectorAll('.zk-board-group').length === 5,
    null, { timeout: 8000 }).catch(() => { });
  await page.waitForTimeout(300);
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

  /* ---------- 4. 无线广播积木：添加设备后才出现 ---------- */
  console.log('\n【4. 无线广播积木（添加设备后出现）】');
  const RADIO_TYPES = ['zk_radio_on', 'zk_radio_group', 'zk_radio_send', 'zk_when_radio',
    'zk_when_radio_msg', 'zk_radio_msg', 'zk_radio_receive'];
  const radioState = await page.evaluate((types) => {
    const none = window.ZKB.buildToolboxXml([]);
    const withDev = window.ZKB.buildToolboxXml(['radio']);
    const ctrl0 = (/<category name="控制"[\s\S]*?<\/category>/.exec(none) || [''])[0];
    const cat = (/<category name="无线广播"[\s\S]*?<\/category>/.exec(withDev) || [''])[0];
    return {
      inCtrl: types.filter((t) => ctrl0.indexOf('"' + t + '"') >= 0),
      noneHasCat: none.indexOf('name="无线广播"'),
      catLen: cat.length,
      missing: types.filter((t) => cat.indexOf('"' + t + '"') < 0)
    };
  }, RADIO_TYPES);
  check('★ 控制模块不再含广播积木', radioState.inCtrl.length === 0,
    radioState.inCtrl.join(','));
  check('★ 未添加设备时工具箱没有「无线广播」分类', radioState.noneHasCat < 0,
    radioState.noneHasCat);
  check('★ 添加「无线广播」设备后分类出现且含全部 7 块',
    radioState.catLen > 0 && radioState.missing.length === 0,
    '缺失：' + radioState.missing.join(','));
  /* 走真实路径：模拟「拓展库里添加无线广播」——addDevice 会触发
     onDevicesChanged → rebuildToolbox，左侧分类才会真的多出来
     （直接调 setDevices 只改数据，不会重建工具箱）。 */
  const catCount = await page.evaluate(async () => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices([]);
    Z.onDevicesChanged([]);
    await new Promise((r) => setTimeout(r, 500));
    const before = Array.from(document.querySelectorAll('.blocklyTreeLabel'))
      .map((n) => n.textContent.trim());
    Z.SimBoard.addDevice('radio');
    await new Promise((r) => setTimeout(r, 900));
    const after = Array.from(document.querySelectorAll('.blocklyTreeLabel'))
      .map((n) => n.textContent.trim());
    return { before, after };
  });
  check('★ 添加设备后左侧真的多出「无线广播」分类',
    catCount.before.indexOf('无线广播') < 0 && catCount.after.indexOf('无线广播') >= 0,
    JSON.stringify(catCount).slice(0, 240));

  check('★ 页面没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
