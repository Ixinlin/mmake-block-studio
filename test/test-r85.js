/* ============================================================
 * 第八十五轮测试：掌控IOT 示例顺序 / 同一 WiFi 多设备互通
 *   · 发送示例在上、接收示例在下
 *   · MQTT 总线新增在线通道：默认公共代理、同 client_id 防互踢、
 *     多通道去重、服务器回环过滤、断线重连与订阅重放
 *   · MQTT / 掌控IOT 卡片显示在线通道状态
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 380) : '')); }
}
function section(t) { console.log('\n【' + t + '】'); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  console.log('第八十五轮：示例顺序 / 跨设备在线通道（同一 WiFi 多设备互通）');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const win = dom.window, B = win.Blockly, Z = win.ZKB, doc = win.document;
  const busSrc = fs.readFileSync(path.join(ROOT, 'js', 'mqtt-bus.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const q = (sel) => doc.querySelector(sel);
  const qa = (sel) => Array.prototype.slice.call(doc.querySelectorAll(sel));

  /* ================= A. 示例顺序 ================= */
  section('A. 掌控IOT 示例：发送在上、接收在下');
  const iot = Z.IOT_EXAMPLES || [];
  check('★ 两个掌控IOT 示例仍在', iot.length === 2);
  check('★ 第 ① 项是发送消息，第 ② 项是接收消息',
    /① 发送消息/.test(iot[0].name) && /② 接收消息/.test(iot[1].name),
    JSON.stringify(iot.map(e => e.name)));
  check('★ 上面的示例含发布积木与启动帽子',
    /zk_when_start/.test(iot[0].xml) && /zk_iot_setup/.test(iot[0].xml) &&
    /zk_iot_publish/.test(iot[0].xml));
  check('★ 下面的示例含接收帽子与消息打印',
    /zk_when_start/.test(iot[1].xml) && /zk_iot_received/.test(iot[1].xml) &&
    /zk_iot_message/.test(iot[1].xml));
  check('★ 两个示例仍用同一套凭据与主题',
    iot.every(e => /42ff751258/.test(e.xml) && /42ff7kskMg/.test(e.xml) &&
      /42ff7cyfLR/.test(e.xml) && /DFRobot\/Seifer/.test(e.xml)));
  doc.getElementById('btn-examples').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const menu = qa('#examples-menu .menu-item[data-i]');
  const i2000 = q('#examples-menu .menu-item[data-i="2000"]');
  const i2001 = q('#examples-menu .menu-item[data-i="2001"]');
  check('★ 菜单里 2000=发送、2001=接收，顺序与数据一致',
    !!i2000 && !!i2001 && /发送/.test(i2000.textContent) && /接收/.test(i2001.textContent) &&
    menu.indexOf(i2000) < menu.indexOf(i2001));
  check('★ 示例描述写明同一 WiFi 多台设备互发互收',
    iot.every(e => /WiFi/.test(e.desc)) && /同一 WiFi/.test(iot[1].desc));

  /* ================= B. 在线通道源码结构 ================= */
  section('B. 在线 MQTT 通道（跨设备）');
  check('★ 默认公共 WebSocket 代理为 wss://broker.emqx.io:8084/mqtt',
    /LAN_URL\s*=\s*'wss:\/\/broker\.emqx\.io:8084\/mqtt'/.test(busSrc));
  check('★ 服务器地址可解析 ws:// / 局域网 IP / 127.0.0.1 占位',
    busSrc.indexOf('function resolveWsUrl') >= 0 &&
    busSrc.indexOf('^wss?:\\/\\/') >= 0 &&
    busSrc.indexOf('127\\.0\\.0\\.1|localhost') >= 0 &&
    busSrc.indexOf("':8083'") >= 0);
  check('★ 同一 client_id 自动加设备后缀，避免 MQTT 互踢',
    /function lanClientId/.test(busSrc) && /String\(peerId\)\.replace\(\/\^dev_\//.test(busSrc) &&
    /clientId: lanClientId\(cfg && cfg\.clientId\)/.test(busSrc));
  check('★ 主题保持不变（订阅同一主题即互通）',
    /wsSubs\.forEach\(function \(t\)[\s\S]{0,160}subscribePacket\(t\)/.test(busSrc));
  check('★ PUBLISH 报文把消息字节展开为普通数组（内容不丢失）',
    /var body = strField\(topic\)\.concat\(Array\.from\(utf8\(msg\)\)\)/.test(busSrc) &&
    /TypedArray/.test(busSrc));
  check('★ 自己发的消息被 broker 回传时过滤',
    /function takeEcho/.test(busSrc) && /if \(takeEcho\(p\.topic, p\.msg\)\) return;/.test(busSrc) &&
    /recentOut\.push/.test(busSrc));
  check('★ 本地 / 标签页 / 在线三种通道同一条消息只派发一次',
    /seenAt\[key\]/.test(busSrc) && /last\.via !== via/.test(busSrc) && /< 700/.test(busSrc));
  check('★ 断线自动重连并重放订阅',
    /autoReconnect = true/.test(busSrc) && /connectWs\(wsCfg, true\)/.test(busSrc) &&
    /重连后重放订阅清单/.test(busSrc));
  check('★ 只点卡片发消息也会自动打开在线通道并订阅同主题',
    /function ensureLan/.test(busSrc) && /subscribe\(t\);\s*\n\s*ensureLan\(\);/.test(busSrc));
  check('★ jsdom / 断网环境自动降级为本地虚拟通道',
    /function noRealNet/.test(busSrc) && /jsdom\/i\.test/.test(busSrc));

  /* ================= C. 运行时与卡片 ================= */
  section('C. 运行时与仿真卡片');
  check('★ 积木连接时把服务器 / 在线地址传给总线',
    /ZKB\.MqttBus\.open\(\{[\s\S]{0,320}host: st\.net\.mqtt\.host/.test(engSrc) &&
    /wsUrl: st\.net\.mqtt\.wsUrl/.test(engSrc));
  check('★ 初始化填 ws:// 时同步为在线地址',
    engSrc.indexOf('st.net.mqtt.wsUrl = st.net.mqtt.host') >= 0 &&
    engSrc.indexOf('i.test(st.net.mqtt.host)') >= 0 && engSrc.indexOf('wss?:') >= 0);
  check('★ MQTT 卡片有在线通道状态徽标', /id="v-mqtt-lan"/.test(boardSrc));
  check('★ 掌控IOT 大卡有在线通道状态徽标', /id="v-iot-lan"/.test(boardSrc));
  check('★ 状态变化会实时刷新两张卡片',
    /MqttBus\.onLanStatus\(function \(\)/.test(boardSrc) && /set\('v-mqtt-lan', lanTxt\)/.test(boardSrc) &&
    /set\('v-iot-lan', lanTxt\)/.test(boardSrc));
  check('★ 连接按钮不再要求手工填 ws:// 前缀',
    /if \(connBtn\)[\s\S]{0,700}ZKB\.MqttBus\.open\(\{/.test(boardSrc) &&
    !/if \(\/\^wss\?:\\\\\/\/i\.test\(host\) && ZKB\.MqttBus/.test(boardSrc));
  check('★ 保存参数时同步在线地址',
    boardSrc.indexOf('state.net.mqtt.wsUrl = /^wss?:') >= 0);
  check('★ 卡片说明写明同一 WiFi 多设备互发互收',
    /同一 WiFi 下多台设备/.test(boardSrc) && /同一 WiFi 下多台设备/.test(boardSrc));
  check('★ 在线状态配色样式齐全',
    /\.lan-online\{/.test(css) && /\.lan-connecting\{/.test(css) && /\.lan-offline/.test(css));

  /* ================= D. 总线 API 与行为 ================= */
  section('D. 总线 API 与实际行为');
  const bus = Z.MqttBus;
  check('★ 新增在线通道 API 齐全',
    ['lanStatus', 'onLanStatus', 'setLanUrl', 'setLanEnabled', 'defaultLanUrl']
      .every(k => typeof bus[k] === 'function'));
  check('★ 默认代理地址可读取', bus.defaultLanUrl() === 'wss://broker.emqx.io:8084/mqtt');
  check('★ jsdom 环境不建公网连接，仍走本地通道',
    bus.isReal() === false && bus.lanStatus().state === 'local');
  bus.open({ lan: false });
  check('★ lan:false 可显式关闭在线通道', bus.isReal() === false);
  let stChange = 0;
  bus.onLanStatus(function () { stChange++; });
  bus.setLanUrl('ws://192.168.1.9:8083/mqtt');
  check('★ 可改局域网 broker 地址', bus.lanStatus().url === 'ws://192.168.1.9:8083/mqtt');
  bus.setLanEnabled(false);
  check('★ 可关闭在线通道并回到本地模式',
    bus.lanStatus().enabled === false && bus.lanStatus().state === 'local' && stChange >= 1);
  bus.setLanEnabled(true);

  let got = [];
  bus.onMessage(function (t, m, via) { got.push(t + '|' + m + '|' + via); });
  bus.publish('classroom/light', 'r85-lan');
  check('★ 发布时自动订阅该主题（双向互通）',
    bus.subscriptions().indexOf('classroom/light') >= 0,
    JSON.stringify(bus.subscriptions()));
  bus.inject('classroom/light', 'r85-lan');
  await sleep(90);
  check('★ 不同通道带来的同一条消息只派发一次',
    got.filter(x => /^classroom\/light\|r85-lan\|/.test(x)).length === 1,
    JSON.stringify(got));
  let same = 0;
  bus.onMessage(function (t, m) { if (t === 't2' && m === 'm2') same++; });
  bus.inject('t2', 'm2');
  bus.inject('t2', 'm2');
  check('★ 同一通道连续两次相同内容仍保留（不误吞按键连发）', same === 2, same);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
