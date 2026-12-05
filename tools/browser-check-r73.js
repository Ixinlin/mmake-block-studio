/* ============================================================
 * browser-check-r73.js —— 真浏览器验证第七十三轮
 *
 *   node tools/browser-check-r73.js [网址]
 *
 *   1. 硬件连接：点设备出控点 → 按住控点拖线 → 点接口完成连接
 *   2. MQTT 分类按参考图精简（只剩 8 块）
 *   3. SIoT 四页签：登陆 / 项目列表 / 设备列表 / 发送消息
 *   4. 机器学习(ML5)：真实摄像头（无设备时用内置画面）+ KNN 训练识别
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_WIRE = path.join(ROOT, 'docs', 'shot-r73-wire.png');
const SHOT_MQTT = path.join(ROOT, 'docs', 'shot-r73-mqtt.png');
const SHOT_SIOT = path.join(ROOT, 'docs', 'shot-r73-siot.png');
const SHOT_ML5 = path.join(ROOT, 'docs', 'shot-r73-ml5.png');
const SHOT_CAT = path.join(ROOT, 'docs', 'shot-r73-ml5cat.png');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}

(async () => {
  /* 用 Chromium 的假摄像头，离线也能验证「真开摄像头 → 采集 → 训练」全链路 */
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
  });
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({
    viewport: { width: 1500, height: 950 }, permissions: ['camera']
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ================= 1. 控点拖线 ================= */
  console.log('\n【1. 硬件连接：点设备 → 拖控点 → 点接口】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.click('#btn-wire-lib');
  await page.evaluate(() => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices(['dht', 'water']);
    Z.WireLib.clearConnections();
    Z.WireLib.render();
  });
  await page.waitForTimeout(500);
  const partBox = await page.evaluate(() => {
    const el = document.querySelector('.wl-part[data-dev="dht"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check('★ 硬件连接面板里出现设备', !!partBox, JSON.stringify(partBox));
  await page.mouse.click(partBox.x, partBox.y);
  await page.waitForTimeout(300);
  const anchor = await page.evaluate(() => {
    const a = document.querySelector('.wl-part.sel .wl-anchor.r');
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2,
      size: Math.round(r.width), op: getComputedStyle(a).opacity };
  });
  check('★ 点击设备后出现控点（18px、可见）',
    !!anchor && anchor.size >= 16 && Number(anchor.op) > 0.9, JSON.stringify(anchor));
  const port = await page.evaluate(() => {
    const c = document.querySelector('#wl-ports .wl-port[data-port="P0"] circle');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check('★ 找到扩展板 P0 接口', !!port);
  /* 按住控点拖到接口上方（先不松开），截图看连线跟随 */
  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.down();
  await page.mouse.move(port.x - 70, port.y - 60, { steps: 10 });
  const mid = await page.evaluate(() => ({
    wire: document.querySelectorAll('#wl-links path').length,
    src: !!document.querySelector('.wl-part.wire-src'),
    hot: document.querySelectorAll('.wl-port.hot').length
  }));
  check('★ 按住控点拖出连接线（跟随鼠标）', mid.wire > 0 && mid.src, JSON.stringify(mid));
  await page.mouse.move(port.x, port.y, { steps: 8 });
  await page.waitForTimeout(200);
  const snap = await page.evaluate(() => {
    const hot = document.querySelector('.wl-port.hot');
    const paths = Array.from(document.querySelectorAll('#wl-links path'));
    const last = paths[paths.length - 1];
    if (!hot || !last) return { hot: !!hot, end: null };
    const pt = last.getPointAtLength(last.getTotalLength());
    const m = document.getElementById('wl-svg').getScreenCTM();
    const cp = pt.matrixTransform(m);
    const c = hot.querySelector('circle').getBoundingClientRect();
    return { hot: true, dx: Math.round(cp.x - (c.x + c.width / 2)),
      dy: Math.round(cp.y - (c.y + c.height / 2)) };
  });
  check('★ 靠近接口时线头吸附到接口中心',
    snap.hot && Math.abs(snap.dx) <= 6 && Math.abs(snap.dy) <= 6, JSON.stringify(snap));
  await page.screenshot({ path: SHOT_WIRE });
  /* 拖到空白处松开 → 线仍在（可继续把线移到接口上点一下） */
  await page.mouse.move(partBox.x - 40, partBox.y + 40, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const stillWire = await page.evaluate(() => !!document.querySelector('.wl-part.wire-src'));
  check('★ 没接上时线不会消失，可继续点接口', stillWire);
  await page.mouse.move(port.x, port.y, { steps: 6 });
  await page.waitForTimeout(200);
  await page.mouse.click(port.x, port.y);
  await page.waitForTimeout(400);
  const conn = await page.evaluate(() => ({
    ports: window.ZKB.WireLib.conns().filter(c => !c.board),
    sel: !!document.querySelector('.wl-part.sel'),
    link: document.querySelectorAll('.wl-link').length
  }));
  check('★ 点接口完成连接', conn.ports.some(c => c.devId === 'dht' && c.port === 'P0'),
    JSON.stringify(conn.ports));
  check('★ 接完线控点仍显示、连线可见', conn.sel && conn.link > 0,
    JSON.stringify({ sel: conn.sel, link: conn.link }));
  /* 触屏路径：touchstart 控点 → touchend 接口 */
  const touchOk = await page.evaluate(() => {
    const part = document.querySelector('.wl-part[data-dev="water"]');
    if (!part) return false;
    const anchor = part.querySelector('.wl-anchor.r');
    part.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    anchor.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    return !!document.querySelector('.wl-part.wire-src');
  });
  check('★ 控点按下即可出线（鼠标 / 触屏共用）', touchOk);
  await page.evaluate(() => window.ZKB.WireLib.cancelWiring());
  await page.click('#wl-close');
  await page.waitForTimeout(300);

  /* ================= 2. MQTT 积木精简 ================= */
  console.log('\n【2. MQTT 分类按参考图精简】');
  await page.evaluate(() => {
    window.ZKB.SimBoard.setDevices(['mqtt']);
    window.ZKB.rebuildToolbox && window.ZKB.rebuildToolbox();
  });
  await page.waitForTimeout(800);
  const mqRow = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.trim() === 'MQTT');
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  check('★ 左侧出现 MQTT 分类', !!mqRow);
  if (mqRow) {
    await page.mouse.click(mqRow.x, mqRow.y);
    await page.waitForTimeout(800);
    const fly = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.blocklyFlyout text'))
        .map(t => t.textContent).join('|'))).replace(/\u00a0/g, ' ');
    check('★ 初始化参数四行（客户端ID / 服务器IP / 用户 / 密码）',
      ['MQTT 初始化参数', '客户端ID(不可重复)', '服务器IP', '用户', '密码']
        .every(t => fly.indexOf(t) >= 0), fly.slice(0, 200));
    check('★ 发起连接 / 连接成功？ / 订阅 / 发送消息 / 两条接收帽子齐全',
      ['MQTT 发起连接', 'MQTT 连接成功？', 'MQTT 订阅', 'MQTT 发送消息', '至',
        '当接收到', '的MQTT消息', '的消息为', 'MQTT 收到的消息内容']
        .every(t => fly.indexOf(t) >= 0), fly.slice(0, 320));
    check('★ 多余的 MQTT 积木不再出现',
      fly.indexOf('弹窗输出') < 0 && fly.indexOf('连接 MQTT 服务器') < 0 &&
      fly.indexOf('主题 ') < 0);
    await page.screenshot({ path: SHOT_MQTT });
  }

  /* ================= 3. SIoT 四页签 ================= */
  console.log('\n【3. SIoT 弹窗四页签】');
  await page.click('#btn-siot');
  await page.click('#siot-login');  /* R76：先登陆，页签才可用 */
  await page.waitForTimeout(300);
  check('★ 弹窗打开并停在 SIoT 登陆页',
    !(await page.evaluate(() => document.getElementById('siot-mask').classList.contains('hidden'))) &&
    !(await page.evaluate(() => document.querySelector('.siot-panel[data-panel="login"]').classList.contains('hidden'))));
  check('★ 登陆页有帐号 / 密码 / 服务器 / 客户端 ID',
    ['siot-user', 'siot-pwd', 'siot-server', 'siot-client']
      .every(id => true) && (await page.evaluate(() =>
        ['siot-user', 'siot-pwd', 'siot-server', 'siot-client']
          .every(id => !!document.getElementById(id)))));
  await page.click('#siot-tab-projects');
  await page.waitForTimeout(250);
  check('★ 项目列表：DFRobot 数据与三个操作',
    /DFRobot/.test(await page.textContent('#siot-proj-rows')) &&
    (await page.$$('#siot-proj-rows a[data-act]')).length >= 3 &&
    /项目ID/.test(await page.textContent('.siot-panel[data-panel="projects"]')));
  await page.click('#siot-tab-devices');
  await page.waitForTimeout(250);
  check('★ 设备列表：Seifer 与操作链接',
    /Seifer/.test(await page.textContent('#siot-dev-rows')) &&
    /查看消息/.test(await page.textContent('#siot-dev-rows')));
  await page.click('#siot-tab-send');
  await page.waitForTimeout(250);
  /* R74 起发送消息主题改为下拉框，不能再 fill() */
  await page.selectOption('#siot-send-topic', 'DFRobot/Seifer');
  await page.fill('#siot-send-msg', 'r73-hello');
  await page.click('#siot-send');
  await page.waitForTimeout(400);
  check('★ 发送消息写入发送记录',
    /r73-hello/.test(await page.textContent('#siot-sendlog')));
  await page.screenshot({ path: SHOT_SIOT });
  await page.click('#siot-close');

  /* ================= 4. ML5 摄像头与训练 ================= */
  console.log('\n【4. 机器学习(ML5)：摄像头 + 训练】');
  await page.evaluate(() => {
    window.ZKB.SimBoard.setDevices(['ml5']);
    window.ZKB.rebuildToolbox && window.ZKB.rebuildToolbox();
    window.ZKB.SimBoard.rerenderCards && window.ZKB.SimBoard.rerenderCards();
  });
  await page.waitForTimeout(700);
  const cardOk = await page.evaluate(() => {
    const card = document.querySelector('.dev-card[data-dev="ml5"]');
    return !!card && !!card.querySelector('.ml5-card-canvas') &&
      card.querySelectorAll('[data-ml5]').length >= 5;
  });
  check('★ ML5 卡片有取景框与快捷按钮', cardOk);
  await page.click('[data-ml5="panel"]');
  await page.waitForTimeout(500);
  check('★ 训练面板打开', !(await page.evaluate(() =>
    document.getElementById('ml5-panel-mask').classList.contains('hidden'))));
  await page.click('[data-act="cam-open"]');
  await page.waitForTimeout(2800);
  const cam = await page.evaluate(() => window.ZKB.Ml5._cam());
  check('★ 摄像头真的打开了（或明确提示不可用）',
    cam.ready || !!cam.err, JSON.stringify(cam));
  check('★ 摄像头浮窗显示画面',
    await page.evaluate(() => {
      const w = document.getElementById('ml5-cam-window');
      const v = w && w.querySelector('.ml5-video');
      return !!v && !w.classList.contains('hidden');
    }));
  /* 采集两个类别 → 训练 → 识别 */
  await page.fill('.ml5-knn-label', '红色积木');
  for (let i = 0; i < 3; i++) {
    await page.click('[data-act="knn-sample"]');
    await page.waitForTimeout(220);
  }
  await page.fill('.ml5-knn-label', '蓝色积木');
  for (let i = 0; i < 3; i++) {
    await page.click('[data-act="knn-sample"]');
    await page.waitForTimeout(220);
  }
  await page.click('[data-act="knn-train"]');
  await page.click('[data-act="knn-run"]');
  await page.waitForTimeout(800);
  const knn = await page.evaluate(() => {
    const s = window.ZKB.Ml5._state(1);
    return { n: s.knn.samples.length, trained: s.knn.trained, running: s.knn.running,
      label: s.knn.label, conf: s.knn.conf };
  });
  check('★ KNN 采集 6 个样本并训练', knn.n === 6 && knn.trained, JSON.stringify(knn));
  check('★ KNN 实时识别出标签', knn.running && !!knn.label, JSON.stringify(knn));
  await page.fill('.ml5-rec-label', '老师');
  await page.click('[data-act="rec-sample"]');
  await page.click('[data-act="rec-run"]');
  await page.waitForTimeout(400);
  const rec = await page.evaluate(() => ({
    name: window.ZKB.Ml5.recResult(1), conf: window.ZKB.Ml5.recConf(1)
  }));
  check('★ 人脸采集后能识别出姓名', rec.name === '老师' && rec.conf > 0, JSON.stringify(rec));
  await page.evaluate(() => {
    window.ZKB.Ml5.faceMark(1, 'on');
    window.ZKB.Ml5.poseMark(1, 'on');
    window.ZKB.Ml5.objRun(1, 'on');
  });
  await page.waitForTimeout(700);
  const other = await page.evaluate(() => ({
    faces: window.ZKB.Ml5.faceCount(1),
    pose: window.ZKB.Ml5.posePoint(1, 1, 'leftAnkle', 'y'),
    obj: window.ZKB.Ml5.objResult(1),
    overlay: !!document.querySelector('.ml5-overlay')
  }));
  check('★ 人脸 / 姿态 / 物体识别都有结果',
    other.faces >= 0 && typeof other.pose === 'number' && typeof other.obj === 'string',
    JSON.stringify(other));
  check('★ 识别结果叠加层存在', other.overlay);
  await page.screenshot({ path: SHOT_ML5 });
  await page.click('.ml5-panel-x');
  await page.waitForTimeout(300);
  /* ML5 积木分类截图 */
  const ml5Row = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.trim().indexOf('机器学习') >= 0);
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  if (ml5Row) {
    await page.mouse.click(ml5Row.x, ml5Row.y);
    await page.waitForTimeout(500);
    const subRow = await page.evaluate(() => {
      const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
        .find(x => x.textContent.trim() === '摄像头');
      if (!r) return null;
      const b = r.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
    if (subRow) {
      await page.mouse.click(subRow.x, subRow.y);
      await page.waitForTimeout(600);
      await page.screenshot({ path: SHOT_CAT });
    }
    const fly = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.blocklyFlyout text'))
        .map(t => t.textContent).join('|'));
    check('★ ML5 摄像头子分类积木齐全',
      ['使用', '显示摄像头画面', '开启', '摄像头', '切换至摄像头',
        '将视频透明度设为', '拍照一张保存到本地文件夹', '绘制识别结果']
        .every(t => fly.indexOf(t) >= 0), fly.slice(0, 200));
  } else {
    check('★ ML5 分类存在', false);
  }
  await page.evaluate(() => window.ZKB.Ml5.setCamOn(false));

  /* ================= 5. 运行程序：ML5 + MQTT ================= */
  console.log('\n【5. 运行程序：摄像头 / KNN / 接收 SIoT 消息】');
  await page.evaluate(() => {
    const xml = `<xml xmlns="https://developers.google.com/blockly/xml">
      <block type="zk_when_run" x="40" y="40"><next>
        <block type="zk_ml5_cam_onoff"><field name="ONOFF">on</field><next>
          <block type="zk_ml5_knn_tag_cam"><field name="LABEL">红</field><next>
            <block type="zk_ml5_knn_tag_cam"><field name="LABEL">红</field><next>
              <block type="zk_ml5_knn_train"><next>
                <block type="zk_ml5_knn_detect"><field name="ONOFF">on</field><next>
                  <block type="zk_print"><value name="V">
                    <block type="zk_ml5_knn_result"></block></value><next>
                    <block type="zk_ml5_face_mark"><field name="ONOFF">on</field><next>
                      <block type="zk_print"><value name="V">
                        <block type="zk_ml5_face_count"></block></value>
                      </block>
                    </next></block>
                  </next></block>
                </next></block>
              </next></block>
            </next></block>
          </next></block>
        </next></block>
      </next></block>
      <block type="zk_when_mqtt_topic" x="520" y="40">
        <field name="TOPIC">DFRobot/Seifer</field><next>
        <block type="zk_print"><value name="V"><block type="zk_mqtt_msg"></block></value></block>
      </next></block>
    </xml>`;
    const ws = window.Blockly.getMainWorkspace();
    ws.clear();
    window.Blockly.Xml.domToWorkspace(window.Blockly.utils.xml.textToDom(xml), ws);
  });
  await page.click('#btn-run');
  await page.waitForTimeout(3200);
  const run = await page.evaluate(() => {
    const s = window.ZKB.Ml5._state(1);
    return { cam: window.ZKB.Ml5._cam().ready, samples: s.knn.samples.length,
      label: s.knn.label, faces: s.face.on };
  });
  check('★ 运行后摄像头打开并训练、识别',
    run.cam && run.samples >= 1 && !!run.label, JSON.stringify(run));
  await page.evaluate(() => {
    const c = window.ZKB.SIoTConfig;
    c.open('send');
    document.getElementById('siot-send-topic').value = 'DFRobot/Seifer';
    document.getElementById('siot-send-msg').value = 'run-r73';
    document.getElementById('siot-send').click();
    c.close();
  });
  await page.waitForTimeout(700);
  const got = await page.evaluate(() => {
    const rt = window.ZKB.SimEngine.runtime && window.ZKB.SimEngine.runtime();
    return rt && rt.mqttMsg ? rt.mqttMsg() : '';
  });
  check('★ SIoT 发送的消息被运行中的程序收到', got === 'run-r73', got);
  await page.evaluate(() => window.ZKB.Ml5.setCamOn(false));
  await page.click('#btn-stop');
  await page.waitForTimeout(300);

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
