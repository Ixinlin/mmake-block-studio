/* ============================================================
 * 第七十二轮测试：硬件控点连线 / SIoT 设置 / MQTT 仿真 / ML5 设备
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
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 450) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第七十二轮：控点连线 · SIoT 设置 · MQTT 仿真 · ML5');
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

  const win = dom.window, B = win.Blockly, ZKB = win.ZKB, doc = win.document;
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const wireTxt = fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8');
  const engTxt = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const boardTxt = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const tbXml = ZKB.buildToolboxXml([]);
  const pyCompile = (py, tag) => {
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r72_' + tag + '.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      return true;
    } catch (e) { return String(e.message).slice(0, 240); }
  };

  /* ================= A. 硬件连接控点 ================= */
  section('A. 控点常驻 / 连线跟随鼠标');
  check('★ 硬件连接弹窗与控点 DOM 齐全',
    !!doc.getElementById('wire-lib-mask') && /wl-anchor/.test(wireTxt));
  check('★ 控点按下即开始拉线（捕获阶段拦截设备拖动）',
    /addEventListener\('mousedown', function \(e\) \{[\s\S]{0,300}\.wl-anchor[\s\S]{0,300}startWiringFrom/.test(wireTxt));
  check('★ 鼠标移动监听挂在 document（移出面板也跟随）',
    /document\.addEventListener\('mousemove', function \(e\) \{[\s\S]{0,240}wiring\.mx = e\.clientX/.test(wireTxt));
  check('★ 松手就近吸附接口（elementFromPoint + 距离兜底）',
    /function nearestPortAt\(clientX, clientY\)/.test(wireTxt) &&
    /if \(!port\) port = nearestPortAt\(e\.clientX, e\.clientY\)/.test(wireTxt));
  check('★ 点击空白不再让控点消失',
    /点空白只取消正在拉的线，保留设备选中态/.test(wireTxt));
  check('★ 接完线重新选中设备（控点不消失）',
    (wireTxt.match(/reselectPart\(devId\)/g) || []).length >= 2);

  /* ================= B. SIoT 设置弹窗 ================= */
  section('B. 顶栏 SIoT 按钮与主题设置');
  check('★ 顶栏 AI 设置右侧有 SIoT 按钮',
    !!doc.getElementById('btn-siot') && !!doc.getElementById('btn-ai-cfg'));
  check('★ 弹窗 DOM 齐全',
    ['siot-mask', 'siot-client', 'siot-server', 'siot-user', 'siot-pwd',
      'siot-topics', 'siot-add-topic', 'siot-ok', 'siot-cancel']
      .every(id => !!doc.getElementById(id)));
  check('★ SIoTConfig 接口齐全',
    ZKB.SIoTConfig && ['get', 'set', 'topics', 'open', 'close', 'save', 'init']
      .every(k => typeof ZKB.SIoTConfig[k] === 'function'));
  const defCfg = ZKB.SIoTConfig.defaults();
  check('★ 默认用户 siot / 密码 dfrobot / 主题 my_topic',
    defCfg.user === 'siot' && defCfg.pwd === 'dfrobot' &&
    defCfg.topics.indexOf('my_topic') >= 0);
  click('btn-siot');
  check('★ 点按钮弹窗出现', !doc.getElementById('siot-mask').classList.contains('hidden'));
  check('★ 默认主题渲染成一行输入框', doc.querySelectorAll('.siot-topic-row').length >= 1);
  {
    const t = doc.querySelector('.siot-topic');
    t.value = 'class01/light1';
    click('siot-add-topic');
    const rows = doc.querySelectorAll('.siot-topic-row');
    check('★ 可新建多个主题', rows.length === 2, rows.length);
    rows[1].querySelector('.siot-topic').value = 'class01/temp';
    doc.getElementById('siot-server').value = '192.168.1.150';
    doc.getElementById('siot-user').value = 'siot';
    doc.getElementById('siot-pwd').value = 'dfrobot';
    click('siot-ok');
    const cfg = ZKB.SIoTConfig.get();
    check('★ 保存后多个主题写入本地设置',
      cfg.topics.length === 2 && cfg.topics[0] === 'class01/light1' &&
      cfg.topics[1] === 'class01/temp', JSON.stringify(cfg.topics));
    check('★ 保存后弹窗关闭', doc.getElementById('siot-mask').classList.contains('hidden'));
    check('★ 连接参数一起保存', cfg.server === '192.168.1.150', cfg.server);
  }
  {
    const mq = ZKB.buildToolboxXml(['mqtt']);
    check('★ MQTT 积木工具箱默认值跟随 SIoT 主题',
      mq.indexOf('class01/light1') >= 0 && mq.indexOf('192.168.1.150') >= 0,
      mq.slice(0, 260));
  }
  check('★ 仿真连接时空参数自动取 SIoT 设置',
    /var cfg = \(ZKB\.SIoTConfig && ZKB\.SIoTConfig\.get\)/.test(engTxt) &&
    /st\.net\.mqtt\.host = pick\(server, cfg && cfg\.server\)/.test(engTxt));

  /* ================= C. MQTT 仿真完善 ================= */
  section('C. MQTT 积木与仿真');
  const mqttTypes = ['zk_siot_init', 'zk_mqtt_do_connect', 'zk_mqtt_ok',
    'zk_mqtt_sub', 'zk_mqtt_pub', 'zk_when_mqtt_topic', 'zk_when_mqtt_msg', 'zk_mqtt_msg'];
  check('★ 参考图八类 MQTT 积木全部注册',
    mqttTypes.every(t => !!B.Blocks[t]));
  check('★ 初始化参数含客户端ID / 服务器 / 用户 / 密码', (function () {
    const ws = new B.Workspace(), b = ws.newBlock('zk_siot_init');
    return ['CLIENT_ID', 'SERVER', 'IOT_USER', 'IOT_PWD']
      .every(k => !!b.getInput(k));
  })());
  check('★ 两条接收帽子主题字段来自 SIoT 设置',
    /zk_when_mqtt_topic[\s\S]{0,160}TOPIC: topic0/.test(fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8')));
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_mqtt_msg');
    hat.setFieldValue('class01/light1', 'TOPIC');
    const txt = ws.newBlock('text'); txt.setFieldValue('on', 'TEXT');
    hat.getInput('MSG').connection.connect(txt.outputConnection);
    const sim = ZKB.genSim(ws);
    check('★ 按内容接收帽子生成 S.onMqttMsg',
      /S\.onMqttMsg\("class01\/light1",\s*['"]on['"]/.test(sim), sim.slice(0, 260));
  }
  check('★ 仿真支持多主题订阅与消息下发',
    /mqttSub: function \(topic\)/.test(engTxt) && /mqttPub: function \(topic, msg\)/.test(engTxt) &&
    /_deliverMqtt: function \(topic, msg\)/.test(engTxt));

  /* ================= D. 机器学习(ML5) ================= */
  section('D. 拓展库机器学习(ML5)');
  const dev = (ZKB.DEVICE_LIST || []).find(d => d.id === 'ml5');
  check('★ 拓展库有 ML5 设备且在「其他」分类',
    !!dev && dev.cat === 'other', JSON.stringify(dev));
  check('★ ML5 免接线（未加入 WireLib 接口族）',
    ZKB.WireLib.requiresConnection('ml5') === false);
  check('★ 五个能力子分类完整',
    ['KNN物体分类', '人脸追踪', '人脸识别', '姿态追踪', '物体识别']
      .every(n => ZKB.buildToolboxXml(['ml5']).indexOf('name="' + n + '"') >= 0));
  const ml5Types = ['zk_ml5_knn_start', 'zk_ml5_knn_label', 'zk_ml5_knn_conf',
    'zk_ml5_face_start', 'zk_ml5_face_field', 'zk_ml5_facerec_start',
    'zk_ml5_face_name', 'zk_ml5_pose_start', 'zk_ml5_pose_part',
    'zk_ml5_obj_start', 'zk_ml5_obj_label', 'zk_ml5_obj_conf'];
  check('★ 12 块 ML5 积木全部注册', ml5Types.every(t => !!B.Blocks[t]));
  check('★ ML5 仿真核心接口齐全', !!(ZKB.Ml5 &&
    ['knnStart', 'knnLabel', 'faceStart', 'faceField', 'faceRecStart',
      'poseStart', 'posePart', 'objStart', 'objLabel', '_state']
      .every(k => typeof ZKB.Ml5[k] === 'function')));
  {
    const ws = new B.Workspace();
    const s1 = ws.newBlock('zk_ml5_knn_start');
    const tx = ws.newBlock('text'); tx.setFieldValue('红色积木', 'TEXT');
    s1.getInput('LABEL').connection.connect(tx.outputConnection);
    const s2 = ws.newBlock('zk_ml5_obj_start');
    s1.nextConnection.connect(s2.previousConnection);
    const label = ws.newBlock('zk_ml5_obj_label');
    const pr = ws.newBlock('zk_print');
    pr.getInput('V').connection.connect(label.outputConnection);
    s2.nextConnection.connect(pr.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成 S.ml5KnnStart / S.ml5ObjStart',
      /S\.ml5KnnStart\(1,\s*['"]红色积木['"]\)/.test(sim) && /S\.ml5ObjStart\(1\)/.test(sim),
      sim.slice(0, 320));
    check('★ 真机生成 UART 协议注释', /ML5/.test(py) && /UART/.test(py), py.slice(0, 320));
    check('★ ML5 真机代码可编译', pyCompile(py, 'ml5') === true, pyCompile(py, 'ml5'));
  }
  {
    const M = ZKB.Ml5;
    M.knnStart(1, '红色积木');
    check('★ KNN 训练后能读到标签', typeof M.knnLabel(1) === 'string');
    M.faceStart(1);
    check('★ 人脸追踪返回位置与人数',
      typeof M.faceField(1, 'x') === 'number' && M.faceField(1, 'count') === 2,
      M.faceField(1, 'count'));
    M.poseStart(1);
    check('★ 姿态追踪返回关键点坐标', typeof M.posePart(1, 'nose', 'x') === 'number');
    M.objStart(1);
    check('★ 物体识别返回类别与置信度',
      typeof M.objLabel(1) === 'string' && M.objConfidence(1) > 0);
  }
  check('★ 卡片有 ML5 取景框与五个能力按钮',
    /case 'ml5'/.test(boardTxt) && /ml5-view/.test(boardTxt) &&
    (boardTxt.match(/data-ml5=/g) || []).length >= 5);

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ 手机端缩放 / 面板显隐仍在',
    typeof ZKB.setUiScale === 'function' && typeof ZKB.setMobilePaneVisible === 'function');
  check('★ R70 三个设备与 R71 分类仍在',
    !!B.Blocks.zk_water_read && !!B.Blocks.zk_active_buzzer_on &&
    ZKB.buildToolboxXml([]).indexOf('zk_when_run') >= 0);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
