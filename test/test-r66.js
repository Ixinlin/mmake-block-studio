/* ============================================================
 * 第六十六轮测试：掌控板去重 / 按键积木迁移 / 控制模块分组标签 /
 *                 跳出循环完善 / 停止全部脚本 / 无线广播积木
 *
 * 用户需求：
 *   1. 掌控板模块里「当按键被按下 / 当触摸引脚被触摸 / 当摇晃掌控板」与控制模块重复 → 隐藏
 *   2. 掌控板「按键被按下 / 按键被触摸」移到控制模块
 *   第七十一轮：以上 1、2 已按新需求反转——六块事件类积木全部搬回掌控板，
 *   控制分类改为「当点击运行按钮时」入口 + 「如果…否则」条件判断。
 *   3. 完善控制模块「跳出循环」积木
 *   4. 控制模块新增「停止全部脚本」，运行后停止所有程序
 *   5. 控制模块新增无线广播积木（参考 mPython radio 教程 + 参考资料/广播程序）
 *   6. 控制模块同一类别积木上方显示分类文字
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const os = require('os');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const RADIO_DIR = path.join(ROOT, '参考资料', '广播程序');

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
  console.log('第六十六轮：掌控板去重 / 按键迁移 / 控制分组 / 停止全部 / 无线广播');

  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': {
        '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL(
    'http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc }
  );
  await new Promise(r => setTimeout(r, 2300));

  const win = dom.window;
  const B = win.Blockly;
  const ZKB = win.ZKB;
  const P = ZKB.Project;
  const doc = win.document;
  const tb = ZKB.buildToolboxXml([]);
  const ctrl = (tb.match(/<category name="控制"[\s\S]*?<\/category>/) || [''])[0];
  const board = (tb.match(/<category name="掌控板"[\s\S]*?<\/category>/) || [''])[0];

  /* ================= A. 掌控板事件类积木归位（第七十一轮调整） =================
     R66 时按当时需求把这些积木从掌控板移到了控制；R71 用户要求全部搬回掌控板，
     控制分类只留网页运行入口「当点击运行按钮时」。 */
  section('A. 掌控板事件类积木归位');
  check('掌控板分类取到', !!board);
  ['zk_when_start', 'zk_when_btn', 'zk_when_touch', 'zk_when_shake'].forEach(t => {
    check('★ 事件帽子「' + t + '」在掌控板分类', board.indexOf('"' + t + '"') >= 0);
  });
  check('★ 控制模块不再重复事件帽子（只留运行入口）',
    ['zk_when_btn', 'zk_when_touch', 'zk_when_shake']
      .every(t => ctrl.indexOf('"' + t + '"') < 0) && ctrl.indexOf('zk_when_run') >= 0);
  ['zk_is_btn', 'zk_is_touch'].forEach(t => {
    check('★ 「' + t + '」在掌控板分类',
      board.indexOf('"' + t + '"') >= 0 && ctrl.indexOf('"' + t + '"') < 0);
  });
  check('★ 掌控板有 6 组类别标签',
    ['事件程序', '彩灯', '板载传感器', '声音与音乐', '语音识别与朗读', '引脚与 ADC']
      .every(g => board.indexOf('text="' + g + '"') >= 0));
  check('★ 掌控板有「事件程序」组，控制没有「按键与触摸」组',
    board.indexOf('text="事件程序"') >= 0 && ctrl.indexOf('text="按键与触摸"') < 0);

  /* ================= B. 控制模块分组标签 ================= */
  section('B. 控制模块按类别显示分组文字');
  /* 第六十七轮：无线广播积木移回拓展设备分类，控制模块不再有这一组 */
  const CTRL_GROUPS = ['事件程序', '条件判断', '等待', '循环', '循环控制',
    '停止', '输出与计时'];
  check('★ 控制模块有 ' + CTRL_GROUPS.length + ' 个分组标签',
    CTRL_GROUPS.every(g => ctrl.indexOf('text="' + g + '"') >= 0));
  /* 第七十一轮：控制 7 + 掌控板 6 + 逻辑 4 = 17，
     第一百零四轮再加屏幕显示的坐标标签 = 18 */
  check('★ 全工具箱分组标签总数 = 控制 7 + 掌控板 6 + 逻辑 4 + 屏幕显示 1',
    (tb.match(/zk-board-group/g) || []).length === 18,
    (tb.match(/zk-board-group/g) || []).length);
  check('★ 标签都用 zk-board-group 样式',
    (ctrl.match(/web-class="zk-board-group"/g) || []).length === CTRL_GROUPS.length);
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  check('★ 分组标签样式存在（粗体深蓝 + 浅色带）',
    /\.zk-board-group[\s\S]{0,500}font-weight:700/.test(css));

  /* ================= C. 跳出循环完善 ================= */
  section('C. 「跳出循环」积木完善');
  const flows = [...ctrl.matchAll(/<block type="controls_flow_statements">([\s\S]*?)<\/block>/g)]
    .map(m => m[1]);
  check('★ 预置了两块流程控制积木', flows.length === 2, flows.length);
  check('★ 一块预置 BREAK、一块预置 CONTINUE',
    flows.some(f => /<field name="FLOW">BREAK<\/field>/.test(f)) &&
    flows.some(f => /<field name="FLOW">CONTINUE<\/field>/.test(f)));
  check('★ 两块都在「循环控制」分组下',
    ctrl.indexOf('text="循环控制"') < ctrl.indexOf('controls_flow_statements'));
  /* 生成代码合法性 */
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    const loop = ws.newBlock('controls_forever');
    hat.nextConnection.connect(loop.previousConnection);
    const wait = ws.newBlock('zk_wait_sec');
    loop.getInput('SUBSTACK').connection.connect(wait.previousConnection);
    const flow = ws.newBlock('controls_flow_statements');
    flow.setFieldValue('BREAK', 'FLOW');
    wait.nextConnection.connect(flow.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 跳出循环生成 break（仿真）', /break;/.test(sim), sim.slice(-160));
    check('★ 跳出循环生成 break（真机）', /\n\s*break\b/.test(py), py.slice(-160));
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 含 break 的仿真代码可解析', true); }
    catch (e) { check('★ 含 break 的仿真代码可解析', false, e.message); }
  }

  /* ================= D. 停止全部脚本 ================= */
  section('D. 「停止全部脚本」');
  check('★ 控制模块含 zk_stop_all', ctrl.indexOf('"zk_stop_all"') >= 0);
  const stopDef = B.Blocks['zk_stop_all'];
  check('★ 积木已注册且是终止型（后面不能再接）',
    !!stopDef && !!win.Blockly.getMainWorkspace);
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    const stop = ws.newBlock('zk_stop_all');
    hat.nextConnection.connect(stop.previousConnection);
    check('★ 终止积木没有 nextConnection', !stop.nextConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真生成 await S.stopAll()', /await S\.stopAll\(\);/.test(sim), sim.slice(-200));
    check('★ 真机生成 sys.exit()', /sys\.exit\(\)/.test(py), py.slice(-200));
    check('★ 真机 preamble 自动 import sys', /^import sys$/m.test(py), py.slice(0, 300));
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r66_stop.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      check('★ 生成的 Python 能编译', true);
    } catch (e) { check('★ 生成的 Python 能编译', false, e.message); }
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 生成的仿真代码能解析', true); }
    catch (e) { check('★ 生成的仿真代码能解析', false, e.message); }
  }
  const eng = fs.readFileSync(path.join(ROOT, 'js', 'sim-engine.js'), 'utf8');
  check('★ 运行时有 stopAll / hardStop 硬停止机制',
    /stopAll: function/.test(eng) && /var hardStop = false/.test(eng) &&
    /if \(hardStop\) return Promise\.reject\(ABORT\)/.test(eng));
  check('★ 停止时会触发 onHalt（右上角按钮同步）',
    /stopAll: function[\s\S]{0,300}if \(onHalt\) onHalt\(\)/.test(eng));

  /* ================= E. 无线广播积木 ================= */
  section('E. 无线广播积木（添加设备后才出现）');
  const RADIO_TYPES = ['zk_radio_on', 'zk_radio_group', 'zk_radio_send',
    'zk_when_radio', 'zk_when_radio_msg', 'zk_radio_msg', 'zk_radio_receive'];
  check('★ 控制模块不再常驻广播积木',
    RADIO_TYPES.every(t => ctrl.indexOf('"' + t + '"') < 0),
    RADIO_TYPES.filter(t => ctrl.indexOf('"' + t + '"') >= 0).join(','));
  check('★ 控制模块没有「无线广播」分组',
    ctrl.indexOf('text="无线广播"') < 0);
  check('★ 未添加设备时工具箱里没有「无线广播」分类',
    tb.indexOf('name="无线广播"') < 0);
  const radioTb = ZKB.buildToolboxXml(['radio']);
  const radioCat = (radioTb.match(/<category name="无线广播"[\s\S]*?<\/category>/) || [''])[0];
  check('★ 添加「无线广播」设备后积木区出现该分类', !!radioCat);
  check('★ 该分类含全部 ' + RADIO_TYPES.length + ' 块广播积木',
    RADIO_TYPES.every(t => radioCat.indexOf('"' + t + '"') >= 0),
    RADIO_TYPES.filter(t => radioCat.indexOf('"' + t + '"') < 0).join(','));
  check('★ 广播频道默认 13（官方文档 1~13）',
    /zk_radio_group: \[\['G', '13'\]\]/.test(fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8')));
  check('★ 频道文案改成 1~13（原来误写 0~83）',
    /频道范围 1~13/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')));
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    const on = ws.newBlock('zk_radio_on'); on.setFieldValue('on', 'ON');
    const grp = ws.newBlock('zk_radio_group');
    const send = ws.newBlock('zk_radio_send');
    hat.nextConnection.connect(on.previousConnection);
    on.nextConnection.connect(grp.previousConnection);
    grp.nextConnection.connect(send.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 开关 / 频道 / 发送三块都能生成仿真代码',
      /S\.radioOn\("on"\)/.test(sim) && /S\.radioGroup\(/.test(sim) && /S\.radioSend\(/.test(sim));
    check('★ 真机生成 radio.on() / config(channel) / send()',
      /radio\.on\(\)/.test(py) && /radio\.config\(channel=/.test(py) && /radio\.send\(/.test(py));
  }
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_start');
    const recv = ws.newBlock('zk_radio_receive');
    hat.nextConnection.connect(recv.previousConnection);
    const py = ZKB.genPython(ws);
    check('★ 「读取一条广播消息」生成 radio.receive()', /radio\.receive\(\)/.test(py), py.slice(-200));
    const sim = ZKB.genSim(ws);
    check('★ 仿真生成 S.radioReceive()', /S\.radioReceive\(\)/.test(sim), sim.slice(-200));
  }

  /* ================= F. 官方广播参考程序导入 ================= */
  section('F. 参考资料/广播程序/广播程序.mxml 能正确打开');
  const fMxml = path.join(RADIO_DIR, '广播程序.mxml');
  if (fs.existsSync(fMxml)) check('★ 参考程序文件存在', true);
  else console.log('  ○ 官方广播参考程序未随开源仓库分发，跳过 F 段');
  if (fs.existsSync(fMxml)) {
    const raw = fs.readFileSync(fMxml, 'utf8');
    const xml = P.remapTypes(P.parse(raw, '广播程序.mxml').xml);
    ['zk_when_start', 'zk_radio_on', 'zk_radio_group', 'zk_radio_send',
      'zk_when_radio_msg', 'zk_radio_msg', 'zk_oled_line5'].forEach(t => {
      check('★ 官方 type 正确映成 ' + t, xml.indexOf('"' + t + '"') >= 0);
    });
    check('★ 没有残留未知官方 type',
      !/type="(mpython_|mpython3_|hunan_mpython3_radio)/.test(xml),
      (xml.match(/type="(mpython_|mpython3_|hunan_mpython3_radio)[^"]*"/g) || []).join(','));
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    const types = [...new Set(ws.getAllBlocks(false).map(b => b.type))];
    check('★ 帽子仍保持为帽子（不是退化成语句块）', types.indexOf('zk_when_radio_msg') >= 0);
    check('★ 显示行号 shadow 的数值得以保留',
      ws.getAllBlocks(false).some(b => b.type === 'math_number' &&
        Number(b.getFieldValue('NUM')) === 1));
    const py = ZKB.genPython(ws), sim = ZKB.genSim(ws);
    check('★ 真机生成 radio.config(channel=int(13))', /radio\.config\(channel=int\(13\)\)/.test(py));
    check('★ 真机生成内容匹配判断', /str\(_rm\) == "on"/.test(py), py.slice(-320));
    check('★ 仿真生成 S.onRadioMsg("on", …)', /S\.onRadioMsg\("on"/.test(sim));
    try {
      const tmp = path.join(os.tmpdir(), 'zkb_r66_radio.py');
      fs.writeFileSync(tmp, py, 'utf8');
      execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
      check('★ 参考程序生成的 Python 能编译', true);
    } catch (e) { check('★ 参考程序生成的 Python 能编译', false, e.message); }
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 参考程序生成的仿真代码能解析', true); }
    catch (e) { check('★ 参考程序生成的仿真代码能解析', false, e.message); }
  }

  /* ================= G. 导出映射闭环 ================= */
  section('G. 导入 / 导出映射');
  check('★ 「收到的广播内容」导出为官方值块（不再是帽子）',
    /'zk_radio_msg': \{ type: 'hunan_mpython_radio_rec' \}/
      .test(fs.readFileSync(path.join(ROOT, 'js', 'project.js'), 'utf8')));
  check('★ mpython_* 无前缀别名已补齐',
    /'mpython_main': 'zk_when_start'/.test(fs.readFileSync(path.join(ROOT, 'js', 'project.js'), 'utf8')));

  /* ================= 汇总 ================= */
  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  server.close();
  win.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('测试异常：', e); process.exit(1); });
