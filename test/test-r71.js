/* ============================================================
 * 第七十一轮测试：左侧积木分类重组 + 运行按钮入口
 *
 * 用户需求：
 *   1. 高级「文本」积木整体移到逻辑模块；MQTT 消息积木不放在逻辑模块
 *   2. 逻辑「如果…执行…/否则」移到控制模块
 *   3. 掌控板专属事件六块（当启动/当按键/当触摸/当摇晃/按键按下?/触摸?）移到掌控板模块
 *   4. 控制模块新增「当点击运行按钮时」，点 ▶ 运行即执行其下程序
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
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 450) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第七十一轮：分类重组 · 运行按钮入口');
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

  const win = dom.window, B = win.Blockly, ZKB = win.ZKB, doc = win.document;
  const tb = ZKB.buildToolboxXml([]);
  const cat = (name) => (new RegExp('<category name="' + name + '"[\\s\\S]*?<\\/category>').exec(tb) || [''])[0];
  const ctrl = cat('控制'), logic = cat('逻辑'), board = cat('掌控板');
  const advTxt = (tb.match(/<category name="高级"[\s\S]*?<\/category>/) || [''])[0];

  /* ================= A. 控制模块 ================= */
  section('A. 控制模块：运行入口 + 条件判断');
  check('★ 控制分类取到', !!ctrl);
  check('★ 新增「当点击运行按钮时」',
    ctrl.indexOf('zk_when_run') >= 0 && ctrl.indexOf('text="事件程序"') >= 0);
  check('★ 「如果 / 如果…否则」已移到控制',
    ctrl.indexOf('"controls_if"') >= 0 && ctrl.indexOf('"controls_ifelse"') >= 0 &&
    ctrl.indexOf('text="条件判断"') >= 0);
  check('★ 掌控板事件六块已离开控制',
    ['zk_when_start', 'zk_when_btn', 'zk_when_touch', 'zk_when_shake',
      'zk_is_btn', 'zk_is_touch'].every(t => ctrl.indexOf('"' + t + '"') < 0));
  check('★ 循环 / 等待 / 停止仍在控制',
    ['controls_forever', 'zk_wait_sec', 'zk_stop_all'].every(t => ctrl.indexOf('"' + t + '"') >= 0));
  check('★ 控制分类不再有「按键与触摸」组', ctrl.indexOf('text="按键与触摸"') < 0);

  /* ================= B. 掌控板模块 ================= */
  section('B. 掌控板模块：六块事件类积木归位');
  check('★ 掌控板分类取到', !!board);
  ['zk_when_start', 'zk_when_btn', 'zk_when_touch', 'zk_when_shake',
    'zk_is_btn', 'zk_is_touch'].forEach(t => {
    check('★ 掌控板含「' + t + '」', board.indexOf('"' + t + '"') >= 0);
  });
  check('★ 掌控板有「事件程序」分组', board.indexOf('text="事件程序"') >= 0);
  check('★ 掌控板原有五组仍在',
    ['彩灯', '板载传感器', '声音与音乐', '语音识别与朗读', '引脚与 ADC']
      .every(g => board.indexOf('text="' + g + '"') >= 0));
  check('★ MQTT 消息块没有混进掌控板事件组', board.indexOf('zk_mqtt_msg') < 0);

  /* ================= C. 逻辑模块 ================= */
  section('C. 逻辑模块：文本积木迁入、MQTT 退出');
  check('★ 逻辑分类取到', !!logic);
  const textBlocks = ['text', 'text_join', 'text_append', 'text_length',
    'text_isEmpty', 'text_charAt', 'text_indexOf'];
  check('★ 高级的文本七块全部出现在逻辑',
    textBlocks.every(t => logic.indexOf('"' + t + '"') >= 0));
  check('★ 逻辑新增「文本」分组', logic.indexOf('text="文本"') >= 0);
  check('★ 高级里不再有文本子分类',
    advTxt.indexOf('name="文本"') < 0 && advTxt.indexOf('ZKB_TEXT') < 0);
  /* 高级分类是自闭合标签，三个子分类是它的兄弟节点，要在整份 XML 里找 */
  check('★ 高级仍有 3 个子分类',
    ['name="数据集合"', 'name="文件串口"', 'name="自制积木"']
      .every(k => tb.indexOf(k) >= 0) &&
    (tb.match(/zk-adv-child/g) || []).length === 3,
    (tb.match(/zk-adv-child/g) || []).length);
  check('★ MQTT 消息相关积木不在逻辑',
    logic.indexOf('zk_mqtt_msg') < 0 && logic.indexOf('MQTT 收到的消息内容') < 0 &&
    logic.indexOf('logic_compare_text') < 0);
  check('★ 逻辑保留比较 / 文本判断 / 数学运算组',
    ['条件与判断', '文本判断', '文本', '数学运算']
      .every(g => logic.indexOf('text="' + g + '"') >= 0));
  check('★ 文本积木定义与生成器仍在',
    !!B.Blocks.text && !!B.Blocks.text_join && !!B.Blocks.text_indexOf &&
    typeof ZKB.genSim === 'function' && typeof ZKB.genPython === 'function');
  check('★ 分组标签总数 18（控制 7 + 掌控板 6 + 逻辑 4 + 屏幕显示 1）',
    (tb.match(/zk-board-group/g) || []).length === 18,
    (tb.match(/zk-board-group/g) || []).length);

  /* ================= D. 运行按钮入口真实生效 ================= */
  section('D. 「当点击运行按钮时」真实执行');
  /* message0 经 jsonInit 注入后 Blockly 不保证暴露在读得到的属性上，
     直接核对定义源码最稳。 */
  const defsTxt = fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8');
  check('★ 积木定义存在且文案正确',
    !!B.Blocks.zk_when_run && /message0: '当点击运行按钮时'/.test(defsTxt));
  check('★ 是帽子积木（无 previous、有 next）', (function () {
    const b = new B.Workspace().newBlock('zk_when_run');
    return !b.previousConnection && !!b.nextConnection;
  })());
  {
    const ws = new B.Workspace();
    const hat = ws.newBlock('zk_when_run');
    const pr = ws.newBlock('zk_print');
    const tx = ws.newBlock('text');
    tx.setFieldValue('R71_RUN_OK', 'TEXT');
    pr.getInput('V').connection.connect(tx.outputConnection);
    hat.nextConnection.connect(pr.previousConnection);
    const sim = ZKB.genSim(ws), py = ZKB.genPython(ws);
    check('★ 仿真把运行入口编译成立即启动的任务',
      /S\.task\(async function \(\) \{[\s\S]{0,200}S\.log\(["']R71_RUN_OK["']\)/.test(sim),
      sim.slice(0, 300));
    check('★ 真机侧保留该入口下的程序体', /R71_RUN_OK/.test(py), py.slice(-300));
    try { win.eval('(async function(S){\n' + sim + '\n})'); check('★ 仿真代码可解析', true); }
    catch (e) { check('★ 仿真代码可解析', false, e.message); }
  }
  /* 真的点右上角 ▶ 运行，看输出是否出现 */
  {
    const ws = B.getMainWorkspace();
    ws.clear();
    /* jsdom 里没有 canvas 文本测量，不能 initSvg/render；
       生成代码与运行只依赖工作区模型，渲染不是必需的。 */
    const hat = ws.newBlock('zk_when_run');
    const pr = ws.newBlock('zk_print');
    const tx = ws.newBlock('text'); tx.setFieldValue('R71_CLICK_OK', 'TEXT');
    pr.getInput('V').connection.connect(tx.outputConnection);
    hat.nextConnection.connect(pr.previousConnection);
    doc.getElementById('btn-run').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 700));
    const consoleTxt = doc.getElementById('console').textContent;
    check('★ 点 ▶ 运行后，运行入口下的积木真的执行',
      consoleTxt.indexOf('R71_CLICK_OK') >= 0, consoleTxt.slice(-300));
    check('★ 运行状态被置为运行中', ZKB.SimEngine.isRunning() === true ||
      consoleTxt.indexOf('开始运行程序') >= 0, consoleTxt.slice(-200));
    try { ZKB.SimEngine.stop(); } catch (e) { }
  }

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ 逻辑文本比较仍能生成代码', (function () {
    const ws = new B.Workspace();
    const cmp = ws.newBlock('logic_compare'); cmp.setFieldValue('EQ', 'OP');
    const a = ws.newBlock('text'); a.setFieldValue('on', 'TEXT');
    const b = ws.newBlock('text'); b.setFieldValue('on', 'TEXT');
    cmp.getInput('A').connection.connect(a.outputConnection);
    cmp.getInput('B').connection.connect(b.outputConnection);
    return /==\s*["']on["']/.test(ZKB.genSim(ws));
  })());
  check('★ 掌控板启动帽子仍可用', !!B.Blocks.zk_when_start && board.indexOf('zk_when_start') >= 0);
  check('★ 手机端缩放 / 面板显隐接口仍在',
    typeof ZKB.setUiScale === 'function' && typeof ZKB.setMobilePaneVisible === 'function');
  check('★ R70 三个新设备积木仍在',
    ['zk_water_read', 'zk_knob_read', 'zk_active_buzzer_on']
      .every(t => !!B.Blocks[t]));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
