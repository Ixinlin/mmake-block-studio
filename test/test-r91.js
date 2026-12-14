/* ============================================================
 * 第九十一轮测试：真机状态回投 / 示例8 / 素材库背景与外观积木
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
  console.log('第九十一轮：真机同步 / 示例8 / 背景图片');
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

  const Z = dom.window.ZKB, B = dom.window.Blockly, doc = dom.window.document;
  const src = {
    app: fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8'),
    serial: fs.readFileSync(path.join(ROOT, 'js', 'serial-link.js'), 'utf8'),
    py: fs.readFileSync(path.join(ROOT, 'js', 'gen-python.js'), 'utf8'),
    sim: fs.readFileSync(path.join(ROOT, 'js', 'gen-sim.js'), 'utf8'),
    eng: fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8'),
    ex: fs.readFileSync(path.join(ROOT, 'js', 'examples.js'), 'utf8'),
    mat: fs.readFileSync(path.join(ROOT, 'js', 'matlib.js'), 'utf8'),
    defs: fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8'),
    box: fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8'),
    stage: fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8'),
    html: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 真机状态回投 ============ */
  section('A. 真机状态回投');
  check('★ genPython 支持 hwSync 选项',
    has(src.py, 'ZKB.genPython = function (workspace, opts)') &&
    has(src.py, 'hwSync = !!(opts && opts.hwSync);'));
  check('★ 上传时才注入 _zk_hw 打印函数',
    has(src.py, 'if (hwSync) {') &&
    has(src.py, 'print("__ZKB_HW__|" + str(dev) + "|" + str(val))'));
  check('★ 风扇 / 水泵 / 电机 / 按键都带上状态回传',
    has(src.py, "hw('fan', on ? 100 : 0)") &&
    has(src.py, "hw('pump', on ? 100 : 0)") &&
    has(src.py, "hw('motor', vel)") &&
    has(src.py, "hw('button' + btn.toUpperCase(), 1)"));
  check('★ 串口接收端解析 __ZKB_HW__ 行',
    has(src.serial, "var tag = '__ZKB_HW__|';") &&
    has(src.serial, 'ZKB.applyHardwareEvent(p[0], p[1])'));
  check('★ 应用事件写回设备并刷新卡片',
    has(src.app, 'ZKB.applyHardwareEvent = function (dev, raw)') &&
    has(src.app, "d.fan.power = isNaN(v) ? 0 : Math.max(0, Math.min(100, v));") &&
    has(src.app, "ZKB.SimBoard.refreshCards(dev)"));
  check('★ 上传 / REPL 运行使用 hwSync，下载 .py 不带',
    (src.app.match(/ZKB\.genPython\(ws, \{ hwSync: true \}\)/g) || []).length >= 1);

  const ws0 = new B.Workspace();
  B.Xml.domToWorkspace(B.utils.xml.textToDom(Z.EXAMPLES[7].xml), ws0);
  const pyHw = Z.genPython(ws0, { hwSync: true });
  const pyClean = Z.genPython(ws0);
  check('★ 示例8 上传代码含按键与风扇回传行',
    /def _zk_hw/.test(pyHw) && /_zk_hw\("buttonA", 1\)/.test(pyHw) &&
    /_zk_hw\("fan", 100\)/.test(pyHw) && /_zk_hw\("buttonB", 1\)/.test(pyHw) &&
    /_zk_hw\("fan", 0\)/.test(pyHw), (pyHw.match(/_zk_hw\(/g) || []).length + ' 处');
  check('★ 下载的代码保持干净（无 _zk_hw）',
    pyClean.indexOf('_zk_hw') < 0);

  /* ============ B. 示例8 ============ */
  section('B. 示例8：按键控制风扇');
  const ex8 = Z.EXAMPLES[7];
  check('★ 入门示例共 8 个，示例⑧存在',
    Z.EXAMPLES.length === 8 && /⑧/.test(ex8.name) && /风扇/.test(ex8.name));
  check('★ 示例⑧含 A/B 两个按键帽子与开关风扇积木',
    (ex8.xml.match(/zk_when_btn/g) || []).length === 2 &&
    /BTN">A</.test(ex8.xml) && /BTN">B</.test(ex8.xml) &&
    (ex8.xml.match(/zk_fan/g) || []).length === 2);
  check('★ 示例⑧带风扇设备并切到客厅情景',
    ex8.devices.indexOf('fan') >= 0 && ex8.scene === 'living', JSON.stringify(ex8.devices));

  /* ============ C. 素材库背景 ============ */
  section('C. 素材库上传背景');
  check('★ 素材库界面有背景图片标签与上传框',
    has(src.html, 'data-mt="background"') && has(src.html, 'id="mat-bg-file"') &&
    has(src.html, 'id="mat-bg-list"'));
  check('★ 素材库提供背景增删查接口',
    has(src.mat, "ZKB.Store.getLocal('zkb_backgrounds_v1')") &&
    has(src.mat, 'function backgroundUrl(id)') &&
    has(src.mat, 'getBackground: backgroundUrl'));
  check('★ 上传流程存入 IndexedDB 并重建外观积木下拉',
    has(src.mat, 'ZKB.Store.saveImage({ id: rec.id, url: url })') &&
    has(src.mat, 'if (ZKB.rebuildToolbox) ZKB.rebuildToolbox();'));
  check('★ 舞台新增背景图片层与切换接口',
    has(src.stage, "bgImage = el('image', {") &&
    has(src.stage, 'function setBgImage(id, noSave)') &&
    has(src.stage, 'setBackgroundImage: setBgImage'));
  check('★ 背景随工程序列化保存',
    has(src.stage, "bg: bgState()") && has(src.stage, "data.kind === 'image'"));

  /* ============ D. 外观积木 ============ */
  section('D. 外观模块切换背景积木');
  check('★ 新增 zk_bg_image 积木，下拉读素材库',
    has(src.defs, "def('zk_bg_image', {") &&
    has(src.defs, "message0: '切换舞台背景为 %1'") &&
    has(src.defs, 'ZKB.MatLib.backgrounds'));
  check('★ 外观工具箱包含该积木',
    has(src.box, "b('zk_bg_image')"));
  check('★ 仿真生成 S.stage.setBackgroundImage(id)',
    has(src.sim, "F['zk_bg_image']") &&
    has(src.sim, 'S.stage.setBackgroundImage('));
  check('★ 仿真运行时处理图片背景',
    has(src.eng, 'setBackgroundImage: function (id)') &&
    has(src.eng, 'ZKB.Stage.setBackgroundImage(id)'));
  check('★ Python 侧输出仿真注释',
    has(src.py, "PY.forBlock['zk_bg_image']") &&
    has(src.py, '切换舞台背景为图片'));
  check('★ 积木可载入并生成仿真代码',
    (function () {
      Z.Store.setLocal('zkb_backgrounds_v1', [
        { id: 'bg_test', name: '测试背景', thumb: '', url: '', w: 1, h: 1 }
      ]);
      const w = new B.Workspace();
      const xmlText = '<xml xmlns="http://www.w3.org/1999/xhtml">' +
        '<block type="zk_bg_image"><field name="IMG">bg_test</field></block></xml>';
      B.Xml.domToWorkspace(B.utils.xml.textToDom(xmlText), w);
      return /S\.stage\.setBackgroundImage\("bg_test"\)/.test(Z.genSim(w));
    })());

  await new Promise(r => server.close(r));
  dom.window.close();
  console.log('\n第九十一轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
