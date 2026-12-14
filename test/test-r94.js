/* ============================================================
 * 第九十四轮测试：心率血氧模块 / 屏幕按行显示 / 更换主控 3.0 /
 *                 传感器调节面板移位 / 风扇卡片优化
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
  console.log('第九十四轮：心率血氧 / 屏幕行 / 主控 3.0 / 面板与风扇');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const Z = dom.window.ZKB, B = dom.window.Blockly, doc = dom.window.document;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    defs: src('js/blocks-defs.js'), toolbox: src('js/toolbox.js'),
    py: src('js/gen-python.js'), sim: src('js/gen-sim.js'),
    eng: src('js/sim-engine.js'), board: src('js/sim-board.js'),
    dev: src('js/devices.js'), intro: src('js/device-intro.js'),
    proj: src('js/project.js'), wire: src('js/wirelib.js'),
    app: src('js/app.js'), css: src('css/style.css'), html: src('index.html'),
    exe: src('tools/build-exe.js'), publish: src('tools/build-publish.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 心率血氧模块：设备与积木 ============ */
  section('A. 心率血氧模块（设备 / 图标 / 分类 / 介绍）');
  const meta = Z.deviceMeta('heartRate');
  check('★ DEVICE_LIST 新增心率血氧模块', !!meta && meta.name === '心率血氧模块');
  check('★ 走 I2C 口并带真实产品图', !!meta && meta.pins.indexOf('I2C_5V') >= 0 &&
    meta.photo === 'assets/heart-rate-module.png');
  check('★ 产品图文件存在', fs.existsSync(path.join(ROOT, 'assets/heart-rate-module.png')));
  check('★ 设备 SVG 图标可生成', has(Z.deviceIcon('heartRate', 56), '<svg'));
  check('★ 拓展库大卡片：重绘矢量图优先、产品图兜底',
    has(S.app, 'd.art && ZKB.deviceArt') && has(S.app, "d.photo ? '<img class=\"ext-photo\"") &&
    has(S.css, '.ext-art{'));
  check('★ 设备介绍四段文案齐全', has(S.intro, 'heartRate: {') &&
    has(S.intro, '适用于指尖手指测量，不适用于手腕手指测量'));
  check('★ 接线库把它归为 I2C 4Pin', has(S.wire, "heartRate: 'i2c'") &&
    has(S.wire, 'heartRate: 4') && !!(Z.WireLib && Z.WireLib.requiresConnection('heartRate')));
  ['zk_hr_init', 'zk_hr_measure', 'zk_hr_result'].forEach(t =>
    check('★ 积木已注册 ' + t, !!B.Blocks[t]));
  const hrXml = Z.buildToolboxXml(['heartRate']);
  check('★ 工具箱新增「心率血氧模块」分类',
    /<category name="心率血氧模块"/.test(hrXml) &&
    ['zk_hr_init', 'zk_hr_measure', 'zk_hr_result'].every(t => hrXml.indexOf('type="' + t + '"') >= 0));
  const hrRes = B.Blocks['zk_hr_result'];
  check('★ 读取积木是数值型且只有两种测量项', !!hrRes &&
    (() => { const b = new B.Block(new B.Workspace(), 'zk_hr_result'); return b.outputConnection &&
      b.getField('SEL').getOptions().length === 2; })());

  /* ============ B. 心率积木代码生成 ============ */
  section('B. 心率血氧积木 → Python / 仿真');
  function buildWs(xml) {
    const w = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom('<xml>' + xml + '</xml>'), w);
    return w;
  }
  const hrProg = '<block type="zk_hr_init"><next>' +
    '<block type="zk_hr_measure"><next>' +
    '<block type="zk_print"><value name="V"><block type="zk_hr_result"><field name="SEL">ir_D</field></block></value>' +
    '</block></next></block></next></block>';
  const wHr = buildWs(hrProg);
  const pyHr = Z.genPython(wHr), simHr = Z.genSim(wHr);
  check('★ Python 注入官方 bluebit 初始化',
    has(pyHr, 'from bluebit import MAX30102') && has(pyHr, 'max30102 = MAX30102()'), pyHr.slice(0, 400));
  check('★ Python 生成 max30102.measurement()', has(pyHr, 'max30102.measurement()'));
  check('★ Python 心率值 = max30102.ir_D', has(pyHr, 'max30102.ir_D'));
  check('★ Python 血氧值 = max30102.red_D', has(Z.genPython(buildWs(
    '<block type="zk_print"><value name="V"><block type="zk_hr_result"><field name="SEL">red_D</field></block></value></block>')),
    'max30102.red_D'));
  check('★ 仿真生成 S.hr.init / measure / result',
    has(simHr, 'S.hr.init();') && has(simHr, 'S.hr.measure();') && has(simHr, 'S.hr.result("ir_D")'),
    simHr.slice(0, 400));
  check('★ 仿真运行时实现 hr 与 oled.line4 / clearLine',
    has(S.eng, 'hr: {') && has(S.eng, 'result: function (sel)') &&
    has(S.eng, 'line4: function (s, line, chinese)') && has(S.eng, 'clearLine: function (line)'));
  check('★ 心率读数落在合理区间（60~100 / 95~99）',
    has(S.eng, '60 + Math.floor(Math.random() * 41)') && has(S.eng, '95 + Math.floor(Math.random() * 5)'));
  check('★ 仿真卡片可显示读数并可手动测量',
    has(S.board, "case 'heartRate':") && has(S.board, "id=\"hr-measure\"") &&
    has(S.board, "painters[id] = paintHr"));

  /* ============ C. 官方 mxml 导入 / 导出 ============ */
  if (fs.existsSync(path.join(ROOT, '参考资料', '参考', '心率血氧模块积木.mxml'))) {
    section('C. 心率血氧模块积木.mxml 兼容');
    const mxml = fs.readFileSync(path.join(ROOT, '参考资料', '参考', '心率血氧模块积木.mxml'), 'utf8');
    const P = Z.Project;
    const remapped = P.remapTypes(P.parse(mxml, '心率血氧模块积木.mxml').xml);
    check('★ 三个官方类型都映射到本项目积木',
      /type="zk_hr_init"/.test(remapped) && /type="zk_hr_measure"/.test(remapped) &&
      /type="zk_hr_result"/.test(remapped), remapped.slice(0, 420));
    check('★ select 字段与值规范化为 SEL / ir_D',
      /<field name="SEL">ir_D<\/field>/.test(remapped), remapped.slice(0, 420));
    let loadOk = true, loadErr = '';
    try { B.Xml.domToWorkspace(B.utils.xml.textToDom('<xml>' +
      remapped.replace(/<\?xml[^>]*\?>/, '') + '</xml>'), new B.Workspace()); }
    catch (e) { loadOk = false; loadErr = e.message; }
    check('★ 官方参考工程可载入工作区', loadOk, loadErr);
    const exported = P.toMpythonTypes('<xml><block type="zk_hr_result"><field name="SEL">ir_D</field></block></xml>');
    check('★ 导出还原官方类型 + select 表达式',
      /type="mpython_bluebit_max30102_result"/.test(exported) &&
      /<field name="select">max30102\.ir_D<\/field>/.test(exported), exported.slice(0, 400));
    check('★ 官方 .py 参考与生成的调用一致',
      has(fs.readFileSync(path.join(ROOT, '参考资料', '参考', '心率血氧模块积木.py'), 'utf8'),
        'max30102.measurement()'));
  } else {
    console.log("  ○ 参考资料未随开源仓库分发，跳过官方工程 / .py 参考断言");
  }

  /* ============ D. 屏幕按行显示 / 清除 ============ */
  section('D. 屏幕显示（）在第几行 / 清除第几行');
  check('★ 两块新积木已注册', !!B.Blocks['zk_oled_text_line'] && !!B.Blocks['zk_oled_clear_line']);
  const tb = Z.buildToolboxXml([]);
  check('★ 都出现在「屏幕显示」分类',
    /<category name="屏幕显示"[^>]*>[\s\S]*?type="zk_oled_text_line"[\s\S]*?type="zk_oled_clear_line"[\s\S]*?<\/category>/.test(tb));
  check('★ 文字口自带「你好」影子块', has(S.toolbox, "zk_oled_text_line: [['T', '你好', 'text']]"));
  const wLine = buildWs('<block type="zk_oled_text_line"><field name="LINE">2</field>' +
    '<value name="T"><shadow type="text"><field name="TEXT">你好</field></shadow></value></block>' +
    '<block type="zk_oled_clear_line"><field name="LINE">4</field></block>');
  const pyLine = Z.genPython(wLine), simLine = Z.genSim(wLine);
  check('★ Python 第 2 行 = y 16，第 4 行 = y 48',
    has(pyLine, 'oled.rect(0, 16, 128, 16, 0)') && has(pyLine, 'oled.rect(0, 48, 128, 16, 0)'), pyLine.slice(0, 420));
  check('★ Python 含 DispChar 与 show', has(pyLine, 'oled.DispChar(') && has(pyLine, 'oled.show()'));
  check('★ 仿真生成 S.oled.line4 / clearLine',
    has(simLine, 'S.oled.line4(') && has(simLine, 'S.oled.clearLine(4)'), simLine.slice(0, 400));
  const opts = (new B.Block(new B.Workspace(), 'zk_oled_text_line')).getField('LINE').getOptions();
  check('★ 行号下拉最多 4 行', opts.length === 4 && opts[3][1] === '4');

  /* ============ E. 更换主控（掌控板 3.0） ============ */
  section('E. 虚拟仿真更换主控');
  check('★ 发布页右上角按钮与菜单存在',
    has(S.html, 'id="btn-board-switch"') && has(S.html, 'id="board-switch-menu"'));
  check('★ 菜单默认含掌控板与掌控板 3.0',
    has(S.html, 'data-board="mpython2"') && has(S.html, 'data-board="mpython3"'));
  check('★ 默认主控是掌控板（2.0）', Z.SimBoard.getMainBoard() === 'mpython2');
  check('★ 正 / 背面产品图已放入 assets',
    fs.existsSync(path.join(ROOT, 'assets/board3-front.png')) &&
    fs.existsSync(path.join(ROOT, 'assets/board3-back.png')));
  check('★ 3.0 板渲染函数与热区（第九十五轮改为配置表生成）',
    has(S.board, 'function board3HTML()') && has(S.board, 'function b3HotHTML()') &&
    has(S.board, "'b3-hot b3-a'") && has(S.board, "'b3-hot b3-b'") &&
    has(S.board, 'id="oled-canvas" width="128" height="64" class="b3-oled"'));
  check('★ CSS 定义主控切换与 3.0 板样式',
    has(S.css, '#board-switch-menu{') && has(S.css, '.zk-board3{') && has(S.css, '.b3-hot{'));
  check('★ app.js 在 3D 板构建后应用主控', has(S.app, 'ZKB.SimBoard.applyMainBoard()'));
  let boardOk = true, boardErr = '';
  try {
    Z.SimBoard.setMainBoard('mpython3');
    /* 第九十七轮起默认 3D 模型，这里验证产品图链路，显式切到 photo */
    Z.SimBoard.setBoard3Mode('photo');
    const front = doc.querySelector('#sim-board-wrap .zk-board3 .b3-photo');
    boardOk = boardOk && !!front && /board3-front\.png/.test(front.getAttribute('src'));
    boardOk = boardOk && !!doc.querySelector('#sim-board-wrap #oled-canvas');
    boardOk = boardOk && !!doc.querySelector('#sim-board-wrap #btn-board-flip');
    Z.SimBoard.setBoardSide('back');
    const back = doc.querySelector('#sim-board-wrap .zk-board3 .b3-photo');
    boardOk = boardOk && !!back && /board3-back\.png/.test(back.getAttribute('src'));
    Z.SimBoard.setMainBoard('mpython2');
    boardOk = boardOk && !!doc.querySelector('#sim-board-wrap #b3-board');
    boardOk = boardOk && Z.SimBoard.getMainBoard() === 'mpython2';
  } catch (e) { boardOk = false; boardErr = e.message; }
  check('★ 3.0 正面/背面与切回 2.0 的 3D 板都能渲染', boardOk, boardErr);
  check('★ 板子事件代理不会重复绑定', has(S.board, 'wrap.dataset.zkBound'));

  /* ============ F. 板载传感器调节面板移位 ============ */
  section('F. 板载传感器调节面板');
  check('★ 面板按掌控板实测位置停靠（第九十五轮改为贴板左侧）',
    has(S.css, '#sensor-panel{') && has(S.board, 'function boardRect()') &&
    has(S.board, 'board.left - GAP - pw'));
  check('★ 开关面板时同步停靠状态',
    has(S.board, 'function applySensorDock()') &&
    (S.board.match(/applySensorDock\(\)/g) || []).length >= 3);
  check('★ 标题栏可拖动（窄栏也能挪开）',
    has(S.board, "panel.classList.add('dragging')") && has(S.board, "head.addEventListener('mousedown'"));

  /* ============ G. 风扇卡片优化 ============ */
  section('G. 风扇卡片');
  check('★ 卡片头小图标不再带 fan-spin（不会转）',
    has(S.dev, "class=\"fan-static\"") && !/fan: function[\s\S]{0,400}class="fan-spin"/.test(S.dev));
  check('★ 旋转目标精确指向仿真风扇',
    (S.board.match(/\.fan-wrap \.fan-spin/g) || []).length >= 2 &&
    has(S.eng, "card.querySelector('.fan-wrap .fan-spin')"));
  check('★ 转速随功率变化（--spin-dur）',
    has(S.board, "1.2 - p / 100 * 1.05") || has(S.board, "1.2 - x / 100 * 1.05"));
  check('★ 功率调节左侧仍是仿真风扇', has(S.board, "'<div class=\"ctrl-row\">'") &&
    has(S.board, "class=\"fan-wrap\"") && has(S.board, "class=\"fan-spin\"") &&
    has(S.board, "slider('fan', '风扇功率', 0, 100, 0)"));

  /* ============ H. 版本与打包 ============ */
  section('H. 版本号与资源打包');
  check('★ index.html 缓存版本统一为 20261213y',
    !has(S.html, '?v=20261213x') && (S.html.match(/\?v=20261213y/g) || []).length >= 30);
  check('★ EXE 版本升到 1.1.36.0', has(S.exe, "const APP_VERSION = '1.1.36.0';"));
  check('★ publish 构建会带上 assets', has(S.publish, "copyDir('assets')"));

  console.log('\n第九十四轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  dom.window.close();
  await new Promise(r => server.close(r));
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
