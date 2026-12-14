/* 第三十七轮测试：
   1. LED 模块亮度积木带数字影子块（拖出即可直接输入）
   2. 代码抽屉层级高于左下角「拓展库 / 素材」按钮
   3. 板载 RGB 灯珠：间距拉开 + 金色边框
   4. 掌控板 2D / 3D 视图切换
   5. 硬件连接右下角放大 / 缩小 / 复位按钮 */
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
function zi(css, sel) {
  const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*z-index:\\s*(\\d+)').exec(css);
  return m ? Number(m[1]) : 0;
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
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop, drawImage: noop, save: noop, restore: noop, scale: noop, translate: noop,
      rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, setTransform: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  installRealRect(win);

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const toolboxSrc = fs.readFileSync(path.join(ROOT, 'js/toolbox.js'), 'utf8');
  const board3dSrc = fs.readFileSync(path.join(ROOT, 'js/board3d.js'), 'utf8');

  /* ========== 1. LED 模块亮度积木可输入 ========== */
  console.log('\n=== 1. LED 模块亮度积木（可直接输入数值） ===');
  /* LED 模块是拓展设备分类，需带上设备列表生成工具箱 */
  const tbXml = ZKB.buildToolboxXml(['ledModule']);
  const tbDoc0 = null;
  check('LED 模块在工具箱里生成了分类', tbXml.indexOf('LED 模块') >= 0);
  check('zk_led_brightness 积木在工具箱中', tbXml.indexOf('zk_led_brightness') >= 0);
  check('zk_led_bright_set 积木在工具箱中', tbXml.indexOf('zk_led_bright_set') >= 0);
  /* V 口必须带 math_number 影子块 */
  const ledBlk = tbXml.match(/<block type="zk_led_brightness">[\s\S]*?<\/block>/);
  check('LED 亮度积木的 V 口带 math_number 影子块',
    !!ledBlk && /<value name="V"><shadow type="math_number">/.test(ledBlk[0]),
    ledBlk ? ledBlk[0].slice(0, 150) : '未找到');
  const setBlk = tbXml.match(/<block type="zk_led_bright_set">[\s\S]*?<\/block>/);
  check('「亮度设为」积木的 V 口带 math_number 影子块',
    !!setBlk && /<value name="V"><shadow type="math_number">/.test(setBlk[0]),
    setBlk ? setBlk[0].slice(0, 150) : '未找到');
  /* 源码层面：SHADOW_XML 登记了这两块 */
  check('SHADOW_XML 登记了 zk_led_brightness',
    /zk_led_brightness:\s*\[\['V',\s*'\d+'\]\]/.test(toolboxSrc));
  check('SHADOW_XML 登记了 zk_led_bright_set',
    /zk_led_bright_set:\s*\[\['V',\s*'\d+'\]\]/.test(toolboxSrc));
  /* 实际载入工作区，验证 V 口连的是 math_number */
  const ws = win.Blockly.getMainWorkspace();
  ws.clear();
  /* 用 Blockly 自带的 XML 解析（jsdom 的 innerHTML 在 <xml> 上不可靠） */
  const tbDoc = win.Blockly.utils.xml.textToDom(tbXml);
  const ledNode = tbDoc.querySelector('block[type="zk_led_brightness"]');
  if (ledNode) {
    const holder = doc.createElement('xml');
    holder.appendChild(ledNode.cloneNode(true));
    win.Blockly.Xml.domToWorkspace(holder, ws);
    const blk = ws.getTopBlocks(false)[0];
    /* 注意：jsdom 的 Blockly 不建立 shadow 块连接（targetConnection 为空），
       真实浏览器里的连线行为由 tools/browser-check-r37.js 验证。
       这里断言「V 口存在且类型正确」，影子块本身已在 XML 层面断言过。 */
    const inp = blk && blk.getInput('V');
    check('拖出后积木存在且有 V 输入口', !!blk && !!inp,
      blk ? (inp ? 'ok' : '无 V 口') : '载入失败');
    if (inp) {
      /* jsdom 的 Blockly 压缩版不暴露 connection.check_，
         改为在源码层断言 V 口声明了 check:'Number' */
      const blocksSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');
      const ledDef = blocksSrc.slice(blocksSrc.indexOf("def('zk_led_brightness'"),
        blocksSrc.indexOf("def('zk_led_on'"));
      check('V 口声明了 check:Number',
        /type:\s*'input_value',\s*name:\s*'V',\s*check:\s*'Number'/.test(ledDef),
        ledDef.replace(/\s+/g, ' ').slice(0, 160));
    }
  } else {
    check('拖出后 V 口连接的是 math_number 影子块', false, '工具箱里没有该块');
  }
  ws.clear();

  /* ========== 2. 代码抽屉层级 ========== */
  console.log('\n=== 2. 代码抽屉层级（高于拓展库 / 素材按钮） ===');
  const zDrawer = zi(cssText, '#code-drawer');
  const zTools = zi(cssText, '#bottom-tools');
  check('代码抽屉 z-index 高于左下角工具条', zDrawer > zTools, zDrawer + ' > ' + zTools);
  check('代码抽屉设置了 position（否则 z-index 无效）',
    /#code-drawer\{[^}]*position:\s*(relative|absolute|fixed)/.test(cssText));

  /* ========== 3. RGB 灯珠 ========== */
  console.log('\n=== 3. 板载 RGB 灯珠（间距 + 金色边框） ===');
  const lamp = board3dSrc.slice(board3dSrc.indexOf('function rgbLamp'),
    board3dSrc.indexOf('function faceFront'));
  check('灯珠有金色外框（#e8c24a）', /fill="#e8c24a"/.test(lamp));
  const cxArr = (board3dSrc.match(/var RGB_CX = \[([^\]]+)\]/) || [])[1];
  const cxs = cxArr ? cxArr.split(',').map(x => parseFloat(x)) : [];
  const gaps = cxs.length === 3 ? [cxs[1] - cxs[0], cxs[2] - cxs[1]] : [];
  check('三颗灯珠间距已拉开（≥30）', gaps.length === 2 && gaps[0] >= 30 && gaps[1] >= 30,
    'cx=' + cxs.join(',') + ' 间距=' + gaps.join(','));
  /* faceFront 里应改用 RGB_CX 常量而不是写死的旧坐标 */
  const face = board3dSrc.slice(board3dSrc.indexOf('function faceFront'),
    board3dSrc.indexOf('function ringHoles'));
  check('faceFront 用 RGB_CX 定位灯珠', face.indexOf('RGB_CX[0]') >= 0);

  /* ========== 4. 2D / 3D 切换 ========== */
  console.log('\n=== 4. 掌控板 2D / 3D 视图切换 ===');
  const scene = doc.getElementById('b3-scene');
  const v3 = doc.getElementById('b3-v-3d');
  const v2 = doc.getElementById('b3-v-2d');
  const flipBtn = doc.getElementById('b3-flip');
  const pins = doc.getElementById('b3-pins');
  check('存在 2D / 3D 切换按钮', !!v3 && !!v2);
  check('存在引脚标注层', !!pins);
  check('初始为 3D 视图', ZKB.Board3D.getView() === '3d', ZKB.Board3D.getView());
  if (v2) {
    v2.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    check('切到 2D 后视图状态正确', ZKB.Board3D.getView() === '2d', ZKB.Board3D.getView());
    check('切到 2D 后场景加 flat 类', scene.classList.contains('flat'), scene.className);
    check('切到 2D 后隐藏翻转按钮', flipBtn.style.display === 'none', flipBtn.style.display);
    check('切到 2D 后标注层所在场景带 flat 类（CSS 负责显示）',
      scene.classList.contains('flat'), scene.className);
    check('CSS 规定 2D 模式下标注层 display:block',
      /\.b3-scene\.flat \.b3-pins\{[^}]*display:\s*block/.test(cssText));
    check('2D 模式下 CSS 取消透视', /\.b3-scene\.flat\{[^}]*perspective:\s*none/.test(cssText));
    check('2D 模式下标注层有样式定义', /\.b3-scene\.flat \.b3-pins\{/.test(cssText));
    /* 2D 模式下板面不应被翻转 */
    check('2D 模式下板子不在背面',
      !doc.getElementById('b3-board').classList.contains('flipped'));
  }
  if (v3) {
    v3.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    check('切回 3D 后视图状态正确', ZKB.Board3D.getView() === '3d', ZKB.Board3D.getView());
    check('切回 3D 后移除 flat 类', !scene.classList.contains('flat'), scene.className);
    check('切回 3D 后翻转按钮恢复', flipBtn.style.display !== 'none', flipBtn.style.display);
    check('切回 3D 后标注层隐藏（CSS 默认 display:none）',
      /\.b3-pins\{[^}]*display:\s*none/.test(cssText), '');
  }
  check('视图选择被记住（Store 持久化）',
    /setLocal\(VIEW_KEY, view\)/.test(board3dSrc));

  /* ========== 5. 硬件连接缩放按钮 ========== */
  console.log('\n=== 5. 硬件连接右下角放大 / 缩小按钮 ===');
  const zIn = doc.getElementById('wl-zoom-in');
  const zOut = doc.getElementById('wl-zoom-out');
  const zRst = doc.getElementById('wl-zoom-reset');
  const zVal = doc.getElementById('wl-zoom-val');
  const zBox = doc.getElementById('wl-zoom');
  check('缩放控件存在', !!zBox);
  check('有放大按钮', !!zIn);
  check('有缩小按钮', !!zOut);
  check('有复位按钮', !!zRst);
  check('有百分比标签', !!zVal);
  check('缩放控件定位在舞台右下角（absolute + right + bottom）',
    /#wl-zoom\{[^}]*position:\s*absolute[^}]*right:\s*\d+px[^}]*bottom:\s*\d+px/s.test(cssText));

  /* 第三十八轮：缩放改为「整个硬件工作区一起缩放」，
     而不只是改各设备自己的 k 值。断言对象换成缩放层 #wl-zoom-wrap。 */
  const zoomWrap = doc.getElementById('wl-zoom-wrap');
  check('存在缩放层 #wl-zoom-wrap', !!zoomWrap);
  check('缩放层里同时含设备层与扩展板',
    !!zoomWrap && zoomWrap.contains(doc.getElementById('wl-dock')) &&
    zoomWrap.contains(doc.getElementById('wl-board-box')));
  const zoomOf = () => {
    const m = /scale\(([\d.]+)\)/.exec((zoomWrap && zoomWrap.style.transform) || '');
    return m ? parseFloat(m[1]) : null;
  };

  /* 缩放按钮的监听在 WireLib.build() 里绑定，而 build() 在弹窗首次打开时才执行 */
  const wireBtn = doc.getElementById('btn-wire-lib');
  if (wireBtn) wireBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('打开硬件连接弹窗（缩放按钮监听随之绑定）',
    !doc.getElementById('wire-lib-mask').classList.contains('hidden'));

  check('初始界面缩放为 1', zoomOf() === 1, zoomOf());
  zIn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点「＋」后整个界面被放大', zoomOf() > 1, zoomOf());
  check('百分比标签同步为 115%', zVal.textContent.trim() === '115%', zVal.textContent);
  zOut.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点「－」后回到 100%', zoomOf() === 1, zoomOf());
  zIn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  zRst.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点「复位」后回到 100%', zoomOf() === 1, zoomOf());
  check('复位后标签显示 100%', zVal.textContent.trim() === '100%', zVal.textContent);
  /* 缩放结果持久化（独立 key，与各设备尺寸无关） */
  zIn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const zSaved = win.localStorage.getItem('zkb_hw_zoom_v1');
  check('界面缩放已写入 localStorage', zSaved && parseFloat(zSaved) > 1, zSaved);
  zRst.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));

  console.log('\n' + '='.repeat(46));
  console.log('第三十七轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
