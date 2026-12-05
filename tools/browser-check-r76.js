/* ============================================================
 * browser-check-r76.js —— 真浏览器验证第七十六轮
 *
 *   node tools/browser-check-r76.js [网址]
 *
 *   1. SIoT：未登陆锁页签 → 登陆解锁 → 退出重锁
 *   2. MQTT：仿真卡片订阅清单 / 收发记录 / 连接断开 / 清空
 *   3. 真实运行程序订阅主题，收到 SIoT 发送的消息
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_GATE = path.join(ROOT, 'docs', 'shot-r76-gate.png');
const SHOT_MQTT = path.join(ROOT, 'docs', 'shot-r76-mqtt.png');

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
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ================= 1. SIoT 门禁 ================= */
  console.log('\n【1. SIoT 登录门禁】');
  await page.click('#btn-siot');
  await page.waitForTimeout(250);
  const lock = await page.evaluate(() => ({
    logged: window.ZKB.SIoTConfig.get().loggedIn,
    tabs: Array.from(document.querySelectorAll('.siot-tab')).map(t => ({
      name: t.dataset.tab, disabled: t.disabled, locked: t.classList.contains('locked')
    }))
  }));
  check('★ 初始未登陆，三个页签禁用',
    !lock.logged && ['projects', 'devices', 'send'].every(n =>
      lock.tabs.some(t => t.name === n && t.disabled && t.locked)), JSON.stringify(lock));
  await page.screenshot({ path: SHOT_GATE });
  await page.evaluate(() => document.getElementById('siot-tab-send')
    .dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(200);
  check('★ 未登陆点发送消息无效，仍停在登陆页',
    await page.evaluate(() => window.ZKB.SIoTConfig.activeTab() === 'login' &&
      !document.querySelector('.siot-panel[data-panel="login"]').classList.contains('hidden')));
  await page.click('#siot-login');
  await page.waitForTimeout(250);
  check('★ 登陆后三个页签可用',
    await page.evaluate(() => ['projects', 'devices', 'send'].every(n =>
      !document.querySelector('.siot-tab[data-tab="' + n + '"]').disabled)));
  for (const name of ['projects', 'devices', 'send']) {
    await page.click('#siot-tab-' + name);
    await page.waitForTimeout(180);
    const shown = await page.evaluate((n) =>
      !document.querySelector('.siot-panel[data-panel="' + n + '"]').classList.contains('hidden'), name);
    check('★ 登陆后可进入「' + name + '」', shown);
  }
  await page.click('#siot-tab-login');
  await page.click('#siot-logout');
  await page.waitForTimeout(250);
  check('★ 退出后重新锁定并回到登陆页',
    await page.evaluate(() => !window.ZKB.SIoTConfig.get().loggedIn &&
      window.ZKB.SIoTConfig.activeTab() === 'login' &&
      document.getElementById('siot-tab-send').disabled));
  /* 为后面 SIoT 发送测试重新登陆 */
  await page.click('#siot-login');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.ZKB.SIoTConfig.close());

  /* ================= 2. MQTT 卡片 ================= */
  console.log('\n【2. MQTT 虚拟仿真卡片】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt']));
  await page.waitForTimeout(500);
  check('★ 订阅 / 记录区与连接按钮齐全', await page.evaluate(() =>
    ['v-mqtt-subs', 'v-mqtt-log', 'mqtt-inject', 'mqtt-connect',
      'mqtt-disconnect', 'mqtt-clear', 'mqtt-topic-list'].every(id => !!document.getElementById(id))));
  check('★ 空记录时有引导文案',
    /暂无收发记录/.test(await page.textContent('#v-mqtt-log')));
  await page.click('#mqtt-connect');
  await page.waitForTimeout(900);
  check('★ 点「连接」后卡片显示已连接',
    /已连接/.test(await page.textContent('#v-mqtt')), await page.textContent('#v-mqtt'));
  await page.$eval('#mqtt-topic', e => { e.value = 'DFRobot/Seifer'; });
  await page.$eval('#mqtt-msg', e => { e.value = 'r76-inject'; });
  await page.click('#mqtt-inject');
  await page.waitForTimeout(250);
  check('★ 模拟下发写入记录（方向/主题/内容/时间）', await page.evaluate(() => {
    const row = document.querySelector('#v-mqtt-log .mqtt-log-row');
    return !!row && /DFRobot\/Seifer/.test(row.textContent) &&
      /r76-inject/.test(row.textContent) && /\d\d:\d\d:\d\d/.test(row.textContent);
  }), await page.textContent('#v-mqtt-log'));
  await page.screenshot({ path: SHOT_MQTT });

  /* ================= 3. 运行程序订阅 + SIoT 发送 ================= */
  console.log('\n【3. 运行程序：订阅 / 收消息 / 断开清空】');
  await page.evaluate(() => {
    const xml = `<xml xmlns="https://developers.google.com/blockly/xml">
      <block type="zk_when_run" x="40" y="40"><next>
        <block type="zk_mqtt_do_connect"><next>
          <block type="zk_mqtt_sub"><value name="ADD0">
            <shadow type="text"><field name="TEXT">DFRobot/Seifer</field></shadow>
          </value><next>
            <block type="zk_mqtt_print"><value name="MSG">
              <block type="zk_mqtt_msg"></block></value>
            </block>
          </next></block>
        </next></block>
      </next></block>
    </xml>`;
    const ws = window.Blockly.getMainWorkspace();
    ws.clear();
    window.Blockly.Xml.domToWorkspace(window.Blockly.utils.xml.textToDom(xml), ws);
  });
  await page.click('#btn-run');
  await page.waitForTimeout(2200);
  const info = await page.evaluate(() => {
    const rt = window.ZKB.SimEngine.runtime();
    return rt && rt.mqttInfo ? rt.mqttInfo() : null;
  });
  check('★ 订阅积木把主题记入仿真状态',
    !!info && info.subs.indexOf('DFRobot/Seifer') >= 0, JSON.stringify(info && info.subs));
  check('★ 卡片同步显示订阅主题',
    /DFRobot\/Seifer/.test(await page.textContent('#v-mqtt-subs')),
    await page.textContent('#v-mqtt-subs'));

  await page.evaluate(() => {
    const c = window.ZKB.SIoTConfig;
    c.open('send'); c.showTab('send');
    document.getElementById('siot-send-topic').value = 'DFRobot/Seifer';
    document.getElementById('siot-send-msg').value = 'r76-from-siot';
    document.getElementById('siot-send').click();
  });
  await page.waitForTimeout(500);
  check('★ SIoT「发送消息」直达运行中的程序并记录',
    await page.evaluate(() => {
      const rt = window.ZKB.SimEngine.runtime();
      const h = (rt && rt.mqttInfo ? rt.mqttInfo().history : []);
      return h.some(x => x.dir === 'in' && x.msg === 'r76-from-siot');
    }));
  check('★ 卡片记录同步显示 SIoT 消息',
    /r76-from-siot/.test(await page.textContent('#v-mqtt-log')));
  await page.evaluate(() => window.ZKB.SIoTConfig.close());

  await page.click('#mqtt-clear');
  await page.waitForTimeout(200);
  check('★ 清空记录后显示空提示',
    /暂无收发记录/.test(await page.textContent('#v-mqtt-log')));
  await page.click('#mqtt-disconnect');
  await page.waitForTimeout(250);
  check('★ 断开后卡片状态为未连接',
    /未连接/.test(await page.textContent('#v-mqtt')), await page.textContent('#v-mqtt'));
  await page.click('#btn-stop');
  await page.waitForTimeout(250);

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
