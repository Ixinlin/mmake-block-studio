/* ============================================================
 * 第五十七轮测试：仿真循环卡死（光控灯程序）
 *
 * 用户现象：打开「制作光控灯2.mxml」一按运行，网页版和 exe 都卡死/未响应。
 *
 * 根因（第一轮排查就锁定了）：
 *   程序是
 *       while (!(读光线强度 < 50)) {
 *           在屏幕显示 环境光强度值：(读光线强度)
 *       }
 *   循环体里**没有任何延时**，而 gen-sim.js 只重写了 controls_forever，
 *   「如果/直到重复执行」落到 Blockly 内置的**同步**生成器，
 *   生成的是没有 await 的 `while (...)`。
 *   它跑在 AsyncFunction 里，一进入就再也不让出事件循环 ——
 *   浏览器连重绘和按钮点击都做不了，整页冻死。
 *   真机上没这问题是因为每次读屏都走 I2C，跑不快。
 *
 * 修复：所有循环都必须有 await
 *   · controls_whileUntil → 每轮 `if (!S.running()) return; await S.tick();`
 *   · controls_repeat* / controls_for* → 每轮 `await S.loopPoint();`（时间切片）
 *
 * 判定方式：
 *   jsdom 的同步死循环会把整个 Node 事件循环一起占死，测试进程自己没法
 *   自救，所以真实运行放在**子进程**里，父进程用 execFileSync 的 timeout
 *   兜底 —— 子进程超时被杀 = 复现卡死 = 测试失败。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MXML = 'D:/Downloads/制作光控灯2.mxml';

let pass = 0, fail = 0, skipped = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 400) : ''));
  }
}
function skip(name, why) { skipped++; console.log('  ○ ' + name + '（跳过：' + why + '）'); }
function section(t) { console.log('\n【' + t + '】'); }

/* 用子进程跑的「真实运行」脚本：卡死就靠父进程 timeout 兜 */
const CHILD = [
  "const http=require('http'),fs=require('fs'),path=require('path');",
  "const {JSDOM,VirtualConsole}=require('jsdom');",
  "const ROOT=process.cwd();",
  "const MXML=process.argv[2];",
  "const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css'};",
  "const sleep=ms=>new Promise(r=>setTimeout(r,ms));",
  "const server=http.createServer((rq,rs)=>{",
  "  let p=decodeURIComponent(rq.url.split('?')[0]); if(p==='/')p='/index.html';",
  "  const fp=path.join(ROOT,p);",
  "  if(!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){rs.writeHead(404);rs.end();return;}",
  "  rs.writeHead(200,{'Content-Type':MIME[path.extname(fp)]||'text/plain'});",
  "  rs.end(fs.readFileSync(fp));",
  "});",
  "(async()=>{",
  "  await new Promise(r=>server.listen(0,r));",
  "  const vc=new VirtualConsole(); vc.on('jsdomError',()=>{});",
  "  const dom=await JSDOM.fromURL('http://127.0.0.1:'+server.address().port+'/index.html',",
  "    {runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc});",
  "  const win=dom.window;",
  "  await sleep(2600);",
  "  const ZKB=win.ZKB, B=win.Blockly;",
  "  const res={};",
  "  const logs=[];",
  "  ZKB.log=function(v,cls){logs.push({v:String(v),cls:String(cls||'')});};",
  "  let beats=0; setInterval(()=>{beats++;},25);",
  /* 用无头工作区：jsdom 没有真 canvas，Blockly 在渲染态工作区里量文字会报错。
     执行仿真只用得到积木结构，无头工作区和界面上那块完全等价。 */
  "  const ws=new B.Workspace();",
  "  res.hasWorkspace=!!ws;",
  "",
  "  /* ---------- 场景 A/B/C：真实光控灯程序 ---------- */",
  "  const txt=fs.readFileSync(MXML,'utf8');",
  "  const data=ZKB.Project.parse(txt,'制作光控灯2.mxml');",
  "  res.parseFmt=data&&data.fmt;",
  "  B.Xml.domToWorkspace(B.utils.xml.textToDom(ZKB.Project.remapTypes(data.xml)),ws);",
  "  const types=ws.getAllBlocks(false).map(b=>b.type);",
  "  res.blockCount=types.length;",
  "  res.hasWhile=types.indexOf('controls_whileUntil')>=0;",
  "  res.code=ZKB.genSim(ws);",
  "",
  "  /* 循环条件里的阈值不要写死：这个工程被学生改过（50 → 400），",
  "     写死就会随着文件变化而误判。直接从积木里读出来。 */",
  "  var thr=50;",
  "  var cmp=ws.getAllBlocks(false).filter(function(b){return b.type==='logic_compare';})[0];",
  "  if(cmp){var bb=cmp.getInputTargetBlock('B');",
  "    if(bb&&bb.type==='math_number')thr=Number(bb.getFieldValue('NUM'));}",
  "  res.thr=thr;",
  "",
  "  ZKB.state.light=thr+100;",          // 光线强 → !(光强<阈值) 成立 → 循环不退出
  "  const b0=beats;",
  "  ZKB.SimEngine.run(ws);",
  "  await sleep(700);",                // 真机不会卡；卡死的话这行永远等不到
  "  res.A={beats:beats-b0,",
  "    rgb:(ZKB.state.rgb.dots[0]||[]).join(','),",
  "    running:ZKB.SimEngine.isRunning()};",
  "",
  "  ZKB.state.light=Math.max(0,thr-100);",  // 光线变暗 → 循环条件满足，应当退出
  "  await sleep(700);",
  "  res.B={rgb:(ZKB.state.rgb.dots[0]||[]).join(','),",
  "    running:ZKB.SimEngine.isRunning()};",
  "",
  "  const b1=beats;",
  "  ZKB.SimEngine.stop();",
  "  await sleep(350);",
  "  res.C={beats:beats-b1,running:ZKB.SimEngine.isRunning()};",
  "  res.errLogs=logs.filter(l=>l.cls==='log-err').map(l=>l.v).slice(0,5);",
  "",
  "  /* ---------- 场景 D：重复十万次也不能卡 ---------- */",
  "  const ws2=new B.Workspace();",
  "  const r=ws2.newBlock('zk_when_start');",
  "  const rep=ws2.newBlock('controls_repeat_ext');",
  "  const n=ws2.newBlock('math_number'); n.setFieldValue('100000','NUM');",
  "  rep.getInput('TIMES').connection.connect(n.outputConnection);",
  "  const pr=ws2.newBlock('zk_print');",
  "  const prIn=ws2.newBlock('text'); prIn.setFieldValue('LOOP_DONE','TEXT');",
  "  pr.getInput('V').connection.connect(prIn.outputConnection);",
  "  r.nextConnection.connect(rep.previousConnection);",
  "  rep.nextConnection.connect(pr.previousConnection);",
  "  res.repCode=ZKB.genSim(ws2);",
  "  const b2=beats;",
  "  ZKB.SimEngine.run(ws2);",
  "  await sleep(900);",
  "  res.D={beats:beats-b2,",
  "    done:logs.some(l=>l.v.indexOf('LOOP_DONE')>=0)};",
  "  ZKB.SimEngine.stop();",
  "",
  "  console.log('MMRESULT '+JSON.stringify(res));",
  "  win.close(); server.close(); process.exit(0);",
  "})().catch(e=>{console.error('CHILD_ERROR '+e.stack);process.exit(1);});"
].join('\n');

