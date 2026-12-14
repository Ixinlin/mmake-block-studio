/* ============================================================
 * 第七十八轮测试：移除 MQTT 弹窗 / 控制模块加入「等待直到」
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
  console.log('第七十八轮：移除 MQTT 消息弹窗 · 控制「等待直到」');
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
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const tbSrc = fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8');

  /* ================= A. 弹窗移除 ================= */
  section('A. 右下角 MQTT 消息弹窗已移除');
  check('★ HTML 不再有 #mqtt-popup 与内部节点',
    !doc.getElementById('mqtt-popup') && !doc.getElementById('mp-list') &&
    !doc.getElementById('mp-clear') && !doc.getElementById('mp-close') &&
    !/id="mqtt-popup"/.test(html));
  check('★ CSS 不再有弹窗样式',
    !/#mqtt-popup\{/.test(css) && !/\.mp-item\{/.test(css) &&
    !/#mqtt-popup\{/.test(css.slice(-4000)));
  check('★ 旧的弹窗实现代码已删掉',
    !/var mpItems = \[\]/.test(appSrc) && !/function mpRender\(/.test(appSrc) &&
    /ZKB\.showMqttMessage = function \(\) \{ \};/.test(appSrc));
  check('★ 兼容接口仍可调用且计数为 0', (function () {
    Z.showMqttMessage('t', '<b>x</b>');
    Z.clearMqttMessages();
    return Z.mqttMessageCount() === 0 && !doc.getElementById('mqtt-popup');
  })());
  check('★ 控制台日志仍保留',
    /mqttOutput: function/.test(engSrc) && /log\('MQTT 输出/.test(engSrc) &&
    /_deliverMqtt/.test(engSrc));
  check('★ MQTT 仿真卡片记录仍在（消息不丢）',
    !!doc.getElementById('card-mqtt') || /v-mqtt-log/.test(fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8')));

  /* ================= B. 等待直到 ================= */
  section('B. 控制模块新增「等待直到」');
  check('★ 积木定义存在', !!B.Blocks.zk_wait_until);
  check('★ 控制分类工具箱含 zk_wait_until',
    /b\('zk_wait_sec'\) \+ b\('zk_wait_ms'\) \+ b\('zk_wait_until'\)/.test(tbSrc));
  const ctrlXml = Z.buildToolboxXml(['control']) || Z.buildToolboxXml([]);
  check('★ 生成的工具箱 XML 里有该积木', ctrlXml.indexOf('zk_wait_until') >= 0,
    ctrlXml.slice(0, 200));
  check('★ 文案为「等待直到」',
    /def\('zk_wait_until', \{\s*message0: '等待直到/.test(
      fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')));
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_run');
    const wait = ws.newBlock('zk_wait_until');
    const yes = ws.newBlock('logic_boolean');
    yes.setFieldValue('TRUE', 'BOOL');
    wait.getInput('BOOL').connection.connect(yes.outputConnection);
    hat.nextConnection.connect(wait.previousConnection);
    const sim = Z.genSim(ws), py = Z.genPython(ws);
    check('★ 仿真生成 while 等待代码',
      /while \(!\(/.test(sim) && /await S\.tick\(\)/.test(sim), sim.slice(0, 220));
    check('★ 真机生成 while not 代码',
      /while not \(/.test(py) && /pass/.test(py), py.slice(0, 220));
  }
  check('★ 控制分类标准颜色（金黄）', Z.COLORS.control === '#f5ad21', Z.COLORS.control);

  /* ================= C. 回归 ================= */
  section('C. 前几轮功能未受影响');
  check('★ 示例菜单仍在（35 个官方示例）', Z.GRADE8_EXAMPLES.length === 35);
  check('★ SIoT 登录门禁仍在',
    /function requireLogin\(name\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8')));
  check('★ MQTT 五主题订阅与打印仍在',
    !!B.Blocks.zk_mqtt_sub && !!B.Blocks.zk_mqtt_print);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
