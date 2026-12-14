/* ============================================================
 * 第八十六轮测试：educore 舵机 / RFID 积木 + 虚拟仿真 + 手机按钮位置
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
  console.log('第八十六轮：舵机 / RFID 积木与仿真，手机按钮位置');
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

  const win = dom.window, B = win.Blockly, Z = win.ZKB, doc = win.document;
  const src = {
    blocks: fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8'),
    toolbox: fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8'),
    py: fs.readFileSync(path.join(ROOT, 'js', 'gen-python.js'), 'utf8'),
    sim: fs.readFileSync(path.join(ROOT, 'js', 'gen-sim.js'), 'utf8'),
    eng: fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8'),
    board: fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8'),
    proj: fs.readFileSync(path.join(ROOT, 'js', 'project.js'), 'utf8'),
    css: fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8')
  };
  const REF = path.join(ROOT, 'docs', 'reference', '舵机RFID');
  const files = ['舵机积木.mxml', 'RFID射频卡积木.mxml', '舵机 学习活动2.mxml',
    '刷卡开锁易实现 学习活动3.mxml', '刷卡开锁易实现 拓展与提升.mxml'];
  const q = (s) => doc.querySelector(s);

  function loadRef(file) {
    const raw = fs.readFileSync(path.join(REF, file), 'utf8');
    const parsed = Z.Project.parse(raw, file);
    const xml = Z.Project.remapTypes(parsed.xml);
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    return {
      types: ws.getAllBlocks(false).map(b => b.type),
      py: Z.genPython(ws), sim: Z.genSim(ws), xml: xml, ws: ws
    };
  }

  /* ================= A. 积木定义与工具箱 ================= */
  section('A. 新增积木与工具箱分类');
  const newBlocks = ['zk_servo_init', 'zk_servo_set', 'zk_rfid_init', 'zk_rfid_scan_wait', 'zk_list_return'];
  check('★ 五个新积木全部注册', newBlocks.every(t => !!B.Blocks[t]),
    JSON.stringify(newBlocks.map(t => [t, !!B.Blocks[t]])));
  /* Blockly 实例上不保留 message0 / args0 原始字段，按源码定义检查文案 */
  check('★ 舵机初始化文案含「引脚 / 或直接」',
    /舵机初始化 %1 引脚 %2 或直接 %3/.test(src.blocks));
  check('★ 设置舵机角度文案匹配参考图',
    /设置舵机 %1 角度为 %2/.test(src.blocks));
  check('★ RFID 初始化含 SDA / SCL 两个引脚',
    /初始化 RFID SDA %1 SCL %2/.test(src.blocks));
  check('★ 阻塞 / 非阻塞读取下拉存在',
    /\['阻塞', ''\], \['非阻塞', 'noblock'\]/.test(src.blocks));
  check('★ 等待秒数读取与获取序列号文案',
    /读取 RFID 卡片信息，等待 %1 秒/.test(src.blocks) &&
    /获取 RFID 卡片序列号/.test(src.blocks));
  var tb = Z.buildToolboxXml(['servo', 'rfid']);
  check('★ 工具箱「舵机」含初始化与设置角度',
    /category name="舵机"/.test(tb) && /type="zk_servo_init"/.test(tb) && /type="zk_servo_set"/.test(tb));
  check('★ 工具箱「RFID 射频卡」含四块',
    /category name="RFID 射频卡"/.test(tb) &&
    ['zk_rfid_init', 'zk_rfid_scan', 'zk_rfid_scan_wait', 'zk_rfid_id']
      .every(t => tb.indexOf('type="' + t + '"') >= 0));
  check('★ 官方 educore 类型映射已登记',
    ['educore_servo_init', 'educore_servo_angle', 'educore_rfid_init',
      'educore_rfid_scanning', 'educore_rfid_scanning_time', 'educore_rfid_serial_number',
      'ledong_v2_all', 'mpython_v3_all']
      .every(t => src.proj.indexOf("'" + t + "':") >= 0));

  /* ================= B. 参考 mxml 导入 + 代码生成 ================= */
  if (fs.existsSync(REF)) {
    section('B. 参考程序导入与代码生成');
    const files = ['舵机积木.mxml', 'RFID射频卡积木.mxml', '舵机 学习活动2.mxml',
      '刷卡开锁易实现 学习活动3.mxml', '刷卡开锁易实现 拓展与提升.mxml'];
    let okAll = true, detail = [];
    files.forEach(function (f) {
      try { const r = loadRef(f); detail.push([f, r.types.length]); }
      catch (e) { okAll = false; detail.push([f, String(e).slice(0, 80)]); }
    });
    check('★ 五份参考 mxml 全部可导入', okAll, JSON.stringify(detail));
    const s = loadRef('舵机积木.mxml');
    check('★ 舵机参考生成 servo(1) / angle(180) / angle(60)',
      s.types.indexOf('zk_servo_init') >= 0 && s.types.indexOf('zk_servo_set') >= 0 &&
      /sv = servo\(1\)/.test(s.py) && /sv\.angle\(int\(180\)\)/.test(s.py) &&
      /sv\.angle\(int\(60\)\)/.test(s.py), s.py.slice(0, 260));
    check('★ 舵机仿真生成 servoInit / servo 调用',
      /S\.servoInit\(/.test(s.sim) && /S\.servo\(1, 180\)/.test(s.sim));
    const r = loadRef('RFID射频卡积木.mxml');
    check('★ RFID 参考生成 rfid(sda=1, scl=0)',
      r.types.indexOf('zk_rfid_init') >= 0 && /rfid\(sda=1, scl=0\)/.test(r.py), r.py.slice(-300));
    check('★ 阻塞读卡与三种读卡积木均已生成',
      /_rfid_scan\(\)/.test(r.py) && /_rfid_scan\(wait=1\)/.test(r.py) &&
      r.types.indexOf('zk_rfid_scan') >= 0 && r.types.indexOf('zk_rfid_scan_wait') >= 0);
    check('★ 等待读取生成 scanning(wait=1) 语义',
      /_rfid_scan\(wait=1\)/.test(r.py) && /v = _dev\.scanning\(wait=wait\)/.test(r.py));
    check('★ RFID 仿真生成 setup / scan / scanWait',
      /S\.rfid\.setup\("1", "0"\)/.test(r.sim) &&
      /S\.rfid\.scan\(""\)/.test(r.sim) && /S\.rfid\.scanWait\(1\)/.test(r.sim), r.sim.slice(0, 300));
    const t3 = loadRef('刷卡开锁易实现 学习活动3.mxml');
    check('★ 刷卡开锁参考：SDA=P9/SCL=P8、舵机 P1、白名单判断',
      /rfid\(sda=9, scl=8\)/.test(t3.py) && /servo\(1\)/.test(t3.py) &&
      t3.types.indexOf('zk_list_contains') >= 0 && t3.types.indexOf('zk_list_return') >= 0);
    const t2 = loadRef('刷卡开锁易实现 拓展与提升.mxml');
    check('★ 拓展与提升参考也能导入', t2.types.indexOf('zk_rfid_init') >= 0 &&
      /rfid\(sda=9, scl=8\)/.test(t2.py));
  } else {
    console.log("  ○ docs/reference/舵机RFID 未随开源仓库分发，跳过参考程序导入断言");
  }

  /* ================= C. 生成器 / 仿真运行时 ================= */
  section('C. 生成器与仿真运行时');
  check('★ Python 前置引入 educore.servo / educore.rfid',
    /flags\.servoEc\) L\.push\('from educore import servo'\)/.test(src.py) &&
    /from educore import rfid/.test(src.py));
  check('★ 舵机初始化 / 设置角度生成器存在',
    /forBlock\['zk_servo_init'\]/.test(src.py) && /forBlock\['zk_servo_set'\]/.test(src.py));
  check('★ RFID 初始化 / 等待读取生成器存在',
    /forBlock\['zk_rfid_init'\]/.test(src.py) && /forBlock\['zk_rfid_scan_wait'\]/.test(src.py));
  check('★ 官方引脚 shadow 改数学块时字段名同步改 NUM',
    /t === 'ledong_v2_all' \|\| t === 'mpython_v3_all'/.test(src.proj) &&
    /setAttribute\('name', 'NUM'\)/.test(src.proj));
  check('★ RFID 引脚 value 提升为块级 SDA / SCL 字段',
    /'educore_rfid_init': \[/.test(src.proj) && /NUM: 'SDA'/.test(src.proj) && /NUM: 'SCL'/.test(src.proj));
  check('★ 仿真运行时新增 servoInit / rfid.setup / scanWait',
    /servoInit: function/.test(src.eng) && /setup: function \(sda, scl\)/.test(src.eng) &&
    /scanWait: function \(sec\)/.test(src.eng));
  check('★ 舵机卡片显示引脚，RFID 卡片显示 SDA/SCL',
    /id="v-servo-pin"/.test(src.board) && /id="v-rfid-pins"/.test(src.board));
  if (fs.existsSync(REF)) check('★ 参考程序已沉淀到项目目录', files.every(f => fs.existsSync(path.join(REF, f))));

  /* ================= D. 手机端按钮位置 ================= */
  section('D. 手机端按钮位置');
  check('★ 右下角缩放按钮基准下移（+8px → +4px）',
    /#mobile-bar\{[\s\S]{0,180}bottom:calc\(var\(--status-h\) \* var\(--ui-zoom,1\) \+ 4px\)/.test(src.css));
  check('★ 竖屏左下角拓展库/素材下移（+44px → +30px）',
    /body\.zkb-portrait #bottom-tools\{bottom:calc\(var\(--status-h\) \* var\(--ui-zoom,1\) \+ 30px\);\}/.test(src.css));
  check('★ 竖屏右下角缩放按钮再下移（+6px → +2px）',
    /#mobile-bar\{right:6px; bottom:calc\(var\(--status-h\) \* var\(--ui-zoom,1\) \+ 2px\)/.test(src.css));
  check('★ 按钮仍在状态栏之上（bottom 增量 > 0）',
    /\+ 2px/.test(src.css) && /\+ 30px/.test(src.css));
  check('★ 手机端按钮本体样式保持',
    /#btn-ext-lib, #btn-mat-lib\{/.test(src.css) && /\.mb-zoom\{/.test(src.css));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
