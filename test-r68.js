/* ============================================================
 * 第六十八轮测试：MQTT 输出积木与弹窗 / 手机端横屏与面板显隐 /
 *                 水质 TDS 与溶解氧传感器
 *
 * 用户需求：
 *   1. 拓展库 MQTT 增加输出积木（输出 MQTT 收到的消息内容），完善消息弹窗
 *   2. 手机端舞台 / 虚拟仿真可隐藏显示（第六十九轮已移除横屏引导弹窗）
 *   3. 拓展库增加水质传感器、溶解氧传感器，通过引脚执行（如溶解氧 P1）
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const os = require('os');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = __dirname;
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
  console.log('第六十八轮：MQTT 弹窗 / 手机横屏 / 水质与溶解氧传感器');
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
  await new Promise(r => setTimeout(r, 2300));

  const win = dom.window, B = win.Blockly, ZKB = win.ZKB, doc = win.document;
  const tbWith = (devs) => ZKB.buildToolboxXml(devs);
  const catOf = (xml, name) => (new RegExp('<category name="' + name + '"[\\s\\S]*?<\\/category>').exec(xml) || [''])[0];
  const pyCompile = (py, tag) => {
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r68_' + tag + '.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      return true;
    } catch (e) { return String(e.message).slice(0, 200); }
  };

  /* ================= A. MQTT 输出积木 ================= */
  section('A. MQTT 输出积木');
  const mqttXml = catOf(tbWith(['mqtt']), 'MQTT');
  check('★ MQTT 分类取到', !!mqttXml);
  /* 第七十三轮：MQTT 分类按参考图收敛，弹窗输出 / 通用打印不再出现在积木区 */
  check('★ MQTT 分类只剩参考图里的 8 块积木',
    ['zk_siot_init', 'zk_mqtt_do_connect', 'zk_mqtt_ok', 'zk_mqtt_sub',
      'zk_mqtt_pub', 'zk_when_mqtt_topic', 'zk_when_mqtt_msg', 'zk_mqtt_msg']
      .every(t => mqttXml.indexOf('"' + t + '"') >= 0),
    mqttXml.slice(0, 300));
  check('★ 多余的 MQTT 积木已从积木区移除',
    ['zk_mqtt_connect', 'zk_when_mqtt"', 'zk_mqtt_output', 'zk_print']
      .every(t => mqttXml.indexOf('"' + t) < 0));
  check('★ 旧积木定义仍保留（老工程可打开）', !!B.Blocks['zk_mqtt_output']);
  /* message0 在 jsonInit 里才生效，这里直接核对积木定义源码 */
  check('★ 发送积木文案与参考图一致',
    fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')
      .indexOf("message0: 'MQTT 发送消息 %1 至 %2'") >= 0);
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_mqtt_topic');
    hat.setFieldValue('my_topic', 'TOPIC');
    const out = ws.newBlock('zk_mqtt_output');
    const val = ws.newBlock('zk_mqtt_msg');
    hat.nextConnection.connect(out.previousConnection);
    out.getInput('MSG').connection.connect(val.outputConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成 S.mqttOutput(S.mqttMsg())',
      /S\.onMqtt\("my_topic"[\s\S]{0,300}S\.mqttOutput\(S\.mqttMsg\(\)\)/.test(sim), sim.slice(0, 500));
    check('★ 真机生成 print("MQTT:", …)', /print\("MQTT:",/.test(py), py.slice(-400));
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 仿真代码可解析', true); }
    catch (e) { check('★ 仿真代码可解析', false, e.message); }
    check('★ 真机代码可编译', pyCompile(py, 'mqtt') === true, pyCompile(py, 'mqtt'));
  }

  /* ================= B. MQTT 消息弹窗 ================= */
  section('B. MQTT 消息弹窗');
  const popup = doc.getElementById('mqtt-popup');
  check('★ 弹窗 DOM 存在', !!popup);
  check('★ 初始隐藏', popup.classList.contains('hidden'));
  check('★ 全局接口齐全',
    typeof ZKB.showMqttMessage === 'function' && typeof ZKB.clearMqttMessages === 'function');
  ZKB.clearMqttMessages();
  ZKB.showMqttMessage('my_topic', 'on');
  check('★ 输出后弹窗自动打开', !popup.classList.contains('hidden'));
  let items = doc.querySelectorAll('#mp-list .mp-item');
  check('★ 显示一条消息卡片', items.length === 1, items.length);
  check('★ 卡片含主题与内容',
    items[0].textContent.indexOf('my_topic') >= 0 && items[0].textContent.indexOf('on') >= 0,
    items[0].textContent.slice(0, 160));
  ZKB.showMqttMessage('my_topic', 'on');
  check('★ 相同消息 1.5 秒内合并，不刷屏', ZKB.mqttMessageCount() === 1,
    ZKB.mqttMessageCount());
  check('★ 合并后显示 ×2', doc.querySelector('#mp-list .mp-badge') &&
    doc.querySelector('#mp-list .mp-badge').textContent.indexOf('2') >= 0);
  ZKB.showMqttMessage('sensor/temp', '26.5');
  check('★ 不同消息新增卡片', ZKB.mqttMessageCount() === 2);
  check('★ 消息里的 < > & 用文本填充（不破坏结构）', (function () {
    ZKB.showMqttMessage('x', '<b>&</b>');
    return doc.querySelector('#mp-list .mp-item .mp-msg').textContent === '<b>&</b>' &&
      !doc.querySelector('#mp-list .mp-item .mp-msg b');
  })());
  ZKB.clearMqttMessages();
  check('★ 清空后显示空状态', ZKB.mqttMessageCount() === 0 &&
    doc.getElementById('mp-list').textContent.indexOf('还没有 MQTT 消息') >= 0);
  doc.getElementById('mp-close').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  check('★ 关闭按钮生效', popup.classList.contains('hidden'));
  ZKB.showMqttMessage('again', 'hello');
  check('★ 关闭后再次输出会重新打开', !popup.classList.contains('hidden'));
  const eng = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  check('★ 收到消息时也会弹窗', /_deliverMqtt[\s\S]{0,300}showMqttMessage/.test(eng));
  check('★ 输出积木走 S.mqttOutput', /mqttOutput: function/.test(eng));

  /* ================= C. 手机端 =================
     第六十九轮起：按用户要求去掉「请切换为横屏」引导弹窗与方向锁定，
     面板开关移到右侧面板之外，收起后仍可一键展开。 */
  section('C. 手机端面板显隐（已移除横屏引导）');
  const htmlTxt = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const appTxt = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  check('★ 隐藏面板按钮存在', !!doc.getElementById('btn-toggle-pane'));
  check('★ 已移除「请切换为横屏」弹窗',
    !doc.getElementById('rotate-tip') && htmlTxt.indexOf('rotate-tip') < 0 && !/#rotate-tip\{/.test(css));
  check('★ 不再强制锁定屏幕方向', !/orientation\.lock\(/.test(appTxt));
  check('★ 接口齐全', typeof ZKB.setMobilePaneVisible === 'function' &&
    typeof ZKB.isMobileView === 'function' && typeof ZKB.syncRotateTip === 'function');
  check('★ 按钮默认只在手机端显示（mobile-only）',
    /\.mobile-only\{display:none/.test(css) && /@media \(max-width:900px\)/.test(css));
  check('★ 隐藏类会让右侧面板消失',
    /body\.zkb-hide-pane #right-pane\{display:none/.test(css));
  check('★ 面板开关不在 #right-pane 内（收起后不会被一起隐藏）',
    !doc.getElementById('right-pane').contains(doc.getElementById('btn-toggle-pane')));
  check('★ 另有右侧「展开面板」把手', !!doc.getElementById('btn-expand-pane'));
  ZKB.setMobilePaneVisible(false);
  check('★ 调用隐藏后 body 带 zkb-hide-pane', doc.body.classList.contains('zkb-hide-pane'));
  check('★ 按钮文案变为「展开面板」',
    doc.getElementById('pane-toggle-text').textContent === '展开面板');
  ZKB.setMobilePaneVisible(true);
  check('★ 调用显示后恢复', !doc.body.classList.contains('zkb-hide-pane') &&
    doc.getElementById('pane-toggle-text').textContent === '隐藏面板');
  check('★ 点右侧把手可以重新展开面板', (function () {
    ZKB.setMobilePaneVisible(false);
    doc.getElementById('btn-expand-pane').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    return !doc.body.classList.contains('zkb-hide-pane');
  })());
  check('★ 监听 resize / orientationchange',
    /addEventListener\('resize', syncOrientation\)/.test(appTxt) &&
    /addEventListener\('orientationchange'/.test(appTxt));

  /* ================= D. 水质 / 溶解氧传感器 ================= */
  section('D. 水质 TDS / 溶解氧传感器');
  const devList = ZKB.DEVICE_LIST || [];
  check('★ 设备清单含 tds / oxygen',
    devList.some(d => d.id === 'tds') && devList.some(d => d.id === 'oxygen'));
  check('★ 溶解氧默认引脚是 P1',
    (devList.find(d => d.id === 'oxygen') || {}).pins.indexOf('P1') >= 0);
  check('★ TDS 默认引脚是 P0',
    (devList.find(d => d.id === 'tds') || {}).pins.indexOf('P0') >= 0);
  check('★ 两者都需要接线（3Pin IO 口族）',
    ZKB.WireLib.requiresConnection('tds') === true &&
    ZKB.WireLib.requiresConnection('oxygen') === true);
  const intro = fs.readFileSync(path.join(ROOT, 'js', 'device-intro.js'), 'utf8');
  check('★ 设备介绍含 SEN0244 / SEN0237 关键参数',
    /0~1000ppm/.test(intro) && /1600mV/.test(intro) && /BNC/.test(intro));
  const tb2 = tbWith(['tds', 'oxygen']);
  const tdsCat = catOf(tb2, 'TDS 水质传感器');
  const oxyCat = catOf(tb2, '溶解氧传感器');
  check('★ 添加设备后积木区出现两个分类', !!tdsCat && !!oxyCat);
  check('★ 两个分类都含「读取模拟引脚」与专用值积木',
    tdsCat.indexOf('"zk_pin_ain"') >= 0 && tdsCat.indexOf('"zk_tds_read"') >= 0 &&
    oxyCat.indexOf('"zk_pin_ain"') >= 0 && oxyCat.indexOf('"zk_oxygen_read"') >= 0);
  check('★ 未添加设备时不出现这两个分类',
    tbWith([]).indexOf('name="TDS 水质传感器"') < 0 &&
    tbWith([]).indexOf('name="溶解氧传感器"') < 0);
  check('★ 积木定义已注册', !!B.Blocks['zk_tds_read'] && !!B.Blocks['zk_oxygen_read']);
  {
    const t = new B.Workspace().newBlock('zk_tds_read');
    const o = new B.Workspace().newBlock('zk_oxygen_read');
    check('★ TDS 默认 P0 / 溶解氧默认 P1',
      t.getFieldValue('PIN') === '0' && o.getFieldValue('PIN') === '1',
      t.getFieldValue('PIN') + '/' + o.getFieldValue('PIN'));
  }
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    /* 三个都是「值积木」，要插进「输出」语句积木的值口里，不能直接接链 */
    function printVal(valBlock) {
      const p = ws.newBlock('zk_print');
      p.getInput('V').connection.connect(valBlock.outputConnection);
      return p;
    }
    const t = ws.newBlock('zk_tds_read');
    const o = ws.newBlock('zk_oxygen_read');
    const pin = ws.newBlock('zk_pin_ain'); pin.setFieldValue('1', 'PIN');
    const p1 = printVal(t), p2 = printVal(o), p3 = printVal(pin);
    hat.nextConnection.connect(p1.previousConnection);
    p1.nextConnection.connect(p2.previousConnection);
    p2.nextConnection.connect(p3.previousConnection);
    const py = ZKB.genPython(ws), sim = ZKB.genSim(ws);
    check('★ 真机生成 pin_0 / pin_1 的 ADC 换算',
      /pin_0\.read_analog\(\) \* 3\.3 \/ 4095/.test(py) &&
      /pin_1\.read_analog\(\) \* 3300 \/ 4095/.test(py), py.slice(-620));
    check('★ 真机声明 P0 / P1 为 ANALOG',
      /pin_0 = MPythonPin\(0, PinMode.ANALOG\)/.test(py) &&
      /pin_1 = MPythonPin\(1, PinMode.ANALOG\)/.test(py),
      py.split('\n').filter(l => /pin_[01] =/.test(l)).join(' | '));
    check('★ 仿真生成 S.tdsPpm / S.oxygenMg / S.pinAin(1)',
      /S\.tdsPpm\(0\)/.test(sim) && /S\.oxygenMg\(1\)/.test(sim) && /S\.pinAin\(1\)/.test(sim),
      sim.slice(-400));
    check('★ 真机代码可编译', pyCompile(py, 'sensors') === true, pyCompile(py, 'sensors'));
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 仿真代码可解析', true); }
    catch (e) { check('★ 仿真代码可解析', false, e.message); }
  }
  const simEng = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  check('★ pinAin 按接线返回 tds / oxygen 的 ADC',
    /case 'tds':/.test(simEng) && /case 'oxygen':/.test(simEng));
  check('★ 默认引脚兜底包含 P1 的溶解氧',
    /oxygen: 'P1'/.test(simEng));
  check('★ 舞台元素与参数卡已登记',
    /LIB\.tdsSensor =/.test(fs.readFileSync(path.join(ROOT, 'js', 'stage-scene.js'), 'utf8')) &&
    /LIB\.oxygenSensor =/.test(fs.readFileSync(path.join(ROOT, 'js', 'stage-scene.js'), 'utf8')) &&
    /tdsSensor: \{/.test(fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8')) &&
    /oxygenSensor: \{/.test(fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8')));

  /* ================= E. 回归：控制模块仍无广播 ================= */
  section('E. 既有结构未被破坏');
  const ctrl = catOf(tbWith([]), '控制');
  check('★ 控制模块仍不含无线广播积木', ctrl.indexOf('"zk_radio_send"') < 0);
  check('★ 控制模块仍是 7 组分类',
    (ctrl.match(/zk-board-group/g) || []).length === 7,
    (ctrl.match(/zk-board-group/g) || []).length);
  check('★ 添加无线广播设备后分类仍出现',
    catOf(tbWith(['radio']), '无线广播').indexOf('"zk_radio_send"') >= 0);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  server.close(); win.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('测试异常：', e); process.exit(1); });
