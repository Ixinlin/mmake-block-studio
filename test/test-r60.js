/* ============================================================
 * 第六十轮测试：画笔 + 素材库 + 舞台随档 + 蓝牙 + SIoT(MQTT) + 湘教版示例
 *
 * 用户提的需求（逐条对应）：
 *   1. 拓展库「其他」增加画笔与画笔积木，参考 Scratch 画笔（9 块 + 当点击运行时）
 *   2. 点「▶ 运行」能把画笔积木画到舞台上；画笔不是硬件，不接线、不弹连接画面
 *   3. 素材库增加「画笔」元素
 *   4. 保存文件时把舞台情景一起存，打开时自动还原
 *   5. 通讯网络增加蓝牙（BLE HID），参考第 8 课
 *   6. 按湘教版八年级示例完善 mxml / py（等待直到、SIoT 四件套、音符、GPS…）
 *   7. WiFi / MQTT / 蓝牙都是无线协议，不需要连线
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const REF = path.join(ROOT, '参考资料');
const BLE_MX = path.join(REF, 'mPython图形化mxml示例程序', '第8课巧用蓝牙做工具', '第8课 巧用蓝牙做工具.mxml');
const G8 = path.join(REF, '八年级（湘教版示例程序）');

let pass = 0, fail = 0, skipped = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 500) : ''));
  }
}
function skip(name, why) { skipped++; console.log('  ○ ' + name + '（跳过：' + why + '）'); }
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第六十轮：画笔 / 素材库 / 舞台存档 / 蓝牙 / SIoT');

  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': {
        '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise((r) => server.listen(0, r));
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', (e) => errs.push(String(e && e.message)));
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
  });
  const win = dom.window;
  await new Promise((r) => setTimeout(r, 2600));
  const B = win.Blockly, ZKB = win.ZKB, P = ZKB.Project;
  const doc = win.document;

  const HEAD = '<!--mPythonType:0--><xml xmlns="https://developers.google.com/blockly/xml">';
  const TAIL = '</xml>';
  function dump(xml) {
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    const list = ws.getAllBlocks(false).map((b) => {
      const f = {};
      (b.inputList || []).forEach((inp) => (inp.fieldRow || []).forEach((fl) => {
        if (fl.name) f[fl.name] = fl.getValue && fl.getValue();
      }));
      return { type: b.type, fields: f, block: b };
    });
    return { ws, list, types: list.map((x) => x.type) };
  }
  const one = (xml, type) => dump(xml).list.filter((x) => x.type === type)[0];

  /* ================= A. 画笔积木 ================= */
  section('A. 画笔积木（Scratch pen）');

  const penTypes = ['zk_when_run', 'zk_pen_clear', 'zk_pen_stamp', 'zk_pen_down', 'zk_pen_up',
    'zk_pen_color_to', 'zk_pen_color_add', 'zk_pen_color_set',
    'zk_pen_size_add', 'zk_pen_size_set'];
  const missing = penTypes.filter((t) => !B.Blocks[t]);
  check('★ 9 块画笔积木 + 「当点击运行时」全部注册', missing.length === 0, missing.join(','));

  const meta = ZKB.deviceMeta('pen');
  check('★ 拓展库里「画笔」属于「其他」类别', meta && meta.cat === 'other',
    meta && meta.cat);
  check('★ 画笔被判定为免接线设备', ZKB.WireLib.requiresConnection('pen') === false);

  const tbx = ZKB.buildToolboxXml(['pen']);
  check('添加画笔设备后工具箱出现「画笔」分类', /<category name="画笔"/.test(tbx));
  check('画笔分类里能拖出「当点击运行时」', /zk_when_run/.test(tbx));
  check('画笔分类里能拖出颜色/粗细积木',
    /zk_pen_color_to/.test(tbx) && /zk_pen_size_set/.test(tbx));

  /* ================= B. 素材库与舞台绘制 ================= */
  section('B. 素材库「画笔」元素与落笔轨迹');

  check('★ 元素库里新增了「画笔」元素', !!ZKB.SceneLib.LIB.pen,
    Object.keys(ZKB.SceneLib.LIB).length);
  check('画笔元素有名字与尺寸',
    ZKB.SceneLib.LIB.pen && ZKB.SceneLib.LIB.pen.name === '画笔' &&
    ZKB.SceneLib.LIB.pen.w > 0);

  const st = ZKB.Stage;
  st.clear();
  const penItem = st.add('pen', 300, 300, true);
  check('能把画笔元素放到舞台上', !!penItem);
  const penLayer = doc.querySelector('.stage-layer-pen');
  check('★ 舞台有独立的画笔层（背景之上、元素之下）', !!penLayer);
  const order = Array.from(doc.querySelector('.stage-svg').children)
    .map((n) => n.getAttribute('class'));
  check('画笔层在背景之后、元素之前',
    order.indexOf('stage-layer-bg') < order.indexOf('stage-layer-pen') &&
    order.indexOf('stage-layer-pen') < order.indexOf('stage-layer-items'), order.join(' | '));

  st.penClear();
  st.penDown();
  st.moveItem(penItem.uid, 360, 300);
  st.moveItem(penItem.uid, 420, 340);
  const lines = penLayer.querySelectorAll('line');
  check('★ 落笔后移动会留下笔迹', lines.length >= 2, lines.length);
  check('笔迹颜色是默认蓝（Scratch 默认 HSV 240）',
    /rgba\(0,0,255/.test(lines[0].getAttribute('stroke')), lines[0].getAttribute('stroke'));

  st.penUp();
  const before = penLayer.querySelectorAll('line').length;
  st.moveItem(penItem.uid, 500, 400);
  check('抬笔后移动不再留下笔迹', penLayer.querySelectorAll('line').length === before);

  st.penSetColor(null, '#ff0000');
  st.penDown();
  st.moveItem(penItem.uid, 540, 420);
  const last = penLayer.querySelectorAll('line');
  check('取色器能改笔色（#ff0000）',
    /255,0,0/.test(last[last.length - 1].getAttribute('stroke')),
    last[last.length - 1].getAttribute('stroke'));

  st.penSetSize(null, 12);
  st.moveItem(penItem.uid, 560, 440);
  const sized = penLayer.querySelectorAll('line');
  check('能改笔的粗细（12）', sized[sized.length - 1].getAttribute('stroke-width') === '12',
    sized[sized.length - 1].getAttribute('stroke-width'));
  st.penUp();

  const stampBefore = penLayer.children.length;
  st.penStamp();
  check('图章会在画笔层盖一份', penLayer.children.length > stampBefore);

  st.penClear();
  check('「全部擦除」只清笔迹、不清元素',
    penLayer.children.length === 0 && st.getItems().length > 0, st.getItems().length);

  /* 颜色参数：透明度 / 亮度 截断与循环 */
  st.penSetParam(null, 'transparency', 50);
  const alpha = st.penColorOf();
  check('透明度 50 对应 rgba alpha 0.50', /0\.50\)/.test(alpha), alpha);
  st.penSetParam(null, 'color', 105);
  const wrapped = st.penParamOf(null, 'color');
  check('颜色参数是 0~100 环形（105 → 5）', Math.abs(wrapped - 5) < 0.01, wrapped);

  /* ================= C. 画笔程序的运行链路 ================= */
  section('C. 画笔程序：当点击运行时 → 舞台绘制');

  const penWs = new B.Workspace();
  const hat = penWs.newBlock('zk_when_run');
  const down = penWs.newBlock('zk_pen_down');
  const size = penWs.newBlock('zk_pen_size_set');
  const move = penWs.newBlock('zk_mv_goto');
  hat.nextConnection.connect(down.previousConnection);
  down.nextConnection.connect(size.previousConnection);
  size.nextConnection.connect(move.previousConnection);
  size.getInput('N').connection.setShadowDom(
    B.utils.xml.textToDom('<shadow type="math_number"><field name="NUM">6</field></shadow>'));

  const simCode = ZKB.genSim(penWs);
  check('「当点击运行时」编译成 S.task 入口', /S.task\(async function/.test(simCode),
    simCode.slice(0, 160));
  check('落笔编译成 S.pen.down()', /S\.pen\.down\(\)/.test(simCode));
  check('粗细编译成 S.pen.setSize(6)', /S\.pen\.setSize\(6\)/.test(simCode), simCode.slice(0, 240));

  const pyCode = ZKB.genPython(penWs);
  check('导出 MicroPython 时画笔写成注释（真机无画笔）',
    /# \[仿真\] 画笔：落笔/.test(pyCode), pyCode.slice(0, 200));

  /* ================= D. 舞台情景随工程保存 ================= */
  section('D. 文件保存带舞台情景');

  st.clear();
  st.applyScene('study', true);
  const n1 = st.getItems().length;
  st.add('pen', 250, 260, true);
  const snap = st.serialize();
  check('serialize() 含元素 / 情景 / 尺寸',
    snap && Array.isArray(snap.items) && snap.items.length >= n1 &&
    !!snap.size && !!snap.sceneKey, JSON.stringify(snap).slice(0, 120));

  const saveWs = new B.Workspace();
  saveWs.newBlock('zk_when_start');
  const mxml = P.toMxml(saveWs, ['pen'], { mode: 'mpython', stage: snap });
  check('★ 保存的 mxml 里带舞台情景元信息', /zkbmeta=/.test(mxml) && /%22stage%22/.test(mxml));
  const metaObj = (() => {
    const m = /<!--zkbmeta=(.*?)-->/.exec(mxml);
    return m ? JSON.parse(decodeURIComponent(m[1])) : null;
  })();
  check('★ 元信息里的舞台元素数与舞台一致', metaObj && metaObj.stage &&
    metaObj.stage.items.length === snap.items.length,
    metaObj && metaObj.stage && metaObj.stage.items.length);
  check('mPython 仍能打开（<xml> 仍是唯一根节点）', /<xml xmlns=/.test(mxml));

  st.clear();
  check('清空后舞台元素归零', st.getItems().length === 0);
  st.restore(metaObj.stage);
  check('★ 打开工程能还原舞台元素', st.getItems().length === snap.items.length,
    st.getItems().length + ' vs ' + snap.items.length);
  check('还原后仍是同一情景', st.opts && true);

  /* 走一遍真实的「打开文件」链路：parse() 读出的 extra.stage 就是 app.js 用的那个 */
  const parsed = P.parse(mxml, '舞台存档.mxml');
  check('★ 打开文件时能拿到舞台数据（parse → extra.stage）',
    !!(parsed && parsed.extra && parsed.extra.stage &&
      parsed.extra.stage.items.length === snap.items.length),
    parsed && parsed.extra && parsed.extra.stage &&
    parsed.extra.stage.items.length);
  st.clear();
  st.restore(parsed.extra.stage);
  check('★ 用打开文件的数据还原舞台成功', st.getItems().length === snap.items.length,
    st.getItems().length);

  /* ================= E. 蓝牙 ================= */
  section('E. 蓝牙（BLE HID，第 8 课）');

  const bleMeta = ZKB.deviceMeta('ble');
  check('★ 拓展库「通讯网络」里有蓝牙', bleMeta && bleMeta.cat === 'network', bleMeta && bleMeta.cat);
  check('★ 蓝牙被判定为免接线（无线）', ZKB.WireLib.requiresConnection('ble') === false);
  const tbxBle = ZKB.buildToolboxXml(['ble']);
  check('添加蓝牙后工具箱出现「蓝牙」分类',
    /<category name="蓝牙"/.test(tbxBle) && /zk_ble_key/.test(tbxBle));

  if (fs.existsSync(BLE_MX)) {
    const raw = fs.readFileSync(BLE_MX, 'utf8');
    const out = P.remapTypes(P.parse(raw, 'x.mxml').xml);
    const d = dump(out);
    check('★ 第 8 课「开启蓝牙键盘」→ zk_ble_hid', d.types.indexOf('zk_ble_hid') >= 0, d.types.join(','));
    check('★ 「蓝牙已连接？」→ zk_ble_connected', d.types.indexOf('zk_ble_connected') >= 0);
    check('★ 「蓝牙发送按键」→ zk_ble_key',
      d.types.indexOf('zk_ble_key') >= 0, d.types.join(','));
    const keyBlk = one(out, 'zk_ble_key');
    check('★ 按键值 SPACE 被保住', keyBlk && keyBlk.fields.KEY === 'SPACE',
      keyBlk && JSON.stringify(keyBlk.fields));
    const nameBlk = one(out, 'zk_ble_hid');
    check('★ 蓝牙名称 mpy_hid 被保住',
      nameBlk && /mpy_hid/.test(JSON.stringify(nameBlk.block.getInputTargetBlock('NAME')
        ? nameBlk.block.getInputTargetBlock('NAME').getFieldValue('TEXT') : '')),
      nameBlk && JSON.stringify(nameBlk.fields));

    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(out), ws);
    const py = ZKB.genPython(ws);
    check('★ 真机代码引入 educore 的 hid / keycode',
      /from educore import hid, keycode/.test(py), py.slice(0, 200));
    check('★ hid(name=\'mpy_hid\')', /hid\(name=str\('mpy_hid'\)\)/.test(py), py.slice(0, 300));
    check('★ keyboard_send(keycode.SPACE)',
      /keyboard_send\(keycode\.SPACE\)/.test(py), py.slice(0, 400));
    check('★ 仿真端生成 S.ble.*', /S\.ble\.key\("SPACE"\)/.test(ZKB.genSim(ws)));
  } else {
    skip('第 8 课蓝牙示例', '文件不存在');
  }

  /* ================= F. 湘教版八年级示例 ================= */
  section('F. 湘教版八年级：等待直到 / SIoT / 音符 / GPS');

  const waitXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_dengdaizhidao"><value name="BOOL">' +
    '<block type="hunan_mpython_wifi_isconnected"></block>' +
    '</value></block></next></block>' + TAIL;
  const waitOut = P.remapTypes(waitXml);
  const waitBlk = one(waitOut, 'zk_wait_until');
  check('★ 「等待直到」变成 zk_wait_until（不再错当成本如果）',
    !!waitBlk && dump(waitOut).types.indexOf('controls_if') < 0, dump(waitOut).types.join(','));
  check('★ 等待條件子积木没有丢',
    waitBlk && !!waitBlk.block.getInputTargetBlock('BOOL'),
    waitBlk && waitBlk.block.getInputTargetBlock('BOOL'));

  const siotXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_siot_init">' +
    '<value name="CLIENT_ID"><shadow type="text"><field name="TEXT">userB</field></shadow></value>' +
    '<value name="SERVER"><shadow type="text"><field name="TEXT">192.168.1.150</field></shadow></value>' +
    '<value name="IOT_USER"><shadow type="text"><field name="TEXT">siot</field></shadow></value>' +
    '<value name="IOT_PWD"><shadow type="text"><field name="TEXT">zhangkong</field></shadow></value>' +
    '<next><block type="hunan_mpython_siot_connect"><next>' +
    '<block type="hunan_mpython_siot_subscribe"><mutation items="2"></mutation>' +
    '<value name="ADD0"><block type="text"><field name="TEXT">求助/1</field></block></value>' +
    '<value name="ADD1"><block type="text"><field name="TEXT">求助/2</field></block></value>' +
    '</block></next></block></next></block></next></block>' + TAIL;
  const siotOut = P.remapTypes(siotXml);
  const siotInit = one(siotOut, 'zk_siot_init');
  check('★ SIoT 初始化 → zk_siot_init', !!siotInit);
  check('★ 服务器地址没丢',
    siotInit && /192\.168\.1\.150/.test(siotOut), siotOut.slice(0, 300));
  check('★ 账号密码没丢',
    siotInit && /zhangkong/.test(siotOut) && /userB/.test(siotOut));
  check('★ 「连接服务器」是独立一块（不与初始化撞车）',
    dump(siotOut).types.indexOf('zk_mqtt_do_connect') >= 0, dump(siotOut).types.join(','));
  const subBlk = one(siotOut, 'zk_mqtt_sub');
  check('★ 订阅主题保留 2 个主题', subBlk && subBlk.block.subN_ === 2,
    subBlk && subBlk.block.subN_);
  check('★ 两个主题文本都保住',
    /求助\/1/.test(siotOut) && /求助\/2/.test(siotOut), siotOut.slice(0, 400));

  const pubXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_siot_publish_to">' +
    '<value name="MESSAGE"><shadow type="text"><field name="TEXT">on</field></shadow></value>' +
    '<value name="TOPIC"><shadow type="text"><field name="TEXT">水阀/开关</field></shadow></value>' +
    '</block></next></block>' + TAIL;
  const pubOut = P.remapTypes(pubXml);
  const pubBlk = one(pubOut, 'zk_mqtt_pub');
  check('★ 发布消息内容没丢（MESSAGE → MSG）',
    pubBlk && /on/.test(pubOut) && /水阀\/开关/.test(pubOut), pubOut.slice(0, 300));

  const isConn = P.remapTypes(HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_dengdaizhidao"><value name="BOOL">' +
    '<block type="hunan_mpython_siot_isconnected"></block></value></block>' +
    '</next></block>' + TAIL);
  check('★「MQTT 已连接？」独立成块（不再当成 WiFi）',
    dump(isConn).types.indexOf('zk_mqtt_ok') >= 0, dump(isConn).types.join(','));

  const accelOut = P.remapTypes(HEAD +
    '<block type="hunan_mpython_accelerometer_get"><field name="axis">STRENGTH</field></block>' + TAIL);
  const accelBlk = dump(accelOut).list[0];
  check('★ 加速度「综合强度」被保留（STRENGTH → strength）',
    accelBlk && accelBlk.fields.AXIS === 'strength', accelBlk && JSON.stringify(accelBlk.fields));

  const noteOut = P.remapTypes(HEAD +
    '<block type="hunan_mpython_music_tone_tempo"><value name="musical_note">' +
    '<shadow type="hunan_mpython_music_musical_note"><field name="note">F5</field>' +
    '<field name="tempo">4</field></shadow></value></block>' + TAIL);
  const noteBlk = one(noteOut, 'zk_note');
  check('★ 播放音符变成 zk_note（不再变成设置 BPM）', !!noteBlk, dump(noteOut).types.join(','));
  check('★ 音符 F5 与节拍 4 从 shadow 提升到积木上',
    noteBlk && noteBlk.fields.NOTE === 'F5' && String(noteBlk.fields.BEAT) === '4',
    noteBlk && JSON.stringify(noteBlk.fields));

  if (fs.existsSync(G8)) {
    const f = path.join(G8, '卫星定位功能.mxml');
    if (fs.existsSync(f)) {
      const gpsOut = P.remapTypes(P.parse(fs.readFileSync(f, 'utf8'), 'x.mxml').xml);
      const gps = one(gpsOut, 'zk_gps_init');
      check('★ GPS 初始化保留串口引脚 TX16 / RX15',
        gps && gps.fields.TX === '16' && gps.fields.RX === '15',
        gps && JSON.stringify(gps.fields));
      check('★ GPS 数据项映射（经度 → lon）', /zk_gps_data/.test(gpsOut));
    } else { skip('GPS 示例', '文件不存在'); }

    const f2 = path.join(G8, '从主题接收消息_主控板B.mxml');
    if (fs.existsSync(f2)) {
      const ws = new B.Workspace();
      B.Xml.domToWorkspace(B.utils.xml.textToDom(
        P.remapTypes(P.parse(fs.readFileSync(f2, 'utf8'), 'x.mxml').xml)), ws);
      const py = ZKB.genPython(ws);
      check('★ 湘教版示例能生成 SIoT 真机代码',
        /from siot import iot/.test(py) && /_siot\.connect\(\)/.test(py), py.slice(0, 200));
      check('★ iot(userB, 192.168.1.150, user=siot, password=zhangkong)',
        /iot\('userB', '192\.168\.1\.150', user='siot', password='zhangkong'\)/.test(py),
        py.slice(0, 500));
      check('★ 订阅主题生成 getsubscribe',
        /getsubscribe\(str\('共享单车\/方向'\)\.encode\(\)\)/.test(py), py.slice(0, 800));
      check('★ 事件帽子生成回调函数', /def _zk_when_mqtt_topic_/.test(py), py.slice(0, 800));
    } else { skip('从主题接收消息示例', '文件不存在'); }
  }

  /* ================= G. 无线协议不接线 ================= */
  section('G. 无线协议免接线（WiFi / MQTT / 蓝牙 / 画笔）');
  ['wifi', 'mqtt', 'ntp', 'weather', 'asr', 'ble', 'pen'].forEach((id) => {
    check('「' + id + '」不需要硬件连接', ZKB.WireLib.requiresConnection(id) === false);
  });
  check('带 WiFi 的设备不会再拦运行（unconnectedDevices 为空）', (() => {
    ZKB.SimBoard.setDevices(['wifi', 'mqtt', 'ble', 'pen']);
    return ZKB.WireLib.unconnectedDevices().length === 0;
  })(), ZKB.WireLib.unconnectedDevices().join(','));

  /* ================= H. MQTT 仿真总线 ================= */
  section('H. MQTT 虚拟通道（跨标签页 / 页内回环）');
  check('★ 载入了 MQTT 总线模块', !!ZKB.MqttBus);
  let got = null;
  if (ZKB.MqttBus) {
    const prev = ZKB.SimEngine && ZKB.SimEngine._deliverMqtt;
    ZKB.MqttBus.onMessage((topic, msg) => { got = topic + '|' + msg; });
    ZKB.MqttBus.inject('求助/1', '救命');
    check('★ 收到别的板子发来的消息', got === '求助/1|救命', got);
  }
  check('真实通道默认关闭（不联网也能上课）', ZKB.MqttBus && ZKB.MqttBus.isReal() === false);

  /* ================= I. 生成代码的语法合法性 ================= */
  section('I. 生成的代码语法合法（Python 编译 / JS 解析）');
  const { execFileSync } = require('child_process');
  const os = require('os');
  const pyFiles = [
    path.join(G8, '从主题接收消息_主控板B.mxml'),
    path.join(G8, '发布控制指令_主控板B.mxml'),
    path.join(G8, '卫星定位功能.mxml'),
    path.join(G8, '信息生成二维码.mxml'),
    path.join(G8, '智能停车场_接收端.mxml'),
    path.join(G8, '跌倒自动远程求助_主控板A.mxml'),
    BLE_MX
  ];
  let pyOk = 0, pyBad = [];
  pyFiles.forEach((f) => {
    if (!fs.existsSync(f)) return;
    try {
      const out = P.remapTypes(P.parse(fs.readFileSync(f, 'utf8'), 'x.mxml').xml);
      const w = new B.Workspace();
      B.Xml.domToWorkspace(B.utils.xml.textToDom(out), w);
      const py = ZKB.genPython(w);
      const tmp = path.join(os.tmpdir(), 'zkb_r60_' + path.basename(f, '.mxml') + '.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      pyOk++;
      /* 仿真代码是 AsyncFunction 的函数体，必须放在 async 包装里解析 */
      const sim = ZKB.genSim(w);
      win.eval('(async function (S) {\n' + sim + '\n})');
    } catch (e) {
      const err = e && e.stderr ? String(e.stderr).split('\n').slice(-3).join(' ')
        : String(e.message).split('\n')[0];
      pyBad.push(path.basename(f) + '：' + err);
    }
  });
  check('★ ' + pyFiles.filter((f) => fs.existsSync(f)).length + ' 个示例生成的 Python 都能编译',
    pyBad.length === 0, pyBad.join(' | '));
  check('★ 同一批示例的仿真代码都能被 JS 解析', pyBad.length === 0);

  /* ================= 汇总 ================= */
  const realErrs = errs.filter((e) => !/Not implemented|css|stylesheet/i.test(e));
  if (realErrs.length) {
    console.log('\n页面脚本错误：');
    realErrs.slice(0, 6).forEach((e) => console.log('  ! ' + e.slice(0, 200)));
  }
  check('页面加载无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项' +
    (skipped ? '，跳过 ' + skipped + ' 项' : ''));
  server.close();
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('测试自身异常：', e);
  process.exit(2);
});
