/* ============================================================
 * 第六十九轮测试：手机端竖屏 / 横屏自适应、界面缩放、面板可收可展、
 *                 移除「请切换为横屏」弹窗
 *
 * 用户需求：
 *   1. 继续完善手机端竖屏和横屏界面 UI，自适应大小
 *   2. 界面可以缩小放大（按钮 + 原生双指捏合）
 *   3. 舞台模式和虚拟仿真可以隐藏，隐藏后还可以展开
 *   4. 去掉提示切换为横屏的弹窗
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
  console.log('第六十九轮：手机端竖屏 / 横屏自适应 · 界面缩放 · 面板展开 · 去掉横屏弹窗');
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
  await new Promise(r => setTimeout(r, 2300));

  const win = dom.window, ZKB = win.ZKB, doc = win.document;
  const htmlTxt = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const appTxt = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const stageTxt = fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8');
  const wireTxt = fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8');
  const simTxt = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const appEl = doc.getElementById('app'), rightPane = doc.getElementById('right-pane');

  /* ================= A. 去掉横屏引导 ================= */
  section('A. 移除「请切换为横屏」弹窗');
  check('★ 页面不再有横屏引导 DOM', !doc.getElementById('rotate-tip') &&
    !doc.getElementById('rotate-dismiss'));
  check('★ HTML / CSS / JS 里无残留', htmlTxt.indexOf('rotate-tip') < 0 &&
    !/#rotate-tip\{/.test(css) && !/ROTATE_TIP_KEY/.test(appTxt));
  check('★ 不再调用 orientation.lock 强制横屏', !/orientation\.lock\(/.test(appTxt));
  check('★ viewport 允许原生双指捏合缩放',
    /user-scalable=yes/.test(htmlTxt) && /maximum-scale=4/.test(htmlTxt) &&
    /minimum-scale=0\.5/.test(htmlTxt) && /viewport-fit=cover/.test(htmlTxt));
  check('★ 旧接口 syncRotateTip 保留但不再弹窗（只同步方向）',
    typeof ZKB.syncRotateTip === 'function' && ZKB.syncRotateTip === ZKB.syncOrientation);

  /* ================= B. 缩放与自适应结构 ================= */
  section('B. 界面缩放与自适应布局');
  check('★ 缩放作用在 #app 且有宽高反向补偿',
    /#app\{[\s\S]{0,260}zoom:var\(--ui-zoom,1\)/.test(css) &&
    /width:calc\(100vw \/ var\(--ui-zoom,1\)\)/.test(css) &&
    /height:calc\(100vh \/ var\(--ui-zoom,1\)\)/.test(css));
  check('★ 老 Firefox 有 transform 兜底', /@supports not \(zoom:1\)/.test(css));
  check('★ 悬浮操作条在 #app 之外，不随缩放变小',
    !appEl.contains(doc.getElementById('mobile-bar')) &&
    !appEl.contains(doc.getElementById('bottom-tools')) &&
    !appEl.contains(doc.getElementById('btn-expand-pane')));
  check('★ 缩放条是 fixed 定位', /#mobile-bar\{[\s\S]{0,120}position:fixed/.test(css));
  check('★ 底部偏移跟随缩放，不会压住状态栏',
    /bottom:calc\(var\(--status-h\) \* var\(--ui-zoom,1\)/.test(css));
  check('★ 三栏宽度用流体 clamp，横竖屏自适应',
    /--toolbox-w:clamp\(/.test(css) && /--right-w:clamp\(/.test(css));
  check('★ 竖屏有单独的紧凑布局（顶栏两行 + 工具条错开）',
    /@media \(max-width:600px\)/.test(css) &&
    /#topbar\{flex-wrap:wrap/.test(css) &&
    /body\.zkb-portrait #bottom-tools/.test(css));
  check('★ 四个缩放控件齐全',
    ['btn-zoom-out', 'btn-zoom-label', 'btn-zoom-in', 'btn-zoom-fit'].every(id => !!doc.getElementById(id)));

  /* ================= C. 缩放行为 ================= */
  section('C. 缩放接口与交互');
  check('★ 缩放接口齐全',
    ['setUiScale', 'getUiScale', 'autoFitUiScale', 'resetUiScale', 'isUiAuto', 'syncOrientation']
      .every(k => typeof ZKB[k] === 'function'));
  check('★ 初始为自动适应，桌面倍率 100%',
    ZKB.isUiAuto() === true && ZKB.getUiScale() === 1,
    ZKB.getUiScale() + '/' + ZKB.isUiAuto());
  ZKB.setUiScale(0.7, true);
  check('★ 设 70% 后 CSS 变量与标签同步',
    doc.documentElement.style.getPropertyValue('--ui-zoom') === '0.7' &&
    doc.getElementById('btn-zoom-label').textContent === '70%',
    doc.documentElement.style.getPropertyValue('--ui-zoom'));
  check('★ 手动调节后退出自动模式', ZKB.isUiAuto() === false);
  check('★ 手动倍率写入本地存储',
    ZKB.Store.getLocal('zkb_ui_scale_v1') === 0.7,
    String(ZKB.Store.getLocal('zkb_ui_scale_v1')));
  click('btn-zoom-in');
  check('★「＋」放大一档到 80%', ZKB.getUiScale() === 0.8, ZKB.getUiScale());
  click('btn-zoom-out');
  check('★「－」缩小一档回 70%', ZKB.getUiScale() === 0.7, ZKB.getUiScale());
  click('btn-zoom-label');
  check('★ 点百分比恢复 100%', ZKB.getUiScale() === 1 &&
    doc.getElementById('btn-zoom-label').textContent === '100%');
  check('★ 倍率上限 160% / 下限 55%',
    ZKB.setUiScale(9, true) === 1.6 && ZKB.setUiScale(0.01, true) === 0.55);
  click('btn-zoom-fit');
  check('★「适应」回到自动模式', ZKB.isUiAuto() === true &&
    ZKB.Store.getLocal('zkb_ui_scale_v1') === 'auto');
  check('★ 自动倍率始终落在允许区间',
    ZKB.getUiScale() >= 0.55 && ZKB.getUiScale() <= 1.6);

  /* ================= D. 面板隐藏后仍能展开 ================= */
  section('D. 面板隐藏 / 展开');
  check('★ 面板开关不在 #right-pane 内', !rightPane.contains(doc.getElementById('btn-toggle-pane')));
  check('★ 右侧展开把手存在且不在 #right-pane 内',
    !!doc.getElementById('btn-expand-pane') &&
    !rightPane.contains(doc.getElementById('btn-expand-pane')));
  check('★ 隐藏类让右侧面板消失，把手只在隐藏时出现',
    /body\.zkb-hide-pane #right-pane\{display:none/.test(css) &&
    /body:not\(\.zkb-hide-pane\) #btn-expand-pane\{display:none/.test(css));
  ZKB.setMobilePaneVisible(false);
  check('★ 隐藏后开关与把手仍在 DOM 中（不会被一起删掉）',
    !!doc.getElementById('btn-toggle-pane') && !!doc.getElementById('btn-expand-pane'));
  check('★ 隐藏后文案 / aria 同步',
    doc.getElementById('pane-toggle-text').textContent === '展开面板' &&
    doc.getElementById('btn-toggle-pane').getAttribute('aria-expanded') === 'false');
  click('btn-expand-pane');
  check('★ 点右侧把手成功展开', !doc.body.classList.contains('zkb-hide-pane') &&
    doc.getElementById('pane-toggle-text').textContent === '隐藏面板');
  click('btn-toggle-pane');
  check('★ 点常驻按钮再次隐藏', doc.body.classList.contains('zkb-hide-pane'));
  click('btn-toggle-pane');
  check('★ 再点一次又展开（可反复切换）', !doc.body.classList.contains('zkb-hide-pane'));
  check('★ 显隐偏好写入本地存储',
    typeof ZKB.Store.getLocal('zkb_mobile_pane_v1') === 'boolean');

  /* ================= E. 竖屏 / 横屏切换 ================= */
  section('E. 竖屏 / 横屏自动适应');
  Object.defineProperty(win.navigator, 'userAgent', {
    value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    configurable: true
  });
  function viewport(w, h) {
    Object.defineProperty(win, 'innerWidth', { value: w, configurable: true });
    Object.defineProperty(win, 'innerHeight', { value: h, configurable: true });
  }
  ZKB.autoFitUiScale();
  viewport(390, 844);
  const portrait = win.ZKB.syncOrientation();
  check('★ 竖屏识别为 zkb-portrait', portrait === true &&
    doc.body.classList.contains('zkb-portrait'));
  check('★ 竖屏自动缩小界面以看全内容', ZKB.getUiScale() < 1, ZKB.getUiScale());
  const pScale = ZKB.getUiScale();
  viewport(844, 390);
  const landscape = win.ZKB.syncOrientation();
  check('★ 横屏识别为非竖屏', landscape === false &&
    !doc.body.classList.contains('zkb-portrait'));
  check('★ 横屏自动放大（比竖屏倍率大）', ZKB.getUiScale() > pScale,
    pScale + ' → ' + ZKB.getUiScale());
  check('★ 监听 resize / orientationchange',
    /addEventListener\('resize', syncOrientation\)/.test(appTxt) &&
    /addEventListener\('orientationchange'/.test(appTxt));
  check('★ 手动倍率不会被旋转覆盖', (function () {
    ZKB.setUiScale(1.2, true);
    win.ZKB.syncOrientation();
    return ZKB.getUiScale() === 1.2;
  })());

  /* ================= F. 浮层坐标补偿 ================= */
  section('F. 缩放后浮层坐标仍然正确');
  check('★ 舞台右键菜单按宿主位置换算坐标',
    /m\.closest && m\.closest\('#app'\)/.test(stageTxt) && /px \/ uz/.test(stageTxt));
  check('★ 硬件连接菜单按宿主位置换算坐标',
    /m\.closest && m\.closest\('#app'\)/.test(wireTxt) && /\/ uz/.test(wireTxt));
  check('★ 语音小窗把视觉像素换回布局像素',
    /getUiScale\(\)/.test(simTxt) && /left \/ uz/.test(simTxt) && /top \/ uz/.test(simTxt));
  check('★ 缩放后重排 Blockly 工作区', /function relayout\(\)[\s\S]{0,160}svgResize\(ws\)/.test(appTxt));
  check('★ 旋转 / 缩放不改动积木定义与生成器', !!win.Blockly.Blocks['zk_when_start'] &&
    typeof ZKB.genSim === 'function' && typeof ZKB.genPython === 'function');

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
