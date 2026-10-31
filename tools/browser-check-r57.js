/* ============================================================
 * browser-check-r57.js —— 真浏览器验证「光控灯程序不再卡死」
 *
 *   node tools/browser-check-r57.js [网址]
 *   默认打线上版；传 http://127.0.0.1:PORT/index.html 可验本地
 *
 * 为什么还要真浏览器跑一遍：
 *   test-r57.js 用的是 jsdom + 无头工作区（jsdom 没有 canvas，
 *   Blockly 在渲染态工作区里量文字会报错）。真浏览器的 canvas、
 *   渲染态工作区、OLED 绘制路径都得再验一次，才敢说"网页版不卡了"。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const MXML = 'D:/Downloads/制作光控灯2.mxml';
const URL_ = process.argv[2] || 'https://20zlzo.kicp.fun/index.html?bc=' + Date.now();

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : '')); }
}

(async () => {
  if (!fs.existsSync(MXML)) {
    console.error('❌ 找不到 ' + MXML);
    process.exit(1);
  }
  const xmlText = fs.readFileSync(MXML, 'utf8');

  const browser = await chromium.launch({ args: ['--ignore-certificate-errors'] });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 160)); });

  console.log('打开 ' + URL_);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimEngine, null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  console.log('\n【真浏览器运行光控灯程序】');

  let r = null, hung = false, err = '';
  const t0 = Date.now();
  try {
    r = await page.evaluate(async (xml) => {
      const out = { steps: [] };
      let beats = 0;
      const hb = setInterval(() => { beats++; }, 25);
      const ZKB = window.ZKB, B = window.Blockly;

      /* 载入工程（走和「打开文件」同一条路径） */
      const data = ZKB.Project.parse(xml, '制作光控灯2.mxml');
      out.fmt = data && data.fmt;
      const ws = B.getMainWorkspace();
      ws.clear();
      B.Xml.domToWorkspace(B.utils.xml.textToDom(ZKB.Project.remapTypes(data.xml)), ws);
      out.blocks = ws.getAllBlocks(false).length;
      out.hasWhile = ws.getAllBlocks(false).some((b) => b.type === 'controls_whileUntil');
      out.code = ZKB.genSim(ws);

      const rgb = () => (ZKB.state.rgb.dots[0] || []).join(',');

      /* A. 光线强 → 循环不退出 */
      ZKB.state.light = 80;
      const b0 = beats;
      ZKB.SimEngine.run(ws);
      await new Promise((r2) => setTimeout(r2, 900));
      out.A = { beats: beats - b0, rgb: rgb(), running: ZKB.SimEngine.isRunning() };

      /* B. 光线变暗 → 循环退出，后面点灯 */
      ZKB.state.light = 30;
      await new Promise((r2) => setTimeout(r2, 900));
      out.B = { rgb: rgb(), running: ZKB.SimEngine.isRunning() };

      /* C. 停止 */
      const b1 = beats;
      ZKB.SimEngine.stop();
      await new Promise((r2) => setTimeout(r2, 400));
      out.C = { beats: beats - b1, running: ZKB.SimEngine.isRunning() };

      clearInterval(hb);
      return out;
    }, xmlText);
  } catch (e) {
    err = String(e.message || e);
    if (/Timeout|timed out/i.test(err)) hung = true;
  }
  const cost = ((Date.now() - t0) / 1000).toFixed(1);

  check('★ 真浏览器里运行光控灯不卡死（' + cost + ' 秒内返回）', !hung,
    hung ? 'page.evaluate 超时：主线程被同步循环占死' : err);

  if (r) {
    check('载入的工程是 mPython 图形化格式', r.fmt === 'mxml', r.fmt);
    check('积木都载入了（含 while 循环）', r.blocks > 5 && r.hasWhile, r.blocks + ' 块');
    check('生成的代码里 while 带 await', /while \([\s\S]*await /.test(r.code || ''));
    check('光线强时循环持续运行，还没走到点灯', r.A.rgb === '0,0,0', r.A.rgb);
    check('★ 循环期间页面仍响应（心跳定时器在跑）', r.A.beats >= 20, r.A.beats + ' 次/900ms');
    check('循环期间 isRunning 为 true', r.A.running === true);
    check('★ 光线变暗后循环退出，点灯执行了', r.B.rgb === '255,0,0', r.B.rgb);
    check('点停止后 isRunning 变 false', r.C.running === false);
    check('停止后页面依然响应', r.C.beats >= 8, r.C.beats);
  }

  const realErrors = pageErrors.filter((e) => !/favicon|404|net::ERR_/i.test(e));
  check('页面没有 JS 报错', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

  await browser.close();
  console.log('\n' + '─'.repeat(52));
  console.log('真浏览器检查：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
