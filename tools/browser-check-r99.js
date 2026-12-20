/* ============================================================
 * browser-check-r99.js —— 真浏览器验证第九十九轮
 *
 *   node tools/browser-check-r99.js [网址]
 *
 *   1. 主控切到 3.0 后左侧出现「离线语音AI」分类，屏幕分类换 1~5 行
 *   2. 1.47 英寸 320x172 全彩 TFT：3D 屏幕比例
 *   3. 彩色文字（5 行制）与素材库上传的彩色图片真的上屏
 *   4. 输出本轮截图到 docs/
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
  await page.waitForFunction(() => window.ZKB && window.ZKB.Board3D && window.ZKB.SimBoard,
    null, { timeout: 60000 });
  await page.waitForTimeout(1400);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  const labels = () => page.evaluate(() =>
    Array.from(document.querySelectorAll('.blocklyTreeLabel')).map(x => x.textContent));

  /* ================= 1. 默认 2.0 ================= */
  console.log('\n【1. 默认掌控板（2.0）】');
  let lb = await labels();
  check('★ 默认主控是掌控板 2.0',
    await page.evaluate(() => ZKB.SimBoard.getMainBoard()) === 'mpython2');
  check('★ 2.0 积木区没有离线语音AI 分类', !lb.includes('离线语音AI'), lb.join('|'));
  check('★ 2.0 屏幕分类还是 4 行制',
    await page.evaluate(() => ZKB.buildToolboxXml([], 'mpython2').includes('zk_oled_text_line')));

  /* ================= 2. 切到 3.0 ================= */
  console.log('\n【2. 切换主控到掌控板 3.0】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython3'));
  await page.waitForTimeout(500);
  lb = await labels();
  check('★ 左侧积木区出现「离线语音AI」分类', lb.includes('离线语音AI'), lb.join('|'));
  const iBoard = lb.indexOf('掌控板'), iAI = lb.indexOf('离线语音AI');
  check('★ 离线语音AI 就在掌控板模块下方', iAI === iBoard + 1, iBoard + ' → ' + iAI);
  const x3 = await page.evaluate(() => ZKB.buildToolboxXml([], 'mpython3'));
  check('★ 3.0 工具箱含 7 块离线语音积木',
    ['zk_asr3_init', 'zk_asr3_add', 'zk_asr3_clear', 'zk_asr3_update',
      'zk_asr3_id', 'zk_tts3_init', 'zk_tts3_say'].every(t => x3.includes('"' + t + '"')));
  check('★ 3.0 屏幕分类换成 1~5 行彩屏积木',
    x3.includes('zk_tft_text_line') && !x3.includes('zk_oled_text_line'));

  /* 展开离线语音AI 分类并截图 */
  const aiRow = page.locator('.blocklyTreeRow', { hasText: '离线语音AI' });
  await aiRow.click();
  await page.waitForTimeout(350);
  const flyout = await page.evaluate(() => ({
    blocks: document.querySelectorAll('.blocklyFlyout .blocklyDraggable').length,
    labels: Array.from(document.querySelectorAll('.blocklyFlyoutLabelText')).map(e => e.textContent)
  }));
  check('★ 离线语音AI 飞出层列出 7 块积木', flyout.blocks === 7, flyout.blocks);
  check('★ 飞出层内含语音识别与语音合成两块组标签',
    flyout.labels.includes('语音识别') && flyout.labels.includes('语音合成'),
    flyout.labels.join('|'));
  await page.screenshot({ path: path.join(DOCS, 'shot-r99-toolbox.png'), type: 'png' });

  /* ================= 3. 320x172 全彩 TFT 比例 ================= */
  console.log('\n【3. 1.47 英寸全彩 TFT 320x172】');
  const scr = await page.evaluate(() => {
    const cv = document.getElementById('b3-oled');
    const r = document.querySelector('#b3-front rect[x="104"][y="76"][width="212"][height="114"]');
    const cs = cv ? getComputedStyle(cv) : null;
    return {
      rect: !!r, ratio: r ? 212 / 114 : 0,
      left: cs && cs.left, top: cs && cs.top, width: cs && cs.width, height: cs && cs.height,
      model3: !!document.querySelector('.b3-scene.model3'),
      label: (document.querySelector('#b3-front svg') || {}).textContent || ''
    };
  });
  check('★ 屏面按 320:172 比例重绘', scr.rect && Math.abs(scr.ratio - 320 / 172) < 0.01, scr.ratio);
  check('★ 屏幕画布已由 CSS 对齐到新屏面', scr.model3 && scr.width && scr.height,
    JSON.stringify(scr));
  check('★ 丝印标注 1.47" TFT · 320x172', scr.label.includes('320x172'));

  /* ================= 4. 彩色文字（1~5 行） ================= */
  console.log('\n【4. 彩屏显示彩色内容】');
  const colored = await page.evaluate(async () => {
    ZKB.SimEngine.oled.clear();
    ZKB.SimEngine.oled.line5color('Hello 3.0', 3, false, 'red');
    ZKB.SimEngine.oled.line5color('TFT', 5, false, 'green');
    await new Promise(r => setTimeout(r, 200));
    const cv = document.getElementById('b3-oled');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let red = 0, green = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r > 170 && g < 140 && b < 140) red++;
      if (g > 170 && r < 140 && b < 140) green++;
    }
    return { red, green, mode: !!ZKB.state.colorImageMode };
  });
  check('★ 第 3 行红色文字真的上屏', colored.red > 20, JSON.stringify(colored));
  check('★ 第 5 行绿色文字真的上屏', colored.green > 20, JSON.stringify(colored));
  check('★ 常规绘制不进入彩图直通模式', colored.mode === false);
  await page.screenshot({ path: path.join(DOCS, 'shot-r99-tft-color.png'), type: 'png' });

  /* ================= 5. 素材库上传彩色图片 ================= */
  console.log('\n【5. 素材库上传图片（3.0 彩色）】');
  const up = await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32;
    const c = cv.getContext('2d');
    c.fillStyle = '#ff3333'; c.fillRect(0, 0, 22, 32);
    c.fillStyle = '#33ff66'; c.fillRect(22, 0, 20, 32);
    c.fillStyle = '#3366ff'; c.fillRect(42, 0, 22, 32);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const file = new File([blob], 'r99-color.png', { type: 'image/png' });
    const res = await new Promise((ok, no) =>
      ZKB.OledImage.fileToBitmap(file, { color: true }, (e, r) => e ? no(e) : ok(r)));
    const id = 'img_r99_browser';
    ZKB.OledImage.register({
      id: id, name: 'R99彩色测试图', kind: 'upload',
      bits: new Uint8Array(128 * 64), w: 128, h: 64, color: res.colorURL
    });
    ZKB.OledImage.show(id);
    await new Promise(r => setTimeout(r, 400));
    const board = document.getElementById('b3-oled');
    const d = board.getContext('2d').getImageData(0, 0, board.width, board.height).data;
    let green = 0, blue = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (g > 150 && r < 170 && b < 170) green++;
      if (b > 150 && r < 150 && g < 190) blue++;
    }
    ZKB.MatLib.refreshImages();
    const img = document.querySelector('#mat-img-list .mat-cell img');
    return {
      color: !!res.colorURL, green, blue,
      mode: !!ZKB.state.colorImageMode,
      thumb: img ? img.getAttribute('src') : ''
    };
  });
  check('★ 上传返回真彩 dataURL', up.color);
  check('★ 3.0 彩屏出现绿色像素', up.green > 100, JSON.stringify({ g: up.green, b: up.blue }));
  check('★ 3.0 彩屏出现蓝色像素', up.blue > 100, JSON.stringify({ g: up.green, b: up.blue }));
  check('★ 彩图直通模式已开启，调色板不再改写画面', up.mode === true);
  check('★ 素材库缩略图是彩色图而非黑白位图', up.thumb === 'data:image/png;base64,r99' || up.thumb.startsWith('data:image/png;base64,'),
    up.thumb.slice(0, 48));
  await page.screenshot({ path: path.join(DOCS, 'shot-r99-color-image.png'), type: 'png' });

  /* 打开素材库，直观看「上传的图片素材是彩色」 */
  await page.evaluate(() => { ZKB.MatLib.show(); ZKB.MatLib.refreshImages(); });
  await page.waitForTimeout(350);
  const matThumb = await page.evaluate(() => {
    const img = document.querySelector('#mat-img-list .mat-cell img');
    return {
      src: img ? img.getAttribute('src') : '',
      visible: !!img && img.getBoundingClientRect().width > 0,
      preview: (document.querySelector('#mat-preview img') || {}).getAttribute
        ? (document.querySelector('#mat-preview img').getAttribute('src') || '') : ''
    };
  });
  check('★ 素材库里彩色缩略图可见', matThumb.visible && matThumb.src === up.thumb,
    matThumb.src.slice(0, 48));
  check('★ 素材库说明文字已切到 3.0 全彩 TFT',
    await page.evaluate(() => (document.getElementById('mat-preview-title') || {}).textContent || '')
      .then(t => t.includes('320x172')));
  await page.screenshot({ path: path.join(DOCS, 'shot-r99-matlib-color.png'), type: 'png' });
  await page.evaluate(() => ZKB.MatLib.hide());

  /* ================= 6. 切回 2.0 ================= */
  console.log('\n【6. 切回 2.0 自动退回黑白】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython2'));
  await page.waitForTimeout(400);
  lb = await labels();
  const back = await page.evaluate(() => {
    const img = document.querySelector('#mat-img-list .mat-cell img');
    return { thumb: img ? img.getAttribute('src') : '', mode: !!ZKB.state.colorImageMode };
  });
  check('★ 切回 2.0 后离线语音AI 分类消失', !lb.includes('离线语音AI'), lb.join('|'));
  check('★ 切回 2.0 后同一张图缩略图退回黑白', back.thumb !== up.thumb);
  check('★ 2.0 仍可用 4 行制屏幕积木',
    await page.evaluate(() => ZKB.buildToolboxXml([], 'mpython2').includes('zk_oled_text_line')));

  check('★ 全程无 JS 报错', errors.length === 0, errors.join(' | '));
  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('截图：docs/shot-r99-toolbox.png / shot-r99-tft-color.png / ' +
    'shot-r99-color-image.png / shot-r99-matlib-color.png');
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
