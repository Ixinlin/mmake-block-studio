/* ============================================================
 * browser-check-r82.js —— 真浏览器验证第八十二轮
 *
 *   node tools/browser-check-r82.js [网址]
 *
 *   1. 设备管理编辑弹窗纯白底
 *   2. MQTT 卡片去重复 / 主题可删 / 发送消息
 *   3. 积木初始化参数同步到卡片
 *   4. 两个标签页用 MQTT 物联灯示例一发一收
 *   5. 示例菜单 12 项 / 3 分组
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  dialog: path.join(ROOT, 'docs', 'shot-r82-dialog.png'),
  mqtt: path.join(ROOT, 'docs', 'shot-r82-mqtt-card.png'),
  lan: path.join(ROOT, 'docs', 'shot-r82-lan.png')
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
  await page.waitForTimeout(1400);

  /* ================= 1. 弹窗白底 ================= */
  console.log('\n【1. 设备管理编辑弹窗白色背景】');
  await page.click('#btn-siot');
  await page.click('#siot-login');
  await page.click('#iot-navbar [data-iot-nav="devices"]');
  await page.waitForTimeout(200);
  await page.click('#iot-view-devices [data-act="edit-dev"]');
  await page.waitForTimeout(180);
  const bg = await page.evaluate(() => {
    const d = document.getElementById('iot-dev-edit-dialog');
    const f = document.querySelector('#iot-dev-edit-dialog .iot-modal-field');
    return {
      dialog: getComputedStyle(d).backgroundColor,
      field: getComputedStyle(f).backgroundColor
    };
  });
  check('★ 编辑弹窗与输入框都是纯白底',
    bg.dialog === 'rgb(255, 255, 255)' && bg.field === 'rgb(255, 255, 255)', JSON.stringify(bg));
  await page.screenshot({ path: SHOTS.dialog });
  await page.click('#iot-dev-edit-cancel');
  await page.click('#iot-close');
  await page.waitForTimeout(160);

  /* ================= 2/3. MQTT 卡片 ================= */
  console.log('\n【2. MQTT 卡片精简 / 主题删除 / 初始化同步】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(260);
  /* 载入 MQTT 物联灯「发送」示例（含初始化参数） */
  await page.click('#btn-examples');
  await page.waitForTimeout(160);
  await page.click('#examples-menu .menu-item[data-i="3000"]');
  await page.waitForTimeout(480);
  await page.click('#btn-run');
  await page.waitForTimeout(700);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(240);
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt']));
  await page.waitForTimeout(420);
  const card = await page.evaluate(() => {
    const cid = document.getElementById('v-mqtt-cid');
    const subs = document.getElementById('v-mqtt-subs');
    const sel = document.getElementById('mqtt-topic');
    return {
      hasCid: !!cid && !!cid.closest('.mqtt-top-extra') &&
        getComputedStyle(cid.closest('.mqtt-top-extra')).display === 'none',
      hasSubs: !!subs && !!subs.closest('.mqtt-top-extra') &&
        getComputedStyle(subs.closest('.mqtt-top-extra')).display === 'none',
      opts: Array.from(sel.options).map(o => o.value),
      client: document.getElementById('mqtt-client').value,
      server: document.getElementById('mqtt-server').value,
      user: document.getElementById('mqtt-user').value,
      pwd: document.getElementById('mqtt-pwd').value,
      del: !!document.getElementById('mqtt-topic-del'),
      pub: !!document.getElementById('mqtt-publish')
    };
  });
  check('★ 上方重复的客户端 / 订阅主题已隐藏', card.hasCid && card.hasSubs, JSON.stringify(card));
  check('★ 积木初始化参数自动同步到卡片四项输入',
    card.client === 'zkb_class_01' && card.server === '127.0.0.1' &&
    card.user === 'siot' && card.pwd === 'dfrobot', JSON.stringify(card));
  check('★ 主题下拉只有常用主题且有删除/发送按钮',
    card.opts.length <= 3 && card.del && card.pub, JSON.stringify(card.opts));
  await page.screenshot({ path: SHOTS.mqtt });

  /* 先测发送消息（此时下拉里还有 classroom/light） */
  await page.selectOption('#mqtt-topic', 'classroom/light');
  await page.fill('#mqtt-msg', 'on');
  await page.click('#mqtt-publish');
  await page.waitForTimeout(500);
  check('★ 点「发送消息」写入卡片收发记录',
    (await page.textContent('#v-mqtt-log')).indexOf('on') >= 0);

  /* 再测手动删除主题 */
  const before = await page.evaluate(() => document.querySelectorAll('#mqtt-topic option').length);
  await page.click('#mqtt-topic-del');
  await page.waitForTimeout(260);
  const after = await page.evaluate(() => document.querySelectorAll('#mqtt-topic option').length);
  check('★ 点「×」可手动删除当前主题', after === before - 1, JSON.stringify({ before, after }));

  /* ================= 4. 两标签页互通 ================= */
  console.log('\n【3. MQTT 物联灯：两标签页一发一收】');
  await page.click('#btn-stop');
  await page.waitForTimeout(200);
  const pageB = await ctx.newPage();
  pageB.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await pageB.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await pageB.waitForFunction(() => window.ZKB && window.ZKB.MqttBus && window.Blockly,
    null, { timeout: 60000 });
  await pageB.waitForTimeout(1000);
  /* B 载入接收示例 */
  await pageB.click('#btn-examples');
  await pageB.waitForTimeout(160);
  await pageB.click('#examples-menu .menu-item[data-i="3001"]');
  await pageB.waitForTimeout(480);
  await pageB.click('#btn-run');
  await pageB.waitForTimeout(620);
  await pageB.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt']));
  await pageB.waitForTimeout(320);
  await pageB.evaluate(() => {
    window.__recv = [];
    window.ZKB.MqttBus.onMessage(function (t, m, via) { window.__recv.push({ t: t, m: m, via: via }); });
  });
  /* A 用 MQTT 卡片的「发送消息」按钮发出 */
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt']));
  await page.waitForTimeout(320);
  await page.evaluate(() => {
    var sel = document.getElementById('mqtt-topic');
    if (!sel) return;
    if (!Array.from(sel.options).some(function (o) { return o.value === 'classroom/light'; })) {
      var o = document.createElement('option');
      o.value = 'classroom/light'; o.textContent = 'classroom/light';
      sel.appendChild(o);
    }
    sel.value = 'classroom/light';
  });
  await page.fill('#mqtt-msg', 'from-tab1');
  await page.click('#mqtt-publish');
  await page.waitForTimeout(800);
  const recv = await pageB.evaluate(() => window.__recv.slice());
  check('★ 标签页1发送 → 标签页2收到（MQTT 物联灯数据互通）',
    recv.some(r => r.t === 'classroom/light' && r.m === 'from-tab1'), JSON.stringify(recv));
  /* 接收示例收到消息后是「点亮彩灯」而不是打印，所以检查运行时最后一条消息 */
  check('★ 接收方运行时收到该消息并执行订阅积木', await pageB.evaluate(() =>
    window.ZKB.state.net.mqtt.lastMsg === 'from-tab1' &&
    typeof window.ZKB.state.net.mqtt.lastTopic === 'string'),
    await pageB.evaluate(() => JSON.stringify({
      topic: window.ZKB.state.net.mqtt.lastTopic, msg: window.ZKB.state.net.mqtt.lastMsg
    })));
  await page.screenshot({ path: SHOTS.lan });
  await pageB.close();

  /* ================= 5. 示例菜单 ================= */
  console.log('\n【4. 示例菜单】');
  await page.click('#btn-examples');
  await page.waitForTimeout(180);
  const menu = await page.evaluate(() => ({
    items: document.querySelectorAll('#examples-menu .menu-item[data-i]').length,
    groups: Array.from(document.querySelectorAll('#examples-menu .menu-head')).map(h => h.textContent),
    data: window.ZKB.GRADE8_EXAMPLES.length,
    mqtt: window.ZKB.MQTT_EXAMPLES.length
  }));
  check('★ 11 项 / 3 分组，含 MQTT 物联灯，教材 35 个隐藏但数据保留',
    menu.items === 12 && menu.groups.length === 3 && menu.data === 35 && menu.mqtt === 2,
    JSON.stringify(menu));
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
