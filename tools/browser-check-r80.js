/* ============================================================
 * browser-check-r80.js —— 真浏览器验证第八十轮
 *
 *   node tools/browser-check-r80.js [网址]
 *
 *   1. 掌控IOT 悬浮窗：不铺满、不模糊、置顶、可拖动
 *   2. 项目管理 → 主题（图表/数据表）→ 设备管理 全流程
 *   3. 拓展库「通讯网络 → 掌控IOT」与虚拟仿真大卡
 *   4. MQTT 卡片精简 + 同一时刻消息不重复显示
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  float: path.join(ROOT, 'docs', 'shot-r80-iot-float.png'),
  topics: path.join(ROOT, 'docs', 'shot-r80-iot-topics.png'),
  devices: path.join(ROOT, 'docs', 'shot-r80-iot-devices.png'),
  sim: path.join(ROOT, 'docs', 'shot-r80-iot-sim.png')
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

  /* ================= 1. 悬浮窗 ================= */
  console.log('\n【1. 掌控IOT 悬浮窗口】');
  await page.click('#btn-siot');
  await page.waitForTimeout(260);
  const float = await page.evaluate(() => {
    const m = document.getElementById('siot-mask'), d = document.getElementById('siot-dialog');
    const r = d.getBoundingClientRect();
    const cs = getComputedStyle(m);
    return {
      w: Math.round(r.width), h: Math.round(r.height),
      vw: innerWidth, vh: innerHeight,
      blur: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
      bg: cs.backgroundColor, z: Number(cs.zIndex),
      pointer: cs.pointerEvents,
      brand: document.querySelector('.iot-brand').textContent.trim(),
      loginShown: getComputedStyle(document.getElementById('iot-view-login')).display !== 'none',
      serverHidden: getComputedStyle(document.getElementById('siot-server').parentElement).display === 'none'
    };
  });
  check('★ 窗口名为掌控IOT 且默认停在登录页', float.brand === '掌控IOT' && float.loginShown, JSON.stringify(float));
  check('★ 悬浮窗不铺满屏幕（宽高均小于视口）',
    float.w < float.vw * 0.95 && float.h < float.vh * 0.95, JSON.stringify(float));
  check('★ 背景不模糊、遮罩透明、不吃鼠标事件',
    (float.blur === 'none' || float.blur === '') && float.pointer === 'none' &&
    /rgba\(0, 0, 0, 0\)|transparent/.test(float.bg), JSON.stringify(float));
  check('★ 默认置顶（z-index > 100000）', float.z > 100000, float.z);
  check('★ 登录不显示服务器 IP / 客户端 ID', float.serverHidden, JSON.stringify(float));
  check('★ 底部友情链接指向掌控IOT 在线版', await page.evaluate(() =>
    !!document.querySelector('.iot-foot a[href="https://iot.mpython.cn/"]') &&
    !!document.querySelector('.iot-foot a[href="https://iot.mpython.cn/help?type=2"]')));

  /* 拖动标题栏 */
  const head = await page.locator('#iot-head').boundingBox();
  const pos0 = await page.evaluate(() => document.getElementById('siot-mask').getBoundingClientRect().left);
  await page.mouse.move(head.x + 120, head.y + 20);
  await page.mouse.down();
  await page.mouse.move(head.x + 20, head.y + 90, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(180);
  const pos1 = await page.evaluate(() => document.getElementById('siot-mask').getBoundingClientRect().left);
  check('★ 标题栏可拖动改变窗口位置', Math.abs(pos1 - pos0) > 40, JSON.stringify({ pos0, pos1 }));
  await page.click('#iot-pin');
  const pinOff = await page.evaluate(() => Number(getComputedStyle(document.getElementById('siot-mask')).zIndex));
  check('★ 置顶按钮可切换', pinOff < 100000, pinOff);
  await page.click('#iot-pin');

  /* ================= 2. 项目 / 主题 / 设备 ================= */
  console.log('\n【2. 项目管理 → 主题 → 设备】');
  await page.click('#siot-login');
  await page.waitForTimeout(200);
  check('★ 登录后进入项目管理', await page.evaluate(() => window.ZKB.SIoTConfig.view() === 'projects'));
  await page.click('#iot-view-projects [data-act="add-proj"]');
  await page.waitForTimeout(160);
  const addDlg = await page.evaluate(() => ({
    shown: !document.getElementById('siot-note-mask').classList.contains('hidden'),
    title: document.getElementById('siot-note-title').textContent.trim(),
    ok: document.getElementById('siot-note-ok').textContent.replace(/\s/g, ''),
    cancel: document.getElementById('siot-note-cancel').textContent.replace(/\s/g, '')
  }));
  check('★ 添加项目弹窗：标题 + 确定 / 取消',
    addDlg.shown && addDlg.title === '添加项目' && addDlg.ok === '确定' && addDlg.cancel === '取消',
    JSON.stringify(addDlg));
  await page.fill('#siot-note-input', '智慧教室');
  await page.click('#siot-note-ok');
  await page.waitForTimeout(160);
  check('★ 项目名保存成功', await page.evaluate(() =>
    window.ZKB.SIoTConfig.get().projects.some(p => p.id === '智慧教室')));
  await page.screenshot({ path: SHOTS.float });

  /* 新项目 → 主题管理 → 自动生成主题 */
  await page.click('#iot-view-projects .iot-proj-card[data-proj="智慧教室"] [data-act="topics"]');
  await page.waitForTimeout(160);
  await page.click('#iot-view-topics [data-act="add-topic"]');
  await page.waitForTimeout(120);
  check('★ 添加主题弹窗提示填写主题备注', await page.evaluate(() =>
    !document.getElementById('siot-note-mask').classList.contains('hidden') &&
    document.getElementById('siot-note-title').textContent.trim() === '添加主题' &&
    /请填写主题备注/.test(document.getElementById('siot-note-input').placeholder)));
  await page.fill('#siot-note-input', '灯光');
  await page.click('#siot-note-ok');
  await page.waitForTimeout(160);
  const topicInfo = await page.evaluate(() => {
    const p = window.ZKB.SIoTConfig.get().projects.filter(x => x.id === '智慧教室')[0];
    return {
      n: p.topics.length, id: p.topics[0] && p.topics[0].id,
      copy: !!document.querySelector('#iot-view-topics [data-act="copy"]'),
      tabs: document.querySelector('#iot-view-topics .iot-redtabs').textContent.replace(/\s/g, '')
    };
  });
  check('★ 自动生成 10 位主题名，可复制，红色页签齐全',
    topicInfo.n === 1 && !!topicInfo.id && topicInfo.id.length === 10 &&
    topicInfo.copy && /主题管理设备管理/.test(topicInfo.tabs), JSON.stringify(topicInfo));
  await page.click('#iot-view-topics [data-act="edit-note"]');
  await page.fill('#siot-note-input', '三楼实验室');
  await page.click('#siot-note-ok');
  await page.waitForTimeout(140);
  check('★ 备注编辑保存', await page.evaluate(() =>
    window.ZKB.SIoTConfig.get().projects.filter(x => x.id === '智慧教室')[0].topics[0].note === '三楼实验室'));
  await page.screenshot({ path: SHOTS.topics });

  /* 详情：图表 + 数据表 + 发消息 */
  await page.click('#iot-view-topics [data-act="detail"]');
  await page.waitForTimeout(160);
  const chart = await page.evaluate(() => ({
    line: !!document.querySelector('#iot-line-chart svg path'),
    bar: !!document.querySelector('#iot-bar-chart svg rect'),
    heads: document.querySelector('#iot-view-detail .iot-data-table').textContent
  }));
  check('★ 主题详情：左折线图 + 右柱状图 + 设备ID/日期/数据表',
    chart.line && chart.bar && /设备ID/.test(chart.heads) && /日期/.test(chart.heads) && /数据/.test(chart.heads),
    JSON.stringify(chart));
  await page.fill('#iot-detail-msg', '25.5');
  await page.click('#iot-view-detail [data-act="send-topic"]');
  await page.waitForTimeout(220);
  check('★ 发送消息写入数据表', await page.evaluate(() =>
    /25\.5/.test(document.querySelector('#iot-view-detail .iot-data-table').textContent)));
  await page.click('#iot-view-detail [data-act="clear-data"]');
  await page.waitForTimeout(140);
  check('★ 清空数据出现红色警告确认弹窗', await page.evaluate(() =>
    !document.getElementById('siot-note-mask').classList.contains('hidden') &&
    !document.getElementById('iot-modal-warn').classList.contains('hidden') &&
    /操作后不可恢复/.test(document.getElementById('iot-modal-sub').textContent)));
  await page.click('#siot-note-ok');
  await page.waitForTimeout(140);
  check('★ 确认后数据清空', await page.evaluate(() =>
    window.ZKB.SIoTConfig.get().projects.filter(x => x.id === '智慧教室')[0].topics[0].msgs.length === 0));

  /* 设备管理 → 添加设备 */
  await page.click('#iot-view-detail [data-act="back-topics"]');
  await page.click('#iot-view-topics [data-act="tab-devices"]');
  await page.waitForTimeout(160);
  await page.click('#iot-view-devices [data-act="add-dev"]');
  await page.fill('#siot-note-input', '灯1');
  await page.click('#siot-note-ok');
  await page.waitForTimeout(180);
  const dev = await page.evaluate(() => {
    const d = window.ZKB.SIoTConfig.get().projects.filter(x => x.id === '智慧教室')[0].devices[0];
    return d ? { n: d.name, c: d.clientId, u: d.user, p: d.password } : null;
  });
  check('★ 添加设备自动生成 client_id / User / Password',
    !!dev && dev.n === '灯1' && dev.c.length === 10 && dev.u.length === 10 &&
    dev.p.length === 10 && dev.c !== dev.u && dev.u !== dev.p, JSON.stringify(dev));
  await page.screenshot({ path: SHOTS.devices });
  await page.click('#iot-close');
  await page.waitForTimeout(160);

  /* ================= 3. 积木分类 + 虚拟仿真大卡 ================= */
  console.log('\n【3. 拓展库掌控IOT / 虚拟仿真大卡】');
  await page.click('#btn-ext-lib');
  await page.waitForTimeout(220);
  const extItem = await page.evaluate(() => {
    const b = document.querySelector('#ext-grid [data-add="iot"]');
    return b ? { name: b.querySelector('.ext-name').textContent.trim(), cat: b.getAttribute('data-dev') } : null;
  });
  check('★ 拓展库能看到「掌控IOT」设备', !!extItem && extItem.name === '掌控IOT', JSON.stringify(extItem));
  await page.click('#ext-grid [data-add="iot"]');
  await page.waitForTimeout(260);
  await page.click('#btn-ext-back');
  await page.waitForTimeout(200);
  check('★ 添加后左侧积木区出现「掌控IOT」分类', await page.evaluate(() =>
    Array.from(document.querySelectorAll('.blocklyTreeLabel'))
      .some(x => x.textContent.trim() === '掌控IOT')));
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt', 'iot']));
  await page.waitForTimeout(400);
  const sim = await page.evaluate(() => {
    const c = document.getElementById('card-iot');
    const r = c && c.getBoundingClientRect();
    return {
      card: !!c, w: r ? Math.round(r.width) : 0,
      peers: !!document.getElementById('v-iot-peers'),
      send: !!document.getElementById('iot-sim-send'),
      mqttReal: !!document.getElementById('mqtt-real'),
      mqttVirtual: !!document.getElementById('mqtt-virtual'),
      mqttWs: !!document.getElementById('mqtt-ws')
    };
  });
  check('★ 掌控IOT 是「大卡」且含局域网设备列表与发送按钮',
    sim.card && sim.w >= 380 && sim.peers && sim.send, JSON.stringify(sim));
  check('★ MQTT 卡片不再有真实服务器 / 虚拟通道 / 地址框',
    !sim.mqttReal && !sim.mqttVirtual && !sim.mqttWs, JSON.stringify(sim));
  await page.click('#iot-sim-send');
  await page.waitForTimeout(180);
  check('★ 大卡发送后产生收发记录', await page.evaluate(() =>
    document.querySelectorAll('#v-iot-log .mqtt-log-row').length >= 1));
  await page.screenshot({ path: SHOTS.sim });

  /* 同一时刻同一条消息折叠成一行 */
  const dedup = await page.evaluate(() => {
    const now = Date.now();
    window.ZKB.state.net.mqtt.history = [
      { dir: 'out', topic: 'classroom/light', msg: 'on', at: now },
      { dir: 'in', topic: 'classroom/light', msg: 'on', at: now + 30 }
    ];
    window.ZKB.SimBoard.refreshCards('mqtt');
    const rows = document.querySelectorAll('#v-mqtt-log .mqtt-log-row');
    return { rows: rows.length, mark: rows[0] ? rows[0].querySelector('.mqtt-dir').textContent : '',
      history: window.ZKB.state.net.mqtt.history.length };
  });
  check('★ 同一时刻发送的消息不重复显示（数据层仍保留两条）',
    dedup.rows === 1 && dedup.mark === '↕' && dedup.history === 2, JSON.stringify(dedup));

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
