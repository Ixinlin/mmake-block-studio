/* ============================================================
 * browser-check-r104.js —— 真浏览器验证第一百零四轮
 *
 *   node tools/browser-check-r104.js [网址]
 *
 *   需求：掌控板（2.0）屏幕逻辑坐标 128×64，
 *         主控切到掌控板 3.0 时逻辑坐标 320×172，
 *         「屏幕显示」积木的坐标、行高、默认值、生成代码要同步。
 *
 *   1. 2.0 规格 / 物理画布 / 右下角落点 / 4 行制 / 工具箱默认值
 *   2. 3.0 规格 / 画布变换 / 320×172 坐标落点 / 5 行制 34px
 *   3. 真实积木运行 + MicroPython 生成代码坐标一致
 *   4. 换主控来回切换不串规格、无 JS 报错，输出截图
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
const near = (a, b, eps) => Math.abs(a - b) < (eps || 0.001);

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.Board3D && window.ZKB.SimBoard &&
    window.Blockly && window.Blockly.getMainWorkspace, null, { timeout: 60000 });
  await page.waitForTimeout(1400);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  /* ================= 1. 掌控板（2.0）128×64 ================= */
  console.log('\n【1. 掌控板：逻辑坐标 128×64】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython2'));
  await page.waitForTimeout(450);
  const s2 = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    o.clear();
    const s = o.spec();
    o.pixel(s.w - 1, s.h - 1, 1);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const bright = (x, y) => d[(y * cv.width + x) * 4] > 120;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 120) n++;
    return {
      spec: s, size: o.size(), scale: o.scale(), phys: [cv.width, cv.height],
      corner: bright(cv.width - 1, cv.height - 1), total: n
    };
  });
  check('★ 2.0 逻辑规格 128×64 / 5 行 12px / 4 行 16px / 字号 10',
    s2.spec.w === 128 && s2.spec.h === 64 && s2.spec.line5 === 12 &&
    s2.spec.line4 === 16 && s2.spec.font === 10, JSON.stringify(s2.spec));
  check('★ 2.0 物理画布 256×128、变换 2 倍',
    s2.phys[0] === 256 && s2.phys[1] === 128 && s2.scale === 2 &&
    near(s2.size.sx, 2) && near(s2.size.sy, 2), JSON.stringify(s2));
  check('★ 逻辑 (127,63) 落在物理右下角，只点亮 2×2 物理像素',
    s2.corner && s2.total === 4, JSON.stringify({ corner: s2.corner, total: s2.total }));
  const l4 = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    o.clear(); o.line4('好', 4, true);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let top = 0, band = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 120) continue;
      const y = Math.floor((i / 4) / cv.width);
      if (y < 96) top++; else band++;
    }
    return { top, band };
  });
  /* 抗锯齿会让行边界多出 2~3 个亮点，允许极小残留 */
  check('★ 2.0 第 4 行（y=48 逻辑 = 96 物理）确实有文字且上半屏无残留',
    l4.band > 20 && l4.top < 10, JSON.stringify(l4));
  const tb2 = await page.evaluate(() => ZKB.buildToolboxXml([], 'mpython2'));
  check('★ 2.0 工具箱坐标标签与画圆默认 (64,32) 半径 16',
    tb2.includes('屏幕显示 · 坐标 128×64') &&
    /<block type="zk_oled_circle">[\s\S]*?<field name="NUM">64<\/field>[\s\S]*?<field name="NUM">32<\/field>/.test(tb2));

  /* ================= 2. 掌控板 3.0：320×172 ================= */
  console.log('\n【2. 掌控板 3.0：逻辑坐标 320×172】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython3'));
  await page.waitForTimeout(500);
  const s3 = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    o.clear();
    const s = o.spec();
    o.pixel(s.w - 1, s.h - 1, 1);
    o.pixel(160, 86, 1);   /* 屏幕中心 */
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const bright = (x, y) => d[(y * cv.width + x) * 4] > 120;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 120) n++;
    return {
      spec: s, size: o.size(), scale: o.scale(), phys: [cv.width, cv.height],
      corner: bright(cv.width - 1, cv.height - 1),
      center: bright(Math.round(160 * o.size().sx), Math.round(86 * o.size().sy)),
      total: n
    };
  });
  check('★ 3.0 逻辑规格 320×172 / 5 行 34px / 4 行 43px / 字号 25',
    s3.spec.w === 320 && s3.spec.h === 172 && s3.spec.line5 === 34 &&
    s3.spec.line4 === 43 && s3.spec.font === 25, JSON.stringify(s3.spec));
  check('★ 3.0 物理画布仍 384×192，变换为 384/320 与 192/172',
    s3.phys[0] === 384 && s3.phys[1] === 192 && s3.scale === 3 &&
    near(s3.size.sx, 1.2) && near(s3.size.sy, 192 / 172), JSON.stringify(s3));
  check('★ 逻辑 (319,171) 与中心 (160,86) 都落在正确物理位置',
    s3.corner && s3.center && s3.total <= 4, JSON.stringify(s3));
  const tb3 = await page.evaluate(() => ZKB.buildToolboxXml([], 'mpython3'));
  check('★ 3.0 工具箱坐标标签改为 320×172',
    tb3.includes('屏幕显示 · 坐标 320×172') && !tb3.includes('屏幕显示 · 坐标 128×64'));
  check('★ 3.0 画圆默认圆心 (160,86) 半径 40，线段默认终点 (160,86)',
    /<block type="zk_oled_circle">[\s\S]*?<field name="NUM">160<\/field>[\s\S]*?<field name="NUM">86<\/field>[\s\S]*?<field name="NUM">40<\/field>/.test(tb3) &&
    /<block type="zk_oled_line">[\s\S]*?<field name="NUM">160<\/field>[\s\S]*?<field name="NUM">86<\/field>/.test(tb3));
  check('★ 3.0 横线默认长 160、竖线默认长 86、矩形 100×50',
    /<block type="zk_oled_hline">[\s\S]*?<field name="NUM">86<\/field>[\s\S]*?<field name="NUM">160<\/field>/.test(tb3) &&
    /<block type="zk_oled_vline">[\s\S]*?<field name="NUM">160<\/field>[\s\S]*?<field name="NUM">86<\/field>/.test(tb3) &&
    /<block type="zk_oled_rect">[\s\S]*?<field name="NUM">100<\/field>[\s\S]*?<field name="NUM">50<\/field>/.test(tb3));

  /* 5 行制：34 逻辑像素 = 38 物理像素；逐行验证 y 起点 */
  const rows = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    const out = [];
    for (let n = 1; n <= 5; n++) {
      o.clear(); o.line5color('好', n, true, 'white');
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let first = -1, count = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] < 120) continue;
        const y = Math.floor((i / 4) / cv.width);
        if (first < 0) first = y;
        count++;
      }
      out.push({ n, first, count, expect: Math.round((n - 1) * 34 * (192 / 172)) });
    }
    return out;
  });
  check('★ 5 行制按 34px 逻辑行高分布（第 1~5 行起点 0/38/76/114/152）',
    rows.every(r => r.count > 20 && Math.abs(r.first - r.expect) <= 3), JSON.stringify(rows));
  const clr = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    o.clear(); for (let n = 1; n <= 5; n++) o.line5color('好', n, true, 'white');
    o.clearLine5(5);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let last = 0, first = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 120) continue;
      const y = Math.floor((i / 4) / cv.width);
      /* 第 5 行起点 = 4 × 34 × 192/172 ≈ 152 物理像素 */
      if (y >= 152) last++; else first++;
    }
    return { first, last };
  });
  check('★ 清除第 5 行只擦 320×34 那一带，前 4 行保留',
    clr.first > 50 && clr.last === 0, JSON.stringify(clr));

  /* ================= 3. 真实积木 + 生成代码 ================= */
  console.log('\n【3. 真实「屏幕显示」积木与 MicroPython 坐标】');
  const built = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    ws.clear();
    const b = ws.newBlock('zk_tft_text_line');
    const t = ws.newBlock('text'); t.setFieldValue('掌控板3.0', 'TEXT');
    b.getInput('T').connection.connect(t.outputConnection);
    b.setFieldValue('3', 'LINE'); b.setFieldValue('white', 'COLOR');
    b.initSvg(); b.render();
    /* S.reset() 不主动清屏（学生可用「屏幕 清空」积木），这里先清一次隔离上段测试 */
    ZKB.SimEngine.oled.clear();
    ZKB.SimEngine.run(ws);
    return {
      sim: ZKB.genSim(ws), py: ZKB.genPython(ws),
      state: { w: ZKB.SimEngine.oled.size().w, lineColors: ZKB.state.tftLineColors.slice() }
    };
  });
  check('★ 仿真生成 line5color 第 3 行白色',
    built.sim.includes("line5color('掌控板3.0', 3") || built.sim.includes('line5color("掌控板3.0", 3'),
    built.sim.slice(0, 220));
  check('★ MicroPython 生成 oled.rect(0, 68, 320, 34, 0) 与 DispChar y=68',
    built.py.includes('oled.rect(0, 68, 320, 34, 0)') &&
    built.py.includes('oled.DispChar(') && built.py.includes(', 0, 68)'),
    built.py.split('\n').filter(l => l.includes('oled.rect') || l.includes('DispChar')).join(' | '));
  check('★ 显式颜色标记登记在第 3 行',
    built.state.lineColors[2] === 'white', JSON.stringify(built.state));
  const band = await page.evaluate(() => {
    const cv = document.getElementById('b3-oled');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let third = 0, other = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i], G = d[i + 1], B = d[i + 2];
      if (R < 180 || Math.abs(R - G) > 20 || Math.abs(G - B) > 20) continue;
      const y = Math.floor((i / 4) / cv.width);
      if (y >= 72 && y < 104) third++; else other++;
    }
    return { third, other };
  });
  check('★ 屏幕上白色文字落在第 3 行带（y=68 逻辑 ≈ 76 物理）',
    band.third > 40 && band.other < 10, JSON.stringify(band));
  await page.locator('#b3-oled').screenshot({ path: path.join(DOCS, 'shot-r104-tft-320x172.png') });
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r104-board3.png') });

  /* 绘图积木按 320×172 坐标画到屏幕中心 */
  const circle = await page.evaluate(() => {
    const o = ZKB.SimEngine.oled, cv = document.getElementById('b3-oled');
    o.clear(); o.circle(160, 86, 40, false); o.show();
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let centerRow = 0, edges = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 120) continue;
      const x = (i / 4) % cv.width, y = Math.floor((i / 4) / cv.width);
      if (Math.abs(y - 96) < 3) centerRow++;
      if (x < 20 || x > cv.width - 20) edges++;
    }
    return { centerRow, edges };
  });
  check('★ 画圆 (160,86,R=40) 出现在屏幕中部、不越界',
    circle.centerRow > 0 && circle.edges === 0, JSON.stringify(circle));

  /* ================= 4. 来回切换不串规格 ================= */
  console.log('\n【4. 主控来回切换与错误检查】');
  const round = await page.evaluate(async () => {
    const o = ZKB.SimEngine.oled, out = [];
    for (const b of ['mpython2', 'mpython3', 'mpython2', 'mpython3']) {
      ZKB.SimBoard.setMainBoard(b);
      await new Promise(r => setTimeout(r, 120));
      const cv = document.getElementById('b3-oled');
      out.push({ b, w: o.size().w, h: o.size().h, sx: o.size().sx,
        phys: [cv.width, cv.height], label: ZKB.buildToolboxXml([], b).includes('坐标 320×172') });
    }
    return out;
  });
  check('★ 2.0/3.0 来回切换后规格、画布、工具箱标签均正确',
    round.every(r => r.b === 'mpython3'
      ? (r.w === 320 && r.h === 172 && near(r.sx, 1.2) && r.phys[0] === 384 && r.label)
      : (r.w === 128 && r.h === 64 && near(r.sx, 2) && r.phys[0] === 256 && !r.label)),
    JSON.stringify(round));
  check('★ 全程无 JS 运行错误', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
