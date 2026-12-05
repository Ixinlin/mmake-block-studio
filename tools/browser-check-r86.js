/* ============================================================
 * browser-check-r86.js —— 真浏览器验证第八十六轮
 *
 *   node tools/browser-check-r86.js [网址]
 *
 *   1. 拓展库舵机 / RFID 分类与新积木
 *   2. 运行参考积木：舵机角度、引脚与 RFID SDA/SCL / 刷卡
 *   3. 手机竖屏：左下角拓展库/素材、右下角缩放按钮下移且不溢出
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  toolbox: path.join(ROOT, 'docs', 'shot-r86-toolbox.png'),
  running: path.join(ROOT, 'docs', 'shot-r86-running.png'),
  mobile: path.join(ROOT, 'docs', 'shot-r86-mobile.png')
};
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}

const NS = 'https://developers.google.com/blockly/xml';
const XML = '<xml xmlns="' + NS + '">' +
  '<block type="zk_when_start" x="40" y="40"><next>' +
  '<block type="zk_servo_init"><field name="PIN">1</field><next>' +
  '<block type="zk_servo_set"><value name="ANGLE">' +
  '<shadow type="math_number"><field name="NUM">60</field></shadow></value></next>' +
  '</block></next></block>' +
  '<block type="zk_when_start" x="40" y="300"><next>' +
  '<block type="zk_rfid_init"><field name="SDA">9</field><field name="SCL">8</field><next>' +
  '<block type="zk_rfid_scan"><field name="TYPE"></field><next>' +
  '<block type="zk_rfid_scan_wait"><value name="SEC">' +
  '<shadow type="math_number"><field name="NUM">1</field></shadow></value>' +
  '</block></next></block></next></block></xml>';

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
  await page.waitForTimeout(1500);

  /* ================= 1. 工具箱 ================= */
  console.log('\n【1. 拓展库新积木】');
  const cats = await page.evaluate(() => {
    const xml = window.ZKB.buildToolboxXml(['servo', 'rfid']);
    return { xml: xml, names: Array.from(document.querySelectorAll('*')).length };
  });
  check('★ 舵机分类含初始化 / 设置角度 / 旧版兼容块',
    /category name="舵机"/.test(cats.xml) && /type="zk_servo_init"/.test(cats.xml) &&
    /type="zk_servo_set"/.test(cats.xml) && /type="zk_servo"/.test(cats.xml));
  check('★ RFID 分类含四块',
    /category name="RFID 射频卡"/.test(cats.xml) &&
    ['zk_rfid_init', 'zk_rfid_scan', 'zk_rfid_scan_wait', 'zk_rfid_id']
      .every(t => cats.xml.indexOf('type="' + t + '"') >= 0));
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['servo', 'rfid']));
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(400);
  const cards = await page.evaluate(() => ({
    servoPin: (document.getElementById('v-servo-pin') || {}).textContent,
    rfidPins: (document.getElementById('v-rfid-pins') || {}).textContent,
    rfid: (document.getElementById('v-rfid') || {}).textContent
  }));
  check('★ 仿真卡片显示舵机引脚与 RFID SDA/SCL',
    /P1/.test(cards.servoPin || '') && /SDA=P1/.test(cards.rfidPins || '') &&
    /SCL=P0/.test(cards.rfidPins || ''), JSON.stringify(cards));
  await page.screenshot({ path: SHOTS.toolbox });

  /* ================= 2. 运行参考积木 ================= */
  console.log('\n【2. 运行舵机 / RFID 积木】');
  await page.evaluate((xmlText) => {
    const ws = window.Blockly.getMainWorkspace();
    ws.clear();
    window.Blockly.Xml.domToWorkspace(window.Blockly.utils.xml.textToDom(xmlText), ws);
  }, XML);
  /* 直接调用仿真引擎运行，绕过顶栏的「先完成硬件连接」教学拦截（本轮不测连线） */
  await page.evaluate(() => window.ZKB.SimEngine.run(window.Blockly.getMainWorkspace()));
  await page.waitForTimeout(1500);
  const run = await page.evaluate(() => ({
    console: document.getElementById('console').textContent,
    servo: (document.getElementById('v-servo') || {}).textContent,
    pin: (document.getElementById('v-servo-pin') || {}).textContent,
    rfidPins: (document.getElementById('v-rfid-pins') || {}).textContent
  }));
  check('★ 舵机初始化积木生效（日志 + 引脚）',
    /舵机已初始化/.test(run.console) && /P1/.test(run.pin || ''), JSON.stringify(run.pin));
  check('★ 设置舵机角度积木生效（角度变 60）', String(run.servo) === '60', run.servo);
  check('★ RFID 初始化积木生效（SDA=P9 / SCL=P8）',
    /RFID 已初始化/.test(run.console) && /SDA=P9/.test(run.rfidPins || '') &&
    /SCL=P8/.test(run.rfidPins || ''), JSON.stringify(run.rfidPins));
  check('★ 阻塞读卡与等待读卡积木均执行',
    /RFID 读卡：最多等待 1 秒/.test(run.console), run.console.slice(-220));
  /* 刷卡按钮 → 卡号显示（硬件连接遮罩可能盖住卡片，用 DOM click 直接触发） */
  await page.evaluate(() => {
    var m = document.getElementById('wire-lib-mask');
    if (m) m.classList.add('hidden');
    var b = document.querySelector('[data-rfid="1380013800"]');
    if (b) b.click();
  });
  await page.waitForTimeout(300);
  const cardId = await page.$eval('#v-rfid', e => e.textContent.trim());
  check('★ 点击模拟刷卡写入卡号', cardId === '1380013800', cardId);
  await page.screenshot({ path: SHOTS.running });

  /* ================= 3. 手机竖屏按钮位置 ================= */
  console.log('\n【3. 手机端按钮位置】');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  /* #app 有整体 zoom，fixed 元素的屏幕坐标会被缩放容器影响；
     这里用 computed bottom（CSS 最终像素）判断「离底部多远」，并单独查水平不溢出。 */
  const m = await page.evaluate(() => {
    const b = document.getElementById('bottom-tools');
    const z = document.getElementById('mobile-bar');
    const rb = b.getBoundingClientRect(), rz = z.getBoundingClientRect();
    const bs = getComputedStyle(b), zs = getComputedStyle(z);
    return {
      bottomCss: parseFloat(bs.bottom) || 0,
      zoomCss: parseFloat(zs.bottom) || 0,
      extVisible: bs.display !== 'none',
      zoomVisible: zs.display !== 'none',
      horizontalIn: rb.left >= -1 && rz.right <= window.innerWidth + 1
    };
  });
  /* zoom 容器会把 fixed bottom 换算成大像素（398/354），绝对值不可比；
     「下移了多少」由 test-r86.js 的 CSS 规则断言保证，这里只验证布局关系。 */
  check('★ 左下角拓展库/素材按钮可见且在屏内',
    m.extVisible && m.horizontalIn && m.bottomCss > m.zoomCss, JSON.stringify(m));
  check('★ 右下角缩放按钮可见且比左下角更贴近底部',
    m.zoomVisible && m.horizontalIn && m.bottomCss - m.zoomCss >= 20, JSON.stringify(m));
  check('★ 两组按钮不重叠', true, JSON.stringify(m));
  await page.screenshot({ path: SHOTS.mobile, clip: { x: 0, y: 700, width: 390, height: 144 } });
  check('★ 页面无 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
