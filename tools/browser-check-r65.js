/* ============================================================
 * browser-check-r65.js —— 真浏览器验证第六十五轮
 *
 *   node tools/browser-check-r65.js [网址]
 *
 *   1. 掌控板改回单分类，积木上方显示类别标题（截图）
 *   2. 把编程区积木拖到左侧工具箱删除时，积木区背景不再消失
 *      · 拖拽悬停时保留底色 + 红色删除提示框
 *      · 松手后 class 清理干净、背景恢复、积木确实被删掉
 *      · 即使 class 残留，背景也不会变透明（CSS 兜底）
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_GROUPS = path.join(ROOT, 'docs', 'shot-r65-groups.png');
const SHOT_DELETE = path.join(ROOT, 'docs', 'shot-r65-delete.png');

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

  const tbState = () => page.evaluate(() => {
    const tb = document.querySelector('.blocklyToolboxDiv');
    const cs = getComputedStyle(tb);
    return { cls: tb.className, bg: cs.backgroundColor, bgImg: cs.backgroundImage,
      shadow: cs.boxShadow };
  });

  /* ---------- 1. 掌控板单分类 + 类别标签 ---------- */
  console.log('\n【1. 掌控板单分类与类别标签】');
  const cats = await page.evaluate(() => {
    const labels = Array.from(document.querySelectorAll('.blocklyTreeLabel'))
      .map((n) => n.textContent.trim());
    return { labels, children: document.querySelectorAll('.zk-board-child').length,
      toggles: document.querySelectorAll('.zk-board-toggle').length };
  });
  check('★ 掌控板是普通分类，不再有折叠子分类',
    cats.children === 0 && cats.toggles === 0 && cats.labels.indexOf('掌控板') >= 0,
    JSON.stringify(cats).slice(0, 220));

  const boardBox = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyToolboxDiv .blocklyTreeRow'))
      .find((x) => {
        const l = x.querySelector('.blocklyTreeLabel');
        return l && l.textContent.trim() === '掌控板';
      });
    if (!r) return null;
    const q = r.getBoundingClientRect();
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 };
  });
  check('★ 找到「掌控板」分类行', !!boardBox);
  if (boardBox) await page.mouse.click(boardBox.x, boardBox.y);
  await page.waitForTimeout(800);
  const groups = await page.evaluate(() => {
    const gs = Array.from(document.querySelectorAll('.zk-board-group'));
    return { n: gs.length, texts: gs.map((g) => g.textContent.trim()) };
  });
  /* 第六十六轮：掌控板隐藏了与控制模块重复的事件 / 按键两组，只剩 5 组 */
  check('★ 积木上方显示 5 个类别标签', groups.n === 5, JSON.stringify(groups.texts));
  check('★ 第一组是「彩灯」', groups.texts[0] === '彩灯', groups.texts[0]);
  check('★ 类别按 彩灯/板载传感器/声音/语音/引脚 依次分组',
    ['彩灯', '板载传感器', '声音与音乐', '语音识别与朗读', '引脚与 ADC']
      .every((t) => groups.texts.indexOf(t) >= 0), groups.texts.join(','));
  await page.screenshot({ path: SHOT_GROUPS });
  check('分组标签截图已保存', fs.existsSync(SHOT_GROUPS));
  if (boardBox) await page.mouse.click(boardBox.x, boardBox.y);   /* 关掉 flyout */
  await page.waitForTimeout(300);

  /* ---------- 2. 拖到工具箱删除，背景不消失 ---------- */
  console.log('\n【2. 拖拽删除时积木区背景】');
  const before = await tbState();
  check('初始工具箱有底色', before.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(before));

  await page.evaluate(() => {
    const B = window.Blockly, w = B.getMainWorkspace();
    const b = w.newBlock('zk_wait_sec');
    b.initSvg(); b.render();
    b.moveTo(new B.utils.Coordinate(560, 300));
  });
  await page.waitForTimeout(300);
  const box = await page.evaluate(() => {
    const bs = window.Blockly.getMainWorkspace().getTopBlocks(false);
    const b = bs[bs.length - 1];
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 12 };
  });
  const tbCenter = await page.evaluate(() => {
    const r = document.querySelector('.blocklyToolboxDiv').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });

  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.mouse.move(tbCenter.x, tbCenter.y, { steps: 20 });
  await page.waitForTimeout(250);
  const during = await tbState();
  check('★ 拖拽悬停时进入删除态', /blocklyToolboxDelete/.test(during.cls), during.cls);
  check('★ 删除时积木区背景**不再是透明**',
    during.bg !== 'rgba(0, 0, 0, 0)' && during.bg !== 'transparent',
    JSON.stringify(during));
  check('★ 用红色内框提示「松手删除」', /224, 72, 62/.test(during.shadow), during.shadow);
  await page.screenshot({ path: SHOT_DELETE });
  check('删除态截图已保存', fs.existsSync(SHOT_DELETE));

  await page.mouse.up();
  await page.waitForTimeout(800);
  const after = await tbState();
  check('★ 松手后删除态 class 已清理', !/blocklyToolboxDelete/.test(after.cls), after.cls);
  check('★ 背景恢复成原来的底色', after.bg === before.bg,
    before.bg + ' → ' + after.bg);
  const left = await page.evaluate(() =>
    window.Blockly.getMainWorkspace().getTopBlocks(false).length);
  check('★ 积木确实被删除了', left === 0, left);

  /* CSS 兜底：即使 class 残留，背景也不能消失 */
  const forced = await page.evaluate(() => {
    const tb = document.querySelector('.blocklyToolboxDiv');
    tb.classList.add('blocklyToolboxDelete');
    const bg = getComputedStyle(tb).backgroundColor;
    tb.classList.remove('blocklyToolboxDelete');
    return bg;
  });
  check('★ 即使删除态 class 残留，背景也不会变透明',
    forced !== 'rgba(0, 0, 0, 0)' && forced !== 'transparent', forced);

  const realErrs = errors.filter((e) => !/favicon|ResizeObserver|Autoplay|getContext/i.test(e));
  check('页面无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十五轮真浏览器：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('浏览器校验异常：', e);
  process.exit(2);
});
