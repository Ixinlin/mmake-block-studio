/* ============================================================
 * 第七十九轮测试：弹窗层级 / MQTT 真实服务器 / 文本判断优化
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
  console.log('第七十九轮：弹窗层级 · MQTT 真实通道 · 文本判断');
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
  const engSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const tbSrc = fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8');

  /* ================= A. 层级 ================= */
  section('A. SIoT 弹窗与提示层级');
  const zOf = (id) => {
    const m = new RegExp('#' + id + '\\{[\\s\\S]{0,240}?z-index:(\\d+)').exec(css);
    return m ? Number(m[1]) : 0;
  };
  check('★ SIoT 弹窗高于 Blockly 最高层级（100000）',
    zOf('siot-mask') > 100000, zOf('siot-mask'));
  check('★ 备注弹窗高于 SIoT 弹窗',
    zOf('siot-note-mask') > zOf('siot-mask'));
  check('★ MQTT 订阅弹窗高于 SIoT 弹窗',
    zOf('mqtt-sub-mask') > zOf('siot-mask'));
  check('★ 提示 toast 高于所有弹窗',
    zOf('toast') > zOf('mqtt-sub-mask') && zOf('toast') > zOf('siot-note-mask'),
    zOf('toast'));
  Z.toast('层级测试');
  check('★ 提示实际可显示（未被隐藏）', !doc.getElementById('toast').classList.contains('hidden'));

  /* ================= B. MQTT 真实通道 ================= */
  section('B. MQTT 真实服务器与主题');
  const sources = ['js/blocks-defs.js', 'js/examples.js', 'js/sim-board.js', 'js/toolbox.js']
    .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('★ 默认主题改成 classroom/light（无前导斜杠）',
    sources.indexOf('classroom/light') >= 0 && sources.indexOf('/classroom/light') < 0);
  const mqXml = Z.buildToolboxXml(['mqtt']);
  /* 工具箱 MQTT 主题优先跟 SIoT 项目/设备（DFRobot/Seifer），不再写死示例主题；
     这里只确认没有残留的前导斜杠写法 */
  check('★ 工具箱没有旧式 /classroom/light',
    mqXml.indexOf('/classroom/light') < 0);
  check('★ 总线提供订阅清单接口', typeof Z.MqttBus.subscriptions === 'function');
  /* R80：仿真卡片里只剩「掌控IOT 大卡」的一处幂等监听（iotBound），
     真正驱动积木的入口仍然只有 SimEngine.injectMqtt。 */
  check('★ 真实消息监听统一到 injectMqtt（卡片内仅掌控IOT 一处幂等监听）',
    /MqttBus\.onMessage\(function \(topic, msg, via\)/.test(engSrc) &&
    /injectMqtt\(topic, msg, via\)/.test(engSrc) &&
    (boardSrc.match(/MqttBus\.onMessage/g) || []).length === 1 &&
    /iotBound/.test(boardSrc));
  check('★ 真实 / 回环消息不会 publish 回去形成回环',
    /\(!via \|\| via === 'manual'\)/.test(engSrc));
  check('★ injectMqtt 支持来源参数', Z.SimEngine.injectMqtt.length >= 2);
  /* 未运行时注入真实消息：记入状态且不回环 */
  Z.SimEngine.injectMqtt('classroom/light', 'real-msg', 'real');
  const m = Z.state.net.mqtt;
  check('★ 未运行时真实消息也记入仿真卡片',
    m.lastTopic === 'classroom/light' && m.lastMsg === 'real-msg' &&
    (m.history || []).some(h => h.msg === 'real-msg'),
    JSON.stringify({ topic: m.lastTopic, msg: m.lastMsg, n: (m.history || []).length }));

  /* ================= C. 文本判断优化 ================= */
  section('C. 逻辑模块文本判断');
  const logicXml = Z.buildToolboxXml(['logic']);
  check('★ 不再出现无意义的 abc = abc',
    logicXml.indexOf('>abc<') < 0 && !/TEXT">abc/.test(logicXml));
  check('★ 保留「文本 = 文本」（左口留空、右口 on）',
    /<value name=\"A\"><shadow type=\"text\"><field name=\"TEXT\"><\/field><\/shadow><\/value><value name=\"B\"><shadow type=\"text\"><field name=\"TEXT\">on/.test(logicXml));
  check('★ 新增「文本 ≠ 文本」预设',
    /<field name=\"OP\">NEQ<\/field>/.test(logicXml) &&
    /logic_compare_text_ne/.test(tbSrc));
  check('★  MQTT 消息块仍未混进逻辑',
    logicXml.indexOf('zk_mqtt_msg') < 0 && logicXml.indexOf('MQTT 收到的消息内容') < 0);
  check('★ 工具箱源码中预设注释已更新',
    /第七十九轮：原来预置「abc = abc」/.test(tbSrc));

  /* ================= D. 回归 ================= */
  section('D. 前几轮功能未受影响');
  check('★ MQTT 弹窗仍不存在', !doc.getElementById('mqtt-popup'));
  check('★ 控制「等待直到」仍在', !!B.Blocks.zk_wait_until &&
    /b\('zk_wait_until'\)/.test(tbSrc));
  check('★ SIoT 登录门禁仍在',
    /function requireLogin\(name\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8')));
  check('★ 八年级示例仍在', Z.GRADE8_EXAMPLES.length === 35);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
