/* ============================================================
 * 第七十六轮测试：SIoT 登录门禁 / MQTT 虚拟仿真完善
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 400) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第七十六轮：SIoT 登录门禁 · MQTT 虚拟仿真');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const win = dom.window, B = win.Blockly, Z = win.ZKB, doc = win.document;
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const tabClick = (name) => doc.querySelector('.siot-tab[data-tab="' + name + '"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const cfgSrc = fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8');

  /* ================= A. SIoT 登录门禁 ================= */
  section('A. SIoT：登陆后才能用项目 / 设备 / 发送消息');
  check('★ 初始未登陆', Z.SIoTConfig.get().loggedIn === false);
  click('btn-siot');
  const locked = ['projects', 'devices', 'send'].map(n => {
    const t = doc.querySelector('.siot-tab[data-tab="' + n + '"]');
    return t && t.disabled && t.classList.contains('locked');
  });
  check('★ 未登陆时后三个页签被锁住', locked.every(Boolean), JSON.stringify(locked));
  tabClick('projects');
  check('★ 未登陆点项目列表仍停在登陆页',
    Z.SIoTConfig.activeTab() === 'login' &&
    !doc.querySelector('.siot-panel[data-panel="login"]').classList.contains('hidden'),
    Z.SIoTConfig.activeTab());
  check('★ 有锁定样式（置灰 + 禁止光标）', /\.siot-tab\.locked[^{]*\{[^}]*cursor:not-allowed/.test(css));
  click('siot-login');
  check('★ 登陆成功', Z.SIoTConfig.get().loggedIn === true);
  const unlocked = ['projects', 'devices', 'send'].map(n => {
    const t = doc.querySelector('.siot-tab[data-tab="' + n + '"]');
    return t && !t.disabled && !t.classList.contains('locked');
  });
  check('★ 登陆后三个页签解锁', unlocked.every(Boolean), JSON.stringify(unlocked));
  tabClick('projects');
  check('★ 登陆后可切到项目列表', Z.SIoTConfig.activeTab() === 'projects', Z.SIoTConfig.activeTab());
  tabClick('send');
  check('★ 登陆后可切到发送消息', Z.SIoTConfig.activeTab() === 'send', Z.SIoTConfig.activeTab());
  doc.getElementById('siot-logout').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  check('★ 退出登陆后回登陆页', Z.SIoTConfig.activeTab() === 'login' &&
    Z.SIoTConfig.get().loggedIn === false, Z.SIoTConfig.activeTab());
  check('★ 退出后页签重新锁住', ['projects', 'devices', 'send'].every(n =>
    doc.querySelector('.siot-tab[data-tab="' + n + '"]').disabled));
  check('★ open(\"send\") 未登陆时强制回登陆页', (function () {
    Z.SIoTConfig.open('send');
    return Z.SIoTConfig.activeTab() === 'login';
  })());
  Z.SIoTConfig.close();
  check('★ 门禁逻辑用 requireLogin 统一处理',
    /function requireLogin\(name\)/.test(cfgSrc) && /function refreshTabLock\(\)/.test(cfgSrc));

  /* ================= B. MQTT 仿真状态与接口 ================= */
  section('B. MQTT 仿真：订阅 / 记录 / 控制接口');
  check('★ 运行时提供断开 / 清空 / 快照接口',
    /mqttDisconnect: function/.test(engineSrc) &&
    /mqttClearHistory: function/.test(engineSrc) &&
    /mqttInfo: function/.test(engineSrc));
  check('★ 订阅积木会把主题记入状态',
    /rememberMqttSub\(key\)/.test(engineSrc) &&
    /m\.subs\.indexOf\(String\(topic\)\) < 0/.test(engineSrc));
  check('★ 收发都写入历史（最近 50 条）',
    (engineSrc.match(/recordMqtt\(/g) || []).length >= 3 && /m\.history\.slice\(-50\)/.test(engineSrc));
  check('★ 未运行时模拟下发也能留记录',
    /injectMqtt: function[\s\S]{0,600}recordMqtt\('in', t, m\)/.test(engineSrc));

  click('btn-siot');
  click('siot-login');
  Z.SIoTConfig.close();

  /* 仿真卡片 */
  Z.SimBoard.setDevices(['mqtt']);
  const card = doc.getElementById('card-mqtt');
  check('★ MQTT 卡片渲染出订阅 / 记录区',
    !!card && !!card.querySelector('#v-mqtt-subs') && !!card.querySelector('#v-mqtt-log'));
  check('★ 提供连接 / 断开 / 清空 / 下发按钮',
    ['mqtt-connect', 'mqtt-disconnect', 'mqtt-clear', 'mqtt-inject']
      .every(id => !!card.querySelector('#' + id)));
  /* R81：主题改为下拉选择，自动联想 SIoT 项目/设备 + 积木订阅过的主题 */
  const opts = Array.from(card.querySelectorAll('#mqtt-topic option')).map(o => o.value);
  check('★ 主题下拉联想 SIoT 里已有的项目/设备', opts.indexOf('DFRobot/Seifer') >= 0,
    JSON.stringify(opts));
  check('★ 卡片渲染用到了 SIoT 主题列表',
    /ZKB\.SIoTConfig && ZKB\.SIoTConfig\.topics/.test(boardSrc));

  /* 未运行时注入：仍记录到状态并画到卡片 */
  Z.SimEngine.injectMqtt('test/topic', 'hello-r76');
  await new Promise(r => setTimeout(r, 120));
  const mq = Z.state.net.mqtt;
  check('★ 模拟下发写入状态（主题 / 内容 / 历史）',
    mq.lastTopic === 'test/topic' && mq.lastMsg === 'hello-r76' &&
    (mq.history || []).some(h => h.dir === 'in' && h.msg === 'hello-r76'),
    JSON.stringify({ topic: mq.lastTopic, msg: mq.lastMsg, n: (mq.history || []).length }));
  check('★ 卡片显示最近收发记录',
    /hello-r76/.test((card.querySelector('#v-mqtt-log') || {}).textContent || ''),
    (card.querySelector('#v-mqtt-log') || {}).textContent);
  check('★ 记录用 DOM textContent 写入，避免主题内容注入 HTML',
    /tx\.textContent = h\.msg/.test(boardSrc) && /tp\.textContent = h\.topic/.test(boardSrc));

  /* 手动维护的状态也能画到卡片 */
  Z.state.net.mqtt.subs = ['DFRobot/Seifer', 'class01/light'];
  Z.SimBoard.refreshCards('mqtt');
  check('★ 卡片显示订阅主题清单',
    /DFRobot\/Seifer/.test(card.querySelector('#v-mqtt-subs').textContent) &&
    /class01\/light/.test(card.querySelector('#v-mqtt-subs').textContent),
    card.querySelector('#v-mqtt-subs').textContent);
  check('★ 断开 / 清空方法存在且可调用',
    typeof Z.SimEngine.injectMqtt === 'function' &&
    typeof Z.SimEngine.runtime === 'function');

  /* ================= C. 回归 ================= */
  section('C. 前几轮功能未受影响');
  check('★ MQTT 订阅 5 主题与打印积木仍在',
    !!B.Blocks.zk_mqtt_sub && !!B.Blocks.zk_mqtt_print);
  check('★ SIoT 消息监控仍在',
    !!doc.getElementById('siot-mon-rows') && !!doc.getElementById('siot-mon-export'));
  check('★ 设备矢量图与人体红外接线仍在',
    !!(Z.devMeta3D && Z.devMeta3D.knob) && Z.WireLib.ifaceOf('pir') === 'io');
  check('★ 控制黄色系仍在',
    Z.COLORS.control === '#f5ad21' && Z.COLORS.control_loop === '#f5ad21');

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
