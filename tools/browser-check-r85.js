/* ============================================================
 * browser-check-r85.js —— 真浏览器验证第八十五轮
 *
 *   node tools/browser-check-r85.js [网址]
 *
 *   1. 掌控IOT 示例顺序：发送在上、接收在下
 *   2. MQTT / 掌控IOT 卡片的在线通道状态
 *   3. 多标签页数据互通且同一条消息不重复
 *   4. 用假 WebSocket 模拟「同一 WiFi 另一台设备」：
 *      在线通道连接、client_id 防互踢、服务器回环过滤、
 *      外部设备消息经在线通道驱动本设备接收积木
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  menu: path.join(ROOT, 'docs', 'shot-r85-menu.png'),
  cards: path.join(ROOT, 'docs', 'shot-r85-cards.png'),
  lan: path.join(ROOT, 'docs', 'shot-r85-lan.png')
};
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.MqttBus && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1400);
  /* 测试期间不碰公网，在线通道用假 WebSocket 桩验证 */
  await page.evaluate(() => window.ZKB.MqttBus.setLanEnabled(false));

  /* ================= 1. 示例顺序 ================= */
  console.log('\n【1. 掌控IOT 示例顺序】');
  await page.click('#btn-examples');
  await page.waitForTimeout(200);
  const ex = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('#examples-menu .menu-item[data-i]'));
    const a = document.querySelector('#examples-menu .menu-item[data-i="2000"]');
    const b = document.querySelector('#examples-menu .menu-item[data-i="2001"]');
    return {
      a: a && a.textContent.trim(), b: b && b.textContent.trim(),
      order: items.indexOf(a) < items.indexOf(b),
      names: window.ZKB.IOT_EXAMPLES.map(e => e.name)
    };
  });
  check('★ 菜单 2000=① 发送消息、2001=② 接收消息且发送在上',
    /发送/.test(ex.a || '') && /接收/.test(ex.b || '') && ex.order, JSON.stringify(ex));
  await page.click('#examples-menu .menu-item[data-i="2000"]');
  await page.waitForTimeout(650);
  const sendTypes = await page.evaluate(() =>
    window.Blockly.getMainWorkspace().getAllBlocks(false).map(b => b.type));
  check('★ 上面的示例载入后是发送程序（含发布积木）',
    sendTypes.indexOf('zk_iot_publish') >= 0 && sendTypes.indexOf('zk_when_start') >= 0,
    JSON.stringify(sendTypes.slice(0, 8)));
  await page.click('#btn-examples');
  await page.waitForTimeout(160);
  await page.click('#examples-menu .menu-item[data-i="2001"]');
  await page.waitForTimeout(650);
  const recvTypes = await page.evaluate(() =>
    window.Blockly.getMainWorkspace().getAllBlocks(false).map(b => b.type));
  check('★ 下面的示例载入后是接收程序（含接收帽子）',
    recvTypes.indexOf('zk_iot_received') >= 0 && recvTypes.indexOf('zk_iot_message') >= 0,
    JSON.stringify(recvTypes.slice(0, 8)));
  await page.screenshot({ path: SHOTS.menu, clip: { x: 0, y: 0, width: 520, height: 420 } });

  /* ================= 2. 卡片在线通道状态 ================= */
  console.log('\n【2. MQTT / 掌控IOT 卡片在线通道状态】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(260);
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['mqtt', 'iot']));
  await page.waitForTimeout(400);
  const badges = await page.evaluate(() => ({
    mqtt: (document.getElementById('v-mqtt-lan') || {}).textContent,
    iot: (document.getElementById('v-iot-lan') || {}).textContent,
    tip: (document.getElementById('card-mqtt') || {}).textContent || '',
    iotTip: (document.getElementById('card-iot') || {}).textContent || ''
  }));
  check('★ 两张卡片都有在线通道状态且当前为本地模式',
    /本地模式/.test(badges.mqtt || '') && /本地模式/.test(badges.iot || ''), JSON.stringify(badges));
  check('★ 卡片说明写明同一 WiFi 多设备互发互收',
    /同一 WiFi/.test(badges.tip) && /同一 WiFi/.test(badges.iotTip));
  await page.screenshot({ path: SHOTS.cards });

  /* ================= 3. 多标签页互通（本地通道） ================= */
  console.log('\n【3. 多标签页数据互通且不重复】');
  const pageB = await ctx.newPage();
  pageB.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await pageB.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await pageB.waitForFunction(() => window.ZKB && window.ZKB.MqttBus, null, { timeout: 60000 });
  await pageB.waitForTimeout(900);
  await pageB.evaluate(() => {
    window.ZKB.MqttBus.setLanEnabled(false);
    window.__recv = [];
    window.ZKB.MqttBus.onMessage(function (t, m, via) {
      window.__recv.push({ t: t, m: m, via: via });
    });
  });
  await page.evaluate(() => window.ZKB.MqttBus.publish('r85/tab', 'from-tab1'));
  await page.waitForTimeout(700);
  const recv = await pageB.evaluate(() => window.__recv.slice());
  const hits = recv.filter(r => r.t === 'r85/tab' && r.m === 'from-tab1');
  check('★ 标签页1 发送 → 标签页2 收到', hits.length >= 1, JSON.stringify(recv));
  check('★ 同一条消息只派发一次（多通道去重）', hits.length === 1, JSON.stringify(recv));

  /* ================= 4. 在线通道（模拟另一台设备） ================= */
  console.log('\n【4. 在线 MQTT 通道：跨设备收发】');
  await page.evaluate(() => {
    const str = (s) => {
      const a = new TextEncoder().encode(String(s));
      return [a.length >> 8, a.length & 255].concat(Array.from(a));
    };
    window.__mkPublish = function (topic, msg) {
      const body = str(topic).concat(Array.from(new TextEncoder().encode(msg)));
      return new Uint8Array([0x30, body.length].concat(body)).buffer;
    };
    window.__sent = [];
    window.FakeWS = class {
      constructor(url) {
        this.url = url; this.readyState = 0;
        window.__fakeWs = this;
        setTimeout(() => {
          if (this.onopen) this.onopen();
          setTimeout(() => {
            if (this.onmessage) this.onmessage({
              data: new Uint8Array([0x20, 0x02, 0x00, 0x00]).buffer
            });
          }, 30);
        }, 20);
      }
      send(d) {
        const a = new Uint8Array(d);
        window.__sent.push(Array.from(a));
        /* PUBLISH：模拟 broker 把消息转发给订阅者（包含发送者自己） */
        if (a[0] === 0x30) {
          const body = Array.from(a.slice(2));
          const echo = new Uint8Array([0x30, body.length].concat(body)).buffer;
          setTimeout(() => { if (this.onmessage) this.onmessage({ data: echo }); }, 60);
        }
      }
      close() { this.readyState = 3; if (this.onclose) this.onclose(); }
    };
    window.WebSocket = window.FakeWS;
    const bus = window.ZKB.MqttBus;
    bus.setLanEnabled(true);
    bus.setLanUrl('ws://fake.lan/mqtt');
    bus.open({ wsUrl: 'ws://fake.lan/mqtt', clientId: 'zkb_r85_shared', user: 'u', pwd: 'p' });
  });
  await page.waitForTimeout(420);
  const lan = await page.evaluate(() => ({
    real: window.ZKB.MqttBus.isReal(),
    info: window.ZKB.MqttBus.lanStatus(),
    sent: window.__sent.length,
    badge: (document.getElementById('v-mqtt-lan') || {}).textContent
  }));
  check('★ 在线通道连接成功且状态为 online',
    lan.real && lan.info.state === 'online' && lan.sent > 0, JSON.stringify(lan));
  check('★ 同一 client_id 自动加设备后缀（避免互踢）',
    /^zkb_r85_shared_/.test(lan.info.clientId) && lan.info.clientId !== 'zkb_r85_shared',
    lan.info.clientId);
  check('★ 卡片徽标实时显示「已连接 · 多设备互通」',
    /已连接/.test(lan.badge || ''), lan.badge);

  /* 自己发的消息被服务器回传时只算一次 */
  await page.evaluate(() => {
    window.__lanMsgs = [];
    window.ZKB.MqttBus.onMessage(function (t, m, via) {
      if (via === 'lan') window.__lanMsgs.push(t + '|' + m);
    });
    window.ZKB.MqttBus.publish('r85/echo', 'from-self');
  });
  await page.waitForTimeout(400);
  const echoMsgs = await page.evaluate(() => window.__lanMsgs.slice());
  check('★ 本设备发出的消息被服务器回传时自动过滤（不重复）',
    echoMsgs.length === 0, JSON.stringify(echoMsgs));
  /* 校验真正发出的 MQTT PUBLISH 报文内容完整（防止 TypedArray concat 回归） */
  const outPkt = await page.evaluate(() => {
    const arr = window.__sent.map(x => new Uint8Array(x));
    const a = arr.find(x => x[0] === 0x30);
    if (!a) return null;
    let i = 1, len = 0, mult = 1, b;
    do { b = a[i++]; len += (b & 127) * mult; mult *= 128; } while (b & 128);
    const tl = (a[i] << 8) | a[i + 1]; i += 2;
    const topic = new TextDecoder().decode(a.slice(i, i + tl)); i += tl;
    const msg = new TextDecoder().decode(a.slice(i, i + len - 2 - tl));
    return { topic: topic, msg: msg };
  });
  check('★ 在线通道发出的 PUBLISH 报文主题与内容完整',
    !!outPkt && outPkt.topic === 'r85/echo' && outPkt.msg === 'from-self', JSON.stringify(outPkt));

  /* 另一台设备发来的消息：驱动本设备的「接收消息」示例积木 */
  await page.evaluate(() => {
    const xmlText = window.ZKB.IOT_EXAMPLES[1].xml;   /* ② 接收消息 */
    const ws = window.Blockly.getMainWorkspace();
    ws.clear();
    window.Blockly.Xml.domToWorkspace(window.Blockly.utils.xml.textToDom(xmlText), ws);
  });
  await page.click('#btn-run');
  await page.waitForTimeout(1100);
  await page.evaluate(() => {
    if (window.__fakeWs && window.__fakeWs.onmessage) {
      window.__fakeWs.onmessage({ data: window.__mkPublish('DFRobot/Seifer', 'r85-from-other-device') });
    }
  });
  await page.waitForTimeout(500);
  const consoleTxt = await page.textContent('#console');
  check('★ 另一台设备经在线通道发来的消息驱动接收积木并打印',
    consoleTxt.indexOf('r85-from-other-device') >= 0, consoleTxt.slice(-260));
  const lanMsgs = await page.evaluate(() => window.__lanMsgs.slice());
  check('★ 外部设备消息按在线通道（lan）派发一次',
    lanMsgs.filter(x => x === 'DFRobot/Seifer|r85-from-other-device').length === 1,
    JSON.stringify(lanMsgs));
  await page.screenshot({ path: SHOTS.lan });
  check('★ 页面无 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
