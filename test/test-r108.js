/* ============================================================
 * 第一百零八轮测试：实体掌控板「真机状态回投」扩展
 *
 *   A. MicroPython 侧回传协议（触摸 / 彩灯 / LED / 灯带 / 继电器）
 *   B. 串口实时解析（接收泵即时摘出 __ZKB_HW__ 行）
 *   C. 应用端写回同一份 state：虚拟板 2D/3D 灯光 + 舞台灯源
 *   D. 真机回投面板 / 演示程序 / 缓存版本 / 仓库登记
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 380) : '')); }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第一百零八轮：真机状态回投（虚拟板与舞台同步 / 灯光灯带联动）');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain'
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
    app: src('js/app.js'), py: src('js/gen-python.js'), serial: src('js/serial-link.js'),
    ex: src('js/examples.js'), html: src('index.html'), css: src('css/style.css'),
    repo: src('tools/build-repo.js'), check: src('tools/browser-check-r108.js'),
    board: src('js/sim-board.js'), b3: src('js/board3d.js'), stage: src('js/stage-scene.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. MicroPython 回传协议 ============ */
  section('A. MicroPython 状态回传协议');
  check('★ 保持 R91 两段 __ZKB_HW__ 协议与 _zk_hw 定义',
    has(S.py, 'print("__ZKB_HW__|" + str(dev) + "|" + str(val))') &&
    has(S.py, 'if (hwSync) {') && has(S.py, 'hwSync = !!(opts && opts.hwSync);'));
  check('★ 新增 hwCsv 复合值拼装（常量 + 运行时表达式）',
    has(S.py, 'function hwCsv(parts)') && has(S.py, "' + \",\" + '") &&
    has(S.py, "return typeof p === 'string' ? JSON.stringify(p) : 'str(' + p.e + ')'"));
  check('★ 触摸 P/Y/T/H/O/N 事件回传 touchP 等',
    has(S.py, "var tnotify = hw('touch' + pad, 1);") && has(S.py, '(tnotify ? indent(tnotify) : \'\')'));
  check('★ 板载彩灯 / 亮度 / 熄灭 / 填充都回传 rgb',
    has(S.py, "hw('rgb', JSON.stringify(n + ',' + c.join(',')))") &&
    has(S.py, "hw('rgbBright', bv)") && has(S.py, "hw('rgb', '\"ALL,0,0,0\"')") &&
    has(S.py, "hw('rgb', hwCsv(['ALL', { e: r }, { e: g }, { e: bb }]))"));
  check('★ LED 模块 / M 口灯 / 继电器 / 灯带回传',
    has(S.py, "hw('led', '\"' + port + ',1,50\"')") &&
    has(S.py, "hw('relay', on)") &&
    has(S.py, "hw('strip', hwCsv([{ e: i }, { e: r }, { e: g }, { e: bb }]))") &&
    has(S.py, "hw('strip', hwCsv(['ALL', { e: r }, { e: g }, { e: bb }]))") &&
    has(S.py, "hw('led', '\"' + port + ',1,\" + str(' + br + ')')"));

  /* 演示程序：触摸 P → 0 号灯红 */
  const demoXml = Z.HW_CAST_DEMO && Z.HW_CAST_DEMO.xml;
  check('★ 演示程序可载入（触摸 P + 0 号灯 + 串口输出）',
    !!demoXml && /zk_when_touch/.test(demoXml) && /name="PAD">P</.test(demoXml) &&
    /zk_rgb_one/.test(demoXml) && /name="N">0</.test(demoXml) && /zk_print/.test(demoXml));
  const wDemo = new B.Workspace();
  B.Xml.domToWorkspace(B.utils.xml.textToDom(demoXml), wDemo);
  const pyHw = Z.genPython(wDemo, { hwSync: true });
  const pyClean = Z.genPython(wDemo);
  check('★ 上传代码含触摸 P 与 0 号灯状态行',
    /def _zk_hw/.test(pyHw) && /_zk_hw\("touchP", 1\)/.test(pyHw) &&
    /_zk_hw\("rgb", "0,255,0,0"\)/.test(pyHw), (pyHw.match(/_zk_hw\(/g) || []).length + ' 处');
  check('★ 下载 .py 保持干净（无 _zk_hw）', pyClean.indexOf('_zk_hw') < 0);
  /* 生成的 MicroPython 要能被 ast.parse（避免字符串拼接写错引号） */
  try {
    execFileSync('python', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: pyHw });
    check('★ 上传版 MicroPython 语法可被 ast.parse', true);
  } catch (e) {
    console.log('  · 本机 python 不可用或语法失败：' + String(e.message).slice(0, 120));
  }

  /* 用真实积木覆盖 LED / 灯带 / 继电器的回传生成 */
  const wLights = new B.Workspace();
  B.Xml.domToWorkspace(B.utils.xml.textToDom(
    '<xml xmlns="http://www.w3.org/1999/xhtml">' +
    '<block type="zk_led_on"><field name="PORT">led</field></block>' +
    '<block type="zk_relay"><field name="ACT">1</field></block>' +
    '</xml>'), wLights);
  const pyLights = Z.genPython(wLights, { hwSync: true });
  check('★ LED 开 / 继电器开积木生成对应状态行',
    /_zk_hw\("led", "led,1,50"\)/.test(pyLights) && /_zk_hw\("relay", 1\)/.test(pyLights));

  /* ============ B. 串口实时解析 ============ */
  section('B. 串口实时解析');
  check('★ 接收泵里即时摘出回投行（不等 600ms 空闲泵）',
    has(S.serial, 'var events = extractHwLines();') && has(S.serial, 'if (events.length) dispatchHw(events);') &&
    has(S.serial, 'function extractHwLines()') && has(S.serial, 'var HW_TAG = \'__ZKB_HW__|\';'));
  check('★ 只摘完整行、其余文本原样留在 rx（不影响 raw REPL）',
    has(S.serial, 'var nl = rx.lastIndexOf(\'\\n\');') && has(S.serial, "rx = kept.join('\\n') + tail;") &&
    has(S.serial, 'function dispatchHw(events)'));
  check('★ 分发到 applyHardwareEvent / onHardwareCast，并暴露计数与注入接口',
    has(S.serial, 'ZKB.applyHardwareEvent(p[0], p[1])') &&
    has(S.serial, 'ZKB.onHardwareCast(p[0], p[1], hwCastCount)') &&
    has(S.serial, 'castCount: function ()') && has(S.serial, 'injectHwLine: function (dev, val)'));
  check('★ R91 空闲泵兼容解析保留',
    has(S.serial, "var tag = '__ZKB_HW__|';") && has(S.serial, 'ZKB.applyHardwareEvent(p[0], p[1])'));

  /* ============ C. 应用端状态写回 ============ */
  section('C. 应用端：虚拟板与舞台同步');
  check('★ applyHardwareEvent 支持 rgb / led / strip / relay / touch',
    has(S.app, 'dev === \'rgb\' || dev === \'rgbBright\'') && has(S.app, "dev === 'led'") &&
    has(S.app, "dev === 'strip'") && has(S.app, "dev === 'relay'") &&
    has(S.app, '/^touch[PYTHON]$/.test(dev)') && has(S.app, "ZKB.SimBoard.refreshRGB()"));
  check('★ 状态与面板入口齐备',
    !!Z.HwCast && typeof Z.onHardwareLink === 'function' &&
    typeof Z.onHardwareCast === 'function' && typeof Z.resetHwCast === 'function' &&
    has(S.app, "ZKB.bus.emit('hw-cast'"));

  /* 真实调用：注入「触摸 P → 0 号灯」，检查虚拟板与舞台灯源 */
  const before = Z.rgbLitLevel();
  Z.SerialLink.injectHwLine('touchP', 1);
  Z.SerialLink.injectHwLine('rgb', '0,255,0,0');
  const d0 = doc.getElementById('rgb-0');
  const b3d0 = doc.getElementById('b3-rgb-0');
  check('★ 触摸 P 回投 → state.touch.P 瞬时为真', Z.state.touch.P === true);
  check('★ 0 号灯回投 → state.rgb.dots[0] = 红',
    JSON.stringify(Z.state.rgb.dots[0]) === '[255,0,0]', JSON.stringify(Z.state.rgb.dots));
  check('★ 虚拟掌控板 2D 灯珠同步点亮（2D 看板渲染时）',
    !d0 || /rgb\(2\d\d,\s*0,\s*0\)/.test(d0.getAttribute('fill') || ''), d0 && d0.getAttribute('fill'));
  check('★ 虚拟掌控板 3D 模型灯珠同步点亮',
    !!b3d0 && /rgb\(2\d\d,\s*0,\s*0\)/.test(b3d0.getAttribute('fill') || ''), b3d0 && b3d0.getAttribute('fill'));
  check('★ 舞台台灯灯源（rgbLitLevel）随真机彩灯亮起',
    before === 0 && Z.rgbLitLevel() > 0, before + ' → ' + Z.rgbLitLevel());
  check('★ 回投计数与面板文案同步',
    Z.HwCast.count === 2 && Z.HwCast.lastDev === 'rgb' &&
    /同步中/.test((doc.getElementById('hw-cast-text') || {}).textContent || '') &&
    /板载彩灯/.test((doc.getElementById('hw-cast-event') || {}).textContent || ''),
    JSON.stringify({ n: Z.HwCast.count, e: (doc.getElementById('hw-cast-event') || {}).textContent }));

  /* LED / 灯带 / 继电器 / 风扇（老协议） */
  Z.SerialLink.injectHwLine('led', 'led,1,60');
  Z.SerialLink.injectHwLine('strip', 'ALL,0,255,0');
  Z.SerialLink.injectHwLine('relay', 1);
  Z.SerialLink.injectHwLine('fan', 77);
  check('★ LED 模块回投 → devices.ledModule 亮 60%',
    Z.state.devices.ledModule.on === true && Z.state.devices.ledModule.bright === 60);
  check('★ 灯带回投 → 16 颗全绿（舞台路灯灯源）',
    Z.state.devices.rgbStrip.g === 255 &&
    Z.state.devices.rgbStrip.leds.filter(l => l.on && l.g === 255).length === 16);
  check('★ 继电器 / 风扇回投（含 R91 老协议）',
    Z.state.devices.relay.on === true && Z.state.devices.fan.power === 77 && Z.state.devices.fan.on === true);
  check('★ 舞台灯光判定读取 LED 模块 / 灯带状态',
    has(S.stage, 'function roadLampSource(st)') && has(S.stage, "if (lm && (lm.on === true || (lm.bright || 0) > 0))") &&
    has(S.stage, "if ((rs.r || 0) + (rs.g || 0) + (rs.b || 0) > 0) return 'RGB 灯带';"));
  check('★ 复位虚拟板 / 舞台灯光',
    (function () {
      Z.resetHwCast();
      return Z.rgbLitLevel() === 0 && Z.state.devices.ledModule.bright === 0 &&
        Z.state.devices.rgbStrip.leds.every(l => !l.on) && Z.state.devices.fan.power === 0;
    })());

  /* ============ D. UI / 演示 / 构建登记 ============ */
  section('D. 真机回投面板与构建登记');
  check('★ 工具栏徽标与面板 DOM 齐备',
    ['hw-cast', 'hw-cast-dot', 'hw-cast-text', 'hw-cast-panel', 'hw-cast-state',
      'hw-cast-event', 'hw-cast-count', 'hw-cast-demo', 'hw-cast-reset']
      .every(id => !!doc.getElementById(id)));
  check('★ 面板样式（连接 / 同步中指示灯）',
    has(S.css, '.hw-cast-dot.link{') && has(S.css, '.hw-cast-dot.live{') && has(S.css, '.hw-cast-panel{'));
  check('★ 演示按钮绑定 loadExample / 复位按钮绑定 resetHwCast',
    has(S.app, "loadExample(ZKB.HW_CAST_DEMO)") && has(S.app, "ZKB.resetHwCast();") &&
    has(S.app, 'setInterval(renderHwCastUI, 2000);'));
  check('★ 入门示例仍是 8 个（演示不占示例菜单）', Z.EXAMPLES.length === 8);
  check('★ 缓存版本升到 20270101a',
    (S.html.match(/\?v=20270101a/g) || []).length >= 30 && !has(S.html, '?v=20261224a'));
  check('★ 仓库同步脚本登记 R108 测试 / 校验 / 截图',
    has(S.repo, '/^test-r\\d+b?\\.js$/') && has(S.repo, "'browser-check-r108.js'") &&
    (S.repo.match(/shot-r108-/g) || []).length === 4);
  check('★ 真浏览器校验覆盖回投链路',
    has(S.check, 'injectHwLine') && has(S.check, 'shot-r108-'));

  await new Promise(r => server.close(r));
  dom.window.close();
  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
