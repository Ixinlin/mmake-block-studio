/* ============================================================
 * 第八十轮测试：掌控IOT 悬浮窗 / 项目·主题·设备 / 平台积木 / 虚拟仿真大卡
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
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 360) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第八十轮：掌控IOT 悬浮窗 · 项目/主题/设备 · 平台积木 · 局域网大卡');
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
  const busSrc = fs.readFileSync(path.join(ROOT, 'js', 'mqtt-bus.js'), 'utf8');
  const pySrc = fs.readFileSync(path.join(ROOT, 'js', 'gen-python.js'), 'utf8');
  const simSrc = fs.readFileSync(path.join(ROOT, 'js', 'gen-sim.js'), 'utf8');
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const q = (sel) => doc.querySelector(sel);
  const qa = (sel) => Array.prototype.slice.call(doc.querySelectorAll(sel));
  const view = (n) => q('.iot-view[data-iot-view="' + n + '"]').classList.contains('active');
  const modal = () => !doc.getElementById('siot-note-mask').classList.contains('hidden');

  /* ================= A. 悬浮窗 / 登录 ================= */
  section('A. 掌控IOT 悬浮窗口与登录');
  check('★ 顶栏按钮改名为「掌控IOT」', /☁ 掌控IOT/.test(html));
  check('★ 窗口标题为「掌控IOT」', /class="iot-brand">掌控IOT</.test(html));
  check('★ 改成悬浮窗：不铺满屏幕、背景不模糊、不拦截点击',
    /#siot-mask\{[\s\S]{0,320}?background:transparent/.test(css) &&
    /#siot-mask\{[\s\S]{0,320}?backdrop-filter:none/.test(css) &&
    /#siot-mask\{[\s\S]{0,320}?pointer-events:none/.test(css) &&
    !/#siot-mask\{[^}]*inset:0/.test(css));
  check('★ 默认置顶（高于 Blockly 100000）',
    /#siot-mask\{[\s\S]{0,320}?z-index:2147483000/.test(css) &&
    Number((win.getComputedStyle(doc.getElementById('siot-mask')).zIndex || '0')) > 100000);
  check('★ 标题栏可拖动且位置可记忆',
    /function initDrag\(\)/.test(cfgSrc) && /zkb_iot_pos_v1/.test(cfgSrc) &&
    /\.iot-head\{[\s\S]{0,220}?cursor:move/.test(css) &&
    !!doc.getElementById('iot-head'));
  check('★ 提供置顶 / 收起 / 关闭按钮',
    ['iot-pin', 'iot-min', 'iot-close'].every(id => !!doc.getElementById(id)));
  check('★ 登录只要帐号 + 密码',
    !q('#iot-view-login #siot-user').parentElement.classList.contains('hidden') &&
    !q('#iot-view-login #siot-pwd').parentElement.classList.contains('hidden') &&
    q('#iot-view-login #siot-server').parentElement.classList.contains('hidden') &&
    q('#iot-view-login #siot-client').parentElement.classList.contains('hidden'));
  check('★ 本地版 SIoT_V2_Win_2618 已移除', html.indexOf('SIoT_V2_Win_2618') < 0);
  check('★ 掌控IOT（在线版）移到窗口最下方友情链接',
    /class="iot-foot"/.test(html) &&
    html.indexOf('class="iot-foot"') > html.indexOf('class="iot-main"') &&
    /href="https:\/\/iot\.mpython\.cn\/"/.test(html) &&
    /href="https:\/\/iot\.mpython\.cn\/help\?type=2"/.test(html));
  check('★ 通用弹窗使用红色主题', !!q('#siot-note-dialog.iot-modal') &&
    /\.iot-modal-title\{[^}]*color:#e8281e/.test(css));

  /* ================= B. 项目管理 ================= */
  section('B. 项目管理：添加项目弹窗 / 卡片网格');
  check('★ 初始停在登录页', Z.SIoTConfig.view() === 'login' && view('login'));
  click('btn-siot');
  check('★ 点顶栏打开悬浮窗', !doc.getElementById('siot-mask').classList.contains('hidden'));
  click('siot-login');
  check('★ 登录后进入项目管理', Z.SIoTConfig.view() === 'projects' && view('projects'));
  check('★ 项目管理有「添加项目」大卡片与项目网格',
    !!q('#iot-view-projects [data-act="add-proj"]') &&
    !!q('#iot-view-projects .iot-proj-grid') &&
    /项目管理/.test(q('#iot-view-projects .iot-page-title').textContent));
  check('★ 项目卡片显示主题数 / 设备数与两个「查看」',
    /主题：/.test(q('#iot-view-projects .iot-proj-card').textContent) &&
    /设备：/.test(q('#iot-view-projects .iot-proj-card').textContent) &&
    !!q('#iot-view-projects [data-act="topics"]') &&
    !!q('#iot-view-projects [data-act="devices"]'));
  q('#iot-view-projects [data-act="add-proj"]').click();
  check('★ 出现「添加项目」弹窗（确定 / 取消）',
    modal() && q('#siot-note-title').textContent === '添加项目' &&
    /请输入项目名称/.test(q('#siot-note-input').placeholder) &&
    !!q('#siot-note-ok') && !!q('#siot-note-cancel'));
  q('#siot-note-cancel').click();
  const n0 = Z.SIoTConfig.get().projects.length;
  check('★ 点取消不新增项目', !modal() && Z.SIoTConfig.get().projects.length === n0);
  q('#iot-view-projects [data-act="add-proj"]').click();
  q('#siot-note-input').value = '智慧教室';
  click('siot-note-ok');
  check('★ 输入项目名并确定后成功新增',
    Z.SIoTConfig.get().projects.length === n0 + 1 &&
    Z.SIoTConfig.get().projects.some(p => p.id === '智慧教室'));

  /* ================= C. 主题管理 / 详情 ================= */
  section('C. 主题：自动生成 / 复制 / 备注 / 详情图表 / 清空删除');
  q('#iot-view-projects [data-act="topics"]').click();
  check('★ 进入主题管理，红色页签含主题管理 / 设备管理',
    view('topics') && /主题管理/.test(q('#iot-view-topics .iot-redtabs').textContent) &&
    /设备管理/.test(q('#iot-view-topics .iot-redtabs').textContent));
  check('★ 主题表格五列齐全',
    ['项目名称', '主题名称', '使用情况', '备注', '操作']
      .every(t => q('#iot-view-topics .iot-table').textContent.indexOf(t) >= 0));
  check('★ 主题名可复制、备注可编辑',
    !!q('#iot-view-topics [data-act="copy"]') &&
    !!q('#iot-view-topics [data-act="edit-note"]'));
  const t0 = Z.SIoTConfig.get().projects[0].topics.length;
  q('#iot-view-topics [data-act="add-topic"]').click();
  /* R81：先弹窗填写主题备注，确定后才在同一项目下新建主题 */
  check('★ 「添加主题」弹窗提示填写主题备注',
    modal() && q('#siot-note-title').textContent === '添加主题' &&
    /请填写主题备注/.test(q('#siot-note-input').placeholder));
  q('#siot-note-input').value = '灯光';
  click('siot-note-ok');
  const topicsNow = Z.SIoTConfig.get().projects[0].topics;
  check('★ 添加主题自动生成 10 位主题名并保存备注',
    topicsNow.length === t0 + 1 && topicsNow[topicsNow.length - 1].id.length === 10 &&
    /^[0-9a-zA-Z]{10}$/.test(topicsNow[topicsNow.length - 1].id) &&
    topicsNow[topicsNow.length - 1].note === '灯光' &&
    Z.SIoTConfig.state().proj === Z.SIoTConfig.get().projects[0].id,
    JSON.stringify(topicsNow.map(t => t.id)));
  q('#iot-view-topics [data-act="edit-note"]').click();
  check('★ 备注弹窗标题为「编辑备注」', modal() && q('#siot-note-title').textContent === '编辑备注');
  q('#siot-note-input').value = '三楼实验室';
  click('siot-note-ok');
  check('★ 备注保存成功',
    Z.SIoTConfig.get().projects[0].topics[0].note === '三楼实验室' &&
    /三楼实验室/.test(q('#iot-view-topics .iot-table').textContent));
  q('#iot-view-topics [data-act="detail"]').click();
  check('★ 主题详情：左折线图 + 右柱状图',
    view('detail') && !!q('#iot-line-chart svg path') && !!q('#iot-bar-chart svg rect') &&
    /折线图/.test(q('#iot-line-chart').textContent) && /柱状图/.test(q('#iot-bar-chart').textContent));
  check('★ 详情下方数据表三列（设备ID / 日期 / 数据）',
    ['设备ID', '日期', '数据'].every(t => q('#iot-view-detail .iot-data-table').textContent.indexOf(t) >= 0));
  check('★ 详情可发送消息、自动更新、查询、下载',
    !!q('#iot-detail-msg') && !!q('#iot-view-detail [data-act="send-topic"]') &&
    !!q('#iot-view-detail [data-act="auto"]') && !!q('#iot-view-detail [data-act="refresh"]') &&
    !!q('#iot-view-detail [data-act="download"]'));
  const tid = Z.SIoTConfig.state().topic;
  const before = Z.SIoTConfig.get().projects[0].topics.filter(t => t.id === tid)[0].msgs.length;
  q('#iot-detail-msg').value = '25.5';
  q('#iot-view-detail [data-act="send-topic"]').click();
  const afterT = Z.SIoTConfig.get().projects[0].topics.filter(t => t.id === tid)[0];
  check('★ 发送消息写入主题数据（设备ID / 时间 / 内容）',
    afterT.msgs.length === before + 1 && afterT.msgs[afterT.msgs.length - 1].m === '25.5' &&
    afterT.msgs[afterT.msgs.length - 1].dev &&
    afterT.msgs[afterT.msgs.length - 1].t > 0, JSON.stringify(afterT.msgs));
  q('#iot-view-detail [data-act="clear-data"]').click();
  check('★ 清空数据出现红色警告确认弹窗',
    modal() && !q('#iot-modal-warn').classList.contains('hidden') &&
    /确定清除主题/.test(q('#iot-modal-sub').textContent) &&
    /操作后不可恢复/.test(q('#iot-modal-sub').textContent));
  click('siot-note-ok');
  check('★ 确认后数据清空',
    Z.SIoTConfig.get().projects[0].topics.filter(t => t.id === tid)[0].msgs.length === 0);
  q('#iot-view-detail [data-act="back-topics"]').click();
  const delId = Z.SIoTConfig.get().projects[0].topics[0].id;
  q('#iot-view-topics [data-act="del-topic"]').click();
  check('★ 删除主题出现确认弹窗（含主题名）',
    modal() && /确定删除主题/.test(q('#iot-modal-sub').textContent) &&
    q('#iot-modal-sub').textContent.indexOf(delId) >= 0);
  click('siot-note-ok');
  check('★ 确认后主题删除',
    !Z.SIoTConfig.get().projects[0].topics.some(t => t.id === delId));

  /* ================= D. 设备管理 ================= */
  section('D. 设备管理：添加设备自动生成凭据');
  q('#iot-view-topics [data-act="tab-devices"]').click();
  check('★ 进入设备管理，六列表头齐全',
    view('devices') && ['设备名称', 'client_id', 'User/Password', '是否在线', '触发规则', '操作']
      .every(t => q('#iot-view-devices .iot-table').textContent.indexOf(t) >= 0));
  const d0 = Z.SIoTConfig.get().projects[0].devices.length;
  q('#iot-view-devices [data-act="add-dev"]').click();
  check('★ 出现「添加设备」弹窗', modal() && q('#siot-note-title').textContent === '添加设备' &&
    /请输入设备名称/.test(q('#siot-note-input').placeholder));
  q('#siot-note-input').value = '灯1';
  click('siot-note-ok');
  const devs = Z.SIoTConfig.get().projects[0].devices;
  const nd = devs[devs.length - 1];
  check('★ 新设备自动生成 client_id / User / Password（10 位且互不相同）',
    devs.length === d0 + 1 && nd.name === '灯1' &&
    /^[0-9a-zA-Z]{10}$/.test(nd.clientId) && /^[0-9a-zA-Z]{10}$/.test(nd.user) &&
    /^[0-9a-zA-Z]{10}$/.test(nd.password) &&
    nd.clientId !== nd.user && nd.user !== nd.password,
    JSON.stringify(nd));
  check('★ 凭据可复制、设备可删除',
    qa('#iot-view-devices [data-act="copy"]').length >= 3 &&
    !!q('#iot-view-devices [data-act="del-dev"]'));
  q('#iot-view-devices tr[data-dev="灯1"] [data-act="del-dev"]').click();
  click('siot-note-ok');
  check('★ 确认后设备删除（默认设备凭据保留）',
    Z.SIoTConfig.get().projects[0].devices.length === d0 &&
    Z.SIoTConfig.get().projects[0].devices.some(d => d.name === 'Seifer'));

  /* ================= E. 掌控IOT 平台积木 ================= */
  section('E. 拓展库「通讯网络 → 掌控IOT」与平台积木');
  const types = ['zk_iot_setup', 'zk_iot_connect', 'zk_iot_connected',
    'zk_iot_publish', 'zk_iot_received', 'zk_iot_message',
    'zk_iot_print', 'zk_iot_disconnect', 'zk_iot_last_will'];
  check('★ 九块掌控IOT 积木全部注册', types.every(t => !!B.Blocks[t]));
  check('★ 拓展库通讯网络新增「掌控IOT」设备',
    Z.DEVICE_LIST.some(d => d.id === 'iot' && d.cat === 'network' && d.name === '掌控IOT') &&
    !!Z.deviceIcon('iot'));
  const tbXml = Z.buildToolboxXml(['iot']);
  check('★ 工具箱出现「掌控IOT」分类并含九块积木',
    /<category name="掌控IOT"/.test(tbXml) && types.every(t => tbXml.indexOf('type="' + t + '"') >= 0));
  check('★ 平台积木三个输入口 CLIENT_ID / USER / PASSWORD', (function () {
    const ws = new B.Workspace(), b = ws.newBlock('zk_iot_setup');
    return ['CLIENT_ID', 'USER', 'PASSWORD'].every(k => !!b.getInput(k));
  })());
  check('★ CLIENT_ID / USER / PASSWORD 默认值带入设备管理凭据',
    /<field name="TEXT">42ff751258<\/field>/.test(tbXml) &&
    /<field name="TEXT">42ff7kskMg<\/field>/.test(tbXml) &&
    /<field name="TEXT">42ff7cyfLR<\/field>/.test(tbXml));
  if (fs.existsSync(path.join(ROOT, '参考资料', 'siot', '掌控IOT积木参考', '掌控IOT.mxml'))) {
    const refPath = path.join(ROOT, '参考资料', 'siot', '掌控IOT积木参考', '掌控IOT.mxml');
    const remapped = Z.Project.remapTypes(fs.readFileSync(refPath, 'utf8'));
    check('★ 官方参考 mxml 能还原成本项目掌控IOT 积木',
      ['zk_iot_setup', 'zk_iot_connect', 'zk_iot_connected', 'zk_iot_publish',
        'zk_iot_received', 'zk_iot_message', 'zk_iot_disconnect', 'zk_iot_last_will']
        .every(t => remapped.indexOf('type="' + t + '"') >= 0), remapped.slice(0, 260));
    check('★ 官方字段名正确映射（client_id/user/password）',
      /name="CLIENT_ID"/.test(remapped) && /name="USER"/.test(remapped) &&
      /name="PASSWORD"/.test(remapped));
  } else {
    console.log("  ○ 参考资料未随开源仓库分发，跳过官方掌控IOT 参考断言");
  }
  check('★ 生成器：真机 MQTTClient → iot.mpython.cn',
    /PY\.forBlock\['zk_iot_setup'\]/.test(pySrc) && /iot\.mpython\.cn/.test(pySrc) &&
    /from umqtt\.robust import MQTTClient/.test(pySrc));
  check('★ 生成器：仿真复用 MQTT 运行时',
    /F\['zk_iot_setup'\]/.test(simSrc) && /S\.mqttPub/.test(simSrc) &&
    /zk_iot_received/.test(simSrc));
  {
    const ws = new B.Workspace();
    const xml = '<xml xmlns="https://developers.google.com/blockly/xml">' +
      '<block type="zk_iot_setup" x="0" y="0">' +
      '<value name="CLIENT_ID"><shadow type="text"><field name="TEXT">cid</field></shadow></value>' +
      '<value name="USER"><shadow type="text"><field name="TEXT">usr</field></shadow></value>' +
      '<value name="PASSWORD"><shadow type="text"><field name="TEXT">pwd</field></shadow></value>' +
      '<next><block type="zk_iot_connect"><next><block type="zk_iot_publish">' +
      '<value name="MSG"><shadow type="text"><field name="TEXT">hello</field></shadow></value>' +
      '<value name="TOPIC"><shadow type="text"><field name="TEXT">topic1</field></shadow></value>' +
      '</block></next></block></next></block></xml>';
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    const py = Z.genPython(ws), sim = Z.genSim(ws);
    check('★ 真机代码可编译且含 connect / publish',
      /mqtt = MQTTClient\('cid', 'iot\.mpython\.cn', 1883, 'usr', 'pwd', 0\)/.test(py) &&
      /mqtt\.connect\(\)/.test(py) && /mqtt\.publish/.test(py), py.slice(-260));
    check('★ 仿真代码含 mqttSetup / mqttDoConnect / mqttPub',
      /S\.mqttSetup/.test(sim) && /S\.mqttDoConnect/.test(sim) && /S\.mqttPub/.test(sim));
  }

  /* ================= F. 虚拟仿真 ================= */
  section('F. 掌控IOT 大卡与 MQTT 卡片精简');
  check('★ 掌控IOT 是「大卡」（跨两列）', /iot:\s*1/.test(boardSrc) &&
    /#card-iot \.mqtt-grid/.test(css));
  check('★ 大卡支持同一局域网多设备',
    /case 'iot'/.test(boardSrc) && /v-iot-peers/.test(boardSrc) &&
    /iot-sim-send/.test(boardSrc) && /主题自动同步为「项目名称\/设备名称」/.test(boardSrc));
  check('★ MqttBus 提供设备发现接口',
    /peers:\s*peerList/.test(busSrc) && /onPeers:/.test(busSrc) &&
    /setPeerName:/.test(busSrc) && typeof Z.MqttBus.peers === 'function' &&
    Z.MqttBus.peers().length >= 1);
  check('★ MQTT 卡片去掉真实服务器 / 虚拟通道按钮与地址框',
    boardSrc.indexOf('id="mqtt-real"') < 0 && boardSrc.indexOf('id="mqtt-virtual"') < 0 &&
    boardSrc.indexOf('id="mqtt-ws"') < 0 &&
    !doc.getElementById('mqtt-real') && !doc.getElementById('mqtt-ws'));
  check('★ 同一时刻的同一条消息折叠成一行显示（数据层仍保留）',
    /prev\.both = true/.test(boardSrc) && /h\.both \? '↕'/.test(boardSrc) &&
    /function iotPush/.test(boardSrc));
  check('★ MqttBus 仍能程序化连接真实通道（积木可用）',
    typeof Z.MqttBus.open === 'function' && typeof Z.MqttBus.isReal === 'function');

  /* ================= G. 回归 ================= */
  section('G. 历史功能未受影响');
  check('★ 旧四页签兼容层仍在（4 个 .siot-tab）', qa('.siot-tab').length === 4);
  check('★ 消息监控 / 备注 / 主题下拉接口仍在',
    typeof Z.SIoTConfig.openMonitor === 'function' &&
    typeof Z.SIoTConfig.askNote === 'function' &&
    typeof Z.SIoTConfig.refreshTopicSelect === 'function');
  check('★ 登录门禁仍在（requireLogin）', /function requireLogin\(name\)/.test(cfgSrc));
  check('★ 八年级示例 35 个仍在', Z.GRADE8_EXAMPLES.length === 35);
  check('★ 右下角 MQTT 弹窗仍不存在', !doc.getElementById('mqtt-popup'));
  check('★ 控制「等待直到」仍在', !!B.Blocks.zk_wait_until);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
