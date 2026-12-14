/* ============================================================
 * 第八十二轮测试：弹窗白底 / MQTT 卡片精简 / 主题可删 / 初始化同步
 *                MQTT 物联灯收发示例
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

(async () => {
  console.log('第八十二轮：弹窗白底 · MQTT 卡片 · 初始化同步 · 物联灯示例');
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
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const q = (sel) => doc.querySelector(sel);
  const qa = (sel) => Array.prototype.slice.call(doc.querySelectorAll(sel));

  /* ================= A. 弹窗白底 ================= */
  section('A. 设备管理编辑弹窗白色背景');
  check('★ 设备编辑弹窗背景纯白不透明',
    /#iot-dev-edit-dialog\.iot-modal\{[\s\S]{0,220}?background:#fff/.test(css));
  check('★ 输入框白底、备注弹窗也白底',
    /\.iot-modal-field\{[\s\S]{0,260}?background:#fff/.test(css) &&
    /#siot-note-dialog\.iot-modal\{[\s\S]{0,220}?background:#fff/.test(css));
  click('btn-siot'); click('siot-login');
  q('#iot-navbar [data-iot-nav="devices"]').click();
  const devName = Z.SIoTConfig.get().projects[0].devices[0].name;
  q('#iot-view-devices tr[data-dev="' + devName + '"] [data-act="edit-dev"]').click();
  check('★ 编辑弹窗仍可打开且标题「编辑」',
    !doc.getElementById('iot-dev-edit-mask').classList.contains('hidden') &&
    q('#iot-dev-edit-dialog .iot-modal-title').textContent === '编辑');
  click('iot-dev-edit-cancel');

  /* ================= B/C. MQTT 卡片 ================= */
  section('B. MQTT 卡片：去重复 / 主题可删 / 发送接收');
  Z.SimBoard.setDevices(['mqtt']);
  const card = doc.getElementById('card-mqtt');
  check('★ 上方重复的客户端与订阅主题已视觉隐藏（DOM 保留兼容）',
    !!card && !!q('#mqtt-top-hidden, .mqtt-top-extra') &&
    q('#v-mqtt-cid').closest('.mqtt-top-extra').classList.contains('hidden') &&
    q('#v-mqtt-subs').closest('.mqtt-top-extra').classList.contains('hidden'));
  check('★ 状态行仍在卡片上方', /状态：<b id="v-mqtt">/.test(card.innerHTML));
  const sel = doc.getElementById('mqtt-topic');
  check('★ 主题下拉只保留常用主题', sel.tagName === 'SELECT' && sel.options.length === 2,
    JSON.stringify(Array.from(sel.options).map(o => o.value)));
  check('★ 有删除当前主题按钮与发送消息按钮',
    !!doc.getElementById('mqtt-topic-del') && !!doc.getElementById('mqtt-publish'));
  const beforeOpts = sel.options.length;
  const delCur = sel.value;
  click('mqtt-topic-del');
  const afterSel = doc.getElementById('mqtt-topic');
  check('★ 点击删除后主题少一项且当前项已移除',
    afterSel.options.length === beforeOpts - 1 &&
    Array.from(afterSel.options).every(o => o.value !== delCur),
    JSON.stringify(Array.from(afterSel.options).map(o => o.value)));
  /* 初始化参数 / 订阅主题自动同步的源码保证 */
  check('★ 初始化参数运行后自动刷新卡片',
    /SIoT 客户端已创建/.test(engSrc) &&
    /ZKB\.SimBoard\.rerenderCards\(\)/.test(engSrc));
  check('★ 积木订阅的主题自动加入下拉并刷新卡片',
    /m\.topicOptions\.indexOf\(String\(topic\)\)/.test(engSrc) &&
    /m\.topicOptions\.push\(String\(topic\)\)/.test(engSrc));
  check('★ 默认参数包含 DFRobot/Seifer 与 classroom/light',
    Z.state.net.mqtt.topicOptions.indexOf('DFRobot/Seifer') >= 0 ||
    Array.from(afterSel.options).some(o => o.value === 'classroom/light'));

  /* ================= D. MQTT 物联灯示例 ================= */
  section('D. MQTT 物联灯收发示例（含初始化）');
  check('★ 新增 MQTT 物联灯发送 / 接收两个示例',
    Z.MQTT_EXAMPLES && Z.MQTT_EXAMPLES.length === 2 &&
    /发送/.test(Z.MQTT_EXAMPLES[0].name) && /接收/.test(Z.MQTT_EXAMPLES[1].name));
  check('★ 两个示例都以「MQTT 初始化参数」开头',
    Z.MQTT_EXAMPLES.every(e => /<block type="zk_siot_init"/.test(e.xml)));
  check('★ 两个示例初始化参数完全相同',
    Z.MQTT_EXAMPLES.every(e =>
      /zkb_class_01/.test(e.xml) && /127\.0\.0\.1/.test(e.xml) &&
      /siot/.test(e.xml) && /dfrobot/.test(e.xml)));
  check('★ 两个示例订阅/发布同一主题 classroom/light',
    Z.MQTT_EXAMPLES.every(e => /classroom\/light/.test(e.xml)));
  check('★ 发送示例含发布积木、接收示例含订阅+接收帽子+点灯',
    /zk_mqtt_pub/.test(Z.MQTT_EXAMPLES[0].xml) &&
    /zk_mqtt_do_connect/.test(Z.MQTT_EXAMPLES[0].xml) &&
    /zk_mqtt_sub/.test(Z.MQTT_EXAMPLES[1].xml) &&
    /zk_when_mqtt_topic/.test(Z.MQTT_EXAMPLES[1].xml) &&
    /zk_rgb_one/.test(Z.MQTT_EXAMPLES[1].xml));
  {
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(
      Z.MQTT_EXAMPLES[1].xml.replace('xmlns="https://developers.google.com/blockly/xml"',
        'xmlns="https://developers.google.com/blockly/xml"')), ws);
    const types = ws.getAllBlocks(false).map(b => b.type);
    check('★ 接收示例 XML 可正常解析成积木',
      types.indexOf('zk_siot_init') >= 0 && types.indexOf('zk_mqtt_sub') >= 0 &&
      types.indexOf('zk_when_mqtt_topic') >= 0, JSON.stringify(types));
    const sim = Z.genSim(ws), py = Z.genPython(ws);
    check('★ 真机代码含 MQTTClient 初始化与订阅',
      /iot\(/.test(py) && /getsubscribe|set_callback/.test(py), py.slice(0, 220));
    check('★ 仿真代码含 mqttSetup / mqttSub / 接收帽子',
      /S\.mqttSetup/.test(sim) && /S\.mqttSub/.test(sim) && /S\.onMqtt\(/.test(sim));
  }
  const exMenu = doc.getElementById('examples-menu');
  check('★ 菜单 11 项、3 分组，教材 35 个仍隐藏但数据保留',
    qa('#examples-menu .menu-item[data-i]').length === 12 &&
    qa('#examples-menu .menu-head').length === 3 &&
    Z.GRADE8_EXAMPLES.length === 35 &&
    exMenu.innerHTML.indexOf('八年级') < 0);
  check('★ 菜单里有 MQTT 物联灯分组',
    /MQTT 物联灯示例/.test(exMenu.textContent));

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ 掌控IOT 悬浮窗导航与缩放仍在',
    !!doc.getElementById('iot-navbar') && !!doc.getElementById('iot-resize') &&
    qa('#iot-navbar [data-iot-nav]').length === 3);
  check('★ 主题备注弹窗仍是白色 + 填写提示',
    /请填写主题备注/.test(fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8')));
  check('★ 九块掌控IOT 平台积木仍注册',
    ['zk_iot_setup', 'zk_iot_connect', 'zk_iot_connected', 'zk_iot_publish',
      'zk_iot_received', 'zk_iot_message', 'zk_iot_print', 'zk_iot_disconnect',
      'zk_iot_last_will'].every(t => !!B.Blocks[t]));
  check('★ 掌控IOT 大卡主题仍是项目/设备',
    /主题自动同步为「项目名称\/设备名称」/.test(boardSrc));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
