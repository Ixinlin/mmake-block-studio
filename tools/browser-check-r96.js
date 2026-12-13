/* ============================================================
 * browser-check-r96.js —— 真浏览器验证第九十六轮
 *
 *   node tools/browser-check-r96.js [网址]
 *
 *   1. 拓展库心率血氧卡片显示重绘大矢量图（不是产品图）
 *   2. 放大截图后细节可辨，尺寸与布局正常
 *   3. 添加设备后卡片状态仍正确，其他设备卡片不受影响
 *   4. 硬件连线的心率矢量图保持可用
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

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard, null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  /* ================= 1. 拓展库卡片 ================= */
  console.log('\n【1. 拓展库：心率血氧模块重绘矢量图】');
  await page.click('#btn-ext-lib');
  await page.waitForTimeout(300);
  await page.fill('#ext-search', '心率');
  await page.waitForTimeout(250);
  const card = page.locator('.ext-card[data-add="heartRate"]');
  check('★ 搜索能找到心率血氧模块', await card.count() === 1);
  const art = await card.evaluate(e => {
    const svg = e.querySelector('svg.ext-art');
    const b = svg ? svg.getBoundingClientRect() : null;
    return {
      svg: !!svg, photo: !!e.querySelector('img.ext-photo'),
      vb: svg ? svg.getAttribute('viewBox') : '',
      w: b ? Math.round(b.width) : 0, h: b ? Math.round(b.height) : 0,
      paths: svg ? svg.querySelectorAll('path').length : 0,
      circles: svg ? svg.querySelectorAll('circle').length : 0,
      pins: svg ? svg.querySelectorAll('[fill="#c9a23c"] rect').length : 0,
      labels: svg ? Array.from(svg.querySelectorAll('text')).map(t => t.textContent).join('|') : ''
    };
  });
  check('★ 卡片显示 SVG 大图，不再是低清产品图', art.svg && !art.photo, JSON.stringify(art));
  check('★ 160×96 画布且实际渲染尺寸正常',
    art.vb === '0 0 160 96' && art.w >= 90 && art.h === 64, JSON.stringify(art));
  check('★ 感应 LED / 心率波形 / 4Pin 金手指都画出来了',
    art.paths >= 4 && art.circles >= 6 && art.pins === 4, JSON.stringify(art));
  check('★ SpO₂ / BPM / VCC / GND / SDA / SCL 标注齐全',
    ['SpO₂', 'BPM', 'VCC', 'GND', 'SDA', 'SCL'].every(t => art.labels.indexOf(t) >= 0),
    art.labels);
  await card.screenshot({ path: path.join(DOCS, 'shot-r96-heart-art.png') });
  /* 放大 3 倍再看一遍，确认缩放不糊（克隆到独立浮层，避免与卡片文字重叠） */
  await page.evaluate(() => {
    const src = document.querySelector('.ext-card[data-add="heartRate"] svg.ext-art');
    const box = document.createElement('div');
    box.id = 'r96-zoom-box';
    box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);' +
      'z-index:99999;background:#fff;padding:10px;border-radius:12px';
    const clone = src.cloneNode(true);
    clone.style.width = '336px';
    clone.style.height = '192px';
    box.appendChild(clone);
    document.body.appendChild(box);
  });
  await page.waitForTimeout(150);
  await page.locator('#r96-zoom-box svg').screenshot({ path: path.join(DOCS, 'shot-r96-heart-art-zoom.png') });
  await page.evaluate(() => document.getElementById('r96-zoom-box').remove());

  /* ================= 2. 添加后状态与其它卡片 ================= */
  console.log('\n【2. 添加设备后的卡片状态】');
  await card.click();
  await page.waitForTimeout(450);
  const after = await page.evaluate(() => {
    const c = document.querySelector('.ext-card[data-add="heartRate"]');
    return { added: c.classList.contains('added'), svg: !!c.querySelector('svg.ext-art'),
      sim: !!document.getElementById('card-heartRate') };
  });
  check('★ 添加后卡片变绿但仍显示矢量图，仿真卡片生成',
    after.added && after.svg && after.sim, JSON.stringify(after));
  await page.fill('#ext-search', '温湿度');
  await page.waitForTimeout(220);
  const other = await page.evaluate(() => {
    const c = document.querySelector('.ext-card[data-add="dht"]');
    return { icon: !!c.querySelector('svg'), photo: !!c.querySelector('img.ext-photo'),
      art: !!c.querySelector('svg.ext-art') };
  });
  check('★ 其他设备卡片仍是原来的 SVG 图标，不受影响',
    other.icon && !other.photo && !other.art, JSON.stringify(other));

  /* ================= 3. 硬件连线矢量图回归 ================= */
  console.log('\n【3. 硬件连线矢量图回归】');
  await page.evaluate(() => { document.getElementById('ext-lib-mask').classList.add('hidden'); });
  await page.click('.mode-tab[data-mode="sim"]');
  await page.click('#btn-wire-lib');
  await page.waitForTimeout(500);
  const wire = await page.evaluate(() => {
    const p = document.querySelector('.wl-part[data-dev="heartRate"]');
    const svg = p && p.querySelector('.wl-part-in svg');
    return { part: !!p, svg: !!svg, pins: svg ? svg.querySelectorAll('[fill="#c9a23c"] rect').length : 0 };
  });
  check('★ 硬件连线里原来的心率矢量图仍正常',
    wire.part && wire.svg && wire.pins === 4, JSON.stringify(wire));

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
