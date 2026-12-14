/* 第四十一轮测试：
   1. 新建列表后，列表积木立刻指向刚建的列表（飞出层及时更新）
   2. 列表相关积木显示列表名称，不再显示「项目」
   3. 删除时提示「删除列表」而非「删除变量」
   4. 变量名在监视器 / 生成代码里用真实名字，不是内部 ID
   5. 工作区不会凭空多出普通变量「项目」 */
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
  const simSrc = fs.readFileSync(path.join(ROOT, 'js/gen-sim.js'), 'utf8');
  const pySrc = fs.readFileSync(path.join(ROOT, 'js/gen-python.js'), 'utf8');

  /* ========== 准备：造一个普通变量 + 两个列表 ========== */
  ws.createVariable('计分', '', 'id_v1');
  ws.createVariable('队伍名单', 'LIST', 'id_l1');
  await new Promise(r => setTimeout(r, 150));

  const varTable = () => ws.getAllVariables().map(v => v.name + ':' + v.type);
  const plainVars = () => ws.getVariablesOfType('').concat(ws.getVariablesOfType('String') || []);

  /* ========== 1. 列表积木显示列表名，不是「项目」 ========== */
  console.log('\n=== 1. 列表积木显示列表名称 ===');
  const xml = '<block type="lists_length">' +
    '<value name="VALUE"><shadow type="variables_get">' +
    '<field name="VAR" id="id_l1" variabletype="LIST">队伍名单</field>' +
    '</shadow></value></block>';
  const blk = B.Xml.domToBlock(B.utils.xml.textToDom(xml), ws);
  const conn = blk.getInput('VALUE').connection;
  const shadow = conn.targetBlock();          // Blockly 10 里是方法
  const shadowField = shadow && shadow.getField('VAR');
  check('列表积木的影子块是 variables_get', shadow && shadow.type === 'variables_get',
    shadow && shadow.type);
  check('影子块显示列表名称「队伍名单」', shadowField && shadowField.getText() === '队伍名单',
    shadowField && shadowField.getText());
  check('影子块绑定的变量类型是 LIST',
    shadowField && shadowField.variable && shadowField.variable.type === 'LIST',
    shadowField && shadowField.variable && (shadowField.variable.name + '/' + shadowField.variable.type));

  /* 反序列化后没有凭空造出普通变量「项目」 */
  check('反序列化列表积木不会造出普通变量「项目」',
    !varTable().some(n => n.indexOf('项目:') === 0), varTable().join(' | '));

  /* ========== 2. 新建积木也复用已有变量，不造「项目」 ========== */
  console.log('\n=== 2. 新建积木复用已有变量 ===');
  const beforeNew = varTable().slice();
  const nb = ws.newBlock('variables_get');
  const nbField = nb.getField('VAR');
  check('新建 variables_get 显示已有的「计分」而不是「项目」',
    nbField && nbField.getText() === '计分', nbField && nbField.getText());
  check('新建 variables_get 没有造出新的变量',
    varTable().length === beforeNew.length, varTable().join(' | '));
  nb.dispose();

  const lb = ws.newBlock('zk_list_show');
  const lbField = lb.getField('VAR');
  check('新建「显示列表」积木显示已有列表名「队伍名单」',
    lbField && lbField.getText() === '队伍名单', lbField && lbField.getText());
  lb.dispose();

  const vb = ws.newBlock('zk_var_show');
  const vbField = vb.getField('VAR');
  check('新建「显示变量」积木显示已有变量名「计分」',
    vbField && vbField.getText() === '计分', vbField && vbField.getText());
  vb.dispose();

  check('整个过程没有出现普通变量「项目」',
    !varTable().some(n => n.indexOf('项目:') === 0), varTable().join(' | '));

  /* ========== 3. 变量 / 列表下拉互不混用 ========== */
  console.log('\n=== 3. 变量与列表下拉分开 ===');
  const fieldOpts = (type) => {
    const b = ws.newBlock(type);
    const f = b.getField('VAR');
    let opts = [];
    if (f) { try { opts = f.getOptions().map(o => o[0]); } catch (e) { } }
    b.dispose();
    return opts;
  };
  ['zk_var_show', 'zk_var_hide', 'variables_set', 'math_change', 'variables_get'].forEach(t => {
    const opts = fieldOpts(t);
    check(t + ' 下拉里没有列表', !opts.some(o => o.indexOf('队伍名单') >= 0), opts.join(' / '));
  });
  ['zk_list_show', 'zk_list_hide'].forEach(t => {
    const opts = fieldOpts(t);
    check(t + ' 下拉里只有列表',
      opts.some(o => o.indexOf('队伍名单') >= 0) && !opts.some(o => o.indexOf('计分') >= 0),
      opts.join(' / '));
  });

  /* ========== 4. 删除时提示「删除列表」 ========== */
  console.log('\n=== 4. 删除列表的措辞 ===');
  const listOpts = fieldOpts('zk_list_show');
  check('列表积木下拉里是「删除列表」', listOpts.some(o => o.indexOf('删除列表') >= 0),
    listOpts.join(' / '));
  check('列表积木下拉里没有「删除变量」', !listOpts.some(o => o.indexOf('删除变量') >= 0),
    listOpts.join(' / '));
  check('列表积木下拉里是「重命名列表」', listOpts.some(o => o.indexOf('重命名列表') >= 0),
    listOpts.join(' / '));

  const varOpts = fieldOpts('zk_var_show');
  check('变量积木下拉里是「删除变量」', varOpts.some(o => o.indexOf('删除变量') >= 0),
    varOpts.join(' / '));
  check('变量积木下拉里没有「删除列表」', !varOpts.some(o => o.indexOf('删除列表') >= 0),
    varOpts.join(' / '));

  /* 二次确认框的措辞
     注意：Blockly 只有在变量被**多处**引用（>1）时才会弹确认框，
     单处引用会直接删除。所以这里先造两个引用。 */
  let confirmText = '';
  win.confirm = (msg) => { confirmText = String(msg || ''); return true; };
  B.Xml.domToBlock(B.utils.xml.textToDom(
    '<block type="lists_length"><value name="VALUE"><shadow type="variables_get">' +
    '<field name="VAR" id="id_l1" variabletype="LIST">队伍名单</field>' +
    '</shadow></value></block>'), ws);
  B.Xml.domToBlock(B.utils.xml.textToDom(
    '<block type="zk_list_show"><field name="VAR" id="id_l1" variabletype="LIST">队伍名单</field></block>'), ws);
  await new Promise(r => setTimeout(r, 120));
  ws.deleteVariableById('id_l1');
  check('删除列表的确认框写的是「列表」', confirmText.indexOf('列表') >= 0 &&
    confirmText.indexOf('变量') < 0, confirmText);
  ws.createVariable('队伍名单', 'LIST', 'id_l1');
  await new Promise(r => setTimeout(r, 100));

  /* ========== 5. 变量名用真名，不是内部 ID ========== */
  console.log('\n=== 5. 变量名显示真实名字 ===');
  const code = ZKB.genSim(ws);
  check('生成代码里出现变量真名「计分」', code.indexOf('"计分"') >= 0, code.slice(0, 200));
  check('生成代码里没有内部 id（id_v1 之类）',
    code.indexOf('id_v1') < 0 && !/Up5WvO/.test(code),
    (code.match(/id_v\d+|Up5WvO/g) || []).join(','));

  const simSrcHasVar = /var\s+(?:model\s*=\s*)?f\s*&&\s*\(\s*f\.variable\s*\|\|\s*f\.variable_\s*\)/.test(simSrc);
  check('gen-sim.js 读取 f.variable（Blockly 10 的真实属性）', simSrcHasVar);
  check('gen-python.js 读取 f.variable',
    /f\.variable\s*\|\|\s*f\.variable_/.test(pySrc));

  /* ========== 6. 新建列表后飞出层立刻指向新列表 ========== */
  console.log('\n=== 6. 新建列表后飞出层及时更新 ===');
  check('app.js 记录了当前选中的变量 / 列表',
    /activeVarId/.test(appSrc) && /activeListId/.test(appSrc) && /pickById/.test(appSrc));

  const flyoutXml = () => {
    const cb = ws.getToolboxCategoryCallback('ZKB_VARIABLE');
    if (!cb) return '';
    let txt = '';
    cb(ws).forEach(n => { txt += n.outerHTML || ''; });
    return txt;
  };
  const flyBefore = flyoutXml();
  check('飞出层里能看到列表积木', flyBefore.indexOf('variables_get') >= 0 &&
    flyBefore.indexOf('lists_length') >= 0, flyBefore.slice(0, 120));
  check('飞出层里列表积木指向「队伍名单」',
    flyBefore.indexOf('id_l1') >= 0, flyBefore.slice(0, 120));

  /* 模拟「新建一个列表」：走 app.js 暴露的新建流程 */
  const newListName = '新队伍';
  const newListId = B.utils.idGenerator.genUid();
  ws.createVariable(newListName, 'LIST', newListId);
  await new Promise(r => setTimeout(r, 120));
  const flyAfter = flyoutXml();
  check('新建列表后飞出层能取到列表积木', flyAfter.indexOf('lists_length') >= 0);
  check('新建列表后飞出层包含新列表', flyAfter.indexOf(newListName) >= 0,
    flyAfter.slice(0, 200));

  /* ========== 7. 源码层关键补丁 ========== */
  console.log('\n=== 7. 源码关键补丁 ===');
  check('fromXml 按 XML 声明的类型收紧白名单',
    /__zkTypeAware/.test(bdSrc) &&
    /variabletype/.test(bdSrc) &&
    /this\.variableTypes = \[vt\]/.test(bdSrc));
  check('initModel 优先复用已有变量（不再造「项目」）',
    /__zkReuseExisting/.test(bdSrc) && /doValueUpdate_/.test(bdSrc));
  check('列表影子块用 listShadowDom 生成', /listShadowDom/.test(bdSrc));
  check('listShadowDom 生成的 XML 带 variabletype="LIST"（而非会被忽略的 variableTypes）',
    /variabletype="LIST"/.test(bdSrc) &&
    !/<field[^>]*variableTypes=/.test(bdSrc.replace(/\/\*[\s\S]*?\*\//g, '')),
    (bdSrc.match(/<field[^>]*>/g) || []).join(' '));
  check('app.js 里按类型区分「删除列表 / 删除变量」',
    /删除列表/.test(appSrc) && /重命名列表/.test(appSrc));
  check('app.js 里给 Blockly.Msg 打了删除确认框的措辞补丁',
    /DELETE_VARIABLE_CONFIRMATION/.test(appSrc));

  console.log('\n' + '='.repeat(46));
  console.log('第四十一轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
