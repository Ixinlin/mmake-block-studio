/* ============================================================
 * browser-check-r107.js —— 真浏览器验证第一百零七轮
 *
 *   node tools/browser-check-r107.js [网址]
 *
 *   需求：
 *     1. 初始化MP3 引脚下拉精确支持
 *        P16 / P0 / P1 / P6(buzzer) / P7(RGB) / P8 / P9 /
 *        P13 / P14 / P15 / P19(SCL) / P20(SDA)，RX 仅「-」
 *     2. 去掉「MP3 播放文件夹 中第 首」积木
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

const EXPECT = [
  ['P16', '16'], ['P0', '0'], ['P1', '1'], ['P6(buzzer)', '6'],
  ['P7(RGB)', '7'], ['P8', '8'], ['P9', '9'], ['P13', '13'],
  ['P14', '14'], ['P15', '15'], ['P19(SCL)', '19'], ['P20(SDA)', '20']
];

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
  await page.waitForTimeout(1400);
  await page.evaluate(() => ZKB.SimBoard.addDevice('mp3'));
  await page.waitForTimeout(350);

  /* ================= 1. 引脚下拉精确选项 ================= */
  console.log('\n【1. 初始化MP3 TX / RX 引脚下拉】');
  const defs = await page.evaluate(() => {
    const tx = Blockly.Blocks['zk_mp3_init'].init.toString();
    const tb = ZKB.buildToolboxXml(ZKB.SimBoard.getDevices ? ZKB.SimBoard.getDevices() : null);
    return { tx, tb };
  });
  check('★ 工具箱 MP3 分类含初始化积木，且不含「MP3 播放文件夹」',
    defs.tb.indexOf('zk_mp3_init') >= 0 && defs.tb.indexOf('zk_mp3_folder') < 0 &&
    defs.tb.indexOf('播放文件夹') < 0);
  check('★ 积木区已彻底移除 zk_mp3_folder 定义',
    await page.evaluate(() => !(window.Blockly && Blockly.Blocks['zk_mp3_folder'])));

  /* 在积木区摆一块初始化积木，通过真实点击展开 TX 下拉 */
  const fieldBox = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace(); ws.clear();
    const b = ws.newBlock('zk_mp3_init'); b.initSvg(); b.render(); b.moveBy(60, 60);
    const r = b.getField('TX').getSvgRoot().getBoundingClientRect();
    const rx = b.getField('RX').getSvgRoot().getBoundingClientRect();
    return { tx: [r.x + r.width / 2, r.y + r.height / 2],
      rx: [rx.x + rx.width / 2, rx.y + rx.height / 2] };
  });
  await page.waitForTimeout(150);
  await page.mouse.click(fieldBox.tx[0], fieldBox.tx[1]);
  await page.waitForTimeout(320);
  const menu = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('.blocklyWidgetDiv .blocklyMenuItem, .blocklyDropdownMenu .blocklyMenuItem'));
    return items.map(e => e.textContent.trim());
  });
  check('★ TX 下拉真实展开共 12 项，与官方列表逐项一致',
    menu.length === EXPECT.length && EXPECT.every((e, i) => menu[i] === e[0]),
    JSON.stringify(menu));
  ['P0', 'P1', 'P6(buzzer)', 'P7(RGB)', 'P8', 'P9', 'P13', 'P14', 'P15', 'P19(SCL)', 'P20(SDA)']
    .forEach(l => check('★ TX 含 ' + l, menu.indexOf(l) >= 0));
  await page.screenshot({ path: path.join(DOCS, 'shot-r107-tx-pins.png') });
  /* 收起下拉 */
  await page.keyboard.press('Escape');
  await page.waitForTimeout(180);

  /* RX 下拉应只有 "-" */
  await page.mouse.click(fieldBox.rx[0], fieldBox.rx[1]);
  await page.waitForTimeout(300);
  const rxMenu = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('.blocklyWidgetDiv .blocklyMenuItem, .blocklyDropdownMenu .blocklyMenuItem'));
    return items.map(e => e.textContent.trim());
  });
  check('★ RX 下拉只有「-」一项（官方不接 RX）',
    rxMenu.length === 1 && rxMenu[0] === '-', JSON.stringify(rxMenu));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);

  /* ================= 2. 选引脚后的生成代码 ================= */
  console.log('\n【2. 选择新引脚后 Python / 仿真代码】');
  for (const [label, val] of [['P6(buzzer)', '6'], ['P20(SDA)', '20'], ['P16', '16']]) {
    const code = await page.evaluate(v => {
      const b = Blockly.getMainWorkspace().getAllBlocks(false)[0];
      b.setFieldValue(v, 'TX');
      return { py: ZKB.genPython(Blockly.getMainWorkspace()), sim: ZKB.genSim(Blockly.getMainWorkspace()) };
    }, val);
    check('★ TX=' + label + ' → Python Pin.P' + val + ' / 仿真 "' + val + '"',
      code.py.indexOf('mp3_1 = MP3_(uart_num=1,tx=Pin.P' + val + ')') >= 0 &&
      code.sim.indexOf('S.mp3.init("1", "' + val + '", "-")') >= 0,
      code.py.split('\n').filter(l => /MP3_/.test(l)).join(' | '));
  }

  /* ================= 3. MP3 分类成品截图 ================= */
  console.log('\n【3. MP3 积木区成品与错误检查】');
  const finalBlocks = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace(); ws.clear();
    const mk = (t, y) => { const b = ws.newBlock(t); b.initSvg(); b.render(); b.moveBy(40, y); return b; };
    const init = mk('zk_mp3_init', 20), vol = mk('zk_mp3_set_volume', 100),
      song = mk('zk_mp3_play_song', 180), cmd = mk('zk_mp3_cmd', 260), mode = mk('zk_mp3_play_mode', 340);
    const num = (b, inp, v) => {
      const s = ws.newBlock('math_number'); s.setFieldValue(String(v), 'NUM');
      s.initSvg(); s.render(); b.getInput(inp).connection.connect(s.outputConnection);
    };
    num(vol, 'V', 10); num(song, 'N', 1);
    return { types: ws.getAllBlocks(false).map(b => b.type).filter(t => t.indexOf('zk_mp3_') === 0),
      tb: ZKB.buildToolboxXml(ZKB.SimBoard.getDevices ? ZKB.SimBoard.getDevices() : null) };
  });
  check('★ 当前工作区 5 块官方 MP3，工具箱 5 新 + 4 旧 = 9 块且无文件夹积木',
    finalBlocks.types.length === 5 &&
    finalBlocks.tb.indexOf('zk_mp3_folder') < 0 &&
    (finalBlocks.tb.match(/<block type="zk_mp3_/g) || []).length === 9,
    finalBlocks.types.join(','));
  await page.waitForTimeout(150);
  await page.locator('#blockly-workspace').screenshot({ path: path.join(DOCS, 'shot-r107-mp3-toolbox.png') }).catch(() => { });
  check('★ 全程无 JS 运行错误', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
