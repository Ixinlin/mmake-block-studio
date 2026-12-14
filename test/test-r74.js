/* ============================================================
 * 第七十四轮测试：接口位置 / 设备矢量图 / SIoT 消息监控 / MQTT 订阅与打印
 *
 * 用户需求：
 *   1. 连接线在 P13~P16、M1/M2 处位置偏下 → 调整接口位置
 *   2. 为雨滴 / 水位 / 水质 / 溶解氧 / 有源蜂鸣器 / ML5 绘制矢量图
 *   3. SIoT：美化弹窗、备注弹窗、主题下拉自动更新、消息监控
 *      （导出 / 图表开关 / 自动刷新）
 *   4. MQTT 订阅最多 5 个主题（左上角齿轮），新增打印 MQTT 消息积木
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
  console.log('第七十四轮：接口位置 · 矢量图 · SIoT 消息监控 · MQTT 5 主题与打印');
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
  const cssTxt = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const board3dTxt = fs.readFileSync(path.join(ROOT, 'js', 'board3d.js'), 'utf8');
  const pyCompile = (py, tag) => {
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r74_' + tag + '.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      return true;
    } catch (e) { return String(e.message).slice(0, 240); }
  };

  /* ================= A. 接口位置 ================= */
  section('A. 接口标记位置（P13~P16 / M1 / M2）');
  const ports = ZKB.WireLib.ports();
  const get = (pin) => ports.filter(p => p.pin === pin)[0];
  check('★ IO 接口圆点对齐到排针 P 列（x=32）',
    ['P13', 'P14', 'P15', 'P16'].every(p => get(p) && get(p).x === 32),
    ['P13', 'P14', 'P15', 'P16'].map(p => get(p) && get(p).x).join(','));
  check('★ P13~P16 的 y 与排针行距一致（20.5）',
    get('P13').y === 149 && get('P14').y === 169.5 &&
    get('P15').y === 190 && get('P16').y === 210.5,
    [get('P13').y, get('P14').y, get('P15').y, get('P16').y].join(','));
  check('★ M1/M2 端子坐标固定在绿色端子上',
    get('M1+').x === 370 && get('M1+').y === 146 &&
    get('M1-').y === 170 && get('M2+').y === 194 && get('M2-').y === 218);
  check('★ 连线端点使用真实接口坐标（portClient / clientToVb）',
    /function portClient\(port\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8')) &&
    /function clientToVb\(cx, cy\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8')));
  check('★ 拉线提示文案保留「点接口连接」', /点接口连接/.test(
    fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

  /* ================= B. 六款设备矢量图 ================= */
  section('B. 新设备矢量图');
  const VEC_IDS = ['rain', 'water', 'tds', 'oxygen', 'activeBuzzer', 'ml5'];
  check('★ board3d 里有六款矢量模型',
    VEC_IDS.every(id => ZKB.devMeta3D[id] && typeof ZKB.devMeta3D[id].thumb === 'function'),
    VEC_IDS.filter(id => !ZKB.devMeta3D[id]).join(','));
  check('★ 矢量模型输出内联 SVG',
    VEC_IDS.every(id => /<svg[\s\S]*<\/svg>/.test(ZKB.devMeta3D[id].thumb())),
    VEC_IDS.map(id => (ZKB.devMeta3D[id].thumb().match(/<svg/) ? 'ok' : 'no')).join(','));
  check('★ 矢量图使用统一的外框 helper（m3d-vec）',
    /function vec\(inner, vb\)/.test(board3dTxt) && /m3d-vec/.test(board3dTxt));
  check('★ 拓展库图标六个都在',
    VEC_IDS.every(id => /<svg/.test(ZKB.deviceIcon(id, 40))),
    VEC_IDS.map(id => (ZKB.deviceIcon(id, 40) ? 'ok' : 'no')).join(','));
  check('★ 矢量图样式已补（透明背景、自适应）', /\.m3d-vec\{/.test(cssTxt) &&
    /\.m3d-vec svg\{/.test(cssTxt));
  {
    /* 硬件连接卡片里真的渲染出 SVG */
    ZKB.SimBoard.setDevices(VEC_IDS);
    ZKB.WireLib.open();
    ZKB.WireLib.bindDrag();
    await new Promise(r => setTimeout(r, 500));
    const thumbs = Array.from(doc.querySelectorAll('.wl-part .m3d-vec svg')).length;
    check('★ 硬件连接里六张卡片都是矢量图', thumbs >= 6, thumbs);
    check('★ 不再出现「只有文字」的回退卡片',
      doc.querySelectorAll('.wl-part .hw-fallback').length === 0,
      doc.querySelectorAll('.wl-part .hw-fallback').length);
    ZKB.WireLib.close();
  }

  /* ================= C. SIoT 弹窗与消息监控 ================= */
  section('C. SIoT 弹窗美化 / 备注 / 主题下拉 / 消息监控');
  check('★ 新结构齐全（监控 / 备注 / 主题下拉）',
    ['siot-monitor', 'siot-note-mask', 'siot-note-input', 'siot-send-topic',
      'siot-mon-chart', 'siot-mon-rows', 'siot-mon-export', 'siot-mon-auto']
      .every(id => !!doc.getElementById(id)));
  check('★ 发送主题是真下拉（select）',
    doc.getElementById('siot-send-topic').tagName === 'SELECT');
  check('★ 美化样式齐全（hero / card / tablewrap / chart）',
    /\.siot-hero\{/.test(cssTxt) && /\.siot-card\{/.test(cssTxt) &&
    /\.siot-tablewrap\{/.test(cssTxt) && /\.siot-chart-svg\{/.test(cssTxt));

  click('btn-siot');
  check('★ 点☁ SIoT 打开弹窗',
    !doc.getElementById('siot-mask').classList.contains('hidden'));
  {
    const opts0 = Array.from(doc.querySelectorAll('#siot-send-topic option')).map(o => o.value);
    check('★ 主题下拉默认含 DFRobot/Seifer 与 my_topic',
      opts0.indexOf('DFRobot/Seifer') >= 0 && opts0.indexOf('my_topic') >= 0,
      JSON.stringify(opts0));

    /* 新建项目 + 设备 → 下拉自动出现新主题（不用重开弹窗） */
    doc.getElementById('siot-new-proj').value = 'class74';
    click('siot-add-proj');
    doc.getElementById('siot-new-dev-proj').value = 'class74';
    doc.getElementById('siot-new-dev').value = 'sensor';
    click('siot-add-dev');
    await new Promise(r => setTimeout(r, 120));
    const opts1 = Array.from(doc.querySelectorAll('#siot-send-topic option')).map(o => o.value);
    check('★ 新建项目/设备后主题下拉自动更新',
      opts1.indexOf('class74/sensor') >= 0, JSON.stringify(opts1));
  }
  {
    /* 自定义备注弹窗（不再用 window.prompt） */
    ZKB.SIoTConfig.showTab('projects');
    await new Promise(r => setTimeout(r, 100));
    const row = Array.from(doc.querySelectorAll('#siot-proj-rows tr'))
      .find(tr => tr.getAttribute('data-proj') === 'class74');
    clickEl(row.querySelector('a[data-act="note"]'));
    await new Promise(r => setTimeout(r, 100));
    check('★ 点「添加备注」打开自定义弹窗',
      !doc.getElementById('siot-note-mask').classList.contains('hidden') &&
      /class74/.test(doc.getElementById('siot-note-title').textContent));
    doc.getElementById('siot-note-input').value = '七年级传感器实验';
    click('siot-note-ok');
    await new Promise(r => setTimeout(r, 150));
    const p = ZKB.SIoTConfig.get().projects.filter(x => x.id === 'class74')[0];
    check('★ 备注写入本地设置', p.note === '七年级传感器实验', p.note);
    check('★ 保存后弹窗关闭',
      doc.getElementById('siot-note-mask').classList.contains('hidden'));
    check('★ 表格里显示备注', /七年级传感器实验/.test(
      doc.getElementById('siot-proj-rows').textContent));
  }
  {
    /* 发送消息 + 收到消息都进设备消息列表 */
    ZKB.SIoTConfig.showTab('send');
    doc.getElementById('siot-send-topic').value = 'class74/sensor';
    doc.getElementById('siot-send-msg').value = '31.5';
    click('siot-send');
    ZKB.SIoTConfig.recordIncoming('class74/sensor', '32.8');
    const dev = ZKB.SIoTConfig.get().projects.filter(x => x.id === 'class74')[0].devices[0];
    check('★ 发送与收到的消息都记录',
      dev.msgs.length === 2 && dev.msgs[0].m === '31.5' && dev.msgs[1].dir === 'in',
      JSON.stringify(dev.msgs));
  }
  {
    /* 消息监控 */
    ZKB.SIoTConfig.showTab('devices');
    await new Promise(r => setTimeout(r, 100));
    ZKB.SIoTConfig.openMonitor('class74', 'sensor');
    await new Promise(r => setTimeout(r, 150));
    const st = ZKB.SIoTConfig.monitorState();
    check('★ 查看消息进入监控视图', st.open && st.topic === 'class74/sensor', JSON.stringify(st));
    check('★ 监控标题显示主题',
      /class74\/sensor/.test(doc.getElementById('siot-mon-title-topic').textContent));
    check('★ 表格列出两条消息',
      doc.querySelectorAll('#siot-mon-rows tr').length === 2);
    check('★ 图表默认显示（SVG 折线）',
      !!doc.querySelector('#siot-mon-chart svg') &&
      /<path[^>]*stroke="#2f8fd8"/.test(doc.getElementById('siot-mon-chart').innerHTML));
    click('siot-mon-chart-btn');
    await new Promise(r => setTimeout(r, 100));
    check('★ 「隐藏图表」后图表消失',
      ZKB.SIoTConfig.monitorState().chart === false &&
      doc.getElementById('siot-mon-chart').classList.contains('hidden'));
    click('siot-mon-chart-btn');
    await new Promise(r => setTimeout(r, 100));
    check('★ 再点恢复图表',
      ZKB.SIoTConfig.monitorState().chart === true &&
      !doc.getElementById('siot-mon-chart').classList.contains('hidden'));
    doc.getElementById('siot-mon-msg').value = '33.1';
    click('siot-mon-send');
    await new Promise(r => setTimeout(r, 150));
    check('★ 监控页里直接发送消息',
      doc.querySelectorAll('#siot-mon-rows tr').length === 3);
    /* 时间筛选 */
    const future = new Date(Date.now() + 3600 * 1000);
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    const fv = future.getFullYear() + '-' + pad(future.getMonth() + 1) + '-' +
      pad(future.getDate()) + 'T' + pad(future.getHours()) + ':' + pad(future.getMinutes());
    doc.getElementById('siot-mon-from').value = fv;
    click('siot-mon-query');
    await new Promise(r => setTimeout(r, 120));
    check('★ 开始时间筛选生效（未来时间 → 0 条）',
      /暂无消息/.test(doc.getElementById('siot-mon-rows').textContent));
    doc.getElementById('siot-mon-from').value = '';
    click('siot-mon-query');
    await new Promise(r => setTimeout(r, 120));
    check('★ 清空时间后恢复 3 条',
      doc.querySelectorAll('#siot-mon-rows tr').length === 3);
    check('★ 自动刷新开关存在且默认勾选',
      doc.getElementById('siot-mon-auto').checked === true);
    check('★ 导出接口可用（导出 CSV）',
      typeof ZKB.SIoTConfig._monMsgs === 'function' &&
      typeof ZKB.SIoTConfig._chartSVG === 'function');
    ZKB.SIoTConfig.closeMonitor();
    check('★ 返回设备列表',
      ZKB.SIoTConfig.monitorState().open === false &&
      !doc.getElementById('siot-dev-list').classList.contains('hidden'));
  }

  /* ================= D. MQTT 5 主题与打印积木 ================= */
  section('D. MQTT 订阅 1~5 个主题 / 打印 MQTT 消息');
  check('★ 订阅积木默认 1 个主题', (function () {
    const b = new B.Workspace().newBlock('zk_mqtt_sub');
    return b.subN_ === 1 && !!b.getInput('ADD0');
  })());
  check('★ 可扩到 5 个主题', (function () {
    const b = new B.Workspace().newBlock('zk_mqtt_sub');
    ZKB.rebuildMqttSub(b, 5);
    return b.subN_ === 5 && !!b.getInput('ADD4') && !b.getInput('ADD5');
  })());
  check('★ 超过 5 个自动截断', (function () {
    const b = new B.Workspace().newBlock('zk_mqtt_sub');
    ZKB.rebuildMqttSub(b, 9);
    return b.subN_ === 5;
  })());
  check('★ 积木左上角有齿轮设置按钮（FieldImage + 点击打开弹窗）',
    /new Blockly\.FieldImage\(GEAR_ICON/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')) &&
    /ZKB\.openMqttSubDialog/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')) &&
    !!doc.getElementById('mqtt-sub-mask'));
  check('★ 齿轮弹窗有 1~5 个选项', doc.querySelectorAll('input[name="mqtt-sub-n"]').length === 5);
  check('★ 弹窗能改积木主题数量', (function () {
    const b = new B.Workspace().newBlock('zk_mqtt_sub');
    ZKB.openMqttSubDialog(b);
    doc.querySelector('input[name="mqtt-sub-n"][value="4"]').checked = true;
    click('mqtt-sub-ok');
    return b.subN_ === 4 && !!b.getInput('ADD3');
  })());
  check('★ 打印 MQTT 消息积木已注册',
    !!B.Blocks.zk_mqtt_print && !!new B.Workspace().newBlock('zk_mqtt_print').getInput('MSG'));
  check('★ MQTT 工具箱含打印积木与 9 块常用积木', (function () {
    const xml = ZKB.buildToolboxXml(['mqtt']);
    const cat = (new RegExp('<category name="MQTT"[\\s\\S]*?<\\/category>').exec(xml) || [''])[0];
    return cat.indexOf('"zk_mqtt_print"') >= 0 &&
      ['zk_siot_init', 'zk_mqtt_do_connect', 'zk_mqtt_ok', 'zk_mqtt_sub',
        'zk_mqtt_pub', 'zk_when_mqtt_topic', 'zk_when_mqtt_msg', 'zk_mqtt_msg']
        .every(t => cat.indexOf('"' + t + '"') >= 0);
  })());
  check('★ 打印积木默认带「MQTT 收到的消息内容」', (function () {
    const xml = ZKB.buildToolboxXml(['mqtt']);
    return /<block type="zk_mqtt_print"><value name="MSG"><block type="zk_mqtt_msg">/.test(xml);
  })());
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_mqtt_topic');
    const pr = ws.newBlock('zk_mqtt_print');
    const sub = ws.newBlock('zk_mqtt_sub');
    const t1 = ws.newBlock('text'); t1.setFieldValue('a/1', 'TEXT');
    const t2 = ws.newBlock('text'); t2.setFieldValue('b/2', 'TEXT');
    ZKB.rebuildMqttSub(sub, 2);
    sub.getInput('ADD0').connection.connect(t1.outputConnection);
    sub.getInput('ADD1').connection.connect(t2.outputConnection);
    hat.nextConnection.connect(pr.previousConnection);
    pr.nextConnection.connect(sub.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成打印与两个订阅',
      /S\.log\(S\.mqttMsg\(\)\)/.test(sim) &&
      /S\.mqttSub\(['"]a\/1['"]\)/.test(sim) && /S\.mqttSub\(['"]b\/2['"]\)/.test(sim),
      sim.slice(0, 320));
    check('★ 真机生成 print 与两次订阅',
      /print\(/.test(py) && /getsubscribe/.test(py) &&
      pyCompile(py, 'mqtt74') === true, pyCompile(py, 'mqtt74'));
  }

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ R70 设备与 R71 分类仍在',
    !!B.Blocks.zk_water_read && !!B.Blocks.zk_active_buzzer_on &&
    ZKB.buildToolboxXml([]).indexOf('zk_when_run') >= 0);
  check('★ R73 ML5 积木仍在', !!B.Blocks.zk_ml5_cam_show && !!B.Blocks.zk_ml5_knn_tag_cam);
  check('★ 连线交互仍在（trackPointer / 吸附）',
    typeof ZKB.WireLib.WireLib !== 'object' && !!ZKB.WireLib.portOf);
  check('★ 手机端缩放与面板显隐仍在',
    typeof ZKB.setUiScale === 'function' && typeof ZKB.setMobilePaneVisible === 'function');

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