/* ---------------- 主流程 ---------------- */
(async () => {
  console.log('第五十七轮：仿真循环卡死（光控灯）');

  /* ============ A. 代码生成层（静态，快） ============ */
  section('A. 循环必须带 await（代码生成层）');

  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain' });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise((r) => server.listen(0, r));
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
  });
  const win = dom.window;
  await new Promise((r) => setTimeout(r, 2500));
  const B = win.Blockly, ZKB = win.ZKB;

  /* 造一个和用户程序同构的 while 循环：while (!(读光强 < 50)) { 显示 } */
  function buildWhile(mode, bodyFn) {
    const ws = new B.Workspace();
    const root = ws.newBlock('zk_when_start');
    const wu = ws.newBlock('controls_whileUntil');
    wu.setFieldValue(mode, 'MODE');
    const cmp = ws.newBlock('logic_compare');
    cmp.setFieldValue('LT', 'OP');
    const light = ws.newBlock('zk_light');
    cmp.getInput('A').connection.connect(light.outputConnection);
    const num = ws.newBlock('math_number');
    num.setFieldValue('50', 'NUM');
    cmp.getInput('B').connection.connect(num.outputConnection);
    wu.getInput('BOOL').connection.connect(cmp.outputConnection);
    if (bodyFn) bodyFn(ws, wu);
    root.nextConnection.connect(wu.previousConnection);
    return ws;
  }
  const addText = (ws, wu) => {
    const d = ws.newBlock('zk_oled_text');
    const t = ws.newBlock('text');
    t.setFieldValue('环境光强度值：', 'TEXT');
    d.getInput('T').connection.connect(t.outputConnection);
    wu.getInput('DO').connection.connect(d.previousConnection);
  };

  const untilCode = ZKB.genSim(buildWhile('UNTIL', addText));
  check('「直到重复执行」生成了 await（不再是同步 while）',
    /while \([^\n]*\) \{\n[\s\S]*await /.test(untilCode), untilCode.slice(0, 200));
  check('「直到重复执行」每轮检查 S.running()，点停止能立刻退出',
    /if \(!S\.running\(\)\) return;/.test(untilCode), untilCode.slice(0, 200));
  check('「直到重复执行」保留 UNTIL 的取反语义 !(…)',
    /while \(!\(S\.light\(\) < 50\)\)/.test(untilCode), untilCode.slice(0, 200));

  const whileCode = ZKB.genSim(buildWhile('WHILE', addText));
  check('「当…重复执行」不取反（while (S.light() < 50)）',
    /while \(\(?S\.light\(\) < 50\)?\)/.test(whileCode) && !/while \(!/.test(whileCode),
    whileCode.slice(0, 200));

  /* 有界循环 */
  function buildRepeat(type) {
    const ws = new B.Workspace();
    const root = ws.newBlock('zk_when_start');
    let loop;
    if (type === 'controls_repeat') {
      loop = ws.newBlock('controls_repeat');
      loop.setFieldValue('10', 'TIMES');
    } else {
      loop = ws.newBlock('controls_repeat_ext');
      const n = ws.newBlock('math_number'); n.setFieldValue('10', 'NUM');
      loop.getInput('TIMES').connection.connect(n.outputConnection);
    }
    const d = ws.newBlock('zk_oled_text');
    const t = ws.newBlock('text'); t.setFieldValue('x', 'TEXT');
    d.getInput('T').connection.connect(t.outputConnection);
    loop.getInput('DO').connection.connect(d.previousConnection);
    root.nextConnection.connect(loop.previousConnection);
    return ws;
  }
  check('「重复 n 次」带 await S.loopPoint()（时间切片）',
    /await S\.loopPoint\(\);/.test(ZKB.genSim(buildRepeat('controls_repeat_ext'))));
  check('「重复 n 次」(旧积木) 也带 await S.loopPoint()',
    /await S\.loopPoint\(\);/.test(ZKB.genSim(buildRepeat('controls_repeat'))));

  function buildFor(forEach) {
    const ws = new B.Workspace();
    const root = ws.newBlock('zk_when_start');
    let loop;
    if (forEach) {
      loop = ws.newBlock('controls_forEach');
    } else {
      loop = ws.newBlock('controls_for');
      const a = ws.newBlock('math_number'); a.setFieldValue('1', 'NUM');
      const b = ws.newBlock('math_number'); b.setFieldValue('5', 'NUM');
      const c = ws.newBlock('math_number'); c.setFieldValue('1', 'NUM');
      loop.getInput('FROM').connection.connect(a.outputConnection);
      loop.getInput('TO').connection.connect(b.outputConnection);
      loop.getInput('BY').connection.connect(c.outputConnection);
    }
    const d = ws.newBlock('zk_oled_text');
    const t = ws.newBlock('text'); t.setFieldValue('x', 'TEXT');
    d.getInput('T').connection.connect(t.outputConnection);
    loop.getInput('DO').connection.connect(d.previousConnection);
    root.nextConnection.connect(loop.previousConnection);
    return ws;
  }
  check('「计数循环 for」带 await S.loopPoint()',
    /await S\.loopPoint\(\);/.test(ZKB.genSim(buildFor(false))));
  check('「对于列表中的每一项」带 await S.loopPoint()',
    /await S\.loopPoint\(\);/.test(ZKB.genSim(buildFor(true))));

  /* forever 的 tick 必须在循环体最前面（否则体里写 continue 会跳过节流） */
  const fws = new B.Workspace();
  const fr = fws.newBlock('zk_when_start');
  const fv = fws.newBlock('controls_forever');
  const fd = fws.newBlock('zk_oled_text');
  const ft = fws.newBlock('text'); ft.setFieldValue('x', 'TEXT');
  fd.getInput('T').connection.connect(ft.outputConnection);
  fv.getInput('SUBSTACK').connection.connect(fd.previousConnection);
  fr.nextConnection.connect(fv.previousConnection);
  const foreverCode = ZKB.genSim(fws);
  const fTick = foreverCode.indexOf('await S.tick()');
  const fBody = foreverCode.indexOf("S.oled.text");
  check('「重复执行」的 tick 在循环体最前面（continue 也安全）',
    fTick >= 0 && fBody >= 0 && fTick < fBody, foreverCode.slice(0, 200));

  /* 运行时要提供 loopPoint */
  check('运行时提供 S.loopPoint（时间切片 + 停止中断）',
    /loopPoint: function \(\)/.test(fs.readFileSync(path.join(ROOT, 'js/sim-engine.js'), 'utf8')));
  check('停止时的中止信号不会当成"程序错误"打日志',
    /isAbort\(e\)/.test(fs.readFileSync(path.join(ROOT, 'js/sim-engine.js'), 'utf8')));

  win.close();
  await new Promise((r) => server.close(r));

  /* ============ B. 真实运行（子进程，卡死就超时） ============ */
  section('B. 真实运行光控灯程序（不卡死 + 停止生效）');

  if (!fs.existsSync(MXML)) {
    skip('真实运行光控灯程序', '找不到 ' + MXML);
  } else {
    fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
    const childPath = path.join(ROOT, 'build', '_sim-check.js');
    fs.writeFileSync(childPath, CHILD);

    let out = '', timedOut = false, childErr = '';
    try {
      out = execFileSync(process.execPath, [childPath, MXML], {
        cwd: ROOT, encoding: 'utf8', timeout: 25000, stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      if (e.killed || /ETIMEDOUT|timed out/i.test(String(e.message))) timedOut = true;
      childErr = String(e.stderr || e.message).slice(0, 500);
    }

    check('★ 运行光控灯程序 25 秒内没卡死（修复前必超时）', !timedOut,
      timedOut ? '页面被同步 while 循环占死，子进程被超时杀掉' : childErr);

    const m = out.match(/MMRESULT (.+)/);
    if (!timedOut && m) {
      const r = JSON.parse(m[1]);
      check('页面工作区可用', r.hasWorkspace === true);
      check('mxml 被识别为 mPython 图形化工程', r.parseFmt === 'mxml', r.parseFmt);
      check('积木都载入了（含 while 循环）',
        r.blockCount > 5 && r.hasWhile === true, r.blockCount + ' 块');
      check('生成的仿真代码里 while 带 await',
        /while \([\s\S]*await /.test(r.code || ''), (r.code || '').slice(0, 160));

      check('光线强（阈值+100，阈值=' + r.thr + '）时循环持续运行，程序没走到后面的点灯',
        r.A && r.A.rgb === '0,0,0', r.A && r.A.rgb);
      check('★ 循环期间页面仍能响应（心跳定时器一直在跑）',
        r.A && r.A.beats >= 15, r.A && (r.A.beats + ' 次心跳/700ms'));
      check('循环期间 isRunning 为 true', r.A && r.A.running === true);

      check('★ 光线变暗（阈值-100）后循环按条件退出，后面的点灯执行了',
        r.B && r.B.rgb === '255,0,0', r.B && r.B.rgb);
      check('点「停止」后 isRunning 变 false', r.C && r.C.running === false);
      check('停止后页面依然响应', r.C && r.C.beats >= 5, r.C && r.C.beats);
      check('整个过程没有"程序错误 / 运行错误"日志',
        Array.isArray(r.errLogs) && r.errLogs.length === 0,
        r.errLogs && r.errLogs.join(' | '));

      check('「重复十万次」生成的代码带 loopPoint',
        /await S\.loopPoint\(\);/.test(r.repCode || ''), (r.repCode || '').slice(0, 120));
      check('★ 重复十万次跑完不卡，且循环确实执行完了',
        r.D && r.D.done === true, r.D && JSON.stringify(r.D));
      check('十万次循环期间页面仍能响应',
        r.D && r.D.beats >= 10, r.D && (r.D.beats + ' 次心跳/900ms'));
    } else if (!timedOut) {
      check('子进程输出了运行结果', false, out.slice(-300) || childErr);
    }
    try { fs.unlinkSync(childPath); } catch (e) { }
  }

  console.log('\n' + '─'.repeat(52));
  console.log('第五十七轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项'
    + (skipped ? '，跳过 ' + skipped + ' 项' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
