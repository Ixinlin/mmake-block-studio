/* ============================================================
 * 第七十三轮测试：硬件控点拖线 / MQTT 精简 / SIoT 四页签 / ML5 摄像头
 *
 * 用户需求：
 *   1. 硬件连接：点设备出控点 → 按住控点拖出跟随鼠标的线 →
 *      移到扩展板接口上点击接口即完成连接
 *   2. MQTT：按参考图去掉多余积木（只留 8 块）
 *   3. SIoT 弹窗：SIoT / 项目列表 / 设备列表 / 发送消息 四个页签
 *   4. 机器学习(ML5)：摄像头 + KNN / FaceAPI / PoseNet / mobileNet 全部积木，
 *      可调用摄像头采集样本训练
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { execFileSync } = require('child_process');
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
  console.log('第七十三轮：控点拖线 · MQTT 精简 · SIoT 四页签 · ML5 摄像头');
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
  const clickEl = (el) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const wireTxt = fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8');
  const cssTxt = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const htmlTxt = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pyCompile = (py, tag) => {
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r73_' + tag + '.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      return true;
    } catch (e) { return String(e.message).slice(0, 240); }
  };

  /* ================= A. 硬件控点拖线 ================= */
  section('A. 点设备出控点 → 按住拖线 → 点接口连接');
  check('★ 控点拖线实现齐全', /function trackPointer\(cx, cy\)/.test(wireTxt) &&
    /function portAtClient\(cx, cy\)/.test(wireTxt) &&
    /function nearestPortAt\(clientX, clientY, devId\)/.test(wireTxt));
  check('★ 靠近接口时线头磁性吸附', /wiring\.mx = pp \? pp\.x : cx/.test(wireTxt) &&
    /wiring\.hot = port \|\| null/.test(wireTxt));
  check('★ 接口坐标取真实 DOM 位置（缩放/留白不偏移）',
    /function portClient\(port\)/.test(wireTxt) && /function clientToVb\(cx, cy\)/.test(wireTxt) &&
    /getScreenCTM/.test(wireTxt));
  check('★ 触屏也能拖线', /addEventListener\('touchstart'/.test(wireTxt) &&
    /addEventListener\('touchend'/.test(wireTxt));
  check('★ Esc / 点空白取消拉线', /e\.key === 'Escape'/.test(wireTxt));
  check('★ 拖线松手后的 click 不会把线取消', /suppressWiringClick/.test(wireTxt));
  check('★ 控点更大更醒目（18px + 呼吸圈）',
    /\.wl-anchor\{[^}]*width:18px/.test(cssTxt) && /wlAnchorPulse/.test(cssTxt));
  check('★ 鼠标所在接口有高亮提示', /\.wl-port\.hot/.test(cssTxt));

  /* 真实 DOM 交互：点设备 → 点控点 → 点接口 */
  ZKB.SimBoard.setDevices(['dht']);
  ZKB.WireLib.clearConnections();
  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  const part = doc.querySelector('.wl-part[data-dev="dht"]');
  check('★ 设备卡片与左右控点存在', !!part && part.querySelectorAll('.wl-anchor').length === 2);
  clickEl(part);
  await new Promise(r => setTimeout(r, 200));
  check('★ 点击设备后出现控件点（.sel）', part.classList.contains('sel'));
  clickEl(part.querySelector('.wl-anchor.r'));
  await new Promise(r => setTimeout(r, 300));
  check('★ 点控点后进入拉线状态', part.classList.contains('wire-src') &&
    doc.querySelectorAll('.wl-port.wire-ok').length > 0,
    doc.querySelectorAll('.wl-port.wire-ok').length);
  clickEl(doc.querySelector('.wl-port[data-port="P0"]'));
  await new Promise(r => setTimeout(r, 400));
  check('★ 点接口后完成连接', ZKB.SimBoard.portOf('dht') === 'P0', ZKB.SimBoard.portOf('dht'));
  check('★ 接完线控点仍在（不会消失）',
    (doc.querySelector('.wl-part[data-dev="dht"]') || {}).classList.contains('sel'));
  check('★ 已绘出连接线',
    !!doc.querySelector('.wl-link[data-dev="dht"]'));
  clickEl(doc.getElementById('wl-stage'));
  await new Promise(r => setTimeout(r, 200));
  check('★ 点空白只清拉线，不清选中态',
    (doc.querySelector('.wl-part[data-dev="dht"]') || {}).classList.contains('sel'));
  ZKB.WireLib.close();

  /* ================= B. MQTT 积木精简 ================= */
  section('B. MQTT 积木按参考图精简');
  const mqXml = ZKB.buildToolboxXml(['mqtt']);
  const mqCat = (new RegExp('<category name="MQTT"[\\s\\S]*?<\\/category>').exec(mqXml) || [''])[0];
  const WANT = ['zk_siot_init', 'zk_mqtt_do_connect', 'zk_mqtt_ok', 'zk_mqtt_sub',
    'zk_mqtt_pub', 'zk_when_mqtt_topic', 'zk_when_mqtt_msg', 'zk_mqtt_msg'];
  check('★ MQTT 分类保留 8 块（参考图）', WANT.every(t => mqCat.indexOf('"' + t + '"') >= 0));
  check('★ 多余积木已移出积木区',
    ['zk_mqtt_connect', 'zk_mqtt_output', 'zk_print', 'zk_when_mqtt"']
      .every(t => mqCat.indexOf('"' + t) < 0));
  check('★ 旧积木定义仍注册（老工程可打开）',
    !!B.Blocks.zk_mqtt_output && !!B.Blocks.zk_mqtt_connect && !!B.Blocks.zk_when_mqtt);
  check('★ 初始化参数为四行竖排', (function () {
    const b = new B.Workspace().newBlock('zk_siot_init');
    return ['CLIENT_ID', 'SERVER', 'IOT_USER', 'IOT_PWD'].every(k => !!b.getInput(k)) &&
      b.inputList.length >= 5;
  })());
  check('★ 文案与参考图一致',
    /message0: 'MQTT 发起连接'/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')) &&
    /message0: 'MQTT 连接成功？'/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')) &&
    /message0: '当接收到 %1 的MQTT消息'/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')) &&
    /message0: '当接收到 %1 的消息为 %2'/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')));
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_run');
    const init = ws.newBlock('zk_siot_init');
    const conn = ws.newBlock('zk_mqtt_do_connect');
    const sub = ws.newBlock('zk_mqtt_sub');
    const pub = ws.newBlock('zk_mqtt_pub');
    /* 同一个值块只能挂一处，订阅与发布各用一块 */
    const t1 = ws.newBlock('text'); t1.setFieldValue('DFRobot/Seifer', 'TEXT');
    const t3 = ws.newBlock('text'); t3.setFieldValue('DFRobot/Seifer', 'TEXT');
    const t2 = ws.newBlock('text'); t2.setFieldValue('on', 'TEXT');
    sub.getInput('ADD0').connection.connect(t1.outputConnection);
    pub.getInput('TOPIC').connection.connect(t3.outputConnection);
    pub.getInput('MSG').connection.connect(t2.outputConnection);
    hat.nextConnection.connect(init.previousConnection);
    init.nextConnection.connect(conn.previousConnection);
    conn.nextConnection.connect(sub.previousConnection);
    sub.nextConnection.connect(pub.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成初始化 / 连接 / 订阅 / 发送',
      /S\.mqttSetup\(/.test(sim) && /S\.mqttDoConnect\(/.test(sim) &&
      /S\.mqttSub\(['"]DFRobot\/Seifer['"]\)/.test(sim) &&
      /S\.mqttPub\(['"]DFRobot\/Seifer['"],\s*['"]on['"]\)/.test(sim), sim.slice(0, 360));
    check('★ 真机生成 SIoT 代码可编译',
      /_siot = iot\(/.test(py) && /\.getsubscribe\(/.test(py) &&
      pyCompile(py, 'mqtt') === true, pyCompile(py, 'mqtt'));
  }

  /* ================= C. SIoT 四页签 ================= */
  section('C. SIoT 弹窗四页签');
  check('★ 四个页签与面板存在',
    doc.querySelectorAll('.siot-tab').length === 4 &&
    ['login', 'projects', 'devices', 'send'].every(t =>
      !!doc.querySelector('.siot-panel[data-panel="' + t + '"]')));
  check('★ 页签文字与 SIoT 网页端一致',
    ['SIoT', '项目列表', '设备列表', '发送消息']
      .every(t => Array.from(doc.querySelectorAll('.siot-tab'))
        .some(x => x.textContent.trim() === t)));
  check('★ 默认帐号 siot / 密码 dfrobot',
    ZKB.SIoTConfig.defaults().user === 'siot' && ZKB.SIoTConfig.defaults().pwd === 'dfrobot');
  check('★ 默认项目/设备 DFRobot / Seifer',
    ZKB.SIoTConfig.defaults().projects[0].id === 'DFRobot' &&
    ZKB.SIoTConfig.defaults().projects[0].devices[0].name === 'Seifer');
  click('btn-siot');
  check('★ 点☁ SIoT 打开弹窗', !doc.getElementById('siot-mask').classList.contains('hidden'));
  click('siot-login');   /* R76：先登陆，才可用项目/设备/发送 */
  click('siot-tab-projects');
  await new Promise(r => setTimeout(r, 120));
  check('★ 项目列表列出 DFRobot 与操作链接',
    /DFRobot/.test(doc.getElementById('siot-proj-rows').textContent) &&
    doc.querySelectorAll('#siot-proj-rows a[data-act]').length >= 3);
  click('siot-tab-devices');
  await new Promise(r => setTimeout(r, 120));
  check('★ 设备列表列出 Seifer 与四个操作',
    /Seifer/.test(doc.getElementById('siot-dev-rows').textContent) &&
    doc.querySelectorAll('#siot-dev-rows a[data-act]').length >= 4);
  click('siot-tab-send');
  await new Promise(r => setTimeout(r, 120));
  check('★ 发送消息页有主题与消息框',
    !!doc.getElementById('siot-send-topic') && !!doc.getElementById('siot-send-msg'));
  {
    doc.getElementById('siot-new-proj').value = 'class02';
    click('siot-add-proj');
    doc.getElementById('siot-new-dev-proj').value = 'class02';
    doc.getElementById('siot-new-dev').value = 'temp';
    click('siot-add-dev');
    check('★ 新建项目 / 设备后主题自动出现',
      ZKB.SIoTConfig.topics().indexOf('class02/temp') >= 0,
      JSON.stringify(ZKB.SIoTConfig.topics()));
    doc.getElementById('siot-send-topic').value = 'class02/temp';
    doc.getElementById('siot-send-msg').value = '27.5';
    click('siot-send');
    const d = ZKB.SIoTConfig.get().projects.filter(p => p.id === 'class02')[0].devices[0];
    check('★ 发送的消息写入设备消息列表', d.msgs.length === 1 && d.msgs[0].m === '27.5',
      JSON.stringify(d.msgs));
    check('★ 发送记录显示在页面上',
      /27\.5/.test(doc.getElementById('siot-sendlog').textContent));
  }
  {
    click('siot-tab-login');
    doc.getElementById('siot-server').value = '10.0.0.8';
    click('siot-login');
    const cfg = ZKB.SIoTConfig.get();
    check('★ 登陆保存帐号与服务器', cfg.loggedIn && cfg.server === '10.0.0.8');
    check('★ 右上角显示已登陆', /已登陆/.test(doc.getElementById('siot-who').textContent));
    check('★ MQTT 积木默认主题跟随项目/设备',
      ZKB.buildToolboxXml(['mqtt']).indexOf('DFRobot/Seifer') >= 0 &&
      ZKB.buildToolboxXml(['mqtt']).indexOf('10.0.0.8') >= 0);
  }
  check('★ 发送消息可投递给运行中的程序',
    /deliver: deliver/.test(fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8')) &&
    /_deliverMqtt/.test(fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8')));
  check('★ 弹窗支持关闭', (function () {
    ZKB.SIoTConfig.close();
    return doc.getElementById('siot-mask').classList.contains('hidden');
  })());

  /* ================= D. 机器学习(ML5) ================= */
  section('D. 机器学习(ML5) 摄像头与训练');
  const ml5Xml = ZKB.buildToolboxXml(['ml5']);
  check('★ 六个子分类齐全',
    ['摄像头', 'KNN物体分类', 'FaceAPI人脸追踪', 'FaceAPI人脸识别',
      'PoseNet姿态追踪', 'mobileNet物体识别']
      .every(n => ml5Xml.indexOf('name="' + n + '"') >= 0));
  const ML5 = ['zk_ml5_cam_show', 'zk_ml5_cam_onoff', 'zk_ml5_cam_select',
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
  check('★ 34 块 ML5 积木全部注册', ML5.every(t => !!B.Blocks[t]),
    ML5.filter(t => !B.Blocks[t]).join(','));
  check('★ 积木颜色改为玫红（参考图）',
    /ml5: '#d81b60'/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')));
  check('★ 摄像头窗口 / 训练面板 / 卡片取景框样式齐全',
    /#ml5-panel-mask/.test(cssTxt) && /\.ml5-cam-window/.test(cssTxt) &&
    /\.ml5-card-canvas/.test(cssTxt));
  check('★ 摄像头浮窗与训练面板 DOM 会按需创建',
    /ensureWindow\(\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'ml5.js'), 'utf8')) &&
    /ensurePanel\(\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'ml5.js'), 'utf8')));

  {
    /* 没有摄像头时：退回内置画面，采集/训练/识别流程依然完整 */
    const M = ZKB.Ml5;
    M._reset();
    M.knnInit(1);
    M.knnTagCam(1, '红色积木');
    M.knnTagCam(1, '红色积木');
    M.knnTagCam(1, '蓝色积木');
    check('★ KNN 采集样本', M._state(1).knn.samples.length === 3);
    check('★ KNN 训练', M.knnTrain(1) === 3 && M._state(1).knn.trained);
    M.knnDetect(1, 'on');
    check('★ KNN 识别返回标签', typeof M.knnResult(1) === 'string' && M.knnResult(1).length > 0,
      M.knnResult(1));
    check('★ KNN 清除标签', M.knnClearTag(1, '蓝色积木') === 2);
    check('★ KNN 清空模型', M.knnClear(1) === 0);
    /* 纯算法层：特征向量 + 最近邻 */
    const a = M._synthetic('红'), b = M._synthetic('红');
    const r = M._knnClassify(M._synthetic('蓝'),
      [{ label: '红', vec: a }, { label: '红2', vec: b }]);
    check('★ KNN 分类器可用（内置特征向量）',
      typeof r.label === 'string' && r.conf > 0 && r.conf <= 1, JSON.stringify(r));
  }
  {
    const M = ZKB.Ml5;
    M.faceInit(1);
    M.faceMark(1, 'on');
    check('★ 人脸追踪返回人数', M.faceCount(1) >= 1, M.faceCount(1));
    check('★ 人脸关键点坐标（左眼眉 X）',
      typeof M.facePoint(1, 1, 'leftBrow', 'x') === 'number');
    M.recInit(1);
    M.recTagCam(1, '老师');
    M.recTagCam(1, '同学A');
    check('★ 人脸采集后能给出识别结果',
      typeof M.recOnce(1) === 'string' && M.recConf(1) >= 0);
    M.poseInit(1);
    M.poseMark(1, 'on');
    check('★ 姿态关键点坐标（左脚踝 Y）',
      typeof M.posePoint(1, 1, 'leftAnkle', 'y') === 'number');
    M.objInit(1);
    M.objRun(1, 'on');
    check('★ 物体识别返回类别与可信度',
      typeof M.objResult(1) === 'string' && M.objConf(1) > 0);
    check('★ 摄像头状态可查询', typeof M._cam().ready === 'boolean');
    M.drawResult(1, 'on');
    check('★ 绘制识别结果开关可用', M._state(1).cam.draw === true);
    M.camAlpha(1, 30);
    check('★ 视频透明度可调', M._state(1).cam.alpha === 0.3, M._state(1).cam.alpha);
    M.knnDetect(1, 'off');
    M.faceMark(1, 'off');
    M.poseMark(1, 'off');
    M.objRun(1, 'off');
  }
  {
    /* 生成器：摄像头 / KNN / FaceAPI / PoseNet / mobileNet 全覆盖 */
    const ws = new B.Workspace();
    const s1 = ws.newBlock('zk_ml5_cam_show'); s1.setFieldValue('stage', 'MODE');
    const s2 = ws.newBlock('zk_ml5_cam_alpha');
    const num = ws.newBlock('math_number'); num.setFieldValue(20, 'NUM');
    s2.getInput('V').connection.connect(num.outputConnection);
    const s3 = ws.newBlock('zk_ml5_knn_tag_files'); s3.setFieldValue('图片文件夹', 'FOLDER'); s3.setFieldValue('狗', 'LABEL');
    const s4 = ws.newBlock('zk_ml5_face_point');
    const idx = ws.newBlock('math_number'); idx.setFieldValue(1, 'NUM');
    s4.getInput('IDX').connection.connect(idx.outputConnection);
    const s5 = ws.newBlock('zk_ml5_rec_cam'); s5.setFieldValue('老师', 'LABEL');
    const s6 = ws.newBlock('zk_ml5_pose_mark'); s6.setFieldValue('on', 'ONOFF');
    const s7 = ws.newBlock('zk_ml5_obj_conf');
    /* 值积木（face_point / obj_conf）不能串进语句链，单独接在打印里 */
    [s1, s2, s3, s5, s6].reduce((prev, cur) => {
      prev.nextConnection.connect(cur.previousConnection); return cur;
    });
    const print = ws.newBlock('zk_print');
    print.getInput('V').connection.connect(s7.outputConnection);
    s6.nextConnection.connect(print.previousConnection);
    const print2 = ws.newBlock('zk_print');
    print2.getInput('V').connection.connect(s4.outputConnection);
    print.nextConnection.connect(print2.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成摄像头 / 文件采集 / 人脸 / 姿态调用',
      /S\.ml5CamShow\(1, "stage"\)/.test(sim) &&
      /S\.ml5CamAlpha\(1, 20\)/.test(sim) &&
      /S\.ml5KnnTagFiles\(1, "图片文件夹", "狗"\)/.test(sim) &&
      /S\.ml5FacePoint\(1, 1, "leftBrow"/.test(sim) &&
      /S\.ml5RecTagCam\(1, "老师"\)/.test(sim) &&
      /S\.ml5PoseMark\(1, "on"\)/.test(sim), sim.slice(0, 420));
    check('★ 真机代码可编译（ML5 UART 注释）',
      /ML5/.test(py) && pyCompile(py, 'ml5cam') === true, pyCompile(py, 'ml5cam'));
  }
  check('★ 卡片带取景框与训练面板入口',
    /ml5-card-canvas/.test(fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8')) &&
    /data-ml5="panel"/.test(fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8')));
  check('★ 训练面板含采集 / 训练 / 识别按钮',
    /data-act="knn-sample"/.test(fs.readFileSync(path.join(ROOT, 'js', 'ml5.js'), 'utf8')) &&
    /data-act="knn-train"/.test(fs.readFileSync(path.join(ROOT, 'js', 'ml5.js'), 'utf8')) &&
    /data-act="knn-run"/.test(fs.readFileSync(path.join(ROOT, 'js', 'ml5.js'), 'utf8')));

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ R70 设备与 R71 分类仍在',
    !!B.Blocks.zk_water_read && !!B.Blocks.zk_active_buzzer_on &&
    ZKB.buildToolboxXml([]).indexOf('zk_when_run') >= 0);
  check('★ 手机端缩放 / 面板显隐仍在',
    typeof ZKB.setUiScale === 'function' && typeof ZKB.setMobilePaneVisible === 'function');
  check('★ 逻辑文本判断仍在（文本 = 文本 成品组合）',
    /<block type="logic_compare">/.test(ZKB.buildToolboxXml([])) &&
    /text_length|text_join/.test(ZKB.buildToolboxXml([])));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
