/* ============================================================
 * browser-check-r101.js —— 真浏览器验证第一百零一轮
 *
 *   node tools/browser-check-r101.js [网址]
 *
 *   1. 新 Chrome：点「新建一个变量 / 列表」，弹窗居中并能真正创建
 *   2. 旧 Chrome 模拟：把 CSS 里 inset:0 / min() / gap 这些旧版不认识的
 *      声明剥掉后重新加载样式，再点两个按钮，弹窗必须仍在视口内
 *   3. 输出截图到 docs/
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const DOCS = path.join(ROOT, 'docs');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.Blockly && window.Blockly.getMainWorkspace,
    null, { timeout: 60000 });
  await page.waitForTimeout(1000);

  const geom = () => page.evaluate(() => {
    const m = document.getElementById('name-dialog-mask');
    const d = document.getElementById('name-dialog');
    const r = m.getBoundingClientRect(), q = d.getBoundingClientRect();
    const cs = getComputedStyle(m);
    return {
      hidden: m.classList.contains('hidden'),
      title: document.getElementById('nd-title').textContent,
      mask: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      dlg: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)],
      vp: [window.innerWidth, window.innerHeight],
      offsets: [cs.top, cs.right, cs.bottom, cs.left]
    };
  });
  const inViewport = g => !g.hidden && g.dlg[0] >= 0 && g.dlg[1] >= 0 &&
    g.dlg[0] + g.dlg[2] <= g.vp[0] && g.dlg[1] + g.dlg[3] <= g.vp[1] &&
    g.mask[2] >= g.vp[0] - 1 && g.mask[3] >= g.vp[1] - 1;

  async function openDialog(btnText) {
    /* 先切到别的分类再切回来，确保变量飞出层重新渲染（新建变量后尤其需要） */
    await page.locator('.blocklyTreeRow', { hasText: '控制' }).first().click();
    await page.waitForTimeout(150);
    await page.locator('.blocklyTreeRow', { hasText: '变量' }).first().click();
    await page.waitForTimeout(300);
    await page.locator('.blocklyFlyoutButton', { hasText: btnText }).first().click({ timeout: 8000 });
    await page.waitForTimeout(220);
  }
  async function closeDialog() {
    await page.locator('#nd-cancel').click();
    await page.waitForTimeout(150);
  }

  /* ================= 1. 新版 Chrome 正常流程 ================= */
  console.log('\n【1. 当前浏览器：新建变量 / 列表】');
  await openDialog('新建一个变量');
  let g = await geom();
  check('★ 新建变量弹窗显示且铺满视口', inViewport(g), JSON.stringify(g));
  check('★ 标题是「新建变量」', g.title === '新建变量', g.title);
  await page.screenshot({ path: path.join(DOCS, 'shot-r101-new-variable.png'), type: 'png' });
  await page.locator('#nd-input').fill('测试变量R101');
  await page.locator('#nd-ok').click();
  await page.waitForTimeout(300);
  let made = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    return ws.getAllVariables().some(v => v.name === '测试变量R101' && v.type !== 'LIST');
  });
  check('★ 变量真的创建成功', made);
  check('★ 创建后弹窗自动关闭', (await geom()).hidden);

  await openDialog('新建一个列表');
  g = await geom();
  check('★ 新建列表弹窗显示且铺满视口', inViewport(g), JSON.stringify(g));
  check('★ 标题是「新建列表」', g.title === '新建列表', g.title);
  await page.locator('#nd-input').fill('测试列表R101');
  await page.locator('#nd-ok').click();
  await page.waitForTimeout(300);
  made = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    return ws.getAllVariables().some(v => v.name === '测试列表R101' && v.type === 'LIST');
  });
  check('★ 列表真的创建成功', made);

  /* ================= 2. 旧版 Chrome 模拟 ================= */
  console.log('\n【2. 旧版 Chrome 模拟（忽略 inset / min() / gap）】');
  let css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const stripped = {
    inset: (css.match(/inset\s*:\s*0\s*;/g) || []).length,
    min: (css.match(/width\s*:\s*min\(/g) || []).length,
    gap: (css.match(/gap\s*:/g) || []).length
  };
  css = css.replace(/inset\s*:\s*0\s*;/g, '')
    .replace(/width\s*:\s*min\([^)]*\)\s*;/g, '')
    .replace(/gap\s*:[^;]+;/g, '');
  await page.evaluate(c => {
    document.querySelectorAll('link[rel="stylesheet"]').forEach(l => { l.disabled = true; });
    const st = document.createElement('style');
    st.id = 'old-browser-css';
    st.textContent = c;
    document.head.appendChild(st);
  }, css);
  console.log('   已剥掉旧版不支持的声明：' + JSON.stringify(stripped));

  await openDialog('新建一个变量');
  g = await geom();
  check('★ 旧版环境下「新建变量」弹窗仍在视口内', inViewport(g), JSON.stringify(g));
  check('★ 遮罩四向定位仍是 0px',
    g.offsets.every(v => v === '0px'), JSON.stringify(g.offsets));
  check('★ 标题正确', g.title === '新建变量', g.title);
  await page.screenshot({ path: path.join(DOCS, 'shot-r101-old-chrome.png'), type: 'png' });
  await closeDialog();

  await openDialog('新建一个列表');
  g = await geom();
  check('★ 旧版环境下「新建列表」弹窗仍在视口内', inViewport(g), JSON.stringify(g));
  check('★ 标题正确', g.title === '新建列表', g.title);
  await closeDialog();

  /* ================= 3. 收尾 ================= */
  console.log('\n【3. 页面错误】');
  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
