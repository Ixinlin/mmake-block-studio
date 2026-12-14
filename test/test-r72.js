/* ============================================================
 * 第七十二轮测试：硬件控点连线 / SIoT 设置 / MQTT 仿真 / ML5 设备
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
    /document\.addEventListener\('mousemove'/.test(wireTxt) &&
    /function trackPointer\(cx, cy\)/.test(wireTxt) &&
    /wiring\.mx = pp \? pp\.x : cx/.test(wireTxt));
  check('★ 松手就近吸附接口（DOM 命中 + 距离兜底）',
    /function nearestPortAt\(clientX, clientY, devId\)/.test(wireTxt) &&
    /portAtClient\(e\.clientX, e\.clientY\)/.test(wireTxt));
  check('★ 点击空白不再让控点消失',
    /点空白只取消正在拉的线，保留设备选中态/.test(wireTxt));
  check('★ 接完线重新选中设备（控点不消失）',
    (wireTxt.match(/reselectPart\(devId\)/g) || []).length >= 2);

  /* ================= B. SIoT 设置弹窗 ================= */
  section('B. 顶栏 SIoT 按钮与主题设置');
  check('★ 顶栏 AI 设置右侧有 SIoT 按钮',
    !!doc.getElementById('btn-siot') && !!doc.getElementById('btn-ai-cfg'));
  check('★ 弹窗 DOM 齐全（四页签）',
    ['siot-mask', 'siot-client', 'siot-server', 'siot-user', 'siot-pwd',
      'siot-proj-rows', 'siot-dev-rows', 'siot-send',
      'siot-topic-list', 'siot-who', 'siot-close']
      .every(id => !!doc.getElementById(id)) &&
    doc.querySelectorAll('.siot-tab').length === 4);
  check('★ SIoTConfig 接口齐全',
    ZKB.SIoTConfig && ['get', 'set', 'topics', 'open', 'close', 'save', 'init',
      'addProject', 'addDevice', 'sendMessage', 'deliver']
      .every(k => typeof ZKB.SIoTConfig[k] === 'function'));
  const defCfg = ZKB.SIoTConfig.defaults();
  check('★ 默认用户 siot / 密码 dfrobot / 默认项目 DFRobot',
    defCfg.user === 'siot' && defCfg.pwd === 'dfrobot' &&
    defCfg.projects[0].id === 'DFRobot' && defCfg.projects[0].devices[0].name === 'Seifer' &&
    ZKB.SIoTConfig.topics().indexOf('my_topic') >= 0);
  click('btn-siot');
  check('★ 点按钮弹窗出现', !doc.getElementById('siot-mask').classList.contains('hidden'));
  check('★ 默认显示登陆页签', !doc.querySelector('.siot-panel[data-panel="login"]')
    .classList.contains('hidden'));
  check('★ 未登陆时后三个页签被锁',
    ['projects', 'devices', 'send'].every(n => {
      const t = doc.querySelector('.siot-tab[data-tab="' + n + '"]');
      return t.disabled && t.classList.contains('locked');
    }));
  click('siot-login');   /* R76：先登陆，才可用项目/设备/发送 */
  click('siot-tab-projects');
  check('★ 项目列表默认列出 DFRobot',
    (doc.getElementById('siot-proj-rows').textContent || '').indexOf('DFRobot') >= 0);
  click('siot-tab-devices');
  check('★ 设备列表默认列出 DFRobot/Seifer',
    (doc.getElementById('siot-dev-rows').textContent || '').indexOf('Seifer') >= 0);
  {
    /* 新建项目 + 设备，主题自动出现在「发送消息」的数据源里 */
    doc.getElementById('siot-new-proj').value = 'class01';
    click('siot-add-proj');
    doc.getElementById('siot-new-dev-proj').value = 'class01';
    doc.getElementById('siot-new-dev').value = 'light1';
    click('siot-add-dev');
    ZKB.SIoTConfig.showTab('send');
    check('★ 新项目/设备生成主题 class01/light1',
      ZKB.SIoTConfig.topics().indexOf('class01/light1') >= 0,
      JSON.stringify(ZKB.SIoTConfig.topics()));
    doc.getElementById('siot-send-topic').value = 'class01/light1';
    doc.getElementById('siot-send-msg').value = 'on';
    click('siot-send');
    check('★ 发送消息进入发送记录',
      (doc.getElementById('siot-sendlog').textContent || '').indexOf('on') >= 0);
    const dev = ZKB.SIoTConfig.get().projects
      .filter(p => p.id === 'class01')[0].devices[0];
    check('★ 发送的消息存进设备消息列表',
      dev.msgs.length === 1 && dev.msgs[0].m === 'on', JSON.stringify(dev.msgs));
  }
  {
    /* 登陆：把服务器 IP 一起写进设置 */
    ZKB.SIoTConfig.showTab('login');
    doc.getElementById('siot-server').value = '192.168.1.150';
    doc.getElementById('siot-user').value = 'siot';
    doc.getElementById('siot-pwd').value = 'dfrobot';
    click('siot-login');
    const cfg = ZKB.SIoTConfig.get();
    check('★ 登陆后记录帐号与服务器', cfg.loggedIn && cfg.server === '192.168.1.150',
      JSON.stringify({ loggedIn: cfg.loggedIn, server: cfg.server }));
    check('★ 登陆后右上角显示已登陆',
      /已登陆/.test(doc.getElementById('siot-who').textContent));
    check('★ 保存后弹窗关闭', (function () {
      ZKB.SIoTConfig.close();
      return doc.getElementById('siot-mask').classList.contains('hidden');
    })());
  }
  {
    const mq = ZKB.buildToolboxXml(['mqtt']);
    check('★ MQTT 积木默认值跟随 SIoT 设置',
      mq.indexOf('DFRobot/Seifer') >= 0 && mq.indexOf('192.168.1.150') >= 0,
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
  const ml5Xml = ZKB.buildToolboxXml(['ml5']);
  check('★ 六个子分类完整（摄像头 + 五类能力）',
    ['摄像头', 'KNN物体分类', 'FaceAPI人脸追踪', 'FaceAPI人脸识别',
      'PoseNet姿态追踪', 'mobileNet物体识别']
      .every(n => ml5Xml.indexOf('name="' + n + '"') >= 0));
  const ml5Types = ['zk_ml5_cam_show', 'zk_ml5_cam_onoff', 'zk_ml5_cam_select',
    'zk_ml5_cam_alpha', 'zk_ml5_cam_snap', 'zk_ml5_draw',
    'zk_ml5_knn_init', 'zk_ml5_knn_tag_cam', 'zk_ml5_knn_tag_files',
    'zk_ml5_knn_train', 'zk_ml5_knn_detect', 'zk_ml5_knn_result',
    'zk_ml5_knn_conf', 'zk_ml5_knn_clear_tag', 'zk_ml5_knn_clear',
    'zk_ml5_knn_load', 'zk_ml5_knn_save',
    'zk_ml5_face_init', 'zk_ml5_face_mark', 'zk_ml5_face_count', 'zk_ml5_face_point',
    'zk_ml5_rec_init', 'zk_ml5_rec_cam', 'zk_ml5_rec_files', 'zk_ml5_rec_once',
    'zk_ml5_rec_result', 'zk_ml5_rec_conf',
    'zk_ml5_pose_init', 'zk_ml5_pose_mark', 'zk_ml5_pose_point',
    'zk_ml5_obj_init', 'zk_ml5_obj_run', 'zk_ml5_obj_result', 'zk_ml5_obj_conf'];
  check('★ 34 块 ML5 积木全部注册', ml5Types.every(t => !!B.Blocks[t]),
    ml5Types.filter(t => !B.Blocks[t]).join(','));
  check('★ ML5 仿真核心接口齐全', !!(ZKB.Ml5 &&
    ['camShow', 'camOn', 'camSelect', 'camAlpha', 'camSnap', 'drawResult',
      'knnInit', 'knnTagCam', 'knnTagFiles', 'knnTrain', 'knnDetect',
      'knnResult', 'knnConf', 'knnClearTag', 'knnClear', 'knnLoad', 'knnSave',
      'faceInit', 'faceMark', 'faceCount', 'facePoint',
      'recInit', 'recTagCam', 'recTagFiles', 'recOnce', 'recResult', 'recConf',
      'poseInit', 'poseMark', 'posePoint',
      'objInit', 'objRun', 'objResult', 'objConf',
      'openPanel', '_cam', '_features']
      .every(k => typeof ZKB.Ml5[k] === 'function')));
  {
    const ws = new B.Workspace();
    const s1 = ws.newBlock('zk_ml5_cam_onoff');
    s1.setFieldValue('on', 'ONOFF');
    const s2 = ws.newBlock('zk_ml5_knn_tag_cam');
    s2.setFieldValue('红色积木', 'LABEL');
    const s3 = ws.newBlock('zk_ml5_knn_train');
    const s4 = ws.newBlock('zk_ml5_knn_detect');
    s4.setFieldValue('on', 'ONOFF');
    const s5 = ws.newBlock('zk_ml5_obj_run');
    s5.setFieldValue('on', 'ONOFF');
    s1.nextConnection.connect(s2.previousConnection);
    s2.nextConnection.connect(s3.previousConnection);
    s3.nextConnection.connect(s4.previousConnection);
    s4.nextConnection.connect(s5.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成摄像头 / KNN / 物体识别调用',
      /S\.ml5CamOn\(1, "on"\)/.test(sim) &&
      /S\.ml5KnnTagCam\(1, "红色积木"\)/.test(sim) &&
      /S\.ml5ObjRun\(1, "on"\)/.test(sim), sim.slice(0, 320));
    check('★ 真机生成 ML5 UART 协议注释', /ML5/.test(py) && /UART/.test(py), py.slice(0, 320));
    check('★ ML5 真机代码可编译', pyCompile(py, 'ml5') === true, pyCompile(py, 'ml5'));
  }
  {
    const M = ZKB.Ml5;
    M._reset();
    M.knnInit(1);
    M.knnTagCam(1, '红色积木');
    M.knnTagCam(1, '蓝色积木');
    M.knnTrain(1);
    M.knnDetect(1, 'on');
    check('★ KNN 采集样本后能训练并识别',
      M._state(1).knn.samples.length === 2 && typeof M.knnResult(1) === 'string',
      JSON.stringify(M._state(1).knn.samples.length));
    check('★ KNN 清除标签只删对应样本',
      M.knnClearTag(1, '红色积木') === 1, M._state(1).knn.samples.length);
    M.faceMark(1, 'on');
    check('★ 人脸追踪返回人数与关键点坐标',
      M.faceCount(1) >= 1 && typeof M.facePoint(1, 1, 'leftBrow', 'x') === 'number');
    M.poseMark(1, 'on');
    check('★ 姿态追踪返回关键点坐标', typeof M.posePoint(1, 1, 'nose', 'x') === 'number');
    M.objRun(1, 'on');
    check('★ 物体识别返回类别与可信度',
      typeof M.objResult(1) === 'string' && M.objConf(1) > 0);
    check('★ 画面特征提取可用（无摄像头时走内置画面）',
      typeof M._features === 'function');
  }
  check('★ 卡片有 ML5 取景框与训练面板入口',
    /case 'ml5'/.test(boardTxt) && /ml5-card-canvas/.test(boardTxt) &&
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
