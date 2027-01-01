/* ============================================================
 * browser-check-r103.js —— 真浏览器验证第一百零三轮
 *
 *   node tools/browser-check-r103.js [网址]
 *
 *   问题：主控切到掌控板 3.0 后，用「屏幕显示」积木显示汉字，
 *         部分电脑上横线不显示（「好」看成「女了」）。
 *   根因：3.0 彩屏沿用 2.0 单色 OLED 的 image-rendering:pixelated
 *         + 256×128 低密度画布 + 细字体，经 3D 倾斜/不同 DPI 缩放
 *         做最近邻重采样时，细横笔画会被整行丢掉。
 *   修复：3.0 用 384×192（3 倍）画布 + 平滑缩放 + 粗字重/宽字体栈
 *         + 同色描边，横笔画至少 2 个物理像素。
 *
 *   1. 3.0 画布分辨率、平滑缩放、字体与描边
 *   2. 用真实积木显示「好」，在最差缩放条件下逐行检查横线
 *   3. 与「旧渲染」对照，量化笔画密度提升
 *   4. 2.0 单色屏保持原样（256×128 / pixelated）
 *   5. 输出截图到 docs/
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const DOCS = path.join(ROOT, 'docs');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}

/* 解码截图并统计字形区域逐行亮点数，用来判断横笔画有没有被整行丢掉 */
async function glyphRows(page, buf) {
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    const rows = [];
    /* 跳过屏幕上边框那一行；只看左上角第一个字形 */
    for (let y = 1; y < Math.min(26, cv.height); y++) {
      let n = 0;
      for (let x = 1; x < Math.min(20, cv.width); x++) {
        const i = (y * cv.width + x) * 4;
        if ((d[i] + d[i + 1] + d[i + 2]) / 3 > 90) n++;
      }
      rows.push(n);
    }
    /* 字形行区间 = 第一个有亮点的行 到 最后一个有亮点的行 */
    const first = rows.findIndex(n => n > 0);
    let last = rows.length - 1;
    while (last >= 0 && rows[last] === 0) last--;
    const glyph = first >= 0 ? rows.slice(first, last + 1) : [];
    return {
      w: img.width, h: img.height, rows,
      glyph, span: glyph.length,
      holes: glyph.filter(n => n === 0).length,
      min: glyph.length ? Math.min.apply(null, glyph) : 0,
      sum: glyph.reduce((a, b) => a + b, 0)
    };
  }, buf.toString('base64'));
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.Board3D && window.ZKB.SimBoard &&
    window.Blockly && window.Blockly.getMainWorkspace, null, { timeout: 60000 });
  await page.waitForTimeout(1400);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  /* ================= 1. 3.0 画布与渲染参数 ================= */
  console.log('\n【1. 3.0 全彩 TFT：高清画布 + 平滑缩放 + 稳字体】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython3'));
  await page.waitForTimeout(500);
  const setup = await page.evaluate(() => {
    ZKB.SimEngine.oled.clear();
    ZKB.SimEngine.oled.line5color('好', 1, true, 'white');
    const cv = document.getElementById('b3-oled'), c = cv.getContext('2d');
    return {
      size: [cv.width, cv.height], scale: ZKB.SimEngine.oled.scale(),
      spec: ZKB.SimEngine.oled.spec(),
      rendering: getComputedStyle(cv).imageRendering,
      font: c.font, transform: [c.getTransform().a, c.getTransform().d],
      model3: !!document.querySelector('.b3-scene.model3')
    };
  });
  check('★ 3.0 画布升到 384×192（3 倍逻辑分辨率）',
    setup.size[0] === 384 && setup.size[1] === 192 && setup.scale === 3, JSON.stringify(setup));
  /* 第一百零四轮：物理画布仍 384×192，但逻辑坐标改为 320×172，
     ctx 变换变成 384/320=1.2 与 192/172≈1.1163；字号同步放大到 25px，
     物理字号仍是 30px，横线保底效果不变。 */
  check('★ 3D 场景物理 384×192、逻辑坐标 320×172',
    setup.model3 && setup.spec.w === 320 && setup.spec.h === 172 &&
    Math.abs(setup.transform[0] - 1.2) < 0.001 &&
    Math.abs(setup.transform[1] - 192 / 172) < 0.001, JSON.stringify(setup));
  check('★ 3.0 彩屏改用平滑缩放（不再 pixelated）', setup.rendering === 'auto', setup.rendering);
  check('★ 文字用粗字重与多字体中文回退栈',
    /^bold 25px /.test(setup.font) && /Microsoft YaHei/.test(setup.font) &&
    /PingFang SC/.test(setup.font) && /Noto Sans CJK SC/.test(setup.font), setup.font);

  const src = await page.evaluate(() => {
    const cv = document.getElementById('b3-oled');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const rows = [];
    for (let y = 0; y < 30; y++) {
      let n = 0;
      for (let x = 0; x < 36; x++) if (d[(y * cv.width + x) * 4] > 60) n++;
      rows.push(n);
    }
    const first = rows.findIndex(n => n > 0);
    let last = rows.length - 1; while (last >= 0 && rows[last] === 0) last--;
    return { rows, first, last, holes: rows.slice(first, last + 1).filter(n => n === 0).length,
      min: Math.min.apply(null, rows.slice(first, last + 1)) };
  });
  check('★ 源画布「好」字逐行都有笔画，无断层', src.holes === 0 && src.min >= 8,
    JSON.stringify(src));

  /* ================= 2. 真实积木 + 最差缩放 ================= */
  console.log('\n【2. 用「屏幕显示」积木，在易丢横线的机器上验证】');
  await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    ws.clear();
    const b = ws.newBlock('zk_tft_text_line');
    const t = ws.newBlock('text'); t.setFieldValue('好', 'TEXT');
    b.getInput('T').connection.connect(t.outputConnection);
    b.setFieldValue('1', 'LINE'); b.setFieldValue('white', 'COLOR');
    b.initSvg(); b.render();
    /* 模拟部分电脑：板子被压小，画布缩小采样最狠 */
    document.querySelector('.b3-board-wrap').style.width = '300px';
    ZKB.SimEngine.run(ws);
  });
  await page.waitForTimeout(500);
  check('★ 积木生成并运行了 line5color("好", 1, ..., "white")',
    (await page.evaluate(() => ZKB.genSim(Blockly.getMainWorkspace()))).includes("line5color('好', 1"));
  const css = await page.evaluate(() => {
    const r = document.getElementById('b3-oled').getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  check('★ 已构造缩小采样场景（画布 384→约 153px）', css.w < 180, JSON.stringify(css));

  /* 强制 pixelated，模拟最不友好的浏览器/显卡重采样 */
  await page.evaluate(() => { document.getElementById('b3-oled').style.imageRendering = 'pixelated'; });
  await page.waitForTimeout(200);
  const shot = await page.locator('#b3-oled').screenshot({ path: path.join(DOCS, 'shot-r103-tft-text.png') });
  const good = await glyphRows(page, shot);
  check('★ 屏幕上「好」字横向笔画没有整行丢失',
    good.span >= 9 && good.holes === 0, JSON.stringify(good));
  /* 第一百零四轮：逻辑坐标换算后字形物理尺寸仍是 30px，
     浮点 transform 让亮点总数有 ±2% 波动，阈值 100 → 90 */
  check('★ 每行笔画都有足够亮度（不是仅剩竖线）',
    good.min >= 3 && good.sum >= 90, JSON.stringify(good));
  await page.evaluate(() => { document.getElementById('b3-oled').style.imageRendering = ''; });
  await page.evaluate(() => { document.querySelector('.b3-board-wrap').style.width = ''; });
  await page.waitForTimeout(250);
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r103-board3.png') });

  /* ================= 3. 与旧渲染对照 ================= */
  console.log('\n【3. 与旧渲染（256×128 + 细字体 + pixelated）对照】');
  await page.evaluate(() => { document.querySelector('.b3-board-wrap').style.width = '300px'; });
  await page.evaluate(() => {
    const cv = document.getElementById('b3-oled'), c = cv.getContext('2d');
    cv.style.imageRendering = 'pixelated';
    cv.width = 256; cv.height = 128;
    c.setTransform(2, 0, 0, 2, 0, 0); c.imageSmoothingEnabled = false;
    c.fillStyle = '#000'; c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#fff'; c.font = '10px "Microsoft YaHei",monospace';
    c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillText('好', 0, 0);
  });
  await page.waitForTimeout(200);
  const oldShot = await page.locator('#b3-oled').screenshot();
  const old = await glyphRows(page, oldShot);
  check('★ 旧渲染在同一缩放下笔画明显更细',
    old.sum > 0 && good.sum > old.sum * 1.4, JSON.stringify({ old: old.sum, now: good.sum }));
  check('★ 新版字形覆盖行数不少于旧版', good.span >= old.span,
    JSON.stringify({ old: old.span, now: good.span }));

  /* ================= 4. 2.0 单色屏不受影响 ================= */
  console.log('\n【4. 切回 2.0：像素画仍按原样显示】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython2'));
  await page.waitForTimeout(500);
  const old2 = await page.evaluate(() => {
    ZKB.SimEngine.oled.clear();
    ZKB.SimEngine.oled.pixel(3, 3, 1);
    const cv = document.getElementById('b3-oled');
    return { size: [cv.width, cv.height], scale: ZKB.SimEngine.oled.scale(),
      rendering: getComputedStyle(cv).imageRendering,
      font: cv.getContext('2d').font, main: ZKB.SimBoard.getMainBoard() };
  });
  check('★ 2.0 画布仍是 256×128（2 倍）',
    old2.size[0] === 256 && old2.size[1] === 128 && old2.scale === 2, JSON.stringify(old2));
  check('★ 2.0 单色屏保留 pixelated 像素画风格', old2.rendering === 'pixelated', old2.rendering);
  check('★ 2.0 字重不变，不受 3.0 加粗影响', !/^bold /.test(old2.font), old2.font);

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('截图：docs/shot-r103-tft-text.png / shot-r103-board3.png');
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
