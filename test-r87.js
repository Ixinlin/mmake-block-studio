/* ============================================================
 * 第八十七轮测试：循环默认值 / 飞出层保持 / C 形包裹 /
 *                舞台参数 / 风扇停转 / 拓展库开关式添加
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = __dirname;
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 380) : '')); }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第八十七轮：工具箱交互 / C 形包裹 / 舞台参数 / 设备开关');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const win = dom.window, B = win.Blockly, Z = win.ZKB, doc = win.document;
  const src = {
    app: fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8'),
    blocks: fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8'),
    toolbox: fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8'),
    stage: fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8'),
    board: fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8'),
    css: fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8')
  };
  const click = (el) => el && el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const q = (s) => doc.querySelector(s);

  /* ================= A. 循环默认值 ================= */
  section('A. 控制模块循环默认值');
  check('★ 内置条件循环默认 MODE=UNTIL',
    /this\.getField\('MODE'\);?[\s\S]{0,100}f\.setValue\('UNTIL'\)/.test(src.blocks) ||
    /f\.setValue\('UNTIL'\)/.test(src.blocks));
  const ws = B.getMainWorkspace();
  const loop = ws.newBlock('controls_whileUntil');
  check('★ 新建「重复直到条件满足」积木，字段值为 UNTIL',
    loop.getFieldValue('MODE') === 'UNTIL', loop.getFieldValue('MODE'));
  const tb = Z.buildToolboxXml(['control']);
  check('★ 工具箱预置条件循环为 UNTIL',
    /type="controls_whileUntil"/.test(tb) && /<field name="MODE">UNTIL<\/field>/.test(tb));
  const xmlWhile = '<xml xmlns="https://developers.google.com/blockly/xml">' +
    '<block type="controls_whileUntil"><field name="MODE">WHILE</field></block></xml>';
  const wsOld = new B.Workspace();
  B.Xml.domToWorkspace(B.utils.xml.textToDom(xmlWhile), wsOld);
  check('★ 老工程 WHILE 仍可载入（XML 字段覆盖默认值）',
    wsOld.getAllBlocks(false)[0].getFieldValue('MODE') === 'WHILE',
    wsOld.getAllBlocks(false)[0].getFieldValue('MODE'));
  wsOld.dispose();
  loop.dispose();

  /* ================= B. 飞出层保持与收起按钮 ================= */
  section('B. 工具箱飞出层保持展开 / 收起按钮');
  check('★ 已实现飞出层保持逻辑',
    /function bindFlyoutKeep\(\)/.test(src.app) && /bindFlyoutKeep\(\);/.test(src.app) &&
    /flyoutPinned/.test(src.app));
  check('★ 拖拽结束后重新显示飞出层',
    /Blockly\.Events\.BLOCK_DRAG/.test(src.app) && /refreshSelection\(\)/.test(src.app));
  check('★ 点编程区空白解除保持',
    /blocklyMainBackground/.test(src.app) && /flyoutPinned = false/.test(src.app));
  check('★ 有「收起」按钮 DOM 与样式',
    /className = 'zk-flyout-collapse'/.test(src.app) && /textContent = '收起'/.test(src.app) &&
    /\.zk-flyout-collapse\{/.test(src.css));
  click(q('#btn-ext-lib'));
  await new Promise(r => setTimeout(r, 120));
  const extOpen = q('#ext-lib-mask') && !q('#ext-lib-mask').classList.contains('hidden');
  check('★ 拓展库弹窗可打开（页面初始化正常）', !!extOpen);
  click(q('#ext-close') || q('#btn-ext-close'));
  await new Promise(r => setTimeout(r, 100));

  /* ================= C. C 形积木自动包裹 ================= */
  section('C. C 形积木自动拼接');
  check('★ 包裹逻辑在用户手势后延迟执行（修复事件顺序）',
    /setTimeout\(function \(\) \{[\s\S]{0,220}pendingWrap/.test(src.app));
  const ws2 = new B.Workspace();
  const forever = ws2.newBlock('controls_forever');
  const text = ws2.newBlock('zk_print');
  /* 把文字积木接到 C 形块后面（模拟拖到「屏幕显示」上方） */
  forever.nextConnection.connect(text.previousConnection);
  const wrapped = Z.wrapStatementBlock(forever.id);
  const inside = forever.getInput('SUBSTACK') && forever.getInput('SUBSTACK').connection.targetBlock();
  check('★ 后面的积木被自动包进 C 形执行槽',
    wrapped === true && inside === text, JSON.stringify({ wrapped, inside: inside && inside.type }));
  check('★ 包裹后不再挂在 C 形块后方',
    !forever.nextConnection.isConnected());
  ws2.dispose();

  /* ================= D. 舞台参数与位置 ================= */
  section('D. 舞台模式直接调参 / 设备上移');
  const specNames = ['pot', 'pm25Sensor', 'micSensor', 'baroSensor',
    'wallSwitch', 'colorSensor', 'angleSensor'];
  check('★ 七个新舞台参数规格齐全',
    specNames.every(n => new RegExp('\\b' + n + ':\\s*\\{').test(src.stage)),
    JSON.stringify(specNames.map(n => [n, new RegExp('\\b' + n + ':\\s*\\{').test(src.stage)])));
  check('★ 参数卡写入设备状态并联动仿真卡片',
    /dv\[f\.key\] = v/.test(src.stage) && /refreshCards\(spec\.dev\)/.test(src.stage));
  check('★ 联动设备默认位置上移（VH*0.78 → 0.68）',
    /VH \* 0\.68/.test(src.stage) && !/VH \* 0\.78/.test(src.stage));
  check('★ 设备状态字段与规格对应',
    Z.state.devices.soil && Z.state.devices.soil.v !== undefined &&
    Z.state.devices.pm25.v !== undefined && Z.state.devices.mic.v !== undefined &&
    Z.state.devices.baro.p !== undefined && Z.state.devices.button.on !== undefined &&
    Z.state.devices.color.c !== undefined && Z.state.devices.angle.deg !== undefined);

  /* ================= E. 风扇与拓展库开关 ================= */
  section('E. 风扇停转 / 拓展库开关式添加');
  check('★ 风扇初始不挂 spin 动画类',
    /<g class="fan-spin">/.test(src.board) && !/<g class="spin fan-spin">/.test(src.board));
  check('★ 程序把功率改为 0 时移除 spin',
    /else \{ blade\.classList\.remove\('spin'\)/.test(src.board));
  check('★ 拓展库点击切换：已添加则移除',
    /ZKB\.SimBoard\.removeDevice\(id\)/.test(src.app) &&
    /已取消添加/.test(src.app));
  check('★ 添加分支保留原有提示', /已添加：/.test(src.app));
  Z.SimBoard.setDevices([]);
  const before = Z.SimBoard.hasDevice('dht');
  click(q('#btn-ext-lib'));
  await new Promise(r => setTimeout(r, 150));
  const card1 = q('.ext-card[data-add="dht"]');
  check('★ 拓展库里有温湿度卡片', !!card1);
  click(card1);
  await new Promise(r => setTimeout(r, 180));
  const after1 = Z.SimBoard.hasDevice('dht');
  click(q('.ext-card[data-add="dht"]'));
  await new Promise(r => setTimeout(r, 180));
  const after2 = Z.SimBoard.hasDevice('dht');
  check('★ 第一次点击添加、第二次点击取消',
    before === false && after1 === true && after2 === false,
    JSON.stringify({ before, after1, after2 }));
  click(q('.ext-card[data-add="dht"]'));
  await new Promise(r => setTimeout(r, 180));
  check('★ 第三次点击又重新添加', Z.SimBoard.hasDevice('dht') === true);
  Z.SimBoard.setDevices([]);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
