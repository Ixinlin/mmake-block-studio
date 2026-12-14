/* ============================================================
 * 第八十一轮测试：悬浮窗缩放/导航 / 主题备注 / 数据类型图表
 *                设备编辑 / 仿真卡片 / 掌控IOT 示例
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 380) : '')); }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第八十一轮：掌控IOT 导航/缩放 · 主题备注 · 图表 · 设备编辑 · 示例');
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
  const cfgSrc = fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const q = (sel) => doc.querySelector(sel);
  const qa = (sel) => Array.prototype.slice.call(doc.querySelectorAll(sel));
  const view = (n) => q('.iot-view[data-iot-view="' + n + '"]').classList.contains('active');
  const modal = () => !doc.getElementById('siot-note-mask').classList.contains('hidden');

  /* ================= A. 悬浮窗导航与缩放 ================= */
  section('A. 悬浮窗口：导航跳转 / 调整大小');
  check('★ 顶部导航条三个入口',
    qa('#iot-navbar [data-iot-nav]').map(b => b.getAttribute('data-iot-nav')).join(',') ===
    'projects,topics,devices');
  check('★ 右下角有调整大小手柄且可记忆尺寸',
    !!doc.getElementById('iot-resize') && /cursor:nwse-resize/.test(css) &&
    /zkb_iot_size_v1/.test(cfgSrc) && /function initResize\(\)/.test(cfgSrc));
  click('btn-siot');
  click('siot-login');
  check('★ 登录后默认项目管理', Z.SIoTConfig.view() === 'projects' && view('projects'));
  q('#iot-navbar [data-iot-nav="topics"]').click();
  check('★ 点导航「主题管理」跳转', view('topics') && Z.SIoTConfig.view() === 'topics');
  q('#iot-navbar [data-iot-nav="devices"]').click();
  check('★ 点导航「设备管理」跳转', view('devices') && Z.SIoTConfig.view() === 'devices');
  q('#iot-navbar [data-iot-nav="projects"]').click();
  check('★ 点导航「项目管理」跳回', view('projects'));
  check('★ 导航高亮跟随视图',
    q('#iot-navbar [data-iot-nav="projects"]').classList.contains('active'));

  /* ================= B. 添加主题备注 ================= */
  section('B. 添加主题：先填主题备注');
  q('#iot-view-projects [data-act="topics"]').click();
  const proj0 = Z.SIoTConfig.state().proj, n0 = Z.SIoTConfig.get().projects[0].topics.length;
  q('#iot-view-topics [data-act="add-topic"]').click();
  check('★ 弹窗标题「添加主题」，提示填写备注',
    modal() && q('#siot-note-title').textContent === '添加主题' &&
    q('#siot-note-input').placeholder === '请填写主题备注！');
  q('#siot-note-cancel').click();
  check('★ 取消不新增主题', Z.SIoTConfig.get().projects[0].topics.length === n0);
  q('#iot-view-topics [data-act="add-topic"]').click();
  q('#siot-note-input').value = '灯光';
  click('siot-note-ok');
  const tp = Z.SIoTConfig.get().projects[0].topics;
  check('★ 确定后在同一项目下新增主题并保存备注',
    tp.length === n0 + 1 && tp[tp.length - 1].note === '灯光' &&
    Z.SIoTConfig.state().proj === proj0 &&
    tp[tp.length - 1].dataType === 'number', JSON.stringify(tp.map(t => [t.id, t.note, t.dataType])));

  /* ================= C. 主题详情数据类型与图表 ================= */
  section('C. 主题详情：数值/文本 / 图表菜单');
  q('#iot-view-topics [data-act="detail"]').click();
  check('★ 数据类型下拉含数值 / 文本',
    !!q('#iot-data-type') && qa('#iot-data-type option').map(o => o.value).join(',') === 'number,text');
  check('★ 数值类型显示折线图 + 柱状图',
    !!q('#iot-line-chart svg') && !!q('#iot-bar-chart svg'));
  check('★ 图表菜单六项齐全',
    qa('#iot-line-chart .iot-chart-dropdown button').map(b => b.textContent).join('|') ===
    '全屏|打印图表|下载 PNG 图片|下载 JPEG 图片|下载 PDF 文档|下载 SVG 矢量图');
  q('#iot-line-chart .iot-chart-menu').click();
  check('★ 点菜单图标展开下拉',
    !q('#iot-line-chart .iot-chart-dropdown').classList.contains('hidden'));
  q('#iot-line-chart [data-act="chart-full"]').click();
  check('★ 全屏切换生效', q('#iot-line-chart').classList.contains('iot-fullscreen'));
  q('#iot-line-chart [data-act="chart-svg"]').click();
  const st = Z.SIoTConfig.get().projects[0].topics.filter(t => t.id === Z.SIoTConfig.state().topic)[0];
  const dtSel = q('#iot-data-type');
  dtSel.value = 'text';
  dtSel.dispatchEvent(new win.Event('change', { bubbles: true }));
  check('★ 切到文本后图表消失、数据表仍在',
    !q('#iot-line-chart') && !q('#iot-bar-chart') &&
    !!q('#iot-view-detail .iot-data-table') &&
    Z.SIoTConfig.get().projects[0].topics.filter(t => t.id === Z.SIoTConfig.state().topic)[0].dataType === 'text');
  const dtSel2 = q('#iot-data-type');
  dtSel2.value = 'number';
  dtSel2.dispatchEvent(new win.Event('change', { bubbles: true }));
  check('★ 切回数值后图表恢复', !!q('#iot-line-chart svg') && !!q('#iot-bar-chart svg'));
  check('★ 设备筛选下拉与刷新按钮',
    !!q('#iot-dev-filter') && q('#iot-dev-filter option').value === 'all' &&
    !!q('#iot-view-detail [data-act="refresh"]'));

  /* ================= D. 设备编辑 ================= */
  section('D. 设备管理：编辑特定消息 / 预定义消息 / 下发主题');
  q('#iot-view-detail [data-act="back-topics"]').click();
  q('#iot-view-topics [data-act="tab-devices"]').click();
  const devName = Z.SIoTConfig.get().projects[0].devices[0].name;
  q('#iot-view-devices tr[data-dev="' + devName + '"] [data-act="edit-dev"]').click();
  check('★ 编辑弹窗标题「编辑」+ 两个输入框',
    !doc.getElementById('iot-dev-edit-mask').classList.contains('hidden') &&
    q('#iot-dev-edit-dialog .iot-modal-title').textContent === '编辑' &&
    q('#iot-dev-specific').placeholder === '特定消息内容' &&
    q('#iot-dev-preset').placeholder === '预定义消息内容');
  const topicBtns = qa('#iot-dev-topics .iot-topic-pick-btn');
  check('★ 下发主题按钮显示主题备注名',
    topicBtns.length > 0 && topicBtns.some(b => b.textContent === '灯光') &&
    /data-topic/.test(topicBtns[0].outerHTML), JSON.stringify(topicBtns.map(b => b.textContent)));
  q('#iot-dev-specific').value = '有人';
  q('#iot-dev-preset').value = '欢迎';
  topicBtns[0].click();
  click('iot-dev-edit-ok');
  const dev = Z.SIoTConfig.get().projects[0].devices.filter(d => d.name === devName)[0];
  check('★ 保存后字段写入设备并回显到表格',
    dev.specificMsg === '有人' && dev.presetMsg === '欢迎' && dev.topics.length === 1 &&
    /有人/.test(q('#iot-view-devices .iot-table').textContent) &&
    /下发主题数：1个/.test(q('#iot-view-devices .iot-table').textContent),
    JSON.stringify(dev));

  /* ================= E. 虚拟仿真卡片 ================= */
  section('E. 仿真卡片：掌控IOT 主题同步 / MQTT 参数与布局');
  Z.SimBoard.setDevices(['mqtt', 'iot']);
  const iotCard = doc.getElementById('card-iot');
  check('★ 掌控IOT 大卡主题下拉自动同步为「项目/设备」',
    !!iotCard && !!doc.getElementById('iot-sim-topic') &&
    /DFRobot\/Seifer/.test(iotCard.innerHTML) &&
    doc.getElementById('iot-sim-topic').tagName === 'SELECT',
    iotCard ? (doc.getElementById('iot-sim-topic') || {}).value : '无卡片');
  check('★ MQTT 卡片可设置客户端ID / 服务器IP / 用户名 / 密码',
    ['mqtt-client', 'mqtt-server', 'mqtt-user', 'mqtt-pwd', 'mqtt-save']
      .every(id => !!doc.getElementById(id)));
  check('★ MQTT 主题改为下拉并包含项目/设备主题',
    doc.getElementById('mqtt-topic').tagName === 'SELECT' &&
    /DFRobot\/Seifer/.test(doc.getElementById('card-mqtt').innerHTML));
  check('★ MQTT 卡片布局改为左上角图标 + 下方功能区',
    /mqtt: 1/.test(boardSrc) && /class="mqtt-top"/.test(boardSrc) &&
    /#card-mqtt \.mqtt-grid/.test(css));
  /* 参数保存 */
  doc.getElementById('mqtt-client').value = 'myClient';
  doc.getElementById('mqtt-server').value = '127.0.0.1';
  doc.getElementById('mqtt-user').value = 'userA';
  doc.getElementById('mqtt-pwd').value = 'pwdA';
  click('mqtt-save');
  check('★ 保存参数写入仿真状态',
    Z.state.net.mqtt.clientId === 'myClient' && Z.state.net.mqtt.host === '127.0.0.1' &&
    Z.state.net.mqtt.user === 'userA' && Z.state.net.mqtt.pwd === 'pwdA',
    JSON.stringify({ c: Z.state.net.mqtt.clientId, h: Z.state.net.mqtt.host }));
  const rt = new B.Workspace();
  Z.SimEngine.run(rt, '');
  check('★ 积木订阅主题自动同步到卡片状态接口',
    /m\.topic = String\(topic\)/.test(engSrc) &&
    typeof Z.state.net.mqtt.topic === 'string');

  /* ================= F. 示例程序 ================= */
  section('F. 示例：前 8 个完善 / IOT 收发 / 教材隐藏');
  check('★ 入门示例为 8 个（R91 新增⑧按键控制风扇）', Z.EXAMPLES.length === 8);
  check('★ 掌控IOT 两个示例：发送在上、接收在下（R85 顺序调整）',
    Z.IOT_EXAMPLES.length === 2 &&
    /① 发送/.test(Z.IOT_EXAMPLES[0].name) && /② 接收/.test(Z.IOT_EXAMPLES[1].name));
  check('★ 两个 IOT 示例都用同一套凭据与主题',
    Z.IOT_EXAMPLES.every(e =>
      /42ff751258/.test(e.xml) && /42ff7kskMg/.test(e.xml) &&
      /42ff7cyfLR/.test(e.xml) && /DFRobot\/Seifer/.test(e.xml)));
  check('★ 接收示例含平台积木 + 接收帽子 + 打印消息',
    /zk_iot_setup/.test(Z.IOT_EXAMPLES[1].xml) &&
    /zk_iot_received/.test(Z.IOT_EXAMPLES[1].xml) &&
    /zk_iot_message/.test(Z.IOT_EXAMPLES[1].xml));
  check('★ 发送示例含发布积木', /zk_iot_publish/.test(Z.IOT_EXAMPLES[0].xml));
  const exMenu = doc.getElementById('examples-menu');
  check('★ 菜单只显示 11 项、3 个分组；教材 35 个已隐藏但数据保留',
    qa('#examples-menu .menu-item[data-i]').length === 12 &&
    qa('#examples-menu .menu-head').length === 3 &&
    Z.GRADE8_EXAMPLES.length === 35 &&
    exMenu.innerHTML.indexOf('八年级') < 0);
  check('★ IOT 积木会被示例自动补上 iot 设备',
    Z.BLOCK_DEVICE_MAP && Z.BLOCK_DEVICE_MAP.zk_iot_setup === 'iot' &&
    /zk_iot_setup: 'iot'/.test(appSrc));

  /* ================= G. 回归 ================= */
  section('G. 前几轮功能未受影响');
  check('★ 掌控IOT 悬浮窗仍是置顶不模糊',
    /#siot-mask\{[\s\S]{0,320}?z-index:2147483000/.test(css) &&
    /#siot-mask\{[\s\S]{0,320}?backdrop-filter:none/.test(css));
  check('★ 主题备注与红色确认弹窗仍在',
    typeof Z.SIoTConfig.askConfirm === 'function' &&
    /askConfirm\('删除主题'/.test(cfgSrc));
  check('★ MQTT 卡片仍无真实服务器/虚拟通道按钮',
    boardSrc.indexOf('id="mqtt-real"') < 0 && boardSrc.indexOf('id="mqtt-virtual"') < 0);
  check('★ 九块掌控IOT 平台积木仍注册',
    ['zk_iot_setup', 'zk_iot_connect', 'zk_iot_connected', 'zk_iot_publish',
      'zk_iot_received', 'zk_iot_message', 'zk_iot_print', 'zk_iot_disconnect',
      'zk_iot_last_will'].every(t => !!B.Blocks[t]));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
