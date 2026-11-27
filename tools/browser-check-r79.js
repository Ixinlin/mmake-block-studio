/* ============================================================
 * browser-check-r79.js —— 真浏览器验证第七十九轮
 *
 *   node tools/browser-check-r79.js [网址]
 *
 *   1. SIoT 弹窗盖过积木，填错提示在弹窗之上
 *   2. 真实 MQTT（WebSocket）消息驱动订阅积木，默认主题 classroom/light
 *   3. 逻辑「文本判断」预设优化（= / ≠，无 abc = abc）
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_Z = path.join(ROOT, 'docs', 'shot-r79-siot-z.png');
const SHOT_LOGIC = path.join(ROOT, 'docs', 'shot-r79-logic.png');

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
  await page.waitForTimeout(1500);

  /* ================= 1. 层级 ================= */
  console.log('\n【1. SIoT 弹窗 / 提示层级】');
  await page.click('#btn-siot');
  await page.waitForTimeout(250);
  const z = await page.evaluate(() => ({
    mask: Number(getComputedStyle(document.getElementById('siot-mask')).zIndex),
    toast: Number(getComputedStyle(document.getElementById('toast')).zIndex)
  }));
  check('★ SIoT 弹窗盖过 Blockly（>100000）', z.mask > 100000, JSON.stringify(z));
  check('★ 提示层级高于弹窗', z.toast > z.mask, JSON.stringify(z));
  await page.evaluate(() => {
    document.getElementById('siot-user').value = '';
    document.getElementById('siot-login').click();
  });
  await page.waitForTimeout(200);
  const hint = await page.evaluate(() => ({
    text: document.getElementById('toast').textContent,
    shown: !document.getElementById('toast').classList.contains('hidden'),
    maskShown: !document.getElementById('siot-mask').classList.contains('hidden')
  }));
  check('★ 填错帐号时提示显示且弹窗仍在前',
    hint.shown && hint.maskShown && /请填写帐号/.test(hint.text), JSON.stringify(hint));
  await page.screenshot({ path: SHOT_Z });
  await page.evaluate(() => {
    document.getElementById('siot-user').value = 'siot';
    document.getElementById('siot-login').click();
    window.ZKB.SIoTConfig.close();
  });
  await page.waitForTimeout(200);

  /* ================= 2. 真实 MQTT ================= */
  console.log('\n【2. 真实 MQTT 服务器消息 → 订阅积木】');
  await page.evaluate(() => {
    window.__fakeSent = [];
    const str = (s) => {
      const a = new TextEncoder().encode(String(s));
      return [a.length >> 8, a.length & 255].concat(Array.from(a));
    };
    const body = str('classroom/light').concat(
      Array.from(new TextEncoder().encode('real-on')));
    const publish = new Uint8Array([0x30, body.length].concat(body)).buffer;
    window.FakeWS = class {
      constructor(url) {
        this.url = url; this.readyState = 0;
        setTimeout(() => {
          if (this.onopen) this.onopen();
          setTimeout(() => {
            if (this.onmessage) this.onmessage({
              data: new Uint8Array([0x20, 0x02, 0x00, 0x00]).buffer
            });
            setTimeout(() => {
              if (this.onmessage) this.onmessage({ data: publish });
            }, 80);
          }, 40);
        }, 30);
      }
      send(d) { window.__fakeSent.push(Array.from(new Uint8Array(d))); }
      close() { this.readyState = 3; if (this.onclose) this.onclose(); }
    };
    window.WebSocket = window.FakeWS;

    const xml = `<xml xmlns="https://developers.google.com/blockly/xml">
      <block type="zk_when_mqtt_topic" x="40" y="40">
        <field name="TOPIC">classroom/light</field><next>
        <block type="zk_mqtt_print"><value name="MSG">
          <block type="zk_mqtt_msg"></block></value></block>
        </next></block></xml>`;
    const ws = window.Blockly.getMainWorkspace();
    ws.clear();
    window.Blockly.Xml.domToWorkspace(window.Blockly.utils.xml.textToDom(xml), ws);
  });
  await page.click('#btn-run');
  await page.waitForTimeout(1100);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt']));
  await page.waitForTimeout(400);
  const topicDefault = await page.$eval('#mqtt-topic', e => e.value);
  check('★ MQTT 卡片默认主题无前导斜杠', topicDefault === 'classroom/light', topicDefault);
  /* R80：卡片上的「真实服务器 / 虚拟通道」按钮与地址框已按需求移除，
     真实通道改由程序直接调用 MqttBus.open()（积木程序仍可用）。 */
  const noRealUI = await page.evaluate(() => ({
    real: !!document.getElementById('mqtt-real'),
    virtual: !!document.getElementById('mqtt-virtual'),
    ws: !!document.getElementById('mqtt-ws')
  }));
  check('★ MQTT 卡片已去掉真实服务器/虚拟通道按钮与地址框',
    !noRealUI.real && !noRealUI.virtual && !noRealUI.ws, JSON.stringify(noRealUI));
  await page.evaluate(() => window.ZKB.MqttBus.open({
    wsUrl: 'ws://fake.local/mqtt', clientId: 'zkb_r79_test'
  }));
  await page.waitForTimeout(900);
  const real = await page.evaluate(() => ({
    real: window.ZKB.MqttBus.isReal(),
    subs: window.ZKB.MqttBus.subscriptions(),
    sent: window.__fakeSent.length,
    last: window.ZKB.SimEngine.runtime() && window.ZKB.SimEngine.runtime().mqttMsg(),
    log: document.getElementById('console').textContent.slice(-300)
  }));
  check('★ 真的建立 WebSocket 连接并订阅主题',
    real.real && real.subs.indexOf('classroom/light') >= 0, JSON.stringify(real));
  check('★ 收到真实服务器消息并执行订阅积木',
    real.last === 'real-on' && /real-on/.test(real.log), JSON.stringify(real));
  await page.click('#btn-stop');
  await page.waitForTimeout(200);

  /* ================= 3. 文本判断 ================= */
  console.log('\n【3. 逻辑模块文本判断】');
  const row = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.trim() === '逻辑');
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  if (row) { await page.mouse.click(row.x, row.y); await page.waitForTimeout(700); }
  const fly = (await page.evaluate(() => Array.from(document.querySelectorAll('.blocklyFlyout text'))
    .map(t => t.textContent).join('|'))).replace(/\u00a0/g, ' ');
  check('★ 文本判断分组仍在', /文本判断/.test(fly), fly.slice(0, 220));
  check('★ 不再出现 abc = abc', !/abc/.test(fly), fly.slice(0, 220));
  check('★ 同时提供 = 与 ≠ 两种预设', /on/.test(fly) && /off/.test(fly) &&
    /[≠]/.test(fly), fly.slice(0, 300));
  await page.screenshot({ path: SHOT_LOGIC });

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
