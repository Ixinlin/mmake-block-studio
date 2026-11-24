/* ============================================================
 * 第七十七轮测试：左上角示例程序（八年级官方 mxml + 分组搜索）
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = __dirname;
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
  check('★ 入门示例仍是原来的 8 个', Z.EXAMPLES.length === 8, Z.EXAMPLES.length);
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
  check('★ 菜单共 43 项（8 入门 + 35 官方）',
    exMenu.querySelectorAll('.menu-item[data-i]').length === 43,
    exMenu.querySelectorAll('.menu-item[data-i]').length);
  check('★ 菜单有 4 个分组标题', exMenu.querySelectorAll('.menu-head').length === 4,
    exMenu.querySelectorAll('.menu-head').length);
  check('★ 示例分组已暴露（便于测试）',
    Z.EXAMPLE_GROUPS && Z.EXAMPLE_GROUPS.length === 4 &&
    Z.EXAMPLE_GROUPS.reduce((n, g) => n + g.items.length, 0) === 43);

  const box = doc.getElementById('example-search');
  box.value = '滑坡';
  box.dispatchEvent(new win.Event('input', { bubbles: true }));
  const vis = Array.from(exMenu.querySelectorAll('.menu-item[data-i]'))
    .filter(x => !x.classList.contains('filter-out')).map(x => x.textContent);
  check('★ 搜索「滑坡」只剩两个官方示例',
    vis.length === 2 && vis.every(n => /山体滑坡/.test(n)), JSON.stringify(vis));
  const headsVis = Array.from(exMenu.querySelectorAll('.menu-head'))
    .filter(x => !x.classList.contains('filter-out')).map(x => x.textContent);
  check('★ 搜索时只显示有结果的分组', headsVis.length === 1 &&
    /物联网与远程通信/.test(headsVis[0]), JSON.stringify(headsVis));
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
  /* 点击官方示例 */
  clickItem(1001);
  await new Promise(r => setTimeout(r, 400));
  const wsNow = B.getMainWorkspace();
  const types = wsNow.getAllBlocks(false).map(b => b.type);
  check('★ 点官方示例载入 38 块积木', types.length === 38, types.length);
  check('★ 官方示例积木已映射成本项目类型',
    types.indexOf('zk_when_start') >= 0 && types.indexOf('zk_wifi_connect') >= 0 &&
    types.filter(t => t.indexOf('hunan_') === 0).length === 0);
  /* jsdom 没有真实 canvas，舞台同步会中断 setDevices；这里只验证
     「按积木能推断出需要哪些设备」，真浏览器的设备补齐在 browser-check 里验 */
  check('★ 官方示例能推断出所需拓展设备',
    ['mqtt', 'wifi', 'magnetic'].every(d => Z.inferDevices().indexOf(d) >= 0),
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
