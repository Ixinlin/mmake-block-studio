/* 第四十三轮测试：
   列表积木拖到右侧编程区后，列表名称正确显示（不再显示「项目」/「计分」）

   【根因回顾】
   Blockly 把积木从工具箱拖到工作区，走的是 loadState 路径（不是 fromXml）：
     blocks.append → loadFields → FieldVariable.loadState({id, name, type})
   loadState → setValue(id) → doClassValidation_ → typeIsAllowed(type)
   而 variables_get 的白名单被固定成 ['','String']（第四十轮加的，
   为了让变量积木的下拉里不冒列表）→ LIST 被拒 → 字段值不生效
   → initModel 兜底绑到普通变量 → 显示「计分」/「项目」

   修复：loadState 里同样按 state.type 收紧白名单，与 fromXml 保持一致。

   另外修正 lists_indexOf 的输入口名：它的列表输入口叫 VALUE（不是 LIST），
   原来错写成 LIST，影子块根本接不上。 */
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

  ws.createVariable('计分', '', 'id_v1');
  ws.createVariable('队伍名单', 'LIST', 'id_l1');
  await new Promise(r => setTimeout(r, 200));

  /* ========== 1. 源码层：loadState 补丁 ========== */
  console.log('\n=== 1. loadState 按类型收紧白名单 ===');
  check('blocks-defs.js 包装了 FieldVariable.loadState', /__zkStateAware/.test(bdSrc));
  check('loadState 里按 state.type 收紧白名单',
    /origLoadState\.call\(this, state\)/.test(bdSrc) &&
    /this\.variableTypes = \[vt\]/.test(bdSrc));
  check('loadState 补丁与 fromXml 补丁并存',
    /__zkTypeAware/.test(bdSrc) && /__zkStateAware/.test(bdSrc));

  /* ========== 2. 拖拽落地路径（blocks.append） ========== */
  console.log('\n=== 2. 拖拽落地后列表名正确 ===');

  const LIST_TYPES = ['lists_setIndex', 'lists_getIndex', 'lists_length', 'lists_isEmpty',
    'lists_indexOf', 'zk_list_clear', 'zk_list_contains', 'zk_list_show', 'zk_list_hide'];

  /* 取 app.js 生成的 flyout XML */
  const cb = ws.getToolboxCategoryCallback('ZKB_VARIABLE');
  const byType = {};
  cb(ws).forEach(n => {
    if (n.tagName && n.tagName.toLowerCase() === 'block') {
      const t = n.getAttribute('type');
      if (!byType[t]) byType[t] = [];
      byType[t].push(n.outerHTML);
    }
  });
  check('飞出层里有列表类积木', LIST_TYPES.every(t => byType[t] && byType[t].length),
    LIST_TYPES.filter(t => !byType[t]).join(','));

  const fws = ws.getFlyout().getWorkspace();
  LIST_TYPES.forEach(type => {
    (byType[type] || []).forEach((xml, i) => {
      /* 拖拽的真实流程：在 flyout 造源积木 → save → append 到主工作区 */
      let src = null;
      try { src = B.Xml.domToBlock(B.utils.xml.textToDom(xml), fws); }
      catch (e) { check(type + ' #' + i + ' 造源积木', false, e.message); return; }
      let landed = null, err = '';
      try { landed = B.serialization.blocks.append(B.serialization.blocks.save(src), ws); }
      catch (e) { err = e.message; }
      if (!landed) { check(type + ' #' + i + ' 落地', false, err); return; }

      let f = null;
      ['LIST', 'VALUE'].some(nm => {
        const inp = landed.getInput(nm);
        if (!inp) return false;
        const tgt = inp.connection.targetBlock ? inp.connection.targetBlock() : null;
        if (tgt) { f = tgt.getField('VAR'); return true; }
        return false;
      });
      if (!f) f = landed.getField('VAR');

      check(type + ' #' + i + ' 落地后显示「队伍名单」',
        f && f.getText() === '队伍名单',
        f ? (f.getText() + ' | ' + (f.variable ? f.variable.type : 'null')) : 'NO FIELD');
      check(type + ' #' + i + ' 落地后绑定的是 LIST 类型',
        f && f.variable && f.variable.type === 'LIST',
        f && f.variable ? f.variable.type : 'null');
      src.dispose();
    });
  });

  /* ========== 3. 普通变量积木不受影响 ========== */
  console.log('\n=== 3. 变量积木不受影响 ===');
  ['variables_set', 'math_change', 'variables_get', 'zk_var_show', 'zk_var_hide'].forEach(type => {
    const xmls = byType[type] || [];
    if (!xmls.length) return;
    const src = B.Xml.domToBlock(B.utils.xml.textToDom(xmls[0]), fws);
    const landed = B.serialization.blocks.append(B.serialization.blocks.save(src), ws);
    const f = landed.getField('VAR');
    check(type + ' 落地后显示「计分」', f && f.getText() === '计分', f && f.getText());
    src.dispose();
  });

  /* ========== 4. 变量积木下拉里仍不出现列表 ========== */
  console.log('\n=== 4. 下拉仍不混用 ===');
  const fieldOpts = (type) => {
    const b = ws.newBlock(type);
    const f = b.getField('VAR');
    let opts = [];
    if (f) { try { opts = f.getOptions().map(o => o[0]); } catch (e) { } }
    b.dispose();
    return opts;
  };
  ['variables_set', 'math_change', 'variables_get', 'zk_var_show', 'zk_var_hide'].forEach(t => {
    const opts = fieldOpts(t);
    check(t + ' 下拉里没有列表', !opts.some(o => o.indexOf('队伍名单') >= 0), opts.join(' / '));
  });
  ['zk_list_show', 'zk_list_hide'].forEach(t => {
    const opts = fieldOpts(t);
    check(t + ' 下拉里只有列表',
      opts.some(o => o.indexOf('队伍名单') >= 0) && !opts.some(o => o.indexOf('计分') >= 0),
      opts.join(' / '));
  });

  /* ========== 5. lists_indexOf 的输入口名 ========== */
  console.log('\n=== 5. lists_indexOf 输入口名 ===');
  /* 取出 lists_indexOf 那一段 XML 单独检查，避免跨积木误匹配 */
  const siXml = (byType['lists_indexOf'] || [])[0] || '';
  check('lists_indexOf 的列表输入口用 VALUE',
    /<value name="VALUE">\s*<shadow type="variables_get">/.test(siXml), siXml.slice(0, 220));
  check('lists_indexOf 的查找输入口叫 FIND',
    /<value name="FIND">/.test(siXml), siXml.slice(0, 220));
  check('lists_indexOf 里没有 <value name="LIST">',
    siXml.indexOf('<value name="LIST">') < 0, siXml.slice(0, 220));
  check('app.js 源码里 lists_indexOf 用 VALUE + FIND',
    /lists_indexOf[\s\S]{0,300}?<value name="VALUE">' \+ listGetterShadow/.test(appSrc) &&
    /<value name="FIND">/.test(appSrc));

  /* ========== 6. 工作区无污染 ========== */
  console.log('\n=== 6. 工作区无污染 ===');
  const tbl = ws.getAllVariables().map(v => v.name + ':' + v.type);
  check('没有出现普通变量「项目」', !tbl.some(n => n.indexOf('项目:') === 0), tbl.join(' | '));
  check('变量表只有预期的两个变量',
    tbl.filter(n => n.indexOf('计分') === 0).length === 1 &&
    tbl.filter(n => n.indexOf('队伍名单:LIST') === 0).length === 1, tbl.join(' | '));

  console.log('\n' + '='.repeat(46));
  console.log('第四十三轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
