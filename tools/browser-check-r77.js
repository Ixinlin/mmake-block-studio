/* ============================================================
 * browser-check-r77.js —— 真浏览器验证第七十七轮
 *
 *   node tools/browser-check-r77.js [网址]
 *
 *   1. 示例菜单：分组、搜索、35 个八年级官方示例
 *   2. 点官方示例：积木载入、hunan_* 映射、自动补设备、舞台情景
 *   3. 入门 8 个示例仍可点击
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_MENU = path.join(ROOT, 'docs', 'shot-r77-menu.png');
const SHOT_LOADED = path.join(ROOT, 'docs', 'shot-r77-loaded.png');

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
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.GRADE8_EXAMPLES && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  /* ================= 1. 菜单 ================= */
  console.log('\n【1. 示例菜单分组与搜索】');
  await page.click('#btn-examples');
  await page.waitForTimeout(250);
  const menu = await page.evaluate(() => ({
    items: document.querySelectorAll('#examples-menu .menu-item[data-i]').length,
    groups: Array.from(document.querySelectorAll('#examples-menu .menu-head')).map(x => x.textContent),
    search: !!document.getElementById('example-search'),
    data: window.ZKB.GRADE8_EXAMPLES.length,
    origin: window.ZKB.EXAMPLES.length
  }));
  check('★ 43 个示例项（8 入门 + 35 官方）', menu.items === 43, JSON.stringify(menu));
  check('★ 四个分组标题', menu.groups.length === 4 &&
    menu.groups.some(g => /入门示例/.test(g)) &&
    menu.groups.some(g => /物联网与远程通信/.test(g)), JSON.stringify(menu.groups));
  check('★ 有搜索框', menu.search);
  await page.screenshot({ path: SHOT_MENU });

  await page.fill('#example-search', '滑坡');
  await page.waitForTimeout(200);
  const found = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#examples-menu .menu-item[data-i]'))
      .filter(x => !x.classList.contains('filter-out')).map(x => x.textContent));
  check('★ 搜索「滑坡」得到两个官方示例', found.length === 2 &&
    found.every(n => /山体滑坡/.test(n)), JSON.stringify(found));
  await page.fill('#example-search', '');
  await page.waitForTimeout(150);

  /* ================= 2. 官方示例 ================= */
  console.log('\n【2. 载入八年级官方示例】');
  await page.click('#examples-menu .menu-item[data-i="1001"]');
  await page.waitForTimeout(900);
  const loaded = await page.evaluate(() => {
    const ws = window.Blockly.getMainWorkspace();
    return {
      n: ws.getAllBlocks(false).length,
      types: ws.getAllBlocks(false).map(b => b.type),
      devices: window.ZKB.SimBoard.getDevices(),
      mode: (document.querySelector('.mode-tab.active') || {}).dataset &&
        document.querySelector('.mode-tab.active').dataset.mode,
      scene: document.getElementById('stg-scene') &&
        document.getElementById('stg-scene').value
    };
  });
  check('★ 官方示例载入 38 块积木', loaded.n === 38, loaded.n);
  check('★ 积木类型已映射为 zk_*', loaded.types.indexOf('zk_when_start') >= 0 &&
    loaded.types.indexOf('zk_wifi_connect') >= 0 &&
    loaded.types.filter(t => t.indexOf('hunan_') === 0).length === 0,
    JSON.stringify(loaded.types.slice(0, 8)));
  check('★ 自动补齐拓展设备', ['mqtt', 'wifi', 'magnetic']
    .every(d => loaded.devices.indexOf(d) >= 0), JSON.stringify(loaded.devices));
  check('★ 自动切到舞台情景', loaded.mode === 'stage', JSON.stringify({ mode: loaded.mode, scene: loaded.scene }));
  await page.screenshot({ path: SHOT_LOADED });

  /* ================= 3. 入门示例 ================= */
  console.log('\n【3. 入门示例仍可用】');
  await page.click('#btn-examples');
  await page.waitForTimeout(200);
  await page.click('#examples-menu .menu-item[data-i="0"]');
  await page.waitForTimeout(500);
  check('★ 点 data-i=0 仍载入「你好，掌控板」',
    await page.evaluate(() => window.Blockly.getMainWorkspace().getAllBlocks(false).length > 0));

  /* 35 个官方示例全部可映射载入 */
  const bad = await page.evaluate(() => {
    const out = [];
    (window.ZKB.GRADE8_EXAMPLES || []).forEach(ex => {
      try {
        const p = window.ZKB.Project.parse(ex.xml, ex.file + '.mxml');
        const d = window.Blockly.utils.xml.textToDom(window.ZKB.Project.remapTypes(p.xml));
        const ws = new window.Blockly.Workspace();
        window.Blockly.Xml.domToWorkspace(d, ws);
        if (!ws.getAllBlocks(false).length) out.push(ex.name + ':0块');
      } catch (e) { out.push(ex.name + ':' + e.message.slice(0, 60)); }
    });
    return out;
  });
  check('★ 35/35 官方示例均可载入', bad.length === 0, bad.join(' | '));

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
