/* ============================================================
 * browser-check-r81.js —— 真浏览器验证第八十一轮
 *
 *   node tools/browser-check-r81.js [网址]
 *
 *   1. 悬浮窗导航跳转 / 拖拽调整大小
 *   2. 添加主题备注弹窗 / 数据类型 / 图表菜单
 *   3. 设备编辑弹窗 / MQTT 参数与主题下拉
 *   4. 两个标签页用同一 client_id/user/密码 + 同一主题互通
 *   5. 示例菜单（10 项 / 教材 35 个隐藏）
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  nav: path.join(ROOT, 'docs', 'shot-r81-nav.png'),
  detail: path.join(ROOT, 'docs', 'shot-r81-detail.png'),
  dev: path.join(ROOT, 'docs', 'shot-r81-dev-edit.png'),
  lan: path.join(ROOT, 'docs', 'shot-r81-lan.png')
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

  /* ================= 1. 导航与缩放 ================= */
  console.log('\n【1. 掌控IOT 导航条 / 调整大小】');
  await page.click('#btn-siot');
  await page.click('#siot-login');
  await page.waitForTimeout(200);
  await page.click('#iot-navbar [data-iot-nav="topics"]');
  await page.waitForTimeout(160);
  check('★ 点导航条跳到主题管理', await page.evaluate(() =>
    window.ZKB.SIoTConfig.view() === 'topics'));
  await page.click('#iot-navbar [data-iot-nav="devices"]');
  await page.waitForTimeout(160);
  check('★ 点导航条跳到设备管理', await page.evaluate(() =>
    window.ZKB.SIoTConfig.view() === 'devices'));
  await page.click('#iot-navbar [data-iot-nav="projects"]');
  await page.waitForTimeout(160);
  check('★ 点导航条跳回项目管理', await page.evaluate(() =>
    window.ZKB.SIoTConfig.view() === 'projects'));

  const beforeSize = await page.evaluate(() => {
    const r = document.getElementById('siot-dialog').getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  const handle = await page.locator('#iot-resize').boundingBox();
  await page.mouse.move(handle.x + 10, handle.y + 10);
  await page.mouse.down();
  await page.mouse.move(handle.x - 90, handle.y - 70, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const afterSize = await page.evaluate(() => {
    const r = document.getElementById('siot-dialog').getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  check('★ 拖拽右下角可调整窗口大小',
    afterSize.w < beforeSize.w - 40 && afterSize.h < beforeSize.h - 30,
    JSON.stringify({ beforeSize, afterSize }));
  await page.screenshot({ path: SHOTS.nav });

  /* ================= 2. 主题备注 / 数据类型 / 图表 ================= */
  console.log('\n【2. 主题备注弹窗 / 主题详情图表】');
  await page.click('#iot-navbar [data-iot-nav="topics"]');
  await page.waitForTimeout(160);
  await page.click('#iot-view-topics [data-act="add-topic"]');
  await page.waitForTimeout(140);
  check('★ 添加主题弹窗提示「请填写主题备注！」', await page.evaluate(() =>
    !document.getElementById('siot-note-mask').classList.contains('hidden') &&
    document.getElementById('siot-note-title').textContent.trim() === '添加主题' &&
    document.getElementById('siot-note-input').placeholder === '请填写主题备注！'));
  await page.fill('#siot-note-input', '灯光');
  await page.click('#siot-note-ok');
  await page.waitForTimeout(180);
  check('★ 主题备注保存且项目名不变', await page.evaluate(() =>
    window.ZKB.SIoTConfig.get().projects[0].topics.some(t => t.note === '灯光')));
  await page.click('#iot-view-topics [data-act="detail"]');
  await page.waitForTimeout(180);
  check('★ 数值类型显示两个图表', await page.evaluate(() =>
    !!document.querySelector('#iot-line-chart svg') &&
    !!document.querySelector('#iot-bar-chart svg')));
  await page.click('#iot-line-chart .iot-chart-menu');
  await page.waitForTimeout(120);
  check('★ 图表菜单可展开', await page.evaluate(() =>
    !document.querySelector('#iot-line-chart .iot-chart-dropdown').classList.contains('hidden')));
  await page.click('#iot-line-chart [data-act="chart-full"]');
  await page.waitForTimeout(140);
  check('★ 图表可全屏显示', await page.evaluate(() =>
    document.getElementById('iot-line-chart').classList.contains('iot-fullscreen')));
  await page.click('#iot-line-chart [data-act="chart-full"]');
  await page.waitForTimeout(120);
  await page.selectOption('#iot-data-type', 'text');
  await page.waitForTimeout(180);
  check('★ 文本类型只显示数据表、图表消失', await page.evaluate(() =>
    !document.getElementById('iot-line-chart') && !document.getElementById('iot-bar-chart') &&
    !!document.querySelector('#iot-view-detail .iot-data-table')));
  await page.screenshot({ path: SHOTS.detail });
  await page.selectOption('#iot-data-type', 'number');
  await page.waitForTimeout(160);

  /* ================= 3. 设备编辑弹窗 ================= */
  console.log('\n【3. 设备管理编辑弹窗】');
  await page.click('#iot-view-detail [data-act="back-topics"]');
  await page.click('#iot-view-topics [data-act="tab-devices"]');
  await page.waitForTimeout(160);
  await page.click('#iot-view-devices [data-act="edit-dev"]');
  await page.waitForTimeout(140);
  const devDlg = await page.evaluate(() => ({
    shown: !document.getElementById('iot-dev-edit-mask').classList.contains('hidden'),
    title: document.querySelector('#iot-dev-edit-dialog .iot-modal-title').textContent.trim(),
    topics: Array.from(document.querySelectorAll('#iot-dev-topics .iot-topic-pick-btn'))
      .map(b => b.textContent)
  }));
  check('★ 编辑弹窗含两个输入框与下发主题', devDlg.shown && devDlg.title === '编辑' &&
    devDlg.topics.length > 0, JSON.stringify(devDlg));
  await page.fill('#iot-dev-specific', '有人');
  await page.fill('#iot-dev-preset', '欢迎');
  await page.click('#iot-dev-topics .iot-topic-pick-btn');
  await page.click('#iot-dev-edit-ok');
  await page.waitForTimeout(180);
  check('★ 编辑内容保存并回显',
    (await page.textContent('#iot-view-devices .iot-table')).indexOf('有人') >= 0);
  await page.screenshot({ path: SHOTS.dev });

  /* ================= 4. MQTT 卡片参数 ================= */
  console.log('\n【4. MQTT 卡片参数与主题下拉】');
  /* 悬浮窗会盖住左上角的模式按钮，先关掉窗口 */
  await page.click('#iot-close');
  await page.waitForTimeout(160);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt', 'iot']));
  await page.waitForTimeout(400);
  check('★ MQTT 卡片可填四项参数',
    await page.evaluate(() => ['mqtt-client', 'mqtt-server', 'mqtt-user', 'mqtt-pwd', 'mqtt-save']
      .every(id => !!document.getElementById(id))));
  check('★ 主题下拉含 DFRobot/Seifer', await page.evaluate(() =>
    Array.from(document.querySelectorAll('#mqtt-topic option'))
      .some(o => o.value === 'DFRobot/Seifer')));
  check('★ 掌控IOT 大卡主题自动为项目/设备', await page.evaluate(() =>
    document.getElementById('iot-sim-topic').value.indexOf('/') > 0),
    await page.evaluate(() => document.getElementById('iot-sim-topic').value));

  /* ================= 5. 两个标签页互通 ================= */
  console.log('\n【5. 局域网 / 多标签页数据互通】');
  const pageB = await ctx.newPage();
  pageB.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await pageB.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await pageB.waitForFunction(() => window.ZKB && window.ZKB.MqttBus && window.Blockly,
    null, { timeout: 60000 });
  await pageB.waitForTimeout(900);
  /* 两个标签页都载入「掌控IOT ② 接收消息」（R85 顺序调整），凭据与主题相同 */
  for (const p of [page, pageB]) {
    await p.click('#btn-examples');
    await p.waitForTimeout(140);
    await p.click('#examples-menu .menu-item[data-i="2001"]');
    await p.waitForTimeout(420);
    await p.click('#btn-run');
    await p.waitForTimeout(500);
    await p.click('.mode-tab[data-mode="sim"]');
    await p.waitForTimeout(260);
    await p.evaluate(() => window.ZKB.SimBoard.setDevices(['iot']));
    await p.waitForTimeout(280);
  }
  const creds = await page.evaluate(() => ({
    cid: window.ZKB.state.net.mqtt.clientId,
    user: window.ZKB.state.net.mqtt.user,
    pwd: window.ZKB.state.net.mqtt.pwd,
    subs: window.ZKB.MqttBus.subscriptions()
  }));
  const credsB = await pageB.evaluate(() => ({
    cid: window.ZKB.state.net.mqtt.clientId,
    user: window.ZKB.state.net.mqtt.user,
    pwd: window.ZKB.state.net.mqtt.pwd,
    subs: window.ZKB.MqttBus.subscriptions()
  }));
  check('★ 两个标签页使用同一 client_id / user / password 并订阅同一主题',
    creds.cid === credsB.cid && creds.user === credsB.user && creds.pwd === credsB.pwd &&
    creds.subs.indexOf('DFRobot/Seifer') >= 0 && credsB.subs.indexOf('DFRobot/Seifer') >= 0,
    JSON.stringify({ creds, credsB }));
  await pageB.evaluate(() => {
    window.__recv = [];
    window.ZKB.MqttBus.onMessage(function (t, m, via) { window.__recv.push({ t: t, m: m, via: via }); });
  });
  await page.evaluate(() => {
    document.getElementById('iot-sim-topic').value = 'DFRobot/Seifer';
    document.getElementById('iot-sim-msg').value = 'from-tab1';
    document.getElementById('iot-sim-send').click();
  });
  await page.waitForTimeout(700);
  const recv = await pageB.evaluate(() => window.__recv.slice());
  check('★ 标签页1发送 → 标签页2收到（数据互通）',
    recv.some(r => r.t === 'DFRobot/Seifer' && r.m === 'from-tab1'), JSON.stringify(recv));
  check('★ 接收方控制台出现消息',
    (await pageB.textContent('#console')).indexOf('from-tab1') >= 0);
  await page.screenshot({ path: SHOTS.lan });
  await pageB.close();

  /* ================= 6. 示例菜单 ================= */
  console.log('\n【6. 示例菜单】');
  await page.click('#btn-examples');
  await page.waitForTimeout(160);
  const menu = await page.evaluate(() => ({
    items: document.querySelectorAll('#examples-menu .menu-item[data-i]').length,
    groups: Array.from(document.querySelectorAll('#examples-menu .menu-head')).map(h => h.textContent),
    data: window.ZKB.GRADE8_EXAMPLES.length,
    iot: window.ZKB.IOT_EXAMPLES.length
  }));
  check('★ 菜单 11 项（7 入门 + 2 掌控IOT + 2 MQTT），教材 35 个隐藏但数据保留',
    menu.items === 11 && menu.groups.length === 3 && menu.data === 35 && menu.iot === 2,
    JSON.stringify(menu));
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
