/* ============================================================
 * 第七十轮测试：逻辑模块文本判断 / 水位传感器 / 旋钮电位器 / 有源蜂鸣器
 *
 * 用户需求：
 *   1. 完善左侧积木区逻辑模块，比较积木能判断文本（MQTT 消息 / 文本），
 *      实现「MQTT 收到的消息内容 = "on"」的成品组合
 *   2. 拓展库传感器加水位传感器、旋钮电位器；执行器加有源蜂鸣器；
 *      增加对应积木、完善虚拟仿真设计
 *   3. 参考程序：参考资料/参考/*.mxml + *.py
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const os = require('os');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 500) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第七十轮：逻辑文本判断 · 水位 / 旋钮 / 有源蜂鸣器');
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
  const P = ZKB.Project;
  const tbWith = (devs) => ZKB.buildToolboxXml(devs);
  const catOf = (xml, name) => (new RegExp('<category name="' + name + '"[\\s\\S]*?<\\/category>').exec(xml) || [''])[0];
  const appTxt = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const pyCompile = (py, tag) => {
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r70_' + tag + '.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      return true;
    } catch (e) { return String(e.message).slice(0, 240); }
  };

  /* ================= A. 逻辑模块文本判断 ================= */
  section('A. 逻辑模块：比较积木判断文本');
  const logicXml = catOf(tbWith([]), '逻辑');
  check('★ 逻辑分类取到', !!logicXml);
  check('★ 新增「文本判断」分组标题', logicXml.indexOf('文本判断') >= 0);
  check('★ 保留内置比较积木（= ≠ < ≤ > ≥）', logicXml.indexOf('type="logic_compare"') >= 0);
  check('★ 内置比较块六个运算符齐全', (function () {
    const blk = B.Blocks['logic_compare'];
    if (!blk) return false;
    try {
      const ws0 = new B.Workspace(), b = ws0.newBlock('logic_compare');
      const opts = b.getField('OP').getOptions();
      return ['EQ', 'NEQ', 'LT', 'LTE', 'GT', 'GTE']
        .every(v => opts.some(o => o[1] === v));
    } catch (e) { return false; }
  })());
  /* 第七十一轮：MQTT 消息相关积木已按用户要求退回 MQTT 设备分类，
     逻辑分类只保留纯文本比较与文本积木。 */
  check('★ MQTT 消息相关积木已移出逻辑分类',
    logicXml.indexOf('zk_mqtt_msg') < 0 &&
    logicXml.indexOf('MQTT 收到的消息内容') < 0 &&
    logicXml.indexOf('logic_compare_text') < 0, logicXml.slice(0, 700));
  /* R79：左口留空提示接文本，右口给常用值；另加「不等于」预设 */
  check('★ 保留并优化「文本 = 文本」通用比较组合',
    /<value name="A"><shadow type="text"><field name="TEXT"><\/field><\/shadow><\/value><value name="B"><shadow type="text"><field name="TEXT">on/.test(logicXml) &&
    /<field name="OP">NEQ<\/field>/.test(logicXml));
  check('★ 逻辑分类里可直接拿到文本积木',
    /<block type="text"><field name="TEXT">on<\/field>/.test(logicXml) &&
    /<block type="text_join">/.test(logicXml) &&
    /<block type="text_indexOf">/.test(logicXml));
  check('★ 逻辑分类仍能取到数学运算积木', logicXml.indexOf('type="math_number"') >= 0);

  /* 真的把组合搭出来，验证连接 / 仿真 / 真机代码 */
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    const iff = ws.newBlock('controls_if');
    const cmp = ws.newBlock('logic_compare');
    cmp.setFieldValue('EQ', 'OP');
    const msg = ws.newBlock('zk_mqtt_msg');
    const txt = ws.newBlock('text');
    txt.setFieldValue('on', 'TEXT');
    hat.nextConnection.connect(iff.previousConnection);
    const s1 = cmp.getInput('A').connection.connect(msg.outputConnection);
    const s2 = cmp.getInput('B').connection.connect(txt.outputConnection);
    const s3 = iff.getInput('IF0').connection.connect(cmp.outputConnection);
    check('★ 文本 / MQTT 消息能插进比较块的两个口', !!s1 && !!s2 && !!s3);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成字符串比较 S.mqttMsg() == "on"',
      /S\.mqttMsg\(\)\s*==\s*["']on["']/.test(sim), sim.slice(0, 400));
    check('★ 真机生成 mqtt_msg == "on"',
      /==\s*["']on["']/.test(py), py.slice(-400));
    check('★ 真机 Python 可编译', pyCompile(py, 'textcmp') === true, pyCompile(py, 'textcmp'));
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 仿真代码可解析', true); }
    catch (e) { check('★ 仿真代码可解析', false, e.message); }
    /* 六个运算符都能生成合法的 Python / 仿真比较 */
    let allOps = true, opDetail = '';
    ['EQ', 'NEQ', 'LT', 'LTE', 'GT', 'GTE'].forEach(function (op) {
      cmp.setFieldValue(op, 'OP');
      const p2 = ZKB.genPython(ws), s2 = ZKB.genSim(ws);
      if (!/[=!<>]/.test(p2) || !/[=!<>]/.test(s2)) { allOps = false; opDetail += op + ' '; }
    });
    check('★ 六种比较运算符都能生成代码', allOps, opDetail);
  }

  /* ================= B. 三个新设备注册 ================= */
  section('B. 拓展库：水位 / 旋钮 / 有源蜂鸣器');
  const devList = ZKB.DEVICE_LIST || [];
  const water = devList.find(d => d.id === 'water');
  const knob = devList.find(d => d.id === 'knob');
  const buz = devList.find(d => d.id === 'activeBuzzer');
  check('★ 设备清单含三个新设备', !!water && !!knob && !!buz);
  check('★ 两个传感器 / 一个执行器分类正确',
    water.cat === 'sensor' && knob.cat === 'sensor' && buz.cat === 'actuator');
  check('★ 三者默认引脚均为 P0',
    water.pins.indexOf('P0') >= 0 && knob.pins.indexOf('P0') >= 0 && buz.pins.indexOf('P0') >= 0);
  check('★ 三者都需要接线（3Pin IO 口族）',
    ZKB.WireLib.requiresConnection('water') === true &&
    ZKB.WireLib.requiresConnection('knob') === true &&
    ZKB.WireLib.requiresConnection('activeBuzzer') === true);
  const intro = fs.readFileSync(path.join(ROOT, 'js', 'device-intro.js'), 'utf8');
  check('★ 设备介绍含 Water Level / 电位器 / 有源蜂鸣器关键说明',
    /Water Level/.test(intro) && /旋钮电位器/.test(intro) &&
    /有源蜂鸣器/.test(intro) && /write_digital\(0\/1\)/.test(intro));
  const iconsTxt = fs.readFileSync(path.join(ROOT, 'js', 'devices.js'), 'utf8');
  check('★ 三个设备都有专属 SVG 图标',
    /ICONS\.water = function/.test(iconsTxt) && /ICONS\.knob = function/.test(iconsTxt) &&
    /ICONS\.activeBuzzer = function/.test(iconsTxt));
  const names = ['zk_water_read', 'zk_water_pct', 'zk_knob_read', 'zk_knob_pct',
    'zk_active_buzzer_on', 'zk_active_buzzer_off', 'zk_active_buzzer_state'];
  check('★ 七块新积木全部注册', names.every(n => !!B.Blocks[n]));
  check('★ 模拟值 / 开关积木默认引脚都是 P0', (function () {
    const ws2 = new B.Workspace();
    return ['zk_water_read', 'zk_knob_read', 'zk_active_buzzer_on',
      'zk_active_buzzer_off', 'zk_active_buzzer_state']
      .every(n => ws2.newBlock(n).getFieldValue('PIN') === '0');
  })());
  check('★ 蜂鸣器引脚下拉含板载复用口别名', (function () {
    const ws2 = new B.Workspace();
    const opts = ws2.newBlock('zk_active_buzzer_on').getField('PIN').getOptions();
    return opts.some(o => /button_A/.test(o[0])) && opts.some(o => /P3|RGB/.test(o[0]));
  })());
  const tb3 = tbWith(['water', 'knob', 'activeBuzzer']);
  const cw = catOf(tb3, '水位传感器'), ck = catOf(tb3, '旋钮电位器'),
    cb = catOf(tb3, '有源蜂鸣器');
  check('★ 添加设备后积木区出现三个分类', !!cw && !!ck && !!cb);
  check('★ 水位分类含模拟值与水位百分比积木',
    cw.indexOf('"zk_water_read"') >= 0 && cw.indexOf('"zk_water_pct"') >= 0 &&
    cw.indexOf('"zk_pin_ain"') >= 0);
  check('★ 旋钮分类含模拟值与位置百分比积木',
    ck.indexOf('"zk_knob_read"') >= 0 && ck.indexOf('"zk_knob_pct"') >= 0);
  check('★ 蜂鸣器分类含打开 / 关闭 / 状态三块',
    cb.indexOf('"zk_active_buzzer_on"') >= 0 &&
    cb.indexOf('"zk_active_buzzer_off"') >= 0 &&
    cb.indexOf('"zk_active_buzzer_state"') >= 0);
  check('★ 未添加设备时不出现这三个分类',
    tbWith([]).indexOf('name="水位传感器"') < 0 &&
    tbWith([]).indexOf('name="旋钮电位器"') < 0 &&
    tbWith([]).indexOf('name="有源蜂鸣器"') < 0);
  check('★ 载入程序时能自动补出对应设备', (function () {
    const need = ZKB.inferDevices ? ZKB.inferDevices() : null;
    return /zk_water_read: 'water'/.test(appTxt) && /zk_knob_read: 'knob'/.test(appTxt) &&
      /zk_active_buzzer_on: 'activeBuzzer'/.test(appTxt);
  })());

  /* ================= C. 生成器 ================= */
  section('C. 仿真 / MicroPython 生成');
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    const w = ws.newBlock('zk_water_read');
    const wp = ws.newBlock('zk_water_pct');
    const k = ws.newBlock('zk_knob_read');
    const kp = ws.newBlock('zk_knob_pct');
    const bon = ws.newBlock('zk_active_buzzer_on');
    const boff = ws.newBlock('zk_active_buzzer_off');
    const bst = ws.newBlock('zk_active_buzzer_state');
    function printVal(valBlock) {
      const p = ws.newBlock('zk_print');
      p.getInput('V').connection.connect(valBlock.outputConnection);
      return p;
    }
    const chain = [printVal(w), printVal(wp), printVal(k), printVal(kp), printVal(bst), bon, boff];
    let prev = hat;
    chain.forEach(function (b) { prev.nextConnection.connect(b.previousConnection); prev = b; });
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真：水位 / 旋钮模拟值走 S.waterAdc / S.knobAdc',
      /S\.waterAdc\(0\)/.test(sim) && /S\.knobAdc\(0\)/.test(sim), sim.slice(0, 500));
    check('★ 仿真：百分比走 S.waterPct / S.knobPct',
      /S\.waterPct\(\)/.test(sim) && /S\.knobPct\(\)/.test(sim));
    check('★ 仿真：蜂鸣器开 / 关 / 状态齐全',
      /S\.activeBuzzer\(0, 1\)/.test(sim) && /S\.activeBuzzer\(0, 0\)/.test(sim) &&
      /S\.activeBuzzerOn\(0\)/.test(sim));
    check('★ 真机：read_analog() 读水位 / 旋钮',
      /pin_0\.read_analog\(\)/.test(py));
    check('★ 真机：write_digital(1/0) 开关蜂鸣器（对齐参考 .py）',
      /pin_0\.write_digital\(1\)/.test(py) && /pin_0\.write_digital\(0\)/.test(py));
    check('★ 真机：自动声明 P0 为 ANALOG / OUT 模式',
      /pin_0 = MPythonPin\(0, PinMode\.(ANALOG|OUT)\)/.test(py), py.slice(0, 400));
    check('★ 真机 Python 可编译', pyCompile(py, 'devices') === true, pyCompile(py, 'devices'));
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 仿真代码可解析', true); }
    catch (e) { check('★ 仿真代码可解析', false, e.message); }
    /* 改引脚后声明要跟着变 */
    bon.setFieldValue('8', 'PIN');
    const py2 = ZKB.genPython(ws);
    check('★ 换引脚后真机代码同步（P8）', /pin_8\.write_digital\(1\)/.test(py2) &&
      /pin_8 = MPythonPin\(8, PinMode.OUT\)/.test(py2), py2.slice(0, 350));
  }

  /* ================= D. 仿真运行时 ================= */
  section('D. 虚拟仿真联动');
  const engTxt = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const boardTxt = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  check('★ 引擎提供 waterPct / waterAdc / knobPct / knobAdc',
    ['waterPct: function', 'waterAdc: function', 'knobPct: function', 'knobAdc: function']
      .every(s => engTxt.indexOf(s) >= 0));
  check('★ 引擎提供有源蜂鸣器开关与状态',
    /activeBuzzer: function \(p, on\)/.test(engTxt) && /activeBuzzerOn: function/.test(engTxt));
  check('★ pinAin 认得水位 / 旋钮（按接线读 ADC）',
    /case 'water':[\s\S]{0,60}S\.waterAdc\(\)/.test(engTxt) &&
    /case 'knob':[\s\S]{0,60}S\.knobAdc\(\)/.test(engTxt));
  check('★ 通用数字引脚积木也能驱动蜂鸣器',
    /pinOut: function \(p, v\)[\s\S]{0,900}S\.activeBuzzer\(p, v\)/.test(engTxt));
  check('★ 卡片有水位 / 旋钮滑杆与蜂鸣器开关按钮',
    /slider\('water'/.test(boardTxt) && /slider\('knob'/.test(boardTxt) &&
    /data-abuzzer="1"/.test(boardTxt) && /data-abuzzer="0"/.test(boardTxt));
  check('★ 卡片数字随舞台滑杆同步刷新',
    /set\('v-water-pct', d\.water\.pct\)/.test(boardTxt) &&
    /set\('v-knob-pct', d\.knob\.pct\)/.test(boardTxt) &&
    /set\('v-abuzzer'/.test(boardTxt));
  {
    /* 真的启动一次仿真，拿到运行时 S 验证数值联动 */
    ZKB.SimBoard.setDevices(['water', 'knob', 'activeBuzzer']);
    ZKB.SimBoard.setConnected({ water: 'P0', knob: 'P1', activeBuzzer: 'P0' });
    const ws3 = new B.Workspace();
    const h = ws3.newBlock('zk_when_start');
    const pr = ws3.newBlock('zk_print');
    h.nextConnection.connect(pr.previousConnection);
    let S = null, runErr = '';
    try { ZKB.SimEngine.run(ws3); S = ZKB.SimEngine.runtime(); }
    catch (e) { runErr = String(e.message).slice(0, 200); }
    check('★ 仿真可以启动并拿到运行时', !!S, runErr);
    if (S) {
      ZKB.state.devices.water.pct = 80;
      ZKB.state.devices.knob.pct = 25;
      check('★ 水位 80% → ADC 3276', S.waterPct() === 80 && S.waterAdc() === 3276,
        S.waterPct() + '/' + S.waterAdc());
      check('★ 旋钮 25% → ADC 1024', S.knobPct() === 25 && S.knobAdc() === 1024,
        S.knobPct() + '/' + S.knobAdc());
      check('★ 按接线 P0 读到水位、P1 读到旋钮',
        S.pinAin(0) === S.waterAdc() && S.pinAin(1) === S.knobAdc(),
        S.pinAin(0) + '/' + S.pinAin(1));
      S.activeBuzzer(0, 1);
      check('★ 打开蜂鸣器后状态为响', S.activeBuzzerOn(0) === true &&
        ZKB.state.devices.activeBuzzer.on === true);
      S.activeBuzzer(0, 0);
      check('★ 关闭蜂鸣器后状态为停', S.activeBuzzerOn(0) === false);
      S.pinOut(0, 1);
      check('★ 通用数字引脚写高电平也会让蜂鸣器响', S.activeBuzzerOn(0) === true);
      try { ZKB.SimEngine.stop(); } catch (e) { }
    }
  }

  /* ================= E. 舞台元素 / 参数卡 ================= */
  section('E. 舞台模式元素与参数卡');
  const specs = ZKB.Stage.paramSpecs();
  check('★ 水位 / 旋钮舞台元素有参数卡',
    !!specs.waterSensor && !!specs.knobPot &&
    specs.waterSensor.dev === 'water' && specs.knobPot.dev === 'knob');
  const sceneTxt = fs.readFileSync(path.join(ROOT, 'js', 'stage-scene.js'), 'utf8');
  check('★ 舞台元素库新增三种图形',
    /LIB\.waterSensor = \{/.test(sceneTxt) && /LIB\.knobPot = \{/.test(sceneTxt) &&
    /LIB\.activeBuzzerBox = \{/.test(sceneTxt));
  check('★ 蜂鸣器舞台元素会画声波 / 状态文字',
    /响 · 高电平/.test(sceneTxt) && /关闭 · 低电平/.test(sceneTxt));
  const stageTxt = fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8');
  check('★ 设备 → 舞台元素映射齐全',
    /water: 'waterSensor', knob: 'knobPot', activeBuzzer: 'activeBuzzerBox'/.test(stageTxt));

  /* ================= F. 官方参考程序导入 / 导出 ================= */
  section('F. 参考 .mxml 工程兼容');
  /* 开源仓库里不带 参考资料/，把三个官方示例拷到了 docs/reference/；
     两处都没有时用下面内嵌的同款 XML，保证测试在任意目录都能跑。 */
  const FALLBACK_XML = {
    '水位传感器.mxml': '<!--mPythonType:0-->\n<xml xmlns="https://developers.google.com/blockly/xml">\n' +
      '  <block type="mpython_bluebit_read_analog_WATER" id="w1" x="10" y="10">\n' +
      '    <value name="read_analog_P"><shadow type="read_analog_pin" id="w2">\n' +
      '      <field name="read_analog_pin">0</field></shadow></value>\n  </block>\n</xml>',
    '旋钮电位器.mxml': '<!--mPythonType:0-->\n<xml xmlns="https://developers.google.com/blockly/xml">\n' +
      '  <block type="mpython_bluebit_read_analog_RotateDimmer" id="k1" x="10" y="10">\n' +
      '    <value name="read_analog_P"><shadow type="read_analog_pin" id="k2">\n' +
      '      <field name="read_analog_pin">0</field></shadow></value>\n  </block>\n</xml>',
    '有源蜂鸣器.mxml': '<!--mPythonType:0-->\n<xml xmlns="https://developers.google.com/blockly/xml">\n' +
      '  <block type="LeDong_Active_buzzer_set_false" id="b1" x="10" y="10">\n' +
      '    <value name="set_digital_P"><shadow type="set_digital" id="b2">\n' +
      '      <field name="set_digital">0</field></shadow></value>\n' +
      '    <next><block type="LeDong_Active_buzzer_set_true" id="b3">\n' +
      '      <value name="set_digital_P"><shadow type="set_digital" id="b4">\n' +
      '        <field name="set_digital">0</field></shadow></value>\n' +
      '    </block></next>\n  </block>\n</xml>'
  };
  function rawOf(file) {
    const cands = [path.join(ROOT, '参考资料', '参考', file),
      path.join(ROOT, 'docs', 'reference', file)];
    for (let i = 0; i < cands.length; i++) {
      if (fs.existsSync(cands[i])) return fs.readFileSync(cands[i], 'utf8');
    }
    return FALLBACK_XML[file] || '';
  }
  function remap(file) {
    return P.remapTypes(P.parse(rawOf(file), file).xml);
  }
  const wOut = remap('水位传感器.mxml');
  const kOut = remap('旋钮电位器.mxml');
  const bOut = remap('有源蜂鸣器.mxml');
  check('★ 官方水位积木 → zk_water_read，引脚 P0 不丢',
    /type="zk_water_read"/.test(wOut) && /<field name="PIN">0<\/field>/.test(wOut), wOut.slice(0, 320));
  check('★ 官方旋钮积木 → zk_knob_read，引脚 P0 不丢',
    /type="zk_knob_read"/.test(kOut) && /<field name="PIN">0<\/field>/.test(kOut), kOut.slice(0, 320));
  check('★ 官方蜂鸣器两块 → 打开 / 关闭，引脚 P0 不丢',
    /type="zk_active_buzzer_on"/.test(bOut) && /type="zk_active_buzzer_off"/.test(bOut) &&
    (bOut.match(/<field name="PIN">0<\/field>/g) || []).length >= 2, bOut.slice(0, 400));
  check('★ 导入后不再残留官方 shadow 口名',
    !/read_analog_P|set_digital_P/.test(wOut + kOut + bOut));
  /* 载入 workspace 验证不会抛异常 */
  let loadOk = true, loadErr = '';
  try {
    [wOut, kOut, bOut].forEach(function (x) {
      const ws4 = new B.Workspace();
      B.Xml.domToWorkspace(B.utils.xml.textToDom('<xml>' + x.replace(/<\?xml[^>]*\?>/, '') + '</xml>'), ws4);
    });
  } catch (e) { loadOk = false; loadErr = String(e.message).slice(0, 200); }
  check('★ 三份参考工程可载入工作区', loadOk, loadErr);
  const exported = P.toMpythonTypes('<xml><block type="zk_water_read"><field name="PIN">0</field></block></xml>');
  check('★ 导出还原成官方 bluebit 类型 + 引脚 shadow',
    /type="mpython_bluebit_read_analog_WATER"/.test(exported) &&
    /<value name="read_analog_P">/.test(exported) &&
    /type="read_analog_pin"/.test(exported), exported.slice(0, 350));
  const exportedB = P.toMpythonTypes('<xml><block type="zk_active_buzzer_on"><field name="PIN">0</field></block></xml>');
  check('★ 蜂鸣器导出还原成官方 LeDong 类型 + set_digital shadow',
    /type="LeDong_Active_buzzer_set_true"/.test(exportedB) &&
    /<value name="set_digital_P">/.test(exportedB), exportedB.slice(0, 350));

  /* ================= G. 其它回归 ================= */
  section('G. 前几轮功能未受影响');
  check('★ 手机端仍无横屏引导弹窗', !doc.getElementById('rotate-tip'));
  check('★ 界面缩放接口仍在', typeof ZKB.setUiScale === 'function' &&
    typeof ZKB.autoFitUiScale === 'function');
  check('★ MQTT 输出积木与文本值块仍可用',
    !!B.Blocks['zk_mqtt_output'] && !!B.Blocks['zk_mqtt_msg'] && !!B.Blocks['text']);
  check('★ 已有模拟量设备（雨滴 / TDS / 溶解氧）未丢失',
    devList.some(d => d.id === 'rain') && devList.some(d => d.id === 'tds') &&
    devList.some(d => d.id === 'oxygen'));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
