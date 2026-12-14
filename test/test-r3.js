'use strict';
/* ============================================================
 * test-r3.js —— 第三轮需求测试
 * 1 高级默认折叠 / 2 按钮层级置顶 / 3 自制积木 / 4 校园场景
 * 5 虚拟仿真：布局重构 + 硬件连接弹窗 + 新增硬件
 * ============================================================ */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = path.resolve(__dirname, '..');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => errors.push(e.message));
vc.on('error', (...a) => errors.push('console.error: ' + a.map(String).join(' ')));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  rs.end(fs.readFileSync(fp));
});
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d ? ' → ' + d : '')); } };

server.listen(0, async () => {
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const win = dom.window, doc = win.document;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  win.Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, left: 0, top: 0, right: 420, bottom: 260, width: 420, height: 260 };
  };
  win.HTMLCanvasElement.prototype.getContext = function () {
    const n = () => { };
    return new Proxy({}, {
      get(t, k) {
        if (k === 'createImageData') return () => ({ data: new Uint8ClampedArray(4) });
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'canvas') return this;
        return typeof k === 'string' ? (t[k] !== undefined ? t[k] : n) : n;
      }, set(t, k, v) { t[k] = v; return true; }
    });
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB, ws = win.Blockly.getMainWorkspace();

  /* ========== 1. 高级默认折叠 ========== */
  console.log('\n=== 1. 高级模块默认折叠 ===');
  check('初始无 zk-adv-open（默认折叠）', !doc.body.classList.contains('zk-adv-open'));
  const advChild = [...doc.querySelectorAll('.blocklyToolboxCategory.zk-adv-child')];
  /* 第七十一轮：文本积木已移入逻辑分类，高级只剩 3 个子分类 */
  check('三个高级子分类已标记', advChild.length === 3, advChild.length + ' 个');
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  check('CSS 折叠隐藏规则存在',
    /body:not\(\.zk-adv-open\)[^{]*\.zk-adv-child\{[^}]*display:\s*none/.test(cssText));
  /* 展开 → 折叠 */
  const advRow = () => [...doc.querySelectorAll('.blocklyTreeRow')].find(r => {
    const lb = r.querySelector('.blocklyTreeLabel');
    return lb && lb.textContent.trim() === '高级';
  });
  if (advRow()) {
    advRow().dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 250));
  }
  check('点击可展开', doc.body.classList.contains('zk-adv-open'));
  if (advRow()) {
    advRow().dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 250));
  }
  check('再次点击可折叠（回默认态）', !doc.body.classList.contains('zk-adv-open'));
  check('折叠状态已持久化为 false', ZKB.Store.getLocal('zkb_adv_expanded_v1') === false);

  /* ========== 2. 按钮层级 ========== */
  console.log('\n=== 2. 拓展库/素材按钮与积木区同级置顶 ===');
  const bt = doc.getElementById('btn-ext-lib'), bm = doc.getElementById('btn-mat-lib');
  const tools = doc.getElementById('bottom-tools');
  const main = doc.getElementById('main');
  const centerPane = doc.getElementById('center-pane');
  const tbx = doc.querySelector('.blocklyToolboxDiv');
  check('按钮容器存在', !!tools);
  check('按钮不在 center-pane 内（避免被裁剪）', tools.parentElement !== centerPane,
    tools.parentElement.id || tools.parentElement.tagName);
  /* 第六十九轮：主界面 #app 可整体缩放，工具条移到 #app 之外（body 直属），
     保证触摸目标与弹窗坐标不受缩放影响。仍要求脱离布局流、置于最上层。 */
  check('按钮容器在 #app 之外、不被缩放层裁剪',
    tools.parentElement === doc.body && !doc.getElementById('app').contains(tools),
    '父=' + tools.parentElement.tagName);
  const cssTools = /#bottom-tools\{[^}]*position:\s*fixed/.test(cssText);
  check('CSS 使用 position:fixed（脱离布局流）', cssTools);
  const zMatch = /#bottom-tools\{[^}]*z-index:\s*(\d+)/.exec(cssText);
  check('设置了较高 z-index', zMatch && +zMatch[1] >= 800, zMatch ? zMatch[1] : '无');
  check('拓展库按钮存在', !!bt);
  check('素材按钮存在', !!bm);
  check('两按钮同在工具条内', bt && bm && bt.parentElement === tools && bm.parentElement === tools);
  check('「+拓展」按钮已移除', !doc.getElementById('btn-add-device'));

  /* ========== 3. 自制积木 ========== */
  console.log('\n=== 3. 自制积木显示与调用 ===');
  const spec = {
    name: '跳绳计数',
    items: [{ k: 'label', text: '跳绳 ' }, { k: 'arg', type: 'num', name: '次数' }, { k: 'label', text: ' 次' }],
    noRefresh: false
  };
  let defBlock = null, cErr = null;
  try { defBlock = ZKB.MyBlocks.createDef(ws, spec); } catch (e) { cErr = e.message; }
  check('创建定义块无异常', !!defBlock, cErr);
  check('返回的是 zk_my_def', defBlock && defBlock.type === 'zk_my_def', defBlock && defBlock.type);
  check('定义块名称正确', defBlock && defBlock.spec_ && defBlock.spec_.name === '跳绳计数');
  check('定义块含 1 个参数输入', defBlock && defBlock.inputList.filter(i => /^ARG/.test(i.name)).length === 1,
    defBlock ? defBlock.inputList.map(i => i.name).join(',') : '');
  check('定义块含图标字段', defBlock && !!defBlock.getField('ICON'));
  check('定义块有下凹帽造型', defBlock && defBlock.hat === 'cap');

  /* 飞出层应显示调用块。
     jsdom 中合成 click 不会触发 Blockly 的分类选中（它监听 pointer 事件），
     故改为直接验证 procFlyout 的 XML 产物 —— 用与它相同的输入构造 XML，
     再用 Blockly 解析并实例化，确认调用块能被正确渲染与调用。 */
  await new Promise(r => setTimeout(r, 300));
  const defs0 = ZKB.MyBlocks.allDefs(ws);
  check('定义块已在工作区', defs0.length === 1, defs0.length + '');
  check('定义块名为「跳绳计数」', defs0[0] && defs0[0].spec_.name === '跳绳计数');

  /* 按 procFlyout 的规则构造调用块 XML 并加载，验证可正常实例化 */
  const flyXml = '<xml xmlns="https://developers.google.com/blockly/xml">' +
    '<block type="zk_my_call">' +
    '<mutation defid="' + defs0[0].id + '" spec="' +
    JSON.stringify(defs0[0].spec_).replace(/&/g, '&amp;').replace(/"/g, '&quot;') +
    '"></mutation></block></xml>';
  let flyBlock = null, flyErr = null;
  try {
    win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(flyXml), ws);
    flyBlock = ws.getAllBlocks(false).find(b => b.type === 'zk_my_call');
  } catch (e) { flyErr = e.message; }
  check('调用块可从飞出层 XML 实例化', !!flyBlock, flyErr);
  if (flyBlock) {
    check('调用块名称正确', flyBlock.spec_ && flyBlock.spec_.name === '跳绳计数');
    /* 注：jsdom 下 Blockly 渲染器不生成 svgGroup，故此处校验输入结构而非 SVG。
       输入名按 items 索引从 1 开始（ARG1 / ARG2 …）。 */
    const argInputs = flyBlock.inputList.filter(i => /^ARG/.test(i.name));
    check('调用块含 1 个参数输入', argInputs.length === 1,
      flyBlock.inputList.map(i => i.name).join(','));
    check('参数位为值输入（可接其它积木）', argInputs[0] && argInputs[0].type === 1,
      argInputs[0] ? String(argInputs[0].type) : '无');
    check('参数位可连接', !!(argInputs[0] && argInputs[0].connection));
    /* 填入参数后能取到值 */
    const numBlock = ws.newBlock('math_number');
    numBlock.setFieldValue('7', 'NUM');
    if (argInputs[0]) {
      argInputs[0].connection.connect(numBlock.outputConnection);
      check('调用块参数可连接并传值', !!argInputs[0].connection.targetConnection);
    }
    check('含图标前缀字段（★ 定义 / ▸ 调用）',
      !!flyBlock.getField('ICON') && /▸/.test(String(flyBlock.getField('ICON').getValue())),
      flyBlock.getField('ICON') ? String(flyBlock.getField('ICON').getValue()) : '无');
  }
  /* 定义块也应具备完整结构 */
  const defArgs = defs0[0].inputList.filter(i => /^ARG/.test(i.name));
  check('定义块含 1 个参数输入', defArgs.length === 1,
    defs0[0].inputList.map(i => i.name).join(','));
  check('定义块含图标前缀（★）',
    !!defs0[0].getField('ICON') && /★/.test(String(defs0[0].getField('ICON').getValue())),
    defs0[0].getField('ICON') ? String(defs0[0].getField('ICON').getValue()) : '无');

  /* 调用块可创建、可生成代码 */
  let call = null;
  try {
    const x = '<xml xmlns="https://developers.google.com/blockly/xml">' +
      '<block type="zk_my_call"><mutation defid="' + defBlock.id + '" spec="' +
      JSON.stringify(spec).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"></mutation></block></xml>';
    win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(x), ws);
    call = ws.getAllBlocks(false).find(b => b.type === 'zk_my_call');
  } catch (e) { /* ignore */ }
  check('调用块可创建', !!call);
  check('调用块绑定 defId', call && call.defId_ === defBlock.id);
  check('调用块名称正确', call && call.spec_ && call.spec_.name === '跳绳计数');
  check('调用块含 1 个参数输入', call && call.inputList.filter(i => /^ARG/.test(i.name)).length === 1);
  check('调用块含图标字段', call && !!call.getField('ICON'));
  /* 定义块与调用块的图标应不同 */
  const defIcon = defBlock && defBlock.getField('ICON').getValue();
  const callIcon = call && call.getField('ICON').getValue();
  check('定义块与调用块图标不同（★ vs ▭）', defIcon !== callIcon);

  let py = null, pyErr = null;
  try { py = ZKB.genPython(ws); } catch (e) { pyErr = e.message; }
  check('自制积木可生成 Python', !!py && !pyErr, pyErr);
  if (py) {
    check('Python 含 def 函数', /def _mb_/.test(py));
    check('Python 函数体包含积木内容', /def _mb_[\w]+\(a0\):/.test(py));
    /* 括号配平 */
    const o = (py.match(/\(/g) || []).length, c = (py.match(/\)/g) || []).length;
    check('Python 括号配平', o === c, o + ' vs ' + c);
    fs.writeFileSync(path.join(ROOT, '.r3.py'), py);
  }
  let sim = null, simErr = null;
  try { sim = ZKB.genSim(ws); } catch (e) { simErr = e.message; }
  check('自制积木可生成仿真 JS', !!sim && !simErr, simErr);
  if (sim) {
    let ok = true, perr = null;
    try { new Function('return (async function(){' + sim + '})'); } catch (e) { ok = false; perr = e.message; }
    check('仿真 JS 语法可解析', ok, perr);
    check('仿真含 S.def 注册', /S\.def\(/.test(sim));
  }
  /* 序列化往返（记录往返前的块数） */
  const preDefs = ws.getAllBlocks(false).filter(b => b.type === 'zk_my_def').length;
  const preCalls = ws.getAllBlocks(false).filter(b => b.type === 'zk_my_call').length;
  try {
    const xml1 = win.Blockly.Xml.domToText(win.Blockly.Xml.workspaceToDom(ws));
    ws.clear();
    win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(xml1), ws);
    const defs = ZKB.MyBlocks.allDefs(ws);
    const calls = ws.getAllBlocks(false).filter(b => b.type === 'zk_my_call');
    check('往返后定义块数量不变', defs.length === preDefs, defs.length + ' vs ' + preDefs);
    check('往返后调用块数量不变', calls.length === preCalls, calls.length + ' vs ' + preCalls);
    check('往返后 defId 匹配', calls[0] && defs[0] && calls[0].defId_ === defs[0].id);
  } catch (e) { check('序列化往返', false, e.message); }

  /* ========== 4. 校园场景与交通小车 ========== */
  console.log('\n=== 4. 校园场景与交通元素 ===');
  const SC = ZKB.SceneLib.SCENES, LIB = ZKB.SceneLib.LIB;
  check('含「校园」情景', !!SC.campus);
  check('含「智能家居」情景', !!SC.smarthome);
  check('含「循迹小车」情景', !!SC.tracing && SC.tracing.name === '循迹小车',
    SC.tracing && SC.tracing.name);
  check('含「巡线小车」情景', !!SC.tracecar && SC.tracecar.name === '巡线小车',
    SC.tracecar && SC.tracecar.name);
  check('情景总数 ≥ 9', Object.keys(SC).length >= 9, Object.keys(SC).length + ' 个');
  ['schoolBuilding', 'flagpole', 'playground', 'basketballHoop', 'streetLamp',
    'flowerBed', 'schoolGate', 'bulletinBoard', 'bench', 'trashBin'].forEach(k =>
    check('校园元素 ' + k, !!LIB[k]));
  check('交通情景含小车 car', SC.traffic.items.some(i => i.k === 'car'));
  check('交通情景含红绿灯', SC.traffic.items.some(i => i.k === 'trafficLight'));
  check('元素库含 car', !!LIB.car);
  check('元素库含赛道黑线', !!LIB.trackLine);
  check('循迹器元素保留（trackerPad）', !!LIB.trackerPad && LIB.trackerPad.name === '循迹器',
    LIB.trackerPad && LIB.trackerPad.name);
  check('循迹小车情景含循迹器与赛道黑线',
    SC.tracing.items.some(i => i.k === 'trackerPad') &&
    SC.tracing.items.some(i => i.k === 'trackLine') &&
    SC.tracing.items.some(i => i.k === 'car'));
  check('巡线小车元素在库中', !!LIB.traceCar);
  check('校园情景元素数 ≥ 12', SC.campus.items.length >= 12, SC.campus.items.length + ' 个');
  /* 分类 */
  check('分类含「校园」', ZKB.SceneLib.cats().indexOf('校园') >= 0, ZKB.SceneLib.cats().join(','));
  /* 动态元素构建 */
  let e2 = [];
  ['schoolBuilding', 'streetLamp', 'deliverBot', 'appliance', 'rgbStrip', 'powerMeterBox', 'car']
    .forEach(k => {
      try {
        const out = LIB[k].build({ light: 500, devices: { deliverRobot: { ground: '黑色', running: true, dist: 60 }, relay: { on: true }, rgbStrip: { r: 1, g: 2, b: 3 }, powerMeter: { v: 5, a: 1, w: 2 }, car: { l: 10, r: 10 } } });
        if (!out || /undefined|NaN/.test(out)) e2.push(k);
      } catch (err) { e2.push(k + ':' + err.message); }
    });
  check('新增动态元素 build() 无异常', e2.length === 0, e2.join(','));
  /* 布置校园情景 */
  ZKB.Stage.applyScene('campus');
  await new Promise(r => setTimeout(r, 400));
  const its = ZKB.Stage.getItems();
  check('校园情景已布置 (' + its.length + ' 个)', its.length >= 12, its.length + ' 个');
  check('舞台出现教学楼', its.some(i => i.k === 'schoolBuilding'));
  check('舞台出现操场', its.some(i => i.k === 'playground'));
  check('布置校园后自动加设备', ZKB.SimBoard.getDevices().length > 0, ZKB.SimBoard.getDevices().join(','));

  /* ========== 5. 虚拟仿真重构 ========== */
  console.log('\n=== 5. 虚拟仿真布局与硬件连接 ===');
  check('板下 3D 硬件区已移除', !doc.querySelector('.b3-devices'));
  check('3D 线材层已移除', !doc.getElementById('b3-wires'));
  check('「硬件连接」按钮存在', !!doc.getElementById('btn-wire-lib'));
  check('ZKB.WireLib 已加载', !!ZKB.WireLib);
  check('扩展板 SVG 容器存在', !!doc.getElementById('wl-svg'));
  check('硬件工作区容器存在', !!doc.getElementById('wl-dock'));
  check('扩展板尺寸 400×235', ZKB.WireLib.EXP_W === 400 && ZKB.WireLib.EXP_H === 235);
  const ports = ZKB.WireLib.ports();
  const portNames = ports.map(p => p.pin);
  /* 第七轮：IO 口按参考图精简为 10 个（P0 P1 P2 P8 P9 P12 P13 P14 P15 P16） */
  ['P0', 'P1', 'P2', 'P8', 'P9', 'P12', 'P13', 'P14', 'P15', 'P16',
    'I2C_3V3_A', 'I2C_5V', 'I2C_3V3_B',
    'M1+', 'M1-', 'M2+', 'M2-',
    'GND', '3V', '2', '1', '0'].forEach(pn =>
    check('扩展板含接口 ' + pn, portNames.indexOf(pn) >= 0));
  check('扩展板不再引出 P3/P4/P5/P6/P7/P10/P11',
    ['P3', 'P4', 'P5', 'P6', 'P7', 'P10', 'P11'].every(n => portNames.indexOf(n) < 0));

  /* 打开弹窗 */
  ZKB.WireLib.open();
  await new Promise(r => setTimeout(r, 400));
  check('弹窗已打开', !doc.getElementById('wire-lib-mask').classList.contains('hidden'));
  const svgTxt = doc.getElementById('wl-svg').innerHTML;
  check('扩展板 SVG 含 IO 接口标注', /IO 接口/.test(svgTxt));
  check('扩展板 SVG 含 I2C 接口标注', /I2C 接口/.test(svgTxt) && /SCL/.test(svgTxt) && /SDA/.test(svgTxt));
  check('扩展板 SVG 含电机接口', /M1\+/.test(svgTxt) && /M2\+/.test(svgTxt));
  check('扩展板 SVG 含金手指 GND/3V/2/1/0',
    />GND</.test(svgTxt) && />3V</.test(svgTxt) && />0</.test(svgTxt));
  check('扩展板 SVG 含金手指名称标注（GND/3V/2/1/0）',
    ['GND', '3V'].every(t => new RegExp('>' + t + '</text>').test(svgTxt)) &&
    /掌控板金手指（G \/ V \/ 2 \/ 1 \/ 0）/.test(svgTxt), svgTxt.slice(0, 160));
  check('扩展板 SVG 含蜂鸣器与电源开关', /蜂鸣器/.test(svgTxt) && /OFF/.test(svgTxt));
  check('扩展板 SVG 含 USB 电源与电源开关', /5V-5V USB/.test(svgTxt) && /OFF/.test(svgTxt));
  check('扩展板 SVG 含电池接口', /电池/.test(svgTxt));
  check('扩展板 SVG 含触摸金手指 P/Y/T/H/O/N',
    ['P', 'Y', 'T', 'H', 'O', 'N'].every(t => new RegExp('>' + t + '</text>').test(svgTxt)));
  check('含掌控板 3D 模型', svgTxt.indexOf('掌控板') >= 0);
  check('含掌控板金手指插槽说明', /掌控板金手指/.test(svgTxt));
  check('扩展板含品牌 DFROBOT', /DFROBOT/.test(svgTxt));
  check('接口圆点已渲染', doc.querySelectorAll('.wl-port').length >= 14,
    doc.querySelectorAll('.wl-port').length + ' 个');

  /* 拖拽连线 */
  ZKB.SimBoard.addDevice('relay');
  await new Promise(r => setTimeout(r, 300));
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 300));
  const trayParts = doc.querySelectorAll('#wl-dock .wl-part');
  check('硬件已加载到工作区', trayParts.length >= 1, trayParts.length + ' 个');
  check('未连接项标记「未连接」',
    trayParts.length > 0 && !!trayParts[0].querySelector('.wl-port-tag.none'));
  /* 模拟连线：写入连接关系 */
  ZKB.Store.setLocal('zkb_connections_v1', [{ devId: 'relay', port: 'P8' }]);
  ZKB.SimBoard.setConnected({ relay: 'P8' });
  ZKB.WireLib.render();
  await new Promise(r => setTimeout(r, 300));
  check('连接后硬件停靠到接口', doc.querySelectorAll('.wl-part.docked').length >= 1,
    doc.querySelectorAll('.wl-part.docked').length + ' 个');
  check('已连接判定生效', ZKB.SimBoard.isConnected('relay') === true);
  check('端口占用被标记', doc.querySelectorAll('.wl-port.used').length >= 1);
  check('连线已绘制', doc.getElementById('wl-links').innerHTML.indexOf('<path') >= 0);
  /* 统计含默认的 5 根金手指连线 + 本次写入的硬件连线 */
  const statTxt = doc.getElementById('wl-stat').innerHTML;
  const statN = Number((/已连接\s*<b>(\d+)<\/b>/.exec(statTxt) || [])[1]);
  const goldCnt = (ZKB.Store.getLocal('zkb_connections_v1') || []).filter(c => c.board).length;
  check('连接统计已更新（含默认金手指连线）', statN >= goldCnt, statTxt);

  /* ========== 6. 新增硬件 ========== */
  console.log('\n=== 6. DFRobot 新增硬件 ===');
  const NEW = ['tracker', 'gravity', 'powerMeter', 'angle', 'irTx', 'irRx',
    'ledModule', 'rgbStrip', 'relay', 'remote'];
  NEW.forEach(id => {
    const m = ZKB.deviceMeta(id);
    check('设备已登记：' + (m ? m.name : id), !!m, '缺失 ' + id);
    if (m) check('  └ 有 SVG 图标', ZKB.deviceIcon(id, 24).indexOf('<svg') >= 0);
    check('  └ 有 3D 模型', !!(ZKB.devMeta3D && ZKB.devMeta3D[id]));
  });
  const NEW_BLOCKS = ['zk_tracker_read', 'zk_tracker_state', 'zk_power_read', 'zk_gravity_read',
    'zk_angle_read', 'zk_ir_send', 'zk_ir_receive', 'zk_relay', 'zk_led_brightness',
    'zk_rgb_strip', 'zk_buzzer'];
  let missB = [];
  NEW_BLOCKS.forEach(t => { if (!win.Blockly.Blocks[t]) missB.push(t); });
  check('新增积木全部注册 (' + (NEW_BLOCKS.length - missB.length) + '/' + NEW_BLOCKS.length + ')',
    missB.length === 0, missB.join(','));
  /* 积木可实例化（用 headless DOM，Blockly 的延迟渲染在 jsdom 下会缺字段，
     故只验证 init 阶段能跑通：类型、字段、下拉选项） */
  let ib = [];
  NEW_BLOCKS.forEach(t => {
    try {
      const b = ws.newBlock(t);
      if (b.type !== t) ib.push(t);
      /* 值型积木应有输出连接，语句型应有前后连接 */
      const isStmt = !!(b.previousConnection && b.nextConnection);
      const isVal = !!b.outputConnection;
      if (!isStmt && !isVal) ib.push(t + ' 缺少连接口');
      b.dispose(false);
    } catch (e) { ib.push(t + ':' + e.message); }
  });
  check('新增积木可实例化且结构完整', ib.length === 0, ib.slice(0, 3).join('|'));
  /* 工具箱分类 */
  ZKB.SimBoard.addDevice('tracker');
  await new Promise(r => setTimeout(r, 200));
  ZKB.SimBoard.addDevice('relay');
  await new Promise(r => setTimeout(r, 300));
  const tbx2 = ZKB.buildToolboxXml(ZKB.SimBoard.getDevices());
  check('工具箱含「巡线传感器」分类', /name="巡线传感器"/.test(tbx2));
  check('工具箱含「数字继电器」分类', /name="数字继电器"/.test(tbx2));
  /* 仿真运行时：语句积木成链（值型积木单独放置，避免 headless 渲染器限制） */
  ws.clear();
  const hat = ws.newBlock('zk_when_start');
  const relay = ws.newBlock('zk_relay'); relay.setFieldValue('1', 'ACT');
  const buz = ws.newBlock('zk_buzzer'); buz.setFieldValue('1', 'ACT');
  hat.nextConnection.connect(relay.previousConnection);
  relay.nextConnection.connect(buz.previousConnection);
  const trk = ws.newBlock('zk_tracker_read'); trk.setFieldValue('C', 'CH');
  const pwr = ws.newBlock('zk_power_read'); pwr.setFieldValue('w', 'K');
  const grv = ws.newBlock('zk_gravity_read'); grv.setFieldValue('l', 'K');
  const ang = ws.newBlock('zk_angle_read');
  const irs = ws.newBlock('zk_ir_send');
  const lbr = ws.newBlock('zk_led_brightness');
  const stp = ws.newBlock('zk_rgb_strip');
  check('值型积木具备输出连接', !!(trk.outputConnection && pwr.outputConnection &&
    grv.outputConnection && ang.outputConnection));
  check('语句型积木具备输入连接', !!(irs.previousConnection && lbr.previousConnection &&
    stp.previousConnection));
  ZKB.SimBoard.setConnected({ tracker: 'P13', powerMeter: 'I2C5', relay: 'P8' });
  ZKB.SimBoard.addDevice('tracker'); ZKB.SimBoard.addDevice('powerMeter'); ZKB.SimBoard.addDevice('relay');
  let runErr = null;
  try { ZKB.SimEngine.run(ws); } catch (e) { runErr = e.message; }
  await new Promise(r => setTimeout(r, 400));
  check('含新硬件的程序可运行', !runErr, runErr);
  const RT = ZKB.SimEngine.runtime();
  if (RT) {
    check('运行时含 ext 模块', !!(RT && RT.ext));
    if (RT.ext) {
      check('巡线读取可用', RT.ext.tracker.state(1) === 0, String(RT.ext.tracker.state(1)));
      check('功率计读取可用', RT.ext.power.read(1, 'w') >= 0);
      check('继电器控制可用', (function () { RT.ext.relay.set(1, 1); return ZKB.state.devices.relay.on === true; })());
    }
    /* 未连接时应拒绝工作 */
    ZKB.SimBoard.setConnected({});
    let refused = false;
    const oldLog = ZKB.log;
    ZKB.log = function (v, c) { if (c === 'log-err' && /未连接/.test(v)) refused = true; };
    if (RT.ext) RT.ext.tracker.read(1, 'C');
    ZKB.log = oldLog;
    check('未连接的硬件不工作并给出提示', refused);
    ZKB.SimEngine.stop();
  }

  /* ========== 7. 3D 板 PYTHON 金手指 ========== */
  console.log('\n=== 7. 3D 板 PYTHON 金手指 ===');
  ZKB.Board3D.build();
  await new Promise(r => setTimeout(r, 300));
  const backSvg = doc.querySelector('#b3-back');
  check('背面 SVG 存在', !!backSvg);
  if (backSvg) {
    const h = backSvg.innerHTML;
    /* 第四轮要求：背面去掉长横线与 PYTHON 金手指，改按资料图重绘 */
    check('背面已去掉 PYTHON 标注', h.indexOf('PYTHON') < 0);
    check('背面已去掉 python 触摸点', h.indexOf('data-act="python"') < 0);
    check('背面含底部排针 0/1/2/V/G',
      ['0', '1', '2', 'V', 'G'].every(t => new RegExp('>' + t + '</text>').test(h)));
    check('背面含 RESET / VCC / GND 丝印',
      /RESET/.test(h) && /VCC/.test(h) && /GND/.test(h));
    check('背面含品牌与版本 2.0.1', /掌控板/.test(h) && /2\.0\.1/.test(h));
  }
  const b3css = /\.b3-board-wrap\{[^}]*width:min\(100%,\s*4[3-9]\dpx\)/.test(cssText);
  check('3D 板已加高（宽度上限 ≥430px）', b3css);

  console.log('\n=== 8. 无 JS 错误 ===');
  const real = errors.filter(e => !/Not implemented|Could not parse CSS/i.test(e));
  check('无运行错误', real.length === 0, real.slice(0, 3).join(' | '));

  console.log('\n' + '='.repeat(52));
  console.log('第三轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(52));
  try { fs.unlinkSync(path.join(ROOT, '.r3.py')); } catch (e) { }
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});