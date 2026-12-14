/* 第四十二轮测试：
   1. 列表积木拖到编程区后，列表名称同步更新
   2. 舞台模式：元素右上角的白点改成设置按钮图标
   3. 舞台模式：情景下拉右侧的重复情景名隐藏
   4. 虚拟仿真模式：摇晃 / 翻转右侧文字隐藏，按钮排在同一排 */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

function installRealRect(win) {
  const proto = win.Element.prototype;
  const orig = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function () {
    if (this.id === 'wl-stage') {
      return { x: 0, y: 0, left: 0, top: 0, right: 700, bottom: 440, width: 700, height: 440 };
    }
    if (this.id === 'wl-board-box') {
      return { x: 70, y: 60, left: 70, top: 60, right: 630, bottom: 450, width: 560, height: 390 };
    }
    if (this.classList && this.classList.contains('wl-part')) {
      const x = parseFloat(this.style.left) || 0;
      const y = parseFloat(this.style.top) || 0;
      return { x, y, left: x, top: y, right: x + 78, bottom: y + 90, width: 78, height: 90 };
    }
    return orig.call(this);
  };
}

server.listen(0, async () => {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const win = dom.window, doc = win.document;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => { return { addColorStop: noop }; },
      createRadialGradient: () => { return { addColorStop: noop }; },
      setTransform: noop, save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, clearRect: noop, fillText: noop,
      strokeText: noop, setLineDash: noop, drawImage: noop,
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  installRealRect(win);

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const B = win.Blockly;
  const ws = B.getMainWorkspace();
  const bdSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const stgSrc = fs.readFileSync(path.join(ROOT, 'js/stage.js'), 'utf8');
  const b3Src = fs.readFileSync(path.join(ROOT, 'js/board3d.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  /* ========== 1. 列表积木名称同步 ========== */
  console.log('\n=== 1. 列表积木的列表名称同步更新 ===');
  ws.createVariable('计分', '', 'id_v1');
  ws.createVariable('队伍名单', 'LIST', 'id_l1');
  await new Promise(r => setTimeout(r, 200));

  check('app.js 暴露了 ZKB.getCurrentListId', typeof ZKB.getCurrentListId === 'function');
  check('app.js 暴露了 ZKB.getCurrentVarId', typeof ZKB.getCurrentVarId === 'function');

  /* 走真实的「新建一个列表」流程 */
  const btnCb = ws.getButtonCallback('ZK_NEW_LIST');
  check('注册了「新建一个列表」按钮回调', typeof btnCb === 'function');
  if (typeof btnCb === 'function') {
    btnCb({ getTargetWorkspace: () => ws });
    await new Promise(r => setTimeout(r, 250));
    const input = doc.getElementById('nd-input');
    check('新建弹窗已打开且是列表模式', input && input.dataset.kind === 'list',
      input && input.dataset.kind);
    input.value = '新队伍';
    doc.getElementById('nd-ok').click();
    await new Promise(r => setTimeout(r, 350));
  }

  const lists = ws.getVariablesOfType('LIST');
  check('列表已新建', lists.some(v => v.name === '新队伍'),
    lists.map(v => v.name).join(' / '));
  check('当前列表 id 指向新列表',
    ZKB.getCurrentListId() && lists.some(v => v.getId() === ZKB.getCurrentListId()),
    ZKB.getCurrentListId());

  /* 工作区里新建的列表积木：影子块指向当前列表 */
  const clr = ws.newBlock('zk_list_clear');
  const clrField = clr.getInput('LIST').connection.targetBlock().getField('VAR');
  check('工作区新建列表积木的影子块指向当前列表「新队伍」',
    clrField && clrField.getText() === '新队伍', clrField && clrField.getText());
  check('影子块绑定的类型是 LIST',
    clrField && clrField.variable && clrField.variable.type === 'LIST',
    clrField && clrField.variable && clrField.variable.type);
  clr.dispose();

  /* 飞出层 */
  const cb = ws.getToolboxCategoryCallback('ZKB_VARIABLE');
  let flyXml = '';
  cb(ws).forEach(n => { flyXml += n.outerHTML || ''; });
  check('飞出层列表积木指向「新队伍」', flyXml.indexOf('新队伍') >= 0,
    flyXml.indexOf('新队伍') >= 0 ? 'ok' : flyXml.slice(0, 160));

  /* 拖到编程区（序列化 → 反序列化） */
  const curId = ZKB.getCurrentListId();
  const landed = B.Xml.domToBlock(B.utils.xml.textToDom(
    '<block type="lists_length"><value name="VALUE"><shadow type="variables_get">' +
    '<field name="VAR" id="' + curId + '" variabletype="LIST">新队伍</field>' +
    '</shadow></value></block>'), ws);
  const landField = landed.getInput('VALUE').connection.targetBlock().getField('VAR');
  check('拖到编程区后显示「新队伍」', landField && landField.getText() === '新队伍',
    landField && landField.getText());

  /* 重命名后同步 */
  ws.renameVariableById('id_l1', '队伍名单2');
  await new Promise(r => setTimeout(r, 150));
  const renamed = B.Xml.domToBlock(B.utils.xml.textToDom(
    '<block type="lists_length"><value name="VALUE"><shadow type="variables_get">' +
    '<field name="VAR" id="id_l1" variabletype="LIST">队伍名单</field>' +
    '</shadow></value></block>'), ws);
  const rnField = renamed.getInput('VALUE').connection.targetBlock().getField('VAR');
  check('重命名列表后积木上的名字同步更新', rnField && rnField.getText() === '队伍名单2',
    rnField && rnField.getText());

  check('工作区没有出现普通变量「项目」',
    !ws.getAllVariables().some(v => v.name === '项目' && v.type === ''),
    ws.getAllVariables().map(v => v.name + ':' + v.type).join(' | '));

  /* 源码层 */
  check('blocks-defs.js 用 pickCurrentList 取当前列表',
    /pickCurrentList/.test(bdSrc) && /getCurrentListId/.test(bdSrc));
  check('listShadowDom 不再固定取 lists[0]',
    /function listShadowDom[\s\S]{0,400}?pickCurrentList\(lists\)/.test(bdSrc));

  /* ========== 2. 舞台元素设置按钮图标 ========== */
  console.log('\n=== 2. 舞台元素右上角是设置按钮图标 ===');
  const gItems = doc.querySelector('.stage-layer-items');
  let cfgBg = null, cfgGear = null;
  if (gItems) {
    const g = gItems.querySelector('.stage-item');
    if (g) {
      g.classList.add('sel');
      const btn = g.querySelector('.stage-item-cfg');
      if (btn) {
        cfgBg = btn.querySelector('.cfg-bg');
        cfgGear = btn.querySelector('.cfg-gear');
      }
    }
  }
  check('舞台元素有设置按钮节点', !!cfgBg);
  if (cfgBg) {
    check('圆底不再是白色（不再是「白点」）',
      cfgBg.getAttribute('fill') !== '#ffffff', cfgBg.getAttribute('fill'));
    check('齿轮是白色描边（在实色底上清晰可见）',
      cfgGear && cfgGear.getAttribute('stroke') === '#fff',
      cfgGear && cfgGear.getAttribute('stroke'));
  }
  check('CSS 里 cfg-bg 用主色实心',
    /\.stage-item-cfg \.cfg-bg\{[^}]*fill:#0f9d8e/.test(cssSrc));
  check('stage.js 里齿轮描边为白色', /stroke="#fff"/.test(stgSrc));

  /* ========== 3. 情景名重复文字 ========== */
  console.log('\n=== 3. 情景下拉右侧的重复文字 ===');
  const tip = doc.getElementById('stg-scene-name');
  check('情景名元素仍存在（保留以便将来启用）', !!tip);
  check('CSS 里 .stg-scene-name 已隐藏',
    /\.stg-scene-name\{[^}]*display:none/.test(cssSrc));
  const sel = doc.getElementById('stg-scene');
  check('情景下拉框本身正常存在', !!sel);

  /* ========== 4. 摇晃 / 翻转控制条 ========== */
  console.log('\n=== 4. 摇晃 / 翻转按钮排在一排 ===');
  check('board3d.js 给提示加了 b3-hint-off 类',
    /b3-hint-off/.test(b3Src) && /id="b3-side"/.test(b3Src) && /id="b3-shake-hint"/.test(b3Src));
  check('CSS 里 .b3-hint-off 隐藏了提示', /\.b3-hint-off\{display:none/.test(cssSrc));
  check('控制条改为不换行（flex-wrap: nowrap）',
    /\.b3-tools\{[^}]*flex-wrap:nowrap/.test(cssSrc));
  check('翻转按钮带上朝向状态（正面/背面）',
    /flipBtn\.textContent = flipped \? '🔄 翻回正面' : '🔄 翻转'/.test(b3Src));
  check('摇晃按钮 title 里带当前方式',
    /btn\.title = '模拟摇晃掌控板（当前：'/.test(b3Src));
  check('index.html 里情景名元素带 hidden 类',
    /id="stg-scene-name"/.test(htmlSrc) && /stg-scene-name hidden/.test(htmlSrc));

  console.log('\n' + '='.repeat(46));
  console.log('第四十二轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
