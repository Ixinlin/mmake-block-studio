/* ============================================================
 * browser-check-r83.js —— 真浏览器验证第八十三轮
 *
 *   node tools/browser-check-r83.js [网址]
 *
 *   1. Mmake 品牌 logo 与右下角赞赏 / 公众号二维码弹窗
 *   2. 控制与掌控板事件积木统一金黄
 *   3. 示例 7 移除、四示例启动初始化、MQTT 按钮说明
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  reward: path.join(ROOT, 'docs', 'shot-r83-reward.png'),
  official: path.join(ROOT, 'docs', 'shot-r83-official.png'),
  blocks: path.join(ROOT, 'docs', 'shot-r83-blocks.png')
};
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 320) : '')); }
}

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
  await page.waitForTimeout(1600);

  /* ================= 1. 品牌与右下角弹窗 ================= */
  console.log('\n【1. Mmake 品牌 / 赞赏与公众号】');
  const brand = await page.evaluate(() => {
    const img = document.querySelector('.brand img');
    return {
      text: document.querySelector('.brand-text strong').textContent.trim(),
      src: img && img.getAttribute('src'),
      loaded: !!(img && img.complete && img.naturalWidth > 0),
      w: img ? img.naturalWidth : 0
    };
  });
  check('★ 品牌改为 Mmake图形化编程，logo 为 Mmake.png 且加载成功',
    brand.text === 'Mmake图形化编程' && /assets\/Mmake\.png/.test(brand.src || '') &&
    brand.loaded, JSON.stringify(brand));
  const footer = await page.evaluate(() => {
    const s = document.getElementById('status-right');
    return {
      text: s.textContent.replace(/\s+/g, ''),
      hasReward: !!document.getElementById('btn-reward'),
      hasOfficial: !!document.getElementById('btn-official'),
      noFeedback: !document.getElementById('fb-mask')
    };
  });
  check('★ 底部保留版权/公众号/邮箱，Make+ 变赞赏，反馈入口已移除',
    /版权©心灵同学/.test(footer.text) && /微信公众号:i心灵空间/.test(footer.text) &&
    /2477938069@qq\.com/.test(footer.text) && /赞赏/.test(footer.text) &&
    !/Make\+|反馈/.test(footer.text) && footer.hasReward && footer.hasOfficial && footer.noFeedback,
    JSON.stringify(footer));

  await page.click('#btn-reward');
  await page.waitForTimeout(260);
  const reward = await page.evaluate(() => {
    const m = document.getElementById('reward-mask');
    const img = m.querySelector('img');
    return {
      shown: !m.classList.contains('hidden'),
      rect: (() => { const r = m.getBoundingClientRect(); return { right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom) }; })(),
      imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
      tip: m.textContent.replace(/\s+/g, '')
    };
  });
  check('★ 点「赞赏」在右下角出现弹窗并显示收款二维码',
    reward.shown && reward.rect.right < 60 && reward.rect.bottom < 80 && reward.imgLoaded &&
    /所有赞赏金额将用于网页维护和开发，感谢支持！/.test(reward.tip), JSON.stringify(reward));
  await page.screenshot({ path: SHOTS.reward });
  await page.click('#reward-close');

  await page.click('#btn-official');
  await page.waitForTimeout(260);
  const official = await page.evaluate(() => {
    const m = document.getElementById('official-mask');
    const img = m.querySelector('img');
    return {
      shown: !m.classList.contains('hidden'),
      imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
      tip: m.textContent.replace(/\s+/g, '')
    };
  });
  check('★ 点公众号文字出现引导弹窗与二维码',
    official.shown && official.imgLoaded && /i心灵空间/.test(official.tip), JSON.stringify(official));
  await page.screenshot({ path: SHOTS.official });
  await page.click('#official-close');

  /* ================= 2. 积木颜色统一 ================= */
  console.log('\n【2. 积木黄色统一】');
  const colors = await page.evaluate(() => {
    const ws = new Blockly.Workspace();
    const ids = ['zk_when_start', 'zk_when_btn', 'zk_when_touch', 'zk_when_shake',
      'zk_is_btn', 'zk_is_touch', 'zk_when_run', 'controls_if', 'controls_repeat_ext'];
    const out = {};
    ids.forEach(function (t) {
      try { const b = ws.newBlock(t); out[t] = b.getColour(); b.dispose(); } catch (e) { out[t] = 'ERR'; }
    });
    return { out: out, theme: ZKB.COLORS };
  });
  const uniq = Array.from(new Set(Object.values(colors.out)));
  check('★ 控制与掌控板事件积木颜色完全一致', uniq.length === 1 && uniq[0] === '#f5ad21',
    JSON.stringify(colors));
  await page.click('#btn-examples');
  await page.waitForTimeout(180);
  await page.click('#examples-menu .menu-item[data-i="0"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS.blocks });

  /* ================= 3. 示例与 MQTT 按钮 ================= */
  console.log('\n【3. 示例菜单 / MQTT 按钮说明】');
  await page.click('#btn-examples');
  await page.waitForTimeout(180);
  const menu = await page.evaluate(() => ({
    items: document.querySelectorAll('#examples-menu .menu-item[data-i]').length,
    groups: Array.from(document.querySelectorAll('#examples-menu .menu-head')).map(h => h.textContent),
    hasOld: Array.from(document.querySelectorAll('#examples-menu .menu-item[data-i]'))
      .some(b => b.textContent.trim() === 'MQTT 物联灯'),
    ex: ZKB.EXAMPLES.length,
    mqtt: ZKB.MQTT_EXAMPLES.length,
    iot: ZKB.IOT_EXAMPLES.length
  }));
  check('★ 入门示例 7 个、菜单 11 项、MQTT 与掌控IOT 各 2 个示例',
    menu.ex === 7 && menu.items === 11 && menu.groups.length === 3 &&
    menu.mqtt === 2 && menu.iot === 2 && !menu.hasOld, JSON.stringify(menu));
  await page.click('#btn-examples');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(260);
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt']));
  await page.waitForTimeout(360);
  const btns = await page.evaluate(() => ({
    pub: (document.getElementById('mqtt-publish') || {}).textContent,
    inj: (document.getElementById('mqtt-inject') || {}).textContent,
    tip: document.getElementById('card-mqtt').textContent.replace(/\s+/g, '')
  }));
  check('★ 发送消息 / 模拟下发方向区分并有说明',
    btns.pub === '▶ 发送消息' && btns.inj === '↓ 模拟下发' &&
    /方向相反，不会重复/.test(btns.tip), JSON.stringify(btns));
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
