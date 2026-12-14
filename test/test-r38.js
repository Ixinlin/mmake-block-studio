/* 第三十八轮测试：
   1. 示例 ⑨⑩⑪⑫ 已删除，剩 ①~⑧
   2. 每个示例都指定了对应情景（scene 字段有效）
   3. 载入示例自动切到舞台模式 + 切换到对应情景 + 情景下拉框同步
   4. 硬件连接界面右下角的按钮缩放整个工作区（而非只改各设备尺寸） */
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
  const exSrc = fs.readFileSync(path.join(ROOT, 'js/examples.js'), 'utf8');

  /* ========== 1. 示例 ⑨⑩⑪⑫ 已删除 ========== */
  console.log('\n=== 1. 示例列表（⑨⑩⑪⑫ 已删除） ===');
  const names = ZKB.EXAMPLES.map(e => e.name);
  /* R91：新增示例⑧「按键控制风扇」，入门示例共 8 个 */
  check('示例总数为 8', ZKB.EXAMPLES.length === 8, ZKB.EXAMPLES.length + ' 个');
  check('没有示例 ⑨', !names.some(n => n.indexOf('⑨') >= 0), names.join(' / '));
  check('没有示例 ⑩', !names.some(n => n.indexOf('⑩') >= 0));
  check('没有示例 ⑪', !names.some(n => n.indexOf('⑪') >= 0));
  check('没有示例 ⑫', !names.some(n => n.indexOf('⑫') >= 0));
  check('示例 ①~⑦ 齐全',
    ['①', '②', '③', '④', '⑤', '⑥', '⑦'].every(k =>
      names.some(n => n.indexOf(k) >= 0)), names.join(' / '));
  /* 源码里对应的 XML 变量也应一并删除 */
  check('源码里已无 exLayer / exVision / exLed / exK210',
    !/var ex(Layer|Vision|Led|K210)\b/.test(exSrc));

  /* ========== 2. 每个示例都有有效情景 ========== */
  console.log('\n=== 2. 示例与情景的对应关系 ===');
  const noScene = ZKB.EXAMPLES.filter(e => !e.scene);
  check('每个示例都指定了 scene', noScene.length === 0,
    noScene.map(e => e.name).join(','));
  const badScene = ZKB.EXAMPLES.filter(e => e.scene && !ZKB.SceneLib.SCENES[e.scene]);
  check('示例的 scene 都指向真实存在的情景', badScene.length === 0,
    badScene.map(e => e.name + '→' + e.scene).join(','));
  check('示例④仍是交通路口', (ZKB.EXAMPLES.filter(e => e.name.indexOf('④') >= 0)[0] || {}).scene === 'traffic');
  check('示例⑤仍是书房学习桌', (ZKB.EXAMPLES.filter(e => e.name.indexOf('⑤') >= 0)[0] || {}).scene === 'study');

  /* ========== 3. 载入示例自动切情景 + 切到舞台模式 + 下拉框同步 ========== */
  console.log('\n=== 3. 载入示例后的情景联动 ===');
  /* 3.1 载入示例时切到舞台模式（源码层断言，jsdom 里 stage 视图切换可靠） */
  check('载入示例时调用了 setMode(\'stage\')',
    /setMode\('stage'\)/.test(fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8')));
  /* 3.2 载入示例时同步情景下拉框 */
  const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  check('载入示例时调用了 syncSceneSelect',
    /syncSceneSelect/.test(appSrc));
  /* 3.3 Stage 暴露了 syncSceneSelect */
  check('ZKB.Stage.syncSceneSelect 已导出',
    typeof ZKB.Stage.syncSceneSelect === 'function');
  /* 3.4 情景名显示元素存在 */
  const nameEl = doc.getElementById('stg-scene-name');
  check('舞台工具栏有情景名显示元素', !!nameEl);
  /* 3.5 applyScene 会同步下拉框 */
  const stageSrc = fs.readFileSync(path.join(ROOT, 'js/stage.js'), 'utf8');
  check('applyScene 内部调用了 syncSceneSelect',
    /function applyScene[\s\S]{0,3000}?syncSceneSelect\(key\)/.test(stageSrc));
  /* 3.6 手动调用 applyScene 后下拉框同步 */
  const selScene = doc.getElementById('stg-scene');
  check('情景下拉框已填充内置情景', selScene && selScene.options.length > 5,
    selScene ? selScene.options.length + ' 项' : '无');
  if (selScene) {
    ZKB.Stage.applyScene('campus', true);
    check('applyScene 后下拉框选中对应情景', selScene.value === 'campus', selScene.value);
    check('applyScene 后右侧显示情景名',
      nameEl && nameEl.textContent.trim() === '校园', nameEl ? nameEl.textContent : '无');
  }
  /* 3.7 场景持久化里记录了情景 key */
  check('保存场景时记录了 sceneKey',
    /sceneKey:\s*curSceneKey/.test(stageSrc));

  /* ========== 4. 硬件连接整体缩放 ========== */
  console.log('\n=== 4. 硬件连接界面整体缩放 ===');
  const zoomWrap = doc.getElementById('wl-zoom-wrap');
  check('存在缩放层 #wl-zoom-wrap', !!zoomWrap);
  check('缩放层里同时含设备层与扩展板',
    !!zoomWrap && zoomWrap.contains(doc.getElementById('wl-dock')) &&
    zoomWrap.contains(doc.getElementById('wl-board-box')));
  check('缩放层有 transform-origin:0 0（缩放锚点固定）',
    /\.wl-zoom-wrap\{[^}]*transform-origin:\s*0 0/.test(cssText));
  const zIn = doc.getElementById('wl-zoom-in');
  const zOut = doc.getElementById('wl-zoom-out');
  const zRst = doc.getElementById('wl-zoom-reset');
  const zVal = doc.getElementById('wl-zoom-val');
  check('有放大 / 缩小 / 复位按钮', !!zIn && !!zOut && !!zRst);
  check('有百分比标签', !!zVal);
  const zoomOf = () => {
    const m = /scale\(([\d.]+)\)/.exec((zoomWrap && zoomWrap.style.transform) || '');
    return m ? parseFloat(m[1]) : null;
  };
  /* 缩放按钮的监听在 WireLib.build() 里绑定，弹窗首次打开时才执行 */
  const wireBtn = doc.getElementById('btn-wire-lib');
  if (wireBtn) wireBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('打开硬件连接弹窗（缩放按钮监听随之绑定）',
    !doc.getElementById('wire-lib-mask').classList.contains('hidden'));
  check('初始界面缩放为 1', zoomOf() === 1, zoomOf());
  zIn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点「＋」后整个界面被放大', zoomOf() > 1, zoomOf());
  check('百分比标签同步', zVal.textContent.trim() === '115%', zVal.textContent);
  zOut.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点「－」后回到 100%', zoomOf() === 1, zoomOf());
  zIn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  zRst.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  check('点「复位」后回到 100%', zoomOf() === 1, zoomOf());
  check('复位后标签显示 100%', zVal.textContent.trim() === '100%', zVal.textContent);
  /* 界面缩放独立持久化（与各设备自己的尺寸 k 分开存） */
  zIn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const zSaved = win.localStorage.getItem('zkb_hw_zoom_v1');
  check('界面缩放已写入 localStorage（独立 key）', zSaved && parseFloat(zSaved) > 1, zSaved);
  zRst.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  /* 拖动坐标换算：缩放后设备位置写入的是布局坐标 */
  check('拖动时做了屏幕坐标 → 布局坐标换算',
    /screenToLayout/.test(fs.readFileSync(path.join(ROOT, 'js/wirelib.js'), 'utf8')));

  console.log('\n' + '='.repeat(46));
  console.log('第三十八轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
