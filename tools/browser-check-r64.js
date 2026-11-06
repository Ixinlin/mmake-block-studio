/* ============================================================
 * browser-check-r64.js —— 真浏览器验证「旗杆元素已下架」
 *
 *   node tools/browser-check-r64.js [网址]
 *
 *   1. 切到「校园」情景，舞台上不再有国旗 / 旗杆
 *   2. 素材库「元素素材」面板里不再有旗杆项
 *   3. 外观积木的元素下拉里不再有旗杆
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT = path.join(ROOT, 'docs', 'shot-r64-no-flagpole.png');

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
  await page.waitForFunction(() => window.ZKB && window.ZKB.Stage && window.ZKB.SceneLib,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ---------- 1. 校园情景 ---------- */
  console.log('\n【1. 校园情景里没有旗杆】');
  const campus = await page.evaluate(() => {
    const ZKB = window.ZKB;
    ZKB.Stage.applyScene('campus', true);
    return {
      kinds: ZKB.Stage.getItems().map((i) => i.k),
      flagCloth: document.querySelectorAll('#stage-svg .flag-cloth').length,
      sceneItems: (ZKB.SceneLib.SCENES.campus.items || []).map((i) => i.k)
    };
  });
  await page.waitForTimeout(500);
  check('★ 校园情景预置里没有旗杆', campus.sceneItems.indexOf('flagpole') < 0,
    campus.sceneItems.join(','));
  check('★ 切到校园后舞台元素里没有旗杆', campus.kinds.indexOf('flagpole') < 0,
    campus.kinds.join(','));
  check('★ 舞台上没有国旗图形（flag-cloth）',
    (await page.locator('#stage-svg .flag-cloth').count()) === 0);
  check('校园其它元素仍完整（≥10 个）', campus.kinds.length >= 10, campus.kinds.length);

  await page.screenshot({ path: SHOT });
  check('校园情景截图已保存', fs.existsSync(SHOT), SHOT);

  /* ---------- 2. 素材库 ---------- */
  console.log('\n【2. 素材库「元素素材」面板】');
  const mat = await page.evaluate(() => {
    window.ZKB.MatLib.show();
    const box = document.getElementById('mat-ele-builtin');
    return { html: box ? box.innerHTML : '', groups: box ? box.querySelectorAll('.mat-ele-group').length : 0 };
  });
  await page.waitForTimeout(300);
  check('★ 素材库面板里没有旗杆项',
    mat.html.indexOf('旗杆') < 0 && mat.html.indexOf('data-kind="flagpole"') < 0,
    mat.html.slice(0, 200));
  check('素材库元素分组仍正常渲染（≥5 组）', mat.groups >= 5, mat.groups);
  await page.evaluate(() => window.ZKB.MatLib.hide());

  /* ---------- 3. 外观积木下拉 ---------- */
  console.log('\n【3. 积木里的元素下拉】');
  const opts = await page.evaluate(() => {
    const B = window.Blockly;
    const ws = B.getMainWorkspace();
    const b = ws.newBlock('zk_look_show');
    const f = b.getField('EL');
    const list = f && f.getOptions ? f.getOptions().map((o) => String(o[0])) : [];
    b.dispose();
    return list;
  });
  check('★ 元素下拉不含「旗杆」', !opts.some((n) => n.indexOf('旗杆') >= 0),
    opts.slice(0, 12).join(','));
  check('元素下拉仍可用（有其它元素可选）', opts.length > 0, opts.length);

  const realErrs = errors.filter((e) => !/favicon|ResizeObserver|Autoplay|getContext/i.test(e));
  check('页面无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十四轮真浏览器：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('浏览器校验异常：', e);
  process.exit(2);
});
