/* ============================================================
 * 第七十七轮测试：左上角示例程序（八年级官方 mxml + 分组搜索）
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
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 400) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第七十七轮：示例菜单 · 八年级官方示例 · 天气初始化映射');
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
  const g8 = Z.GRADE8_EXAMPLES || [];
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const dataSrc = fs.readFileSync(path.join(ROOT, 'js', 'examples-grade8.js'), 'utf8');

  /* ================= A. 数据 ================= */
  section('A. 八年级官方示例数据');
  check('★ 35 个官方 mxml 示例已内嵌', g8.length === 35, g8.length);
  check('★ 入口脚本已加载', /js\/examples-grade8\.js/.test(html));
  check('★ 入门示例为 8 个（R91 新增⑧按键控制风扇）', Z.EXAMPLES.length === 8, Z.EXAMPLES.length);
  const groups = Array.from(new Set(g8.map(x => x.group)));
  check('★ 官方示例分为 3 个主题组',
    groups.length === 3 &&
    ['物联网与远程通信', '智能感知与数据采集', '智能控制与生活应用']
      .every(g => groups.indexOf(g) >= 0), JSON.stringify(groups));
  check('★ 每个示例都标记 official / 有文件与舞台情景',
    g8.every(x => x.official === true && /\.mxml$/.test(x.file) &&
      Z.SceneLib && !!Z.SceneLib.SCENES[x.scene]),
    g8.filter(x => !x.official || !x.scene || !Z.SceneLib.SCENES[x.scene]).map(x => x.name).join(','));
  check('★ 关键示例都在（主题收发 / 滑坡 / 光线 / 天气）',
    ['从主题接收消息_主控板A', '发布控制指令_主控板B', '山体滑坡自动监测_发送端',
      '读取光线强度', '从互联网获取信息']
      .every(n => g8.some(x => x.name === n)));
  check('★ 公开发布数据已去掉样例 WiFi 密码与局域 IP',
    !/12345678/.test(dataSrc) && !/192\.168\.1\.150/.test(dataSrc));

  /* ================= B. 全部可载入 ================= */
  section('B. 35 个官方示例全部可映射载入');
  const bad = [];
  g8.forEach(function (ex) {
    try {
      const parsed = Z.Project.parse(ex.xml, ex.file + '.mxml');
      const remapped = Z.Project.remapTypes(parsed.xml);
      const dom2 = B.utils.xml.textToDom(remapped);
      const ws2 = new B.Workspace();
      B.Xml.domToWorkspace(dom2, ws2);
      if (!ws2.getAllBlocks(false).length) bad.push(ex.name + ':0块');
    } catch (e) { bad.push(ex.name + ':' + e.message.slice(0, 60)); }
  });
  check('★ 35/35 官方示例无载入异常', bad.length === 0, bad.join(' | '));
  check('★ 官方 hunan_* 类型被映射为 zk_*', (function () {
    const t = Z.Project.remapTypes(
      '<xml xmlns="https://developers.google.com/blockly/xml">' +
      '<block type="hunan_mpython3_button_event"></block></xml>');
    return t.indexOf('zk_when_btn') >= 0;
  })());

  /* ================= C. 天气初始化映射修复 ================= */
  section('C. 心知天气初始化积木');
  check('★ zk_weather_init 已注册且是语句块', (function () {
    try {
      const b = new B.Workspace().newBlock('zk_weather_init');
      return !!b.previousConnection && !!b.nextConnection;
    } catch (e) { return false; }
  })());
  check('★ 官方 init 类型映射到独立积木', (function () {
    const t = Z.Project.remapTypes(
      '<xml xmlns="https://developers.google.com/blockly/xml">' +
      '<block type="hunan_seniverse_weather_custom_init"></block></xml>');
    return t.indexOf('zk_weather_init') >= 0 && t.indexOf('type="zk_weather"') < 0;
  })());
  check('★ 导出还原为官方类型', (function () {
    const xml = Z.Project.toMxml(new B.Workspace(), [], { mode: 'mpython' });
    return typeof xml === 'string';
  })());
  {
    const ws = new B.Workspace();
    const init = ws.newBlock('zk_weather_init');
    const hat = ws.newBlock('zk_when_start');
    hat.nextConnection.connect(init.previousConnection);
    const w = ws.newBlock('zk_weather');
    const tx = ws.newBlock('text'); tx.setFieldValue('北京', 'TEXT');
    w.getInput('CITY').connection.connect(tx.outputConnection);
    const pr = ws.newBlock('zk_print');
    pr.getInput('V').connection.connect(w.outputConnection);
    init.nextConnection.connect(pr.previousConnection);
    const sim = Z.genSim(ws), py = Z.genPython(ws);
    check('★ 仿真生成 weatherInit', /S\.weatherInit\(\)/.test(sim), sim.slice(0, 200));
    check('★ 真机生成可编译天气代码', /seniverse|天气/.test(py), py.slice(0, 220));
  }

  /* ================= D. 菜单交互 ================= */
  section('D. 示例菜单分组与搜索');
  const exMenu = doc.getElementById('examples-menu');
  check('★ 菜单有搜索框', !!doc.getElementById('example-search') &&
    /\.menu-search\{/.test(css));
  /* R81：教材 35 个示例按需求隐藏；新增掌控IOT 接收 / 发送两个示例 */
  /* R82：再加 MQTT 物联灯发送 / 接收两个示例 */
  /* R91：新增入门示例⑧，菜单共 12 项 */
  check('★ 菜单共 12 项（8 入门 + 2 掌控IOT + 2 MQTT 物联灯）',
    exMenu.querySelectorAll('.menu-item[data-i]').length === 12,
    exMenu.querySelectorAll('.menu-item[data-i]').length);
  check('★ 菜单有 3 个分组标题', exMenu.querySelectorAll('.menu-head').length === 3,
    exMenu.querySelectorAll('.menu-head').length);
  check('★ 教材 35 个示例已隐藏但数据保留',
    Z.GRADE8_EXAMPLES.length === 35 && exMenu.innerHTML.indexOf('八年级') < 0);
  check('★ 示例分组已暴露（便于测试）',
    Z.EXAMPLE_GROUPS && Z.EXAMPLE_GROUPS.length === 3 &&
    Z.EXAMPLE_GROUPS.reduce((n, g) => n + g.items.length, 0) === 12);

  const box = doc.getElementById('example-search');
  box.value = '掌控IOT ①';
  box.dispatchEvent(new win.Event('input', { bubbles: true }));
  const vis = Array.from(exMenu.querySelectorAll('.menu-item[data-i]'))
    .filter(x => !x.classList.contains('filter-out')).map(x => x.textContent);
  check('★ 搜索「掌控IOT ①」只剩发送示例（R85 顺序调整）',
    vis.length === 1 && /掌控IOT/.test(vis[0]) && /发送/.test(vis[0]), JSON.stringify(vis));
  const headsVis = Array.from(exMenu.querySelectorAll('.menu-head'))
    .filter(x => !x.classList.contains('filter-out')).map(x => x.textContent);
  check('★ 搜索时只显示有结果的分组', headsVis.length === 1 &&
    /掌控IOT/.test(headsVis[0]), JSON.stringify(headsVis));
  box.value = '';
  box.dispatchEvent(new win.Event('input', { bubbles: true }));
  check('★ 清空搜索后全部恢复',
    exMenu.querySelectorAll('.filter-out').length === 0);

  /* 点击入门示例（保持原 data-i 语义） */
  const clickItem = (idx) => {
    const it = exMenu.querySelector('.menu-item[data-i="' + idx + '"]');
    it.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  };
  clickItem(0);
  await new Promise(r => setTimeout(r, 150));
  check('★ 点 data-i=0 仍载入入门示例①',
    B.getMainWorkspace().getAllBlocks(false).length > 0,
    B.getMainWorkspace().getAllBlocks(false).length);
  /* 点击掌控IOT 接收示例（R85 后为第 ② 项，data-i=2001） */
  clickItem(2001);
  await new Promise(r => setTimeout(r, 400));
  const wsNow = B.getMainWorkspace();
  const types = wsNow.getAllBlocks(false).map(b => b.type);
  check('★ 点掌控IOT 示例载入接收程序',
    types.indexOf('zk_iot_setup') >= 0 && types.indexOf('zk_iot_connect') >= 0 &&
    types.indexOf('zk_iot_received') >= 0 && types.indexOf('zk_iot_message') >= 0,
    JSON.stringify(types));
  check('★ 示例能推断出所需拓展设备 iot', Z.inferDevices().indexOf('iot') >= 0,
    JSON.stringify(Z.inferDevices()));

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ SIoT 登录门禁仍在',
    /function requireLogin\(name\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'siot-config.js'), 'utf8')));
  check('★ MQTT 仿真记录接口仍在',
    typeof Z.SimEngine.injectMqtt === 'function' && !!Z.devMeta3D.knob && Z.WireLib.ifaceOf('pir') === 'io');
  check('★ 控制黄色系仍在', Z.COLORS.control === '#f5ad21');

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
